const mongoose = require('mongoose');

const ContactMessageSchema = new mongoose.Schema({
  name: { type: String, required: true, maxlength: 100 },
  email: { type: String, required: true, maxlength: 254 },
  topic: { type: String, maxlength: 60, default: 'general' },
  message: { type: String, required: true, maxlength: 4000 },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  // Admin inbox workflow.
  read: { type: Boolean, default: false },
  readAt: { type: Date, default: null },
  archived: { type: Boolean, default: false },
  archivedAt: { type: Date, default: null },
  responseStatus: { type: String, enum: ['pending', 'responded', 'not-needed'], default: 'pending' },
  respondedAt: { type: Date, default: null },
  adminNote: { type: String, maxlength: 1000, default: '' },
}, { timestamps: true });

ContactMessageSchema.index({ archived: 1, read: 1, createdAt: -1 });

module.exports = mongoose.model('ContactMessage', ContactMessageSchema);
