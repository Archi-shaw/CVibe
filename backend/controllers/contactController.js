const ContactMessage = require('../models/ContactMessage');
const { created } = require('../utils/respond');
const { sendMail, errorCode } = require('../services/mailer');
const logger = require('../utils/logger');

async function submit(req, res) {
  const msg = await ContactMessage.create({ ...req.body, userId: req.user?._id || null });
  if (process.env.CONTACT_INBOX) {
    sendMail({ to: process.env.CONTACT_INBOX, subject: `[CVibe contact] ${req.body.topic}`, text: `From: ${req.body.name} <${req.body.email}>\n\n${req.body.message}` }).catch((e) => logger.warn('contact mail failed', { code: errorCode(e) }));
  }
  created(res, { id: String(msg._id), message: 'Thanks — your message has been received.' });
}

module.exports = { submit };
