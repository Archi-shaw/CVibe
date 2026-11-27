const mongoose = require('mongoose');

// One record per reminder email attempt. Errors are stored as short codes only (never server
// responses or credentials), and records expire after 90 days.
const ReminderDeliverySchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  items: [{ applicationId: mongoose.Schema.Types.ObjectId, field: { type: String, enum: ['interviewAt', 'followUpAt'] }, at: Date, _id: false }],
  status: { type: String, enum: ['sent', 'failed'], required: true },
  error: { type: String, maxlength: 60, default: '' },
  messageId: { type: String, maxlength: 200, default: '' },
  createdAt: { type: Date, default: Date.now, expires: 90 * 24 * 3600 },
});

ReminderDeliverySchema.index({ userId: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model('ReminderDelivery', ReminderDeliverySchema);
