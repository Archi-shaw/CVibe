// Creates (or resets) a local demo account for manual testing:
//   email: demo@cvibe.test   password: DemoPass123
// Refuses to run when NODE_ENV=production.
require('dotenv').config({ quiet: true });
const bcrypt = require('bcrypt');
const mongoose = require('mongoose');
const User = require('../models/User');

const EMAIL = 'demo@cvibe.test';
const PASSWORD = 'DemoPass123';

(async () => {
  if (process.env.NODE_ENV === 'production') throw new Error('Refusing to seed a demo account in production');
  await mongoose.connect(process.env.MONGODB_URL);
  const password = await bcrypt.hash(PASSWORD, 12);
  await User.findOneAndUpdate({ email: EMAIL }, { $set: { name: 'Jordan Demo', password }, $inc: { tokenVersion: 1 } }, { upsert: true, setDefaultsOnInsert: true });
  console.log(`Demo account ready: ${EMAIL} / ${PASSWORD}`);
  await mongoose.disconnect();
})().catch((err) => { console.error(err.message); process.exit(1); });
