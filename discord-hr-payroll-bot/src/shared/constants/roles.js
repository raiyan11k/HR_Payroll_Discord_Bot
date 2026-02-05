/**
 * Role Definitions and Permission Matrix
 * Based on SRS Section 3.1.2
 */

// Role Identifiers
const ROLES = {
  SUPER_ADMIN: 'super_admin',
  HR_ADMIN: 'hr_admin',
  MANAGER: 'manager',
  EMPLOYEE: 'employee',
};

// Role Hierarchy (higher index = higher privilege)
const ROLE_HIERARCHY = [
  ROLES.EMPLOYEE,
  ROLES.MANAGER,
  ROLES.HR_ADMIN,
  ROLES.SUPER_ADMIN,
];

// Permission Types
const PERMISSIONS = {
  // Employee Management
  EMPLOYEE_CREATE: 'employee:create',
  EMPLOYEE_READ: 'employee:read',
  EMPLOYEE_READ_TEAM: 'employee:read:team',
  EMPLOYEE_READ_SELF: 'employee:read:self',
  EMPLOYEE_UPDATE: 'employee:update',
  EMPLOYEE_DELETE: 'employee:delete',
  VIEW_ALL_EMPLOYEES: 'employee:read', // Alias for consistency
  MANAGE_EMPLOYEES: 'employee:manage',

  // Department Management
  MANAGE_DEPARTMENTS: 'department:manage',

  // Payroll Management
  PAYROLL_MANAGE: 'payroll:manage',
  PAYROLL_VIEW_ALL: 'payroll:view:all',
  PAYROLL_VIEW_SELF: 'payroll:view:self',
  MANAGE_PAYROLL: 'payroll:manage', // Alias

  // Leave Approval
  LEAVE_APPROVE_ALL: 'leave:approve:all',
  LEAVE_APPROVE_TEAM: 'leave:approve:team',
  LEAVE_REQUEST: 'leave:request',
  LEAVE_VIEW_SELF: 'leave:view:self',
  MANAGE_LEAVE: 'leave:manage',

  // Reports & Analytics
  REPORTS_ALL: 'reports:all',
  REPORTS_TEAM: 'reports:team',

  // System Settings
  SYSTEM_SETTINGS: 'system:settings',
  MANAGE_SETTINGS: 'system:settings', // Alias for settings management

  // Attendance
  ATTENDANCE_SIGN: 'attendance:sign',
  ATTENDANCE_VIEW_SELF: 'attendance:view:self',
  ATTENDANCE_VIEW_TEAM: 'attendance:view:team',
  ATTENDANCE_VIEW_ALL: 'attendance:view:all',
  MANAGE_ATTENDANCE: 'attendance:manage',

  // Work Updates
  WORK_UPDATE_CREATE: 'work_update:create',
  WORK_UPDATE_VIEW_SELF: 'work_update:view:self',
  WORK_UPDATE_VIEW_TEAM: 'work_update:view:team',
  WORK_UPDATE_VIEW_ALL: 'work_update:view:all',

  // Holiday Management
  MANAGE_HOLIDAYS: 'holiday:manage',
};

/**
 * Permission Matrix - Maps roles to their permissions
 * Based on SRS Section 3.1.2
 */
