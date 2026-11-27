const multer = require('multer');
const mongoose = require('mongoose');
const { ZodError } = require('zod');
const ApiError = require('../utils/ApiError');
const { AIError } = require('../ai/errors');
const logger = require('../utils/logger');

function notFound(req, res, next) {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl.split('?')[0]}`));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let e = err;
  if (err instanceof ZodError) {
    e = ApiError.badRequest('Validation failed', err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
  } else if (err instanceof multer.MulterError) {
    e = err.code === 'LIMIT_FILE_SIZE' ? ApiError.tooLarge('File is too large') : ApiError.badRequest(err.message);
  } else if (err instanceof mongoose.Error.CastError) {
    e = ApiError.notFound('Resource not found');
  } else if (err instanceof mongoose.Error.ValidationError) {
    e = ApiError.badRequest('Validation failed', Object.values(err.errors).map((x) => ({ path: x.path, message: x.message })));
  } else if (err?.code === 11000) {
    e = ApiError.conflict('A record with this value already exists', Object.keys(err.keyValue || {}));
  } else if (err instanceof AIError) {
    e = new ApiError(err.status, err.code, err.message);
  } else if (err?.type === 'entity.too.large') {
    e = ApiError.tooLarge('Request body is too large');
  } else if (err?.type === 'entity.parse.failed') {
    e = ApiError.badRequest('Malformed JSON body');
  } else if (err?.status === 429) {
    e = new ApiError(429, 'RATE_LIMITED', err.message || 'Too many requests');
  } else if (!(err instanceof ApiError) && Number.isInteger(err?.status) && err.status >= 400 && err.status < 500) {
    // Other client errors raised by Express middleware (body-parser, serve-static: http-errors
    // objects) keep their 4xx status instead of turning into a 500.
    const codes = { 400: 'BAD_REQUEST', 404: 'NOT_FOUND', 413: 'PAYLOAD_TOO_LARGE', 415: 'UNSUPPORTED_MEDIA_TYPE' };
    e = new ApiError(err.status, codes[err.status] || 'BAD_REQUEST', err.expose ? err.message : 'Invalid request');
  }

  if (!(e instanceof ApiError)) {
    logger.error('Unhandled error', { path: req.path, method: req.method, error: err?.message, stack: process.env.NODE_ENV === 'production' ? undefined : err?.stack });
    e = new ApiError(500, 'INTERNAL', 'Something went wrong on our side. Please try again.');
  }
  res.status(e.status).json({ error: { code: e.code, message: e.message, ...(e.details ? { details: e.details } : {}) } });
}

module.exports = { notFound, errorHandler };
