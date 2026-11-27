// In-memory uploads only: files are validated by content, processed, and either stored in GridFS
// (images) or discarded after text extraction (documents). Nothing is written to local disk.
const multer = require('multer');

const MB = 1024 * 1024;

const documentUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * MB, files: 1 } });
const imageUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * MB, files: 1 } });

module.exports = { documentUpload, imageUpload, MB };