const PERMISSION_MATRIX = {
  [ROLES.SUPER_ADMIN]: [
    // Full access to everything
    PERMISSIONS.EMPLOYEE_CREATE,
    PERMISSIONS.EMPLOYEE_READ,
    PERMISSIONS.EMPLOYEE_UPDATE,
    PERMISSIONS.EMPLOYEE_DELETE,
    PERMISSIONS.MANAGE_EMPLOYEES,
    PERMISSIONS.MANAGE_DEPARTMENTS,
    PERMISSIONS.PAYROLL_MANAGE,
    PERMISSIONS.PAYROLL_VIEW_ALL,
    PERMISSIONS.MANAGE_PAYROLL,
    PERMISSIONS.LEAVE_APPROVE_ALL,
    PERMISSIONS.LEAVE_REQUEST,
    PERMISSIONS.LEAVE_VIEW_SELF,
    PERMISSIONS.MANAGE_LEAVE,
    PERMISSIONS.REPORTS_ALL,
    PERMISSIONS.SYSTEM_SETTINGS,
    PERMISSIONS.ATTENDANCE_SIGN,
    PERMISSIONS.ATTENDANCE_VIEW_ALL,
    PERMISSIONS.MANAGE_ATTENDANCE,
    PERMISSIONS.WORK_UPDATE_CREATE,
    PERMISSIONS.WORK_UPDATE_VIEW_ALL,
    PERMISSIONS.MANAGE_HOLIDAYS,
  ],

  [ROLES.HR_ADMIN]: [
    // Employee CRUD, Payroll, Leave Approval, Reports, Settings
    PERMISSIONS.EMPLOYEE_CREATE,
    PERMISSIONS.SYSTEM_SETTINGS,
    PERMISSIONS.EMPLOYEE_READ,
    PERMISSIONS.EMPLOYEE_UPDATE,
    PERMISSIONS.EMPLOYEE_DELETE,
    PERMISSIONS.MANAGE_EMPLOYEES,
    PERMISSIONS.MANAGE_DEPARTMENTS,
    PERMISSIONS.PAYROLL_MANAGE,
    PERMISSIONS.PAYROLL_VIEW_ALL,
    PERMISSIONS.MANAGE_PAYROLL,
    PERMISSIONS.LEAVE_APPROVE_ALL,
    PERMISSIONS.LEAVE_REQUEST,
    PERMISSIONS.LEAVE_VIEW_SELF,
    PERMISSIONS.MANAGE_LEAVE,
    PERMISSIONS.REPORTS_ALL,
    PERMISSIONS.ATTENDANCE_SIGN,
    PERMISSIONS.ATTENDANCE_VIEW_ALL,
    PERMISSIONS.MANAGE_ATTENDANCE,
    PERMISSIONS.WORK_UPDATE_CREATE,
    PERMISSIONS.WORK_UPDATE_VIEW_ALL,
    PERMISSIONS.MANAGE_HOLIDAYS,
  ],

  [ROLES.MANAGER]: [
    // View Team, Leave Approval (Team Only), Reports (Team Only)
    PERMISSIONS.EMPLOYEE_READ_TEAM,
    PERMISSIONS.EMPLOYEE_READ_SELF,
    PERMISSIONS.LEAVE_APPROVE_TEAM,
    PERMISSIONS.LEAVE_REQUEST,
    PERMISSIONS.LEAVE_VIEW_SELF,
    PERMISSIONS.REPORTS_TEAM,
    PERMISSIONS.ATTENDANCE_SIGN,
    PERMISSIONS.ATTENDANCE_VIEW_TEAM,
    PERMISSIONS.ATTENDANCE_VIEW_SELF,
    PERMISSIONS.WORK_UPDATE_CREATE,
    PERMISSIONS.WORK_UPDATE_VIEW_TEAM,
    PERMISSIONS.WORK_UPDATE_VIEW_SELF,
  ],

  [ROLES.EMPLOYEE]: [
    // View Self only
    PERMISSIONS.EMPLOYEE_READ_SELF,
    PERMISSIONS.PAYROLL_VIEW_SELF,
    PERMISSIONS.LEAVE_REQUEST,
    PERMISSIONS.LEAVE_VIEW_SELF,
    PERMISSIONS.ATTENDANCE_SIGN,
    PERMISSIONS.ATTENDANCE_VIEW_SELF,
    PERMISSIONS.WORK_UPDATE_CREATE,
    PERMISSIONS.WORK_UPDATE_VIEW_SELF,
  ],
};

/**
 * Check if a role has a specific permission
 * @param {string} role - The role to check
 * @param {string} permission - The permission to verify
 * @returns {boolean}
 */
const hasPermission = (role, permission) => {
  const permissions = PERMISSION_MATRIX[role];
  return permissions ? permissions.includes(permission) : false;
};

/**
 * Check if roleA is higher than roleB in hierarchy
 * @param {string} roleA 
 * @param {string} roleB 
 * @returns {boolean}
 */
const isHigherRole = (roleA, roleB) => {
  return ROLE_HIERARCHY.indexOf(roleA) > ROLE_HIERARCHY.indexOf(roleB);
};

/**
 * Get all permissions for a role
 * @param {string} role 
 * @returns {string[]}
 */
const getRolePermissions = (role) => {
  return PERMISSION_MATRIX[role] || [];
};

module.exports = {
  ROLES,
  ROLE_HIERARCHY,
  PERMISSIONS,
  PERMISSION_MATRIX,
  hasPermission,
  isHigherRole,
  getRolePermissions,
};
