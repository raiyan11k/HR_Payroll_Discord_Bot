/**
 * Audit Log Model
 * Based on SRS Section 3.7.4
 */

const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema({
  // Action details
  action: {
    type: String,
    required: true,
    enum: [
      'create', 'read', 'update', 'delete',
      'login', 'logout', 'password_change', 'password_reset',
      'approve', 'reject', 'cancel',
      'sign_in', 'sign_out',
      'payroll_process', 'payroll_approve', 'payslip_generate',
      'export', 'import', 'download',
      'settings_change', 'permission_change',
    ],
  },
  
  // Resource affected
  resourceType: {
    type: String,
    required: true,
    enum: [
      'employee', 'department', 'designation',
      'attendance', 'leave_request', 'work_update',
      'payroll', 'payslip', 'holiday',
      'system_settings', 'systemsettings', 'user_session', 'settings',
    ],
  },
  resourceId: { type: mongoose.Schema.Types.ObjectId },
  resourceName: String, // Human readable identifier
  
  // User who performed action
  performedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
  },
  performedByName: String, // Store name for faster queries
  performedByRole: String,
  
  // Change details
  previousValue: mongoose.Schema.Types.Mixed,
  newValue: mongoose.Schema.Types.Mixed,
  changedFields: [String],
  
  // Context
  ipAddress: String,
  userAgent: String,
  source: {
    type: String,
    enum: ['discord_bot', 'admin_panel', 'api', 'system', 'cron'],
    default: 'api',
  },
  
  // Discord context (if applicable)
  discordContext: {
    userId: String,
    channelId: String,
    guildId: String,
    command: String,
  },
  
  // Additional metadata
  metadata: mongoose.Schema.Types.Mixed,
  
  // Status
  status: {
    type: String,
    enum: ['success', 'failure', 'warning'],
    default: 'success',
  },
  errorMessage: String,
  
}, { timestamps: true });

// Indexes for efficient querying
auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ performedBy: 1, createdAt: -1 });
auditLogSchema.index({ resourceType: 1, resourceId: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });
auditLogSchema.index({ resourceType: 1, action: 1, createdAt: -1 });

// TTL index - automatically delete logs older than 2 years
auditLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 63072000 }); // 2 years

// Static method to log an action
auditLogSchema.statics.log = async function(data) {
  try {
    return await this.create(data);
  } catch (error) {
    console.error('Failed to create audit log:', error);
    return null;
  }
};

// Static method to get activity for resource
auditLogSchema.statics.getResourceHistory = function(resourceType, resourceId, limit = 50) {
  return this.find({ resourceType, resourceId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate('performedBy', 'firstName lastName employeeId');
};

// Static method to get user activity
auditLogSchema.statics.getUserActivity = function(userId, limit = 100) {
  return this.find({ performedBy: userId })
    .sort({ createdAt: -1 })
    .limit(limit);
};

const AuditLog = mongoose.model('AuditLog', auditLogSchema);

module.exports = AuditLog;
