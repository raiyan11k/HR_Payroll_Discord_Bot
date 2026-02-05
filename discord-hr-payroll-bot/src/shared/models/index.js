/**
 * Shared Models Index
 * Export all models from a single entry point
 */

const Employee = require('./Employee');
const Department = require('./Department');
const Designation = require('./Designation');
const Attendance = require('./Attendance');
const LeaveRequest = require('./LeaveRequest');
const WorkUpdate = require('./WorkUpdate');
const Payroll = require('./Payroll');
const Holiday = require('./Holiday');
const SystemSettings = require('./SystemSettings');
const AuditLog = require('./AuditLog');

module.exports = {
  Employee,
  Department,
  Designation,
  Attendance,
  LeaveRequest,
  WorkUpdate,
  Payroll,
  Holiday,
  SystemSettings,
  AuditLog,
};
