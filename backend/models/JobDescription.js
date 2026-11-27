const mongoose = require('mongoose');

const JobDescriptionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, maxlength: 160 },
  company: { type: String, maxlength: 160, default: '' },
  location: { type: String, maxlength: 160, default: '' },
  url: { type: String, maxlength: 500, default: '' },
  text: { type: String, required: true, maxlength: 30000 },
  requirements: { type: mongoose.Schema.Types.Mixed, default: null },
  category: { type: String, default: 'Other' },
}, { timestamps: true });

JobDescriptionSchema.index({ userId: 1, updatedAt: -1 });

module.exports = mongoose.model('JobDescription', JobDescriptionSchema);
