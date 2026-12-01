import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { ZodError } from 'zod';
import { config as defaultConfig } from './config.js';
import { HttpError } from './lib/errors.js';
import { logger as defaultLogger, requestLogger } from './lib/logger.js';
import { writeRateLimit } from './middleware/writeRateLimit.js';
import { createHealthRouter } from './routes/health.js';
import { createAuthRouter } from './routes/auth.js';
import { createGoalRouter } from './routes/goals.js';
import { createCategoryRouter } from './routes/categories.js';
import { createTransactionRouter } from './routes/transactions.js';
import { createExchangeRateRouter } from './routes/exchangeRates.js';
import { createCronRouter } from './routes/cron.js';
import { createCsvUploadRouter } from './routes/csvUploads.js';
import { createAlertRouter } from './routes/alerts.js';
import { openApiSpec } from './docs/openapi.js';

// Semua router API (selain health) di bawah /api/v1. Juga dibaca test/openapi.test.js untuk
// memastikan setiap route terdokumentasi di Swagger.
export const API_ROUTERS = [
  ['/auth', createAuthRouter],
  ['/goals', createGoalRouter],
  ['/categories', createCategoryRouter],
  ['/transactions', createTransactionRouter],
  ['/csv-uploads', createCsvUploadRouter],
  ['/alerts', createAlertRouter],
  ['/exchange-rates', createExchangeRateRouter],
  ['/internal/cron', createCronRouter],
];

// App dibuat lewat fungsi (tanpa listen) supaya test bisa memakai database/prisma palsu.
// `config` boleh sebagian: bagian yang tidak diisi test memakai nilai dari config.js.
export function createApp({ db, prisma, config, corsOrigin = '*', logger = defaultLogger }) {
  const appConfig = { ...defaultConfig, ...config };
  const app = express();

  app.disable('x-powered-by');
  // Paling awal: setiap request mendapat requestId (req.log, header X-Request-Id) dan satu log
  // akses berisi method, url, status, dan durasi.
  app.use(requestLogger(logger));
  // Di belakang reverse proxy (Azure/Railway), rate limit butuh IP asli client dari X-Forwarded-For.
  app.set('trust proxy', appConfig.trustProxy);
  // `credentials` wajib supaya browser mau mengirim cookie refresh token lintas origin.
  app.use(cors({ origin: corsOrigin === '*' ? '*' : corsOrigin.split(','), credentials: corsOrigin !== '*' }));
  // Header keamanan standar (nosniff, HSTS, frame-ancestors, dst). API ini hanya mengirim JSON,
  // jadi default helmet aman tanpa penyesuaian CSP.
  app.use(helmet());
  app.use(express.json());
  app.use(cookieParser());
  app.use(writeRateLimit({ config: appConfig }));

  // Dokumentasi interaktif (Swagger UI) + spesifikasi mentah untuk generator client/Postman.
  // Aset Swagger UI disajikan dari server ini sendiri, jadi lolos CSP default helmet.
  app.get('/api/docs/openapi.json', (req, res) => res.json(openApiSpec));
  app.use(
    '/api/docs',
    swaggerUi.serve,
    swaggerUi.setup(openApiSpec, {
      customSiteTitle: 'MONI API Docs',
      swaggerOptions: { persistAuthorization: true, displayRequestDuration: true, tryItOutEnabled: true },
    }),
  );

  app.use(
    '/api/v1/health',
    createHealthRouter({ db, commitSha: appConfig.commitSha, staleAfterHours: appConfig.exchangeRate?.staleAfterHours }),
  );
  for (const [path, createRouter] of API_ROUTERS) {
    app.use(`/api/v1${path}`, createRouter({ prisma, config: appConfig }));
  }

  app.use((req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not Found' } });
  });

  // Semua error dibalas dengan bentuk yang sama: { error: { code, message, details? } }.
  // Express mengenali error handler dari 4 parameternya, jadi `_next` harus tetap ada.
  app.use((err, req, res, _next) => {
    if (err instanceof ZodError) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Data yang dikirim tidak valid',
          details: err.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message })),
        },
      });
    }

    const status = err.status ?? 500;
    // pino-http mencatat request ini sebagai error (beserta stack) lewat res.err.
    if (status >= 500) res.err = err;

    res.status(status).json({
      error: {
        code: err instanceof HttpError ? err.code : status >= 500 ? 'INTERNAL_ERROR' : 'BAD_REQUEST',
        message: err.expose ? err.message : 'Internal Server Error',
        ...(err instanceof HttpError && err.details && { details: err.details }),
      },
    });
  });

  return app;
}
