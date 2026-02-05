/**
 * Leave Types and Status Constants
 * Based on SRS Section 3.5
 */

const LEAVE_TYPES = {
  CASUAL: 'casual',
  SICK: 'sick',
  EARNED: 'earned',
  UNPAID: 'unpaid',
  MATERNITY: 'maternity',
  PATERNITY: 'paternity',
  BEREAVEMENT: 'bereavement',
  CUSTOM: 'custom',
};

const LEAVE_TYPE_CONFIG = {
  [LEAVE_TYPES.CASUAL]: {
    name: 'Casual Leave',
    shortCode: 'CL',
    defaultAnnualQuota: 12,
    carryForward: false,
    requiresApproval: true,
    minDays: 0.5,
    maxConsecutiveDays: 3,
  },
  [LEAVE_TYPES.SICK]: {
    name: 'Sick Leave',
    shortCode: 'SL',
    defaultAnnualQuota: 12,
    carryForward: false,
    requiresApproval: true,
    requiresDocument: true, // Medical certificate for > 2 days
    documentRequiredAfterDays: 2,
    minDays: 0.5,
    maxConsecutiveDays: null,
  },
  [LEAVE_TYPES.EARNED]: {
    name: 'Earned Leave',
    shortCode: 'EL',
    defaultAnnualQuota: 15,
    carryForward: true,
    maxCarryForward: 30,
    requiresApproval: true,
    minDays: 1,
    advanceNoticeDays: 7, // Must apply 7 days in advance
  },
  [LEAVE_TYPES.UNPAID]: {
    name: 'Unpaid Leave',
    shortCode: 'UL',
    defaultAnnualQuota: null, // Unlimited but affects salary
    carryForward: false,
    requiresApproval: true,
    affectsSalary: true,
    minDays: 1,
  },
  [LEAVE_TYPES.MATERNITY]: {
    name: 'Maternity Leave',
    shortCode: 'ML',
    defaultAnnualQuota: 182, // ~6 months
    carryForward: false,
    requiresApproval: true,
    requiresDocument: true,
    minDays: 1,
  },
  [LEAVE_TYPES.PATERNITY]: {
    name: 'Paternity Leave',
    shortCode: 'PL',
    defaultAnnualQuota: 15,
    carryForward: false,
    requiresApproval: true,
    requiresDocument: true,
    minDays: 1,
  },
  [LEAVE_TYPES.BEREAVEMENT]: {
    name: 'Bereavement Leave',
    shortCode: 'BL',
    defaultAnnualQuota: 5,
    carryForward: false,
    requiresApproval: true,
    minDays: 1,
    maxConsecutiveDays: 5,
  },
};

const LEAVE_STATUS = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled',
  WITHDRAWN: 'withdrawn',
};

const LEAVE_STATUS_COLORS = {
  [LEAVE_STATUS.PENDING]: 0xFFA500,    // Orange
  [LEAVE_STATUS.APPROVED]: 0x00FF00,   // Green
  [LEAVE_STATUS.REJECTED]: 0xFF0000,   // Red
  [LEAVE_STATUS.CANCELLED]: 0x808080,  // Gray
  [LEAVE_STATUS.WITHDRAWN]: 0x808080,  // Gray
};

module.exports = {
  LEAVE_TYPES,
  LEAVE_TYPE_CONFIG,
  LEAVE_STATUS,
  LEAVE_STATUS_COLORS,
};
