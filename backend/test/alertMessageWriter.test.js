import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildAlertPrompt, createAlertMessageWriter, LLM_RULES, sanitizeLlmMessage } from '../src/services/alertMessageWriter.js';

const CONFIG = { apiKey: 'test-key', baseUrl: 'https://llm.test/v1beta/openai/', model: 'gemini-2.5-flash', timeoutMs: 1000, reasoningEffort: 'none' };
const TEMPLATE = 'Target tabungan harian naik menjadi Rp300.000. Coba pangkas Hiburan Rp150.000 per bulan.';
const INPUT = {
  type: 'DEFICIT_RISK',
  message: TEMPLATE,
  context: {
    destination: 'Australia',
    currency: 'AUD',
    daysRemaining: 40,
    progressPercent: '25',
    remaining: 'Rp25.000.000',
    dailyTarget: 'Rp300.000',
    nonEssentialSpending: [{ categoryName: 'Hiburan', amount: 'Rp500.000' }],
    cuts: [{ categoryName: 'Hiburan', amount: 'Rp150.000' }],
  },
};
const silentLogger = { warn() {} };

// fetch palsu yang mencatat request dan membalas sesuai `reply` (fungsi atau objek respons).
function fakeFetch(reply) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init, body: JSON.parse(init.body) });
    const result = typeof reply === 'function' ? await reply(calls.length) : reply;
    return { ok: result.status === undefined || result.status < 400, status: result.status ?? 200, json: async () => result.body };
  };
  return { calls, fetchImpl };
}
const completion = (content) => ({ body: { choices: [{ message: { content } }] } });

describe('sanitizeLlmMessage', () => {
  const prompt = buildAlertPrompt(INPUT);

  test('merapikan markdown, tanda kutip, dan spasi', () => {
    assert.equal(
      sanitizeLlmMessage('"**Hai!**  Pangkas Hiburan\nRp150.000 per bulan ya."', prompt),
      'Hai! Pangkas Hiburan Rp150.000 per bulan ya.',
    );
  });

  test('menolak jawaban kosong, bukan string, terlalu panjang, atau berisi tautan', () => {
    assert.equal(sanitizeLlmMessage('   ', prompt), null);
    assert.equal(sanitizeLlmMessage(undefined, prompt), null);
    assert.equal(sanitizeLlmMessage('a'.repeat(LLM_RULES.maxMessageLength + 1), prompt), null);
    assert.equal(sanitizeLlmMessage('Baca tips di https://contoh.com', prompt), null);
  });

  test('menolak nominal rupiah yang tidak ada di DATA (angka karangan LLM)', () => {
    assert.equal(sanitizeLlmMessage('Pangkas Hiburan Rp200.000 per bulan.', prompt), null);
    assert.equal(sanitizeLlmMessage('Kurangi Hiburan Rp 150.000 dan kejar Rp300.000 per hari.', prompt), 'Kurangi Hiburan Rp 150.000 dan kejar Rp300.000 per hari.');
  });
});

describe('buildAlertPrompt', () => {
  test('memuat pesan asli, konteks goal, pengeluaran, dan rekomendasi', () => {
    const prompt = buildAlertPrompt(INPUT);
    for (const expected of ['Pesan asli: Target', 'Tujuan: Australia', 'Sisa hari menuju keberangkatan: 40', 'Dana terkumpul: 25%', '- Hiburan: Rp500.000', '- Hiburan: Rp150.000']) {
      assert.ok(prompt.includes(expected), expected);
    }
  });

  test('konteks minimal: hanya jenis dan pesan', () => {
    assert.equal(buildAlertPrompt({ type: 'OVERSPENDING', message: 'X' }), 'DATA:\n<<<\nJenis peringatan: OVERSPENDING\nPesan asli: X\n>>>');
  });
});

