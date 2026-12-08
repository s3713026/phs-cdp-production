require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const helmet  = require('helmet');
const morgan  = require('morgan');
const rateLimit = require('express-rate-limit');

const app  = express();
const PORT = process.env.PORT || 3001;

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

// Always include localhost/127.0.0.1 dev origins; merge with any CORS_ORIGINS env var
const _builtinOrigins = [
  'http://localhost:8080','http://localhost:8811','http://localhost:3000',
  'http://localhost:5500','http://localhost:5501',
  'http://127.0.0.1:5500','http://127.0.0.1:5501',
  'http://127.0.0.1:8811','http://127.0.0.1:3000',
];
const allowedOrigins = [
  ..._builtinOrigins,
  ...(process.env.CORS_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean),
].filter((v, i, a) => a.indexOf(v) === i);  // deduplicate

app.use(cors({
  origin: (origin, cb) => {
    if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
    cb(new Error(`CORS: ${origin} not allowed`));
  },
  credentials: true,
  methods: ['GET','POST','PUT','PATCH','DELETE','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization','X-PHS-Role','X-Request-ID'],
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));


// Disable ETag so browser never gets 304 on /api routes.
app.disable('etag');
app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

const limiter = rateLimit({
  windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max: Number(process.env.RATE_LIMIT_MAX_REQUESTS) || 500,
  standardHeaders: true, legacyHeaders: false,
  message: { error: 'Too many requests, please try again later.' },
});
app.use('/api', limiter);

app.use((req, _res, next) => {
  req.requestId = req.headers['x-request-id'] || require('uuid').v4();
  next();
});

// Health check (includes Mautic/RudderStack/CDP status)
const catalogRouter = require('./routes/catalog');
app.use('/health', require('./routes/health'));
app.get('/ping', (_req, res) => res.json({ status: 'ok' }));

// ── CDP Webhook receiver (from RudderStack) ───────────────────
// Must NOT be behind rate limiter — RS calls this for every event
app.use('/api/webhook', require('./routes/webhook'));

// ── API Routes ────────────────────────────────────────────────
// Routes — all production, live data only
app.use('/api/customers',    require('./routes/customers'));
app.use('/api/catalog',      catalogRouter);
app.use('/api/audiences',    require('./routes/audiences-v2'));
app.use('/api/events',       require('./routes/events'));
app.use('/api/sources',      require('./routes/sources'));
app.use('/api/destinations', require('./routes/destinations'));
app.use('/api/campaigns',    require('./routes/campaigns'));
app.use('/api/journeys',     require('./routes/journeys'));
app.use('/api/data-quality', require('./routes/dataQuality'));
app.use('/api/consent',      require('./routes/consent'));
app.use('/api/directory',    require('./routes/directory'));
app.use('/api/connections',     require('./routes/connections'));
app.use('/api/transformations', require('./routes/transformations'));
app.use('/api/data-catalog',     require('./routes/data-catalog'));
app.use('/api/dashboard',      require('./routes/dashboard'));
app.use('/api/module-status',  require('./routes/module-status'));

// ── Admin Routes ──────────────────────────────────────────────
// Technical admin only — requires 'admin' role via RBAC middleware
app.use('/api/admin/identity-config', require('./routes/admin-identity-config'));

// ── RudderStack SDK /sourceConfig endpoint ───────────────────
// SDK v3 fetches source config via configUrl/sourceConfig.
// Self-hosted RudderStack in file-config mode does not expose this,
// so BFF serves it directly from workspaceConfig.json.
app.get('/sourceConfig', (req, res) => {
  try {
    const writeKey = req.query.writeKey ||
      (req.headers.authorization
        ? Buffer.from(req.headers.authorization.replace(/^Basic /, ''), 'base64')
            .toString('utf8').split(':')[0]
        : null);

    const fs = require('fs');
    const wsConfigPath = process.env.RUDDERSTACK_WORKSPACE_CONFIG ||
      '/app/workspaceConfig.json';

    let sources = [];
    try {
      const ws = JSON.parse(fs.readFileSync(wsConfigPath, 'utf8'));
      sources = ws.sources || [];
    } catch (e) {
      console.warn('[sourceConfig] Could not read workspaceConfig:', e.message);
    }

    // Handle both capitalized (ID/WriteKey) and lowercase (id/writeKey) formats
    const source = writeKey
      ? sources.find(s => (s.writeKey || s.WriteKey) === writeKey)
      : null;
    res.set('Cache-Control', 'no-store');
    // Build destinations from embedded Destinations array (capitalized) or lowercase
    const srcDests = source
      ? (source.Destinations || source.destinations || []).map(d => ({
          id:   d.ID   || d.id   || '',
          name: d.Name || d.name || '',
          enabled: d.Enabled !== false && d.enabled !== false,
          config: d.Config || d.config || {},
          destinationDefinition: d.DestinationDefinition || d.destinationDefinition || {},
        }))
      : [];
    res.json({
      source: source ? {
        id:       source.ID       || source.id       || '',
        name:     source.Name     || source.name     || '',
        writeKey: source.WriteKey || source.writeKey || '',
        config:   source.Config   || source.config   || {},
        enabled: source.Enabled !== false && source.enabled !== false,
        destinations: srcDests,
        updatedAt: new Date().toISOString(),
      } : {
        config: {}, destinations: [], enabled: true,
        updatedAt: new Date().toISOString(),
      }
    });
  } catch (err) {
    console.error('[sourceConfig] Error:', err);
    res.status(500).json({ error: 'Internal error' });
  }
});

app.use((_req, res) => res.status(404).json({ error: 'Not found' }));
app.use(require('./middleware/errorHandler'));

app.listen(PORT, () => {
  console.log(`\n🚀 PHS CDP BFF running on http://localhost:${PORT}`);
  console.log(`   Mode: 🔌 LIVE (CDP Postgres + Mautic + RudderStack)`);
  console.log(`   CDP DB: ${process.env.CDP_DB_HOST}:${process.env.CDP_DB_PORT}/${process.env.CDP_DB_NAME}`);
  console.log(`   Mautic: ${process.env.MAUTIC_BASE_URL}`);
  console.log(`   RudderStack: ${process.env.RUDDERSTACK_DATA_PLANE_URL || 'not configured'}`);
  console.log(`   Webhook: http://localhost:${PORT}/api/webhook/rudderstack`);
  console.log(`   Health: http://localhost:${PORT}/health\n`);
});

module.exports = app;
