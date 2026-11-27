require('dotenv').config({ quiet: true });
const { env, assertEnv } = require('./config/env');
const connectDb = require('./config/db');
const { createApp } = require('./app');
const logger = require('./utils/logger');
const ai = require('./ai/provider');
const { embeddingStatus } = require('./services/embeddings');
const { isConfigured: mailConfigured } = require('./services/mailer');
const { startReminderScheduler } = require('./services/reminders');

async function start() {
  assertEnv();
  await connectDb(env.MONGODB_URL);
  const app = createApp();
  app.listen(env.PORT, () => {
    const on = (x) => (x ? 'configured' : 'not configured');
    logger.info(`CVibe API listening on port ${env.PORT}`, { ai: on(ai.status().configured), embeddings: on(embeddingStatus().configured), email: on(mailConfigured()) });
  });
  startReminderScheduler();
  if (mailConfigured()) {
    const problems = require('./services/mailer').validateConfig();
    if (problems.length) logger.warn('Email configuration problems', { problems });
    require('./services/mailer').verifyConnection().then((v) => (v.ok ? logger.info('SMTP connection verified') : logger.error('SMTP connection failed', { code: v.error })));
  }
  if (ai.isConfigured()) {
    ai.verifyModel().then((m) => {
      if (m.status === 'ok') logger.info('AI model verified', { model: m.id });
      else if (m.status === 'not-found' || m.status === 'auth-failed') logger.error('AI model check failed; AI features stay off until fixed', { model: env.AI_MODEL, result: m.status });
      else if (m.status === 'unreachable') logger.warn('Could not verify the AI model (provider unreachable); AI stays on', { model: env.AI_MODEL });
    });
  }
}

start().catch((err) => {
  logger.error('Failed to start server', { error: err.message });
  process.exit(1);
});
