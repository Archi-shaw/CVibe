class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
  static badRequest(message = 'Invalid request', details) { return new ApiError(400, 'BAD_REQUEST', message, details); }
  static unauthorized(message = 'Authentication required') { return new ApiError(401, 'UNAUTHORIZED', message); }
  static forbidden(message = 'You do not have access to this resource') { return new ApiError(403, 'FORBIDDEN', message); }
  static notFound(message = 'Not found') { return new ApiError(404, 'NOT_FOUND', message); }
  static conflict(message, details) { return new ApiError(409, 'CONFLICT', message, details); }
  static tooLarge(message = 'Payload too large') { return new ApiError(413, 'PAYLOAD_TOO_LARGE', message); }
  static unsupported(message = 'Unsupported file type') { return new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', message); }
  static unprocessable(message, details) { return new ApiError(422, 'UNPROCESSABLE', message, details); }
}

module.exports = ApiError;
