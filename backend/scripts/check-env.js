// Pre-deployment configuration report. Lists which variables are set (secret values are never
// printed), then errors, warnings and notes. Exit code 1 when there is an error.
//   cd backend && npm run check:env              # configuration only
//   cd backend && npm run check:env -- --connect  # also pings MongoDB (read-only)
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const { env } = require('../config/env');
const { productionChecks, describeVariables } = require('../config/checks');

(async () => {
  const facts = {
    frontendBuilt: fs.existsSync(path.join(__dirname, '..', '..', 'frontend', 'vite-project', 'dist', 'index.html')),
    pdf: require('../services/pdf/renderer').status(),
    ocrAvailable: require('../services/parsing/ocr').isAvailable(),
    mailProblems: require('../services/mailer').validateConfig(),
  };
  console.log('Variables (secret values are not shown):');
  for (const v of describeVariables()) console.log(`  ${v.name.padEnd(26)} ${v.state}${v.value != null ? ` = ${v.value}` : ''}`);
  const { errors, warnings, notes } = productionChecks(env, facts);
  const list = (title, items) => { if (items.length) { console.log(`\n${title}:`); for (const i of items) console.log(`  - ${i}`); } };
  list('Errors', errors);
  list('Warnings', warnings);
  list('Notes', notes);

  let dbFailed = false;
  if (process.argv.includes('--connect') && env.MONGODB_URL) {
    const mongoose = require('mongoose');
    try {
      await mongoose.connect(env.MONGODB_URL, { serverSelectionTimeoutMS: 8000 });
      await mongoose.connection.db.admin().ping();
      console.log(`\nMongoDB: connected and answered a ping (database "${mongoose.connection.name}").`);
    } catch (err) {
      dbFailed = true;
      console.log(`\nMongoDB: connection failed (${err.name}${err.code ? ` ${err.code}` : ''}). Check MONGODB_URL, the database user and the network access list.`);
    } finally {
      await mongoose.disconnect().catch(() => {});
    }
  }
  console.log(errors.length || dbFailed ? '\nResult: NOT ready (fix the errors above).' : `\nResult: no blocking problems${warnings.length ? ', but read the warnings' : ''}.`);
  process.exit(errors.length || dbFailed ? 1 : 0);
})();
