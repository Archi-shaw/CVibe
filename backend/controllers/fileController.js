const { findFile, openDownload } = require('../services/storage');
const ApiError = require('../utils/ApiError');

// Serves GridFS files. Private files are only served to their owner.
async function getFile(req, res) {
  const file = await findFile(req.params.id);
  if (!file) throw ApiError.notFound('File not found');
  const isPublic = file.metadata?.public === true;
  if (!isPublic && (!req.user || String(req.user._id) !== file.metadata?.ownerId)) throw ApiError.notFound('File not found');
  res.setHeader('Content-Type', file.metadata?.contentType || 'application/octet-stream');
  res.setHeader('Content-Length', file.length);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'");
  res.setHeader('Cache-Control', isPublic ? 'public, max-age=86400' : 'private, max-age=300');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  openDownload(file._id).on('error', () => res.destroy()).pipe(res);
}

module.exports = { getFile };
