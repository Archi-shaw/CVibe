const Notification = require('../models/Notification');
const logger = require('../utils/logger');

async function notify(userId, { type, title, body = '', link = '' }) {
  try {
    await Notification.create({ userId, type, title, body, link });
  } catch (err) {
    logger.warn('notify.failed', { type, error: err.message });
  }
}

module.exports = { notify };
