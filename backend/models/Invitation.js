const mongoose = require('mongoose');

const InvitationSchema = new mongoose.Schema({
  recruiterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  candidateId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  company: { type: String, required: true, maxlength: 160 },
  role: { type: String, required: true, maxlength: 160 },
  message: { type: String, required: true, maxlength: 2000 },
  proposedTime: { type: Date, default: null },
  status: { type: String, enum: ['pending', 'accepted', 'declined'], default: 'pending' },
  response: { type: String, maxlength: 1000, default: '' },
}, { timestamps: true });

module.exports = mongoose.model('Invitation', InvitationSchema);
