import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { HttpError } from '../lib/errors.js';
import { verifyAccessToken } from '../lib/jwt.js';

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

// Batas umum untuk semua endpoint yang mengubah data (security pass M11.2). Kuota per user
// kalau access token valid, per IP kalau tidak: pengguna di jaringan kampus/kantor berbagi
// satu IP publik, jadi kuota per IP akan saling menghabiskan. Endpoint dengan batas sendiri
// yang lebih ketat (login/register, upload CSV) tetap memakai limiter masing-masing juga.
export function writeRateLimit({ config }) {
  const { windowMs, max } = config.writeRateLimit;
  return rateLimit({
    windowMs,
    limit: max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: (req) => !WRITE_METHODS.has(req.method),
    keyGenerator: (req) => {
      const [scheme, token] = (req.get('authorization') ?? '').split(' ');
      const user = scheme === 'Bearer' && token ? verifyAccessToken(token, config.auth) : null;
      return user ? `user:${user.id}` : `ip:${ipKeyGenerator(req.ip)}`;
    },
    handler: (req, res, next) => next(new HttpError(429, 'TOO_MANY_REQUESTS', 'Terlalu banyak permintaan, coba lagi nanti')),
  });
}
