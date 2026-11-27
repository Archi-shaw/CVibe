// Validates the SMTP configuration, verifies the connection, and sends one message to SMTP_TEST_TO
// (the only address this script will ever email).
//   cd backend && npm run email:test
require('dotenv').config({ quiet: true });
const mailer = require('../services/mailer');
const { env } = require('../config/env');

(async () => {
  if (!mailer.isConfigured()) { console.error('SMTP_HOST is not set, so email is not configured. Nothing was sent.'); process.exit(1); }
  const problems = mailer.validateConfig();
  for (const p of problems) console.warn(`Config warning: ${p}`);
  const v = await mailer.verifyConnection();
  if (!v.ok) { console.error(`Could not connect/authenticate to ${env.SMTP_HOST}:${env.SMTP_PORT} (${v.error}). Nothing was sent.`); process.exit(1); }
  console.log(`Connected to ${env.SMTP_HOST}:${env.SMTP_PORT}.`);
  if (!env.SMTP_TEST_TO) { console.error('Set SMTP_TEST_TO to the address that may receive test emails. Nothing was sent.'); process.exit(1); }
  try {
    const info = await mailer.sendMail({ to: env.SMTP_TEST_TO, subject: 'CVibe SMTP test', text: `Test message from npm run email:test at ${new Date().toISOString()}.` });
    console.log(`Sent to ${env.SMTP_TEST_TO} (message id ${info.messageId}).`);
  } catch (err) {
    console.error(`The server rejected the message (${mailer.errorCode(err)}).`);
    process.exit(1);
  }
})();
