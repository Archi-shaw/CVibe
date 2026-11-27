// Parses req.body / req.query with zod schemas and replaces them with the parsed values.
// `partial: true` keeps only top-level keys the client actually sent, so schema defaults never
// overwrite stored values during partial updates (PATCH/PUT).
const validate = ({ body, query, params, partial = false } = {}) => (req, res, next) => {
  if (body) {
    const raw = req.body ?? {};
    const parsed = body.parse(raw);
    req.body = partial && raw && typeof raw === 'object'
      ? Object.fromEntries(Object.entries(parsed).filter(([k]) => Object.prototype.hasOwnProperty.call(raw, k)))
      : parsed;
  }
  if (query) req.validatedQuery = query.parse(req.query ?? {});
  if (params) req.validatedParams = params.parse(req.params ?? {});
  next();
};

module.exports = validate;
