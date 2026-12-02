import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { checkConfig } from '../src/lib/productionChecks.js';

const strong = (char) => char.repeat(64);
const production = (overrides = {}) => ({
  env: 'production',
  corsOrigin: 'https://moni.vercel.app',
  trustProxy: 1,
  auth: { jwtSecret: strong('a'), jwtRefreshSecret: strong('b'), cookieSameSite: 'none' },
  exchangeRate: { internalCronSecret: strong('c') },
  llm: { apiKey: 'sk-or-test' },
  ...overrides,
});

describe('checkConfig: validasi konfigurasi saat start', () => {
  test('konfigurasi production yang benar: tanpa error dan warning', () => {
    assert.deepEqual(checkConfig(production()), { errors: [], warnings: [] });
  });

  test('secret JWT kosong selalu fatal, di environment mana pun', () => {
    const { errors } = checkConfig({ ...production(), env: 'development', auth: { jwtSecret: undefined, jwtRefreshSecret: 'x' } });
    assert.equal(errors.length, 1);
    assert.match(errors[0], /JWT_SECRET/);
  });

  test('di luar production, secret pendek/dev tetap boleh', () => {
    assert.deepEqual(checkConfig({ ...production(), env: 'development', auth: { jwtSecret: 'dev', jwtRefreshSecret: 'dev' } }).errors, []);
  });

  test('production: secret pendek atau sama → fatal', () => {
    const short = checkConfig(production({ auth: { jwtSecret: 'pendek', jwtRefreshSecret: strong('b'), cookieSameSite: 'none' } }));
    const same = checkConfig(production({ auth: { jwtSecret: strong('a'), jwtRefreshSecret: strong('a'), cookieSameSite: 'none' } }));

    assert.match(short.errors.join(), /minimal 32 karakter/);
    assert.match(same.errors.join(), /harus berbeda/);
  });

  test('production: CORS "*", TRUST_PROXY kosong, cron secret kosong, SameSite salah → warning (tetap jalan)', () => {
    const { errors, warnings } = checkConfig(
      production({
        corsOrigin: '*',
        trustProxy: 0,
        exchangeRate: { internalCronSecret: undefined },
      }),
    );
    const sameSite = checkConfig(production({ auth: { jwtSecret: strong('a'), jwtRefreshSecret: strong('b'), cookieSameSite: 'lax' } }));

    assert.deepEqual(errors, []);
    assert.equal(warnings.length, 3);
    assert.match(warnings.join(), /CORS_ORIGIN/);
    assert.match(warnings.join(), /TRUST_PROXY/);
    assert.match(warnings.join(), /INTERNAL_CRON_SECRET/);
    assert.match(sameSite.warnings.join(), /AUTH_COOKIE_SAMESITE/);
  });

  test('production: LLM_API_KEY kosong → warning, alert tetap jalan dengan template', () => {
    const { errors, warnings } = checkConfig(production({ llm: { apiKey: undefined } }));

    assert.deepEqual(errors, []);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /LLM_API_KEY/);
  });
});
