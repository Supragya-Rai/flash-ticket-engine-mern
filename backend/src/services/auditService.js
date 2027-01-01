const AuditLog = require('../models/AuditLog');
const logger = require('../config/logger');

async function recordAudit({ actor, actorRole, action, resourceType, resourceId = null, req = null, details = {} }) {
  try {
    await AuditLog.create({
      actor: actor || null,
      actorRole: actorRole || 'system',
      action,
      resourceType,
      resourceId: resourceId ? resourceId.toString() : null,
      ipAddress: req?.ip || null,
      userAgent: req?.headers?.['user-agent'] || null,
      details,
    });
  } catch (err) {
    logger.warn('Audit log write failed', { action, error: err.message });
  }
}

module.exports = { recordAudit };