describe('createAlertMessageWriter', () => {
  test('tanpa API key: tidak memanggil LLM, pesan template dipakai', async () => {
    const { calls, fetchImpl } = fakeFetch(completion('tidak dipakai'));
    const writer = createAlertMessageWriter({ config: { ...CONFIG, apiKey: undefined }, fetchImpl, logger: silentLogger });

    assert.equal(writer.enabled, false);
    assert.deepEqual(await writer.rewrite(INPUT), { message: TEMPLATE, source: 'template' });
    assert.equal(calls.length, 0);
  });

  test('jawaban valid dipakai; request berformat Chat Completions kompatibel OpenAI', async () => {
    const { calls, fetchImpl } = fakeFetch(completion('Rupiah sedang melemah, jadi pangkas Hiburan Rp150.000 per bulan ya.'));
    const writer = createAlertMessageWriter({ config: CONFIG, fetchImpl, logger: silentLogger });

    assert.deepEqual(await writer.rewrite(INPUT), { message: 'Rupiah sedang melemah, jadi pangkas Hiburan Rp150.000 per bulan ya.', source: 'llm' });
    const [{ url, init, body }] = calls;
    assert.equal(url, 'https://llm.test/v1beta/openai/chat/completions');
    assert.equal(init.headers.Authorization, 'Bearer test-key');
    assert.equal(body.model, 'gemini-2.5-flash');
    assert.equal(body.reasoning_effort, 'none');
    assert.equal(body.messages[0].role, 'system');
    assert.ok(body.messages[1].content.includes(TEMPLATE));
  });

  test('reasoningEffort "default": parameter reasoning_effort tidak dikirim', async () => {
    const { calls, fetchImpl } = fakeFetch(completion('Pangkas Hiburan Rp150.000 ya.'));
    const writer = createAlertMessageWriter({ config: { ...CONFIG, reasoningEffort: 'default' }, fetchImpl, logger: silentLogger });

    assert.equal((await writer.rewrite(INPUT)).source, 'llm');
    assert.equal('reasoning_effort' in calls[0].body, false);
  });

  test('jawaban tidak lolos validasi → template', async () => {
    const { fetchImpl } = fakeFetch(completion('Pangkas Hiburan Rp999.000.'));
    const writer = createAlertMessageWriter({ config: CONFIG, fetchImpl, logger: silentLogger });

    assert.deepEqual(await writer.rewrite(INPUT), { message: TEMPLATE, source: 'template' });
  });

  test('error HTTP, body rusak, atau koneksi gagal → template', async () => {
    const replies = [
      // Bentuk error Gemini (array) dan OpenAI/OpenRouter (objek).
      { status: 400, body: [{ error: { code: 400, message: 'API key not valid', status: 'INVALID_ARGUMENT' } }] },
      { status: 429, body: { error: { message: 'Rate limit' } } },
      { status: 500, body: null },
    ];
    for (const reply of replies) {
      const writer = createAlertMessageWriter({ config: CONFIG, fetchImpl: fakeFetch(reply).fetchImpl, logger: silentLogger });
      assert.deepEqual(await writer.rewrite(INPUT), { message: TEMPLATE, source: 'template' });
    }
    const brokenJson = async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('bad json'); } });
    const offline = async () => { throw new TypeError('fetch failed'); };
    for (const fetchImpl of [brokenJson, offline]) {
      const writer = createAlertMessageWriter({ config: CONFIG, fetchImpl, logger: silentLogger });
      assert.deepEqual(await writer.rewrite(INPUT), { message: TEMPLATE, source: 'template' });
    }
  });

  test('gagal berturut-turut → sisa alert pada run yang sama langsung pakai template', async () => {
    const { calls, fetchImpl } = fakeFetch({ status: 503, body: null });
    const writer = createAlertMessageWriter({ config: CONFIG, fetchImpl, logger: silentLogger });

    for (let i = 0; i < LLM_RULES.maxConsecutiveFailures + 2; i += 1) {
      assert.equal((await writer.rewrite(INPUT)).source, 'template');
    }
    assert.equal(calls.length, LLM_RULES.maxConsecutiveFailures);
  });

  test('kegagalan yang diselingi sukses tidak memutus LLM', async () => {
    const { calls, fetchImpl } = fakeFetch((n) => (n % 2 === 1 ? { status: 503, body: null } : completion('Pangkas Hiburan Rp150.000 ya.')));
    const writer = createAlertMessageWriter({ config: CONFIG, fetchImpl, logger: silentLogger });

    const sources = [];
    for (let i = 0; i < 4; i += 1) sources.push((await writer.rewrite(INPUT)).source);
    assert.deepEqual(sources, ['template', 'llm', 'template', 'llm']);
    assert.equal(calls.length, 4);
  });

  test('fetch bawaan: server tidak bisa dihubungi → template', async () => {
    // Port 9 (discard) di localhost: koneksi langsung ditolak tanpa menunggu timeout.
    const writer = createAlertMessageWriter({ config: { ...CONFIG, baseUrl: 'http://127.0.0.1:9/api/v1' }, logger: silentLogger });
    assert.deepEqual(await writer.rewrite(INPUT), { message: TEMPLATE, source: 'template' });
  });
});
