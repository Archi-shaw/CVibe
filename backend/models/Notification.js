const mongoose = require('mongoose');

const NotificationSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  type: { type: String, required: true },
  title: { type: String, required: true, maxlength: 200 },
  body: { type: String, maxlength: 1000, default: '' },
  link: { type: String, maxlength: 300, default: '' },
  read: { type: Boolean, default: false },
}, { timestamps: { createdAt: true, updatedAt: false } });

NotificationSchema.index({ userId: 1, read: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', NotificationSchema);
