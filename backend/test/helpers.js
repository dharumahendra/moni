// Config auth untuk test: secret dummy dan rate limit longgar supaya test tidak kena 429.
export const testAuthConfig = {
  jwtSecret: 'test-access-secret',
  jwtRefreshSecret: 'test-refresh-secret',
  accessTokenTtl: 900,
  refreshTokenTtl: 3600,
  rateLimit: { windowMs: 60_000, max: 100 },
};

export const healthyDb = { query: async () => ({ rows: [{ '?column?': 1 }] }) };

// Prisma palsu untuk tabel users, disimpan di memori.
export function fakeUserPrisma() {
  const users = [];

  const pick = (user, select) =>
    select ? Object.fromEntries(Object.keys(select).map((key) => [key, user[key]])) : user;

  return {
    users,
    user: {
      async create({ data, select }) {
        if (users.some((u) => u.email === data.email)) {
          throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
        }
        const user = { id: `user-${users.length + 1}`, createdAt: new Date(), ...data };
        users.push(user);
        return pick(user, select);
      },
      async findUnique({ where, select }) {
        const user = users.find((u) => (where.id ? u.id === where.id : u.email === where.email));
        return user ? pick(user, select) : null;
      },
      async delete({ where }) {
        users.splice(users.findIndex((u) => u.id === where.id), 1);
      },
    },
  };
}

// Prisma palsu untuk tabel goals, hanya mendukung query yang dipakai goalService.
export function fakeGoalPrisma() {
  const goals = [];

  const matchesStatus = (goal, status) =>
    status === undefined || (typeof status === 'string' ? goal.status === status : goal.status !== status.not);

  return {
    goals,
    goal: {
      async create({ data }) {
        const now = new Date();
        const goal = { id: `goal-${goals.length + 1}`, destinationCountry: null, status: 'ACTIVE', createdAt: now, updatedAt: now, ...data };
        goals.push(goal);
        return { ...goal };
      },
      async findFirst({ where }) {
        const goal = goals.find((g) => g.id === where.id && g.userId === where.userId);
        return goal ? { ...goal } : null;
      },
      async findMany({ where }) {
        return goals
          .filter((g) => g.userId === where.userId && matchesStatus(g, where.status))
          .sort((a, b) => a.targetDate - b.targetDate)
          .map((g) => ({ ...g }));
      },
      async update({ where, data }) {
        const goal = goals.find((g) => g.id === where.id);
        Object.assign(goal, data, { updatedAt: new Date() });
        return { ...goal };
      },
    },
  };
}

// Prisma palsu untuk tabel categories + transactions, hanya mendukung query yang dipakai
// categories router dan transactionService. `categories` diisi id UUID supaya lolos validasi.
export function fakeTransactionPrisma() {
  const categories = [
    { id: '11111111-1111-4111-8111-111111111111', name: 'Makanan Pokok', type: 'ESSENTIAL' },
    { id: '22222222-2222-4222-8222-222222222222', name: 'Hiburan', type: 'NON_ESSENTIAL' },
  ];
  const transactions = [];
  const csvUploads = [];
  let categoryQueries = 0;

  const withCategory = (t) => ({ ...t, category: categories.find((c) => c.id === t.categoryId) ?? null });
  const matches = (t, where) =>
    (!where.userId || t.userId === where.userId) &&
    (!where.source || t.source === where.source) &&
    (!where.csvUploadId || t.csvUploadId === where.csvUploadId) &&
    (!where.type || t.type === where.type) &&
    (!where.categoryId || t.categoryId === where.categoryId) &&
    (!where.date?.gte || t.date >= where.date.gte) &&
    (!where.date?.lte || t.date <= where.date.lte);

  return {
    categories,
    transactions,
    csvUploads,
    // Cukup untuk array of promises: query fake sudah jalan saat dipanggil.
    $transaction: (operations) => Promise.all(operations),
    csvUpload: {
      async create({ data }) {
        const upload = { id: `upload-${csvUploads.length + 1}`, uploadedAt: new Date(), ...data };
        csvUploads.push(upload);
        return { ...upload };
      },
      async update({ where, data }) {
        const upload = csvUploads.find((u) => u.id === where.id);
        Object.assign(upload, data);
        return { ...upload };
      },
      async findFirst({ where }) {
        const upload = csvUploads.find((u) => u.id === where.id && u.userId === where.userId);
        return upload ? { ...upload } : null;
      },
      async findMany({ where, skip = 0, take = Infinity }) {
        return csvUploads
          .filter((u) => u.userId === where.userId)
          .sort((a, b) => b.uploadedAt - a.uploadedAt)
          .slice(skip, skip + take)
          .map((u) => ({ ...u, _count: { transactions: transactions.filter((t) => t.csvUploadId === u.id).length } }));
      },
      async count({ where }) {
        return csvUploads.filter((u) => u.userId === where.userId).length;
      },
      async delete({ where }) {
        csvUploads.splice(csvUploads.findIndex((u) => u.id === where.id), 1);
      },
    },
    get categoryQueries() {
      return categoryQueries;
    },
    category: {
      async findMany() {
        categoryQueries += 1;
        return categories.map((c) => ({ ...c }));
      },
      async findUnique({ where }) {
        return categories.find((c) => c.id === where.id) ?? null;
      },
    },
    transaction: {
      async create({ data }) {
        const t = { id: `trx-${transactions.length + 1}`, categoryId: null, description: null, csvUploadId: null, createdAt: new Date(), ...data };
        transactions.push(t);
        return withCategory(t);
      },
      async findFirst({ where }) {
        const t = transactions.find((x) => x.id === where.id && x.userId === where.userId);
        return t ? { ...t } : null;
      },
      async findUnique({ where }) {
        const t = transactions.find((x) => x.id === where.id);
        return t ? withCategory(t) : null;
      },
      async findMany({ where, skip = 0, take = Infinity }) {
        return transactions
          .filter((t) => matches(t, where))
          .sort((a, b) => b.date - a.date || b.createdAt - a.createdAt)
          .slice(skip, skip + take)
          .map(withCategory);
      },
      async count({ where }) {
        return transactions.filter((t) => matches(t, where)).length;
      },
      async update({ where, data }) {
        const t = transactions.find((x) => x.id === where.id);
        Object.assign(t, data);
        return withCategory(t);
      },
      async delete({ where }) {
        transactions.splice(transactions.findIndex((x) => x.id === where.id), 1);
      },
      async createMany({ data }) {
        for (const row of data) {
          transactions.push({ id: `trx-${transactions.length + 1}`, description: null, createdAt: new Date(), ...row });
        }
        return { count: data.length };
      },
      async deleteMany({ where }) {
        const doomed = transactions.filter((t) => matches(t, where));
        for (const t of doomed) transactions.splice(transactions.indexOf(t), 1);
        return { count: doomed.length };
      },
    },
  };
}
