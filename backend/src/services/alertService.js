import { Prisma } from '@prisma/client';
import { detectOverspending, monthlyShortfall, recommendCuts, SPENDING_RULES } from '../domain/spendingAnalysis.js';
import { HttpError } from '../lib/errors.js';
import { todayInJakarta } from '../validators/common.js';

// FR-10 (Smart Alert) + FR-11 (rekomendasi pemangkasan). Alert dibuat oleh pipeline harian
// setelah kalkulasi ulang target (lihat dailyPipeline.js), bukan saat user membuka dashboard,
// supaya dashboard tetap cepat dan notifikasi datang sekali sehari.
export const ALERT_TYPES = ['DEFICIT_RISK', 'RATE_WEAKENING', 'OVERSPENDING'];

const DAY_MS = 86_400_000;
const toDate = (iso) => new Date(`${iso}T00:00:00Z`);
const shiftDays = (iso, days) => new Date(toDate(iso).getTime() + days * DAY_MS);
// Awal hari ini menurut WIB, untuk aturan "maksimal satu alert per goal per tipe per hari".
const startOfJakartaDay = (iso) => new Date(`${iso}T00:00:00+07:00`);

const rupiah = (value) =>
  `Rp${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Number(new Prisma.Decimal(value.toString()).ceil().toString()))}`;
