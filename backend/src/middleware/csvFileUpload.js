import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { HttpError } from '../lib/errors.js';

// Browser di Windows mengirim .csv sebagai application/vnd.ms-excel, sebagian lain text/plain,
// jadi ekstensi .csv juga diterima. Isi file tetap divalidasi oleh parser.
const CSV_MIME_TYPES = new Set(['text/csv', 'application/csv', 'text/plain', 'application/vnd.ms-excel', 'text/x-csv']);

const isCsv = (file) => CSV_MIME_TYPES.has(file.mimetype) || /\.csv$/i.test(file.originalname);

// FR-04: satu file CSV di field `file`, disimpan di memori saja (tidak pernah ke disk/DB).
export function csvFileUpload({ config }) {
  const { maxFileSizeBytes, rateLimit: limits } = config.csvUpload;

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxFileSizeBytes, files: 1 },
    fileFilter: (req, file, callback) =>
      isCsv(file)
        ? callback(null, true)
        : callback(new HttpError(400, 'INVALID_FILE_TYPE', 'File harus berformat CSV (.csv)')),
  }).single('file');

  // Rate limit per user (bukan per IP): dipasang setelah requireAuth, jadi req.user tersedia.
  const limiter = rateLimit({
    windowMs: limits.windowMs,
    limit: limits.max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) => req.user.id,
    handler: (req, res, next) => next(new HttpError(429, 'TOO_MANY_REQUESTS', 'Terlalu banyak upload, coba lagi nanti')),
  });

  const parseFile = (req, res, next) =>
    upload(req, res, (err) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          const maxMb = (maxFileSizeBytes / 1024 / 1024).toFixed(maxFileSizeBytes % (1024 * 1024) ? 1 : 0);
          return next(new HttpError(413, 'FILE_TOO_LARGE', `Ukuran file maksimal ${maxMb} MB`));
        }
        return next(new HttpError(400, 'INVALID_UPLOAD', 'Kirim tepat satu file CSV di field "file"'));
      }
      if (err) return next(err);
      if (!req.file) return next(new HttpError(400, 'FILE_REQUIRED', 'File CSV wajib dikirim di field "file" (multipart/form-data)'));
      next();
    });

  return [limiter, parseFile];
}
