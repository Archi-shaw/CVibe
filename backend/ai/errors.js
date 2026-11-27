class AIError extends Error {
  constructor(code, message, status) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

const AIErrors = {
  notConfigured: () => new AIError('AI_NOT_CONFIGURED', 'AI features are not configured on this server. Ask the administrator to set ANTHROPIC_API_KEY. Non-AI features keep working.', 503),
  rateLimited: () => new AIError('AI_RATE_LIMITED', 'The AI provider is rate limiting requests. Please try again in a minute.', 429),
  timeout: () => new AIError('AI_TIMEOUT', 'The AI request timed out. Please try again.', 504),
  badOutput: () => new AIError('AI_BAD_OUTPUT', 'The AI returned an unexpected response. Please try again.', 502),
  refused: () => new AIError('AI_REFUSED', 'The AI declined to process this request. Try rephrasing your input.', 422),
  provider: (msg) => new AIError('AI_PROVIDER_ERROR', msg || 'The AI provider returned an error. Please try again later.', 502),
  inputTooLong: () => new AIError('AI_INPUT_TOO_LONG', 'The input is too long for AI processing. Please shorten it.', 413),
  modelUnavailable: (model) => new AIError('AI_MODEL_UNAVAILABLE', `The configured AI model (${model}) is not available to this server's API key. Ask the administrator to check AI_MODEL. Non-AI features keep working.`, 503),
};

module.exports = { AIError, AIErrors };
