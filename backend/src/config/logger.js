const winston = require('winston');
const env = require('./env');

const logger = winston.createLogger({
  level: env.isTest ? 'error' : env.logLevel,
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    env.isProd
      ? winston.format.json()
      : winston.format.printf(({ timestamp, level, message, stack, ...meta }) => {
          const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
          return `${timestamp} [${level.toUpperCase()}] ${stack || message}${metaStr}`;
        })
  ),
  transports: [new winston.transports.Console()],
});

module.exports = logger;
