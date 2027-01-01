const metricsService = require('../redis/metricsService');

function telemetryMiddleware(req, res, next) {
  const start = process.hrtime.bigint();
  metricsService.recordRequestStart();

  let finished = false;
  const finalize = () => {
    if (finished) return;
    finished = true;
    const end = process.hrtime.bigint();
    const durationMs = Number(end - start) / 1e6;
    metricsService.recordRequestEnd(durationMs, res.statusCode);
  };

  res.on('finish', finalize);
  res.on('close', finalize);
  next();
}

module.exports = telemetryMiddleware;
