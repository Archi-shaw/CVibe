// Consistent success envelope: { data, meta? }.
const ok = (res, data, meta, status = 200) => res.status(status).json(meta ? { data, meta } : { data });
const created = (res, data) => ok(res, data, undefined, 201);

function paginate(query, { defaultLimit = 20, maxLimit = 100 } = {}) {
  const limit = Math.min(maxLimit, Math.max(1, parseInt(query.limit, 10) || defaultLimit));
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  return { limit, page, skip: (page - 1) * limit };
}

module.exports = { ok, created, paginate };
