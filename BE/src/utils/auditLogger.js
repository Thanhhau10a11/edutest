const { AuditLog } = require('../models');

/**
 * Safely write a record to audit_logs without ever breaking main business logic.
 */
async function logAudit({ actor = null, action, entityType = null, entityId = null, details = null, req = null }) {
  try {
    const actorRole = ['admin', 'teacher', 'student', 'system'].includes(actor?.role)
      ? actor.role
      : 'system';
    const ipAddress = req
      ? (req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress || null)
      : null;

    await AuditLog.create({
      actor_id: actor?.id || null,
      actor_role: actorRole,
      actor_name: actor?.full_name || actor?.name || actor?.email || actor?.code || 'Hệ thống',
      action: String(action || 'UNKNOWN_ACTION').slice(0, 100),
      entity_type: entityType ? String(entityType).slice(0, 60) : null,
      entity_id: entityId ? Number(entityId) || null : null,
      details: typeof details === 'string' ? details : details ? JSON.stringify(details) : null,
      ip_address: ipAddress ? String(ipAddress).slice(0, 64) : null
    });
  } catch (err) {
    // Non-blocking audit logging
    console.warn('[AuditLog] Failed to record log:', err.message);
  }
}

module.exports = { logAudit };
