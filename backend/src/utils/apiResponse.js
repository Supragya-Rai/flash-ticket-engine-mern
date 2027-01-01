function sendSuccess(res, statusCode, message, data = null, meta = null) {
  const payload = {
    success: true,
    message,
    data,
  };
  if (meta) payload.meta = meta;
  return res.status(statusCode).json(payload);
}

function sendError(res, statusCode, message, code = 'ERROR', details = null) {
  const payload = {
    success: false,
    message,
    error: {
      code,
    },
  };
  if (details) payload.error.details = details;
  return res.status(statusCode).json(payload);
}

module.exports = { sendSuccess, sendError };
