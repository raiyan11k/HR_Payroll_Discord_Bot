/**
 * Services Index
 * Export all services from a single entry point
 */

const EmployeeService = require('./EmployeeService');
const AttendanceService = require('./AttendanceService');
const LeaveService = require('./LeaveService');
const WorkUpdateService = require('./WorkUpdateService');
const PayrollService = require('./PayrollService');
const DepartmentService = require('./DepartmentService');
const HolidayService = require('./HolidayService');
const SettingsService = require('./SettingsService');

module.exports = {
  EmployeeService,
  AttendanceService,
  LeaveService,
  WorkUpdateService,
  PayrollService,
  DepartmentService,
  HolidayService,
  SettingsService,
};
