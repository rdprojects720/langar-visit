import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { Router } from 'express';
import { closeDb, connectDb, ensureIndexes, ping } from './db.js';
import { authenticate, checkAuthConfig } from './auth.js';
import { HttpError, clearCache } from './util.js';
import { seedAdmin } from './seed.js';
import { routes as authRoutes } from './routes/auth.js';
import { routes as adminRoutes } from './routes/admin.js';
import { routes as masterRoutes } from './routes/master.js';
import { routes as sewadarRoutes } from './routes/sewadars.js';
import { routes as entryRoutes } from './routes/entries.js';
import { routes as kitchenRoutes } from './routes/kitchen.js';
import { routes as dashboardRoutes } from './routes/dashboard.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // Render / Railway / Cloud Run sit behind a proxy
app.use(express.json({ limit: '1mb' }));

const allowed = (process.env.CLIENT_ORIGIN || '').split(',').map((x) => x.trim().replace(/\/$/, '')).filter(Boolean);
app.use(cors({
  origin(origin, cb) { cb(null, !origin || !allowed.length || allowed.includes(origin)); },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  maxAge: 86400,
}));
app.use((_req, res, next) => { res.set({ 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' }); next(); });

// Cheap endpoints for "is it awake?" checks and uptime pingers
app.get('/', (_req, res) => res.json({ ok: true, service: 'langar-api' }));
app.get('/health', async (_req, res) => {
  try { await ping(); res.json({ ok: true, database: 'connected' }); } catch { res.status(503).json({ ok: false, database: 'unavailable' }); }
});

// ---- the API: same paths and handler signature the React app always used ----
const api = Router();
const wrap = (handler, opts = {}) => async (req, res, next) => {
  try {
    const query = Object.fromEntries(Object.entries(req.query).map(([k, v]) => [k, Array.isArray(v) ? v.join(',') : String(v)]).filter(([, v]) => v !== ''));
    const ctx = { params: req.params, query, body: req.body && typeof req.body === 'object' ? req.body : {}, ip: req.ip };
    if (!opts.public) {
      ctx.user = await authenticate(req);
      // Admins pick a center explicitly; everyone else is locked to their own
      ctx.centerId = ctx.user.role === 'admin' ? query.centerId || ctx.body.centerId || null : ctx.user.centerId;
    }
    const out = await handler(ctx);
    if (req.method !== 'GET') clearCache();
    res.json(out === undefined ? { ok: true } : out);
  } catch (e) {
    if (req.method !== 'GET') clearCache();
    next(e);
  }
};
// Order matters: specific paths come before ':param' ones
for (const [method, pattern, handler, opts] of [...authRoutes, ...adminRoutes, ...masterRoutes, ...sewadarRoutes, ...entryRoutes, ...kitchenRoutes, ...dashboardRoutes]) {
  api[method.toLowerCase()](pattern, wrap(handler, opts));
}
app.use('/api', api);
app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Unknown request')));

app.use((err, _req, res, _next) => { // eslint-disable-line no-unused-vars
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'That upload is too large' });
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Bad request' });
  if (err?.code === 11000) return res.status(409).json({ error: 'That already exists' });
  if (err?.hasErrorLabel?.('TransientTransactionError') || err?.codeName === 'WriteConflict') return res.status(409).json({ error: 'Someone else changed this at the same time. Please try again.' });
  console.error('Unhandled error:', err);
  return res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

const port = Number(process.env.PORT || 8080);
let server;
try {
  checkAuthConfig();
  await connectDb();
  await ensureIndexes();
  await seedAdmin();
  server = app.listen(port, () => console.log(`Langar API listening on ${port}`));
} catch (error) {
  console.error('Startup failed:', error.message);
  process.exit(1);
}

async function shutdown() {
  if (server) await new Promise((resolve) => server.close(resolve));
  await closeDb();
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
