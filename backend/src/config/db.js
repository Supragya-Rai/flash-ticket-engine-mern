const mongoose = require('mongoose');
const env = require('./env');
const logger = require('./logger');

let supportsTransactions = false;

async function detectReplicaSet() {
  try {
    const admin = mongoose.connection.db.admin();
    const status = await admin.command({ hello: 1 });
    supportsTransactions = Boolean(status.setName);
    logger.info(`MongoDB topology detected: ${supportsTransactions ? `replicaSet (${status.setName})` : 'standalone'}`);
  } catch (err) {
    supportsTransactions = false;
    logger.warn('Could not detect MongoDB replica set status; defaulting to conditional atomic writes', {
      error: err.message,
    });
  }
}

async function connectDatabase(uri = env.mongodbUri) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, {
    maxPoolSize: 50,
    minPoolSize: 5,
    serverSelectionTimeoutMS: 10000,
  });
  await detectReplicaSet();
  logger.info('MongoDB connected successfully');
  return mongoose.connection;
}

async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    logger.info('MongoDB disconnected');
  }
}

/**
 * Runs work inside a MongoDB transaction when connected to a replica set.
 * On standalone MongoDB (common local Windows dev setup), executes callback
 * without a transaction session so callers MUST also rely on conditional
 * atomic findOneAndUpdate predicates and compensating actions.
 */
async function withTransaction(fn) {
  if (!supportsTransactions) {
    return fn(null);
  }
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

function getSupportsTransactions() {
  return supportsTransactions;
}

module.exports = {
  connectDatabase,
  disconnectDatabase,
  withTransaction,
  getSupportsTransactions,
};
