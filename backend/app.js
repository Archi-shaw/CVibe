const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const { env } = require('./config/env');
const routes = require('./routes');
const { csrfProtection } = require('./middlewares/csrf');
const { apiLimiter } = require('./middlewares/rateLimits');
const { notFound, errorHandler } = require('./middlewares/errorHandler');

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (env.TRUST_PROXY) app.set('trust proxy', env.TRUST_PROXY);

  app.use(helmet({
    contentSecurityPolicy: env.SERVE_FRONTEND ? {
      useDefaults: true,
      directives: { 'img-src': ["'self'", 'data:', 'blob:', 'https:'], 'font-src': ["'self'", 'https://fonts.gstatic.com'], 'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'] },
    } : false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }));

  app.use(cors({
    origin(origin, cb) {
      if (!origin || env.CORS_ORIGINS.includes(origin)) return cb(null, true);
      return cb(null, false);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'X-CSRF-Token', 'Authorization'],
    credentials: true,
  }));

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  // Legacy uploaded images referenced by pre-2.0 resumes.
  app.use('/uploads', express.static(path.join(__dirname, 'uploads'), { index: false, dotfiles: 'deny', setHeaders: (res) => res.set('X-Content-Type-Options', 'nosniff') }));

  // Backwards-compatible alias for the original /api/resume routes.
  app.use('/api/resume', (req, res) => res.redirect(308, `/api/resumes${req.url === '/' ? '' : req.url}`));
  app.use('/api', apiLimiter, csrfProtection, routes);

  if (env.SERVE_FRONTEND) {
    const dist = path.join(__dirname, '..', 'frontend', 'vite-project', 'dist');
    if (fs.existsSync(dist)) {
      // Vite fingerprints everything under /assets, so those files never change in place. A missing
      // asset (e.g. a stale chunk after a deploy) is a 404, never the SPA's index.html.
      app.use('/assets', express.static(path.join(dist, 'assets'), { index: false, immutable: true, maxAge: '1y' }), notFound);
      app.use(express.static(dist, { index: false, maxAge: '1h' }));
      app.get(/^(?!\/api\/).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
    }
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
