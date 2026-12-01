import assert from 'node:assert/strict';
import { afterEach, describe, test } from 'node:test';
import { runDailyPipeline } from '../src/services/dailyPipeline.js';

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
});

const config = {
  exchangeRate: { apiBaseUrl: 'https://api.frankfurter.dev/v1', baseCurrency: 'IDR', trackedCurrencies: ['AUD', 'EUR'], source: 'frankfurter' },
  forecast: { serviceUrl: 'http://ml-service.test', historyDays: 180 },
};

const fakePrisma = () => ({
  exchangeRate: { upsert: async (args) => args.create },
  goal: { findMany: async () => [] },
  $transaction: (promises) => Promise.all(promises),
});

// Logger palsu yang meniru API pino (child + level), mencatat setiap entri log.
function captureLogger() {
  const entries = [];
  const make = (bindings) => {
    const log = (level) => (fields, msg) => entries.push({ level, msg, ...bindings, ...fields });
    return { info: log('info'), warn: log('warn'), error: log('error'), child: (extra) => make({ ...bindings, ...extra }) };
  };
  return { logger: make({}), entries };
}

const respondWith = (rates) => {
  global.fetch = async () => ({ ok: true, json: async () => ({ amount: 1, base: 'IDR', date: '2026-09-24', rates }) });
};

describe('runDailyPipeline: log ringkasan job', () => {
  test('sukses → satu log info berisi hasil dan durasi', async () => {
    respondWith({ AUD: 0.00008, EUR: 0.00005 });
    const { logger, entries } = captureLogger();

    await runDailyPipeline({ prisma: fakePrisma(), config, logger });

    assert.equal(entries.length, 1);
    const [summary] = entries;
    assert.equal(summary.level, 'info');
    assert.equal(summary.job, 'daily-pipeline');
    assert.equal(summary.savedCount, 2);
    assert.equal(summary.rateDate, '2026-09-24');
    assert.deepEqual(summary.missingCurrencies, []);
    assert.equal(summary.recalculation.processed, 0);
    assert.equal(typeof summary.durationMs, 'number');
  });

  test('sebagian mata uang hilang → level warn', async () => {
    respondWith({ AUD: 0.00008 });
    const { logger, entries } = captureLogger();

    await runDailyPipeline({ prisma: fakePrisma(), config, logger });

    assert.equal(entries.at(-1).level, 'warn');
    assert.deepEqual(entries.at(-1).missingCurrencies, ['EUR']);
  });

  test('kalkulasi ulang gagal total (mis. DB putus) → kurs tetap tersimpan, error tercatat, pipeline tidak crash', async () => {
    respondWith({ AUD: 0.00008, EUR: 0.00005 });
    const prisma = { ...fakePrisma(), goal: { findMany: async () => { throw new Error('connection terminated'); } } };
    const { logger, entries } = captureLogger();

    const result = await runDailyPipeline({ prisma, config, logger });

    assert.equal(result.savedCount, 2);
    assert.deepEqual(result.recalculation, { error: 'connection terminated' });
    assert.deepEqual(entries.map((entry) => entry.level), ['error', 'warn']);
  });

  test('penarikan kurs gagal total → log level error lalu error diteruskan (tidak silent)', async () => {
    global.fetch = async () => ({ ok: false, status: 400, json: async () => ({ message: 'bad request' }) });
    const { logger, entries } = captureLogger();

    await assert.rejects(runDailyPipeline({ prisma: fakePrisma(), config, logger }));

    assert.equal(entries.length, 1);
    assert.equal(entries[0].level, 'error');
    assert.equal(entries[0].job, 'daily-pipeline');
    assert.ok(entries[0].err instanceof Error);
  });
});