const percent = (value) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(value);
const joinList = (items) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} dan ${items.at(-1)}`);

export function toAlertResponse(alert) {
  return {
    id: alert.id,
    goalId: alert.goalId,
    type: alert.type,
    message: alert.message,
    date: alert.date,
    isRead: alert.isRead,
    recommendations: (alert.budgetRecommendations ?? []).map(toRecommendationResponse),
  };
}

function toRecommendationResponse(rec) {
  return {
    id: rec.id,
    categoryId: rec.categoryId,
    categoryName: rec.category?.name ?? null,
    categoryType: rec.category?.type ?? null,
    // Potongan per bulan (IDR).
    cutAmount: rec.cutAmount.toString(),
  };
}

const WITH_RECOMMENDATIONS = { budgetRecommendations: { include: { category: true }, orderBy: { cutAmount: 'desc' } } };

function cutsSentence(recommendations, uncovered) {
  if (recommendations.length === 0) {
    return ' Belum ada pengeluaran non-esensial yang bisa dipangkas; pertimbangkan menambah pemasukan atau memundurkan tanggal target.';
  }
  const list = joinList(recommendations.map((rec) => `${rec.categoryName} ${rupiah(rec.cutAmount)}`));
  const rest =
    uncovered && uncovered.greaterThan(0)
      ? ` Itu belum menutup seluruh kekurangan (${rupiah(uncovered)}/bulan), pertimbangkan juga menambah pemasukan atau memundurkan tanggal target.`
      : '';
  return ` Coba pangkas ${list} per bulan.${rest}`;
}

function deficitMessage(calc) {
  if (calc.reasons.includes('DEADLINE_PASSED')) return `Tenggat target sudah lewat dan dana masih kurang ${rupiah(calc.remainingIdr)}.`;
  if (calc.reasons.includes('EXCEEDS_SAVING_CAPACITY')) {
    return `Target tabungan harian ${rupiah(calc.dailyTarget)} melebihi rata-rata kemampuan menabungmu ${rupiah(calc.savingCapacityPerDay)} per hari.`;
  }
  return `Target tabungan harian naik menjadi ${rupiah(calc.dailyTarget)}, lebih dari 20% di atas rata-rata sebelumnya.`;
}

// Tipe alert yang relevan untuk hasil kalkulasi (urut dari yang paling penting).
function alertTypesFor(calc) {
  const types = [];
  if (['DEADLINE_PASSED', 'EXCEEDS_SAVING_CAPACITY', 'DAILY_TARGET_JUMP'].some((reason) => calc.reasons.includes(reason))) {
    types.push('DEFICIT_RISK');
  }
  if (calc.reasons.includes('RATE_WEAKENING')) types.push('RATE_WEAKENING');
  return types;
}

// Konteks goal untuk prompt LLM (alertMessageWriter.js). Nominal sudah diformat rupiah supaya LLM
// tinggal menyalin, dan validasi jawabannya bisa mencocokkan nominal yang disebut.
function messageContext(goal, calc, current, recommendations) {
  const required = Number(calc.requiredAmountIdr);
  return {
    destination: goal.destinationCountry ?? null,
    currency: calc.currency,
    daysRemaining: calc.daysRemaining,
    progressPercent: required > 0 && calc.collectedIdr !== undefined ? percent(Math.min((Number(calc.collectedIdr) / required) * 100, 100)) : undefined,
    remaining: calc.remainingIdr ? rupiah(calc.remainingIdr) : undefined,
    dailyTarget: rupiah(calc.dailyTarget),
    nonEssentialSpending: current
      .filter((item) => item.categoryType === 'NON_ESSENTIAL')
      .sort((a, b) => Number(b.amount) - Number(a.amount))
      .slice(0, 5)
      .map((item) => ({ categoryName: item.categoryName, amount: rupiah(item.amount) })),
    cuts: recommendations.map((rec) => ({ categoryName: rec.categoryName, amount: rupiah(rec.cutAmount) })),
  };
}

/**
 * @param {object} deps
 * @param {object} [deps.messageWriter]  Penulis ulang pesan lewat LLM (createAlertMessageWriter). Tanpa ini,
 *   pesan template dipakai apa adanya.
 */
export function createAlertService({ prisma, messageWriter = null }) {
  // Pengeluaran per kategori dalam rentang [from, to] (inklusif), diagregasi di database.
  async function spendingByCategory(userId, from, to) {
    const groups = await prisma.transaction.groupBy({
      by: ['categoryId'],
      where: { userId, type: 'EXPENSE', categoryId: { not: null }, date: { gte: from, lte: to } },
      _sum: { amount: true },
    });
    if (groups.length === 0) return [];
    const categories = await prisma.category.findMany({ where: { id: { in: groups.map((group) => group.categoryId) } } });
    const byId = new Map(categories.map((category) => [category.id, category]));
    return groups.map((group) => ({
      categoryId: group.categoryId,
      categoryName: byId.get(group.categoryId)?.name ?? null,
      categoryType: byId.get(group.categoryId)?.type ?? null,
      amount: group._sum.amount ?? new Prisma.Decimal(0),
    }));
  }

  async function findOwnedAlert(userId, id) {
    const alert = await prisma.alert.findFirst({ where: { id, goal: { userId } }, include: WITH_RECOMMENDATIONS });
    if (!alert) throw new HttpError(404, 'NOT_FOUND', 'Alert tidak ditemukan');
    return alert;
  }

  return {
    /**
     * Buat alert untuk satu goal berdasarkan hasil kalkulasi FR-07 (bentuk response
     * savingCalculationService). Mengembalikan jumlah alert yang dibuat.
     */
    async evaluateGoal(goal, calc, today = todayInJakarta()) {
      if (calc.goalAchieved || !['AT_RISK', 'DEFICIT'].includes(calc.status)) return 0;

      const window = SPENDING_RULES.windowDays;
      const [current, previous, existing] = await Promise.all([
        spendingByCategory(goal.userId, shiftDays(today, -(window - 1)), toDate(today)),
        spendingByCategory(goal.userId, shiftDays(today, -(2 * window - 1)), shiftDays(today, -window)),
        prisma.alert.findMany({ where: { goalId: goal.id, date: { gte: startOfJakartaDay(today) } }, select: { type: true } }),
      ]);
      const alreadySent = new Set(existing.map((alert) => alert.type));

      const cuts = recommendCuts({
        spending: current,
        shortfall: monthlyShortfall({
          dailyTarget: calc.dailyTarget,
          savingCapacity: calc.savingCapacityPerDay,
          requiredIdr: calc.requiredAmountIdr,
          latestRate: calc.rate.latest,
          predictedRate: calc.rate.predicted,
          daysRemaining: calc.daysRemaining,
        }),
      });
      const overspent = detectOverspending({ current, previous });

      const drafts = alertTypesFor(calc).map((type) => ({
        type,
        message:
          (type === 'RATE_WEAKENING'
            ? `Rupiah diprediksi melemah ${percent(calc.rate.changePercent)}% terhadap ${calc.currency} dalam ${calc.forecast.horizonDays || 7} hari ke depan. Target tabungan harianmu kini ${rupiah(calc.dailyTarget)}.`
            : deficitMessage(calc)) + cutsSentence(cuts.recommendations, cuts.uncovered),
        recommendations: cuts.recommendations,
      }));
      if (overspent.length > 0) {
        const list = joinList(overspent.map((item) => `${item.categoryName} (+${percent(item.increasePercent)}%)`));
        drafts.push({
          type: 'OVERSPENDING',
          message: `Pengeluaran non-esensial 30 hari terakhir naik dibanding bulan sebelumnya: ${list}. Targetmu sedang berisiko, jadi kembalikan ke level sebelumnya.${cutsSentence(overspent)}`,
          recommendations: overspent,
        });
      }

      const fresh = drafts.filter((draft) => !alreadySent.has(draft.type));
      for (const draft of fresh) {
        const { message } = messageWriter
          ? await messageWriter.rewrite({
              type: draft.type,
              message: draft.message,
              context: messageContext(goal, calc, current, draft.recommendations),
            })
          : draft;
        await prisma.alert.create({
          data: {
            goalId: goal.id,
            type: draft.type,
            message,
            budgetRecommendations: {
              create: draft.recommendations.map((rec) => ({ categoryId: rec.categoryId, cutAmount: rec.cutAmount.toString() })),
            },
          },
        });
      }
      return fresh.length;
    },

    async list(userId, { isRead, goalId, page, perPage }) {
      const where = { goal: { userId }, ...(isRead !== undefined && { isRead }), ...(goalId && { goalId }) };
      const [alerts, total] = await Promise.all([
        prisma.alert.findMany({ where, include: WITH_RECOMMENDATIONS, orderBy: { date: 'desc' }, skip: (page - 1) * perPage, take: perPage }),
        prisma.alert.count({ where }),
      ]);
      return { alerts: alerts.map(toAlertResponse), meta: { page, perPage, total } };
    },

    async markRead(userId, id) {
      await findOwnedAlert(userId, id);
      const alert = await prisma.alert.update({ where: { id }, data: { isRead: true }, include: WITH_RECOMMENDATIONS });
      return toAlertResponse(alert);
    },

    async recommendations(userId, id) {
      const alert = await findOwnedAlert(userId, id);
      return alert.budgetRecommendations.map(toRecommendationResponse);
    },
  };
}
