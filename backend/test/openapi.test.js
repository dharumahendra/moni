import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import request from 'supertest';
import { API_ROUTERS, createApp } from '../src/app.js';
import { config as defaultConfig } from '../src/config.js';
import { openApiSpec, requestExamples } from '../src/docs/openapi.js';
import { createHealthRouter } from '../src/routes/health.js';
import { deleteAccountSchema, loginSchema, registerSchema } from '../src/validators/auth.js';
import { backfillBodySchema } from '../src/validators/exchangeRates.js';
import { createGoalSchema, updateGoalSchema } from '../src/validators/goals.js';
import { createTransactionSchema, updateTransactionSchema } from '../src/validators/transactions.js';
import { healthyDb, testAuthConfig } from './helpers.js';

const config = { ...defaultConfig, env: 'test', auth: testAuthConfig };
const routesOf = (router, prefix) =>
  router.stack
    .filter((layer) => layer.route)
    .flatMap((layer) =>
      Object.keys(layer.route.methods).map((method) => `${method.toUpperCase()} ${`${prefix}${layer.route.path}`.replace(/\/$/, '').replace(/:(\w+)/g, '{$1}')}`),
    );

describe('Swagger / OpenAPI (/api/docs)', () => {
  test('setiap route Express terdokumentasi, dan tidak ada path dokumentasi tanpa route', () => {
    const actual = [
      ...routesOf(createHealthRouter({ db: healthyDb }), '/health'),
      ...API_ROUTERS.flatMap(([prefix, createRouter]) => routesOf(createRouter({ prisma: {}, config }), prefix)),
    ].sort();
    const documented = Object.entries(openApiSpec.paths)
      .flatMap(([path, item]) => Object.keys(item).filter((key) => key !== 'parameters').map((method) => `${method.toUpperCase()} ${path}`))
      .sort();

    assert.deepEqual(documented, actual);
  });

  test('contoh request di dokumentasi lolos validator yang sebenarnya', () => {
    const pairs = [
      [registerSchema, requestExamples.register],
      [loginSchema, requestExamples.login],
      [deleteAccountSchema, requestExamples.deleteAccount],
      [createGoalSchema, requestExamples.createGoal],
      [updateGoalSchema, requestExamples.updateGoal],
      [createTransactionSchema, requestExamples.createTransaction],
      [updateTransactionSchema, requestExamples.updateTransaction],
      [backfillBodySchema, requestExamples.backfill],
    ];
    for (const [schema, example] of pairs) {
      const result = schema.safeParse(example);
      assert.ok(result.success, `${JSON.stringify(example)}: ${result.error?.message}`);
    }
  });

  test('semua $ref menunjuk schema yang ada', () => {
    const refs = [...JSON.stringify(openApiSpec).matchAll(/"#\/components\/schemas\/(\w+)"/g)].map((m) => m[1]);
    for (const name of new Set(refs)) assert.ok(openApiSpec.components.schemas[name], `schema ${name} tidak ada`);
  });

  test('GET /api/docs/openapi.json dan halaman Swagger UI tersaji', async () => {
    const app = createApp({ db: healthyDb, config });

    const spec = await request(app).get('/api/docs/openapi.json');
    assert.equal(spec.status, 200);
    assert.equal(spec.body.openapi, '3.1.0');

    const page = await request(app).get('/api/docs/').redirects(1);
    assert.equal(page.status, 200);
    assert.match(page.text, /swagger-ui/);
    const init = await request(app).get('/api/docs/swagger-ui-init.js');
    assert.equal(init.status, 200);
  });
});
