const Notification = require('../models/Notification');
const { ok } = require('../utils/respond');

async function list(req, res) {
  const [items, unread] = await Promise.all([
    Notification.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(50),
    Notification.countDocuments({ userId: req.user._id, read: false }),
  ]);
  ok(res, items.map((n) => ({ id: String(n._id), type: n.type, title: n.title, body: n.body, link: n.link, read: n.read, createdAt: n.createdAt })), { unread });
}

async function markRead(req, res) {
  const filter = { userId: req.user._id, ...(req.params.id ? { _id: req.params.id } : {}) };
  await Notification.updateMany(filter, { $set: { read: true } });
  ok(res, { ok: true });
}

module.exports = { list, markRead };
