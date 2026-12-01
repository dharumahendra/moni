import { randomUUID } from 'node:crypto';
import pino from 'pino';
import { pinoHttp } from 'pino-http';

// Logging terstruktur (JSON satu baris per event) supaya log Railway bisa difilter per field,
// mis. `requestId`, `job`, `level`. Di test log dimatikan supaya output test tetap bersih
// (`node --test` mengisi NODE_TEST_CONTEXT di proses test-nya).
const isTest = process.env.NODE_ENV === 'test' || Boolean(process.env.NODE_TEST_CONTEXT);

export function createLogger({ level = process.env.LOG_LEVEL } = {}) {
  return pino({
    level: level || (isTest ? 'silent' : 'info'),
    base: { service: 'backend' },
    timestamp: pino.stdTimeFunctions.isoTime,
    // "level":"error" (bukan angka 50) supaya dikenali dan bisa difilter di log Railway.
    formatters: { level: (label) => ({ level: label }) },
    // Jangan sampai token atau cookie ikut tercetak di log.
    redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
  });
}

export const logger = createLogger();

// Request ID: pakai X-Request-Id dari proxy/client kalau formatnya wajar, kalau tidak buat baru.
// Dikirim balik di header response supaya error yang dilaporkan user bisa dicari di log.
const REQUEST_ID_PATTERN = /^[\w-]{8,64}$/;

export function requestLogger(log) {
  return pinoHttp({
    logger: log,
    genReqId(req, res) {
      const incoming = req.headers['x-request-id'];
      const id = typeof incoming === 'string' && REQUEST_ID_PATTERN.test(incoming) ? incoming : randomUUID();
      res.setHeader('X-Request-Id', id);
      return id;
    },
    // `requestId` jadi field top-level di setiap log lewat req.log (bukan terkubur di dalam `req`).
    quietReqLogger: true,
    customAttributeKeys: { reqId: 'requestId' },
    // Health check dipanggil Railway berkali-kali; tidak perlu memenuhi log.
    autoLogging: { ignore: (req) => req.url.startsWith('/api/v1/health') },
    customLogLevel(req, res, err) {
      if (err || res.statusCode >= 500) return 'error';
      if (res.statusCode >= 400) return 'warn';
      return 'info';
    },
    serializers: {
      req: (req) => ({ method: req.method, url: req.url }),
      res: (res) => ({ statusCode: res.statusCode }),
    },
  });
}
