// Boots the API (serving the built SPA) for the E2E run on a fresh, throwaway database.
const path = require('path');

const root = path.join(__dirname, '..');
const { MongoClient } = require(path.join(root, 'backend', 'node_modules', 'mongodb'));

(async () => {
  const url = process.env.MONGODB_URL || '';
  // Guard: this drops the database, so only ever touch one that is clearly the E2E database.
  if (!/\/cvibe_e2e(\?|$)/.test(url)) throw new Error('E2E MONGODB_URL must point at a database named cvibe_e2e');
  const client = new MongoClient(url, { serverSelectionTimeoutMS: 5000 });
  await client.connect();
  await client.db().dropDatabase();
  await client.close();
  // Test stand-ins for Anthropic, Voyage and SMTP (see fake-providers.js), before the app loads.
  if (process.env.E2E_FAKES === '1') require('./fake-providers');
  require(path.join(root, 'backend', 'server.js'));
})().catch((err) => {
  console.error(`E2E server failed to start: ${err.message}`);
  process.exit(1);
});
