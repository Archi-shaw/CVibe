// Sets a user's role, e.g. to create the first admin:
//   cd backend && npm run set-role -- you@example.com admin
// Roles: user | recruiter | admin. Bumps tokenVersion so existing sessions pick up the new role.
require('dotenv').config({ quiet: true });
const mongoose = require('mongoose');
const User = require('../models/User');

async function main() {
  const [email, role] = process.argv.slice(2);
  if (!email || !['user', 'recruiter', 'admin'].includes(role)) {
    console.error('Usage: npm run set-role -- <email> <user|recruiter|admin>');
    process.exit(1);
  }
  if (!process.env.MONGODB_URL) { console.error('MONGODB_URL is not set'); process.exit(1); }
  await mongoose.connect(process.env.MONGODB_URL, { serverSelectionTimeoutMS: 8000 });
  const user = await User.findOneAndUpdate({ email: email.toLowerCase().trim() }, { $set: { role }, $inc: { tokenVersion: 1 } }, { new: true });
  await mongoose.disconnect();
  if (!user) { console.error(`No account with email ${email}`); process.exit(1); }
  console.log(`${user.email} is now "${role}". They need to sign in again.`);
}

main().catch((err) => { console.error(err.message); process.exit(1); });
