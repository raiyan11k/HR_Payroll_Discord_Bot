/**
 * Leave Service
 * Business logic for leave management
 */

const BaseService = require('./BaseService');
const { LeaveRequest, Employee, Attendance } = require('../models');
const { LEAVE_TYPES, LEAVE_TYPE_CONFIG, LEAVE_STATUS } = require('../constants/leave');
const { ATTENDANCE_STATUS } = require('../constants/attendance');
const { getBusinessDaysBetween, startOfDay } = require('../utils/dateUtils');
const logger = require('../utils/logger');
const discordNotify = require('../utils/discordNotify');

class LeaveService extends BaseService {
  constructor() {
    super(LeaveRequest, 'LeaveRequest');
  }

  /**
   * Apply for leave
   * @param {object} leaveData 
   * @param {object} auditInfo 
   * @returns {Promise<LeaveRequest>}
   */
  async applyLeave(leaveData, auditInfo = null) {
    try {
      const { employeeId, leaveType, fromDate, toDate, reason, isHalfDay, halfDayType } = leaveData;

      // Get employee
      const employee = await Employee.findById(employeeId).populate('reportingManager');
      if (!employee) throw new Error('Employee not found');
      if (!employee.isActive) throw new Error('Employee is not active');

      // Validate leave type
      const leaveConfig = LEAVE_TYPE_CONFIG[leaveType];
      if (!leaveConfig) throw new Error('Invalid leave type');

      // Calculate number of days
      const numberOfDays = isHalfDay ? 0.5 : getBusinessDaysBetween(new Date(fromDate), new Date(toDate));

      // Validate minimum days
      if (numberOfDays < leaveConfig.minDays) {
        throw new Error(`Minimum ${leaveConfig.minDays} day(s) required for ${leaveConfig.name}`);
      }

      // Validate maximum consecutive days
      if (leaveConfig.maxConsecutiveDays && numberOfDays > leaveConfig.maxConsecutiveDays) {
        throw new Error(`Maximum ${leaveConfig.maxConsecutiveDays} consecutive days allowed for ${leaveConfig.name}`);
      }

      // Check advance notice for earned leave
      if (leaveConfig.advanceNoticeDays) {
        const daysUntilLeave = Math.ceil((new Date(fromDate) - new Date()) / (1000 * 60 * 60 * 24));
        if (daysUntilLeave < leaveConfig.advanceNoticeDays) {
          throw new Error(`${leaveConfig.name} requires ${leaveConfig.advanceNoticeDays} days advance notice`);
        }
      }

      // Check leave balance
      if (leaveConfig.defaultAnnualQuota !== null) {
        const remainingLeave = employee.getRemainingLeave(leaveType);
        if (numberOfDays > remainingLeave) {
          throw new Error(`Insufficient ${leaveConfig.name} balance. Available: ${remainingLeave}, Requested: ${numberOfDays}`);
        }
      }

      // Check for overlapping leaves
      const hasOverlap = await LeaveRequest.hasOverlap(employeeId, new Date(fromDate), new Date(toDate));
      if (hasOverlap) {
        throw new Error('You already have a leave request for these dates');
      }

      // Create leave request
      const leaveRequest = await this.create({
        employee: employeeId,
        leaveType,
        fromDate: new Date(fromDate),
        toDate: new Date(toDate),
        isHalfDay,
        halfDayType,
        numberOfDays,
        reason,
        status: LEAVE_STATUS.PENDING,
        approver: employee.reportingManager?._id,
        appliedVia: auditInfo?.source || 'api',
        approvalHistory: [{
          action: 'submitted',
          actionBy: employeeId,
          comments: reason,
        }],
      }, auditInfo);

      // Update employee's pending leave balance
      await this.updateLeaveBalance(employee, leaveType, numberOfDays, 'pending');

      // Send confirmation notification to employee
      try {
        await discordNotify.notifyLeaveApplied(employee, leaveRequest);
      } catch (notifyErr) {
        logger.warn('Failed to send leave applied notification:', notifyErr.message);
      }

      logger.info(`Leave request created: ${leaveRequest.requestId} by ${employee.employeeId}`);
      return leaveRequest;
    } catch (error) {
      logger.error('Apply leave error:', error);
      throw error;
    }
  }

  /**
   * Approve leave request
   * @param {string} requestId 
   * @param {string} approverId 
   * @param {string} comments 
   * @param {object} auditInfo 
   * @returns {Promise<LeaveRequest>}
   */
  async approveLeave(requestId, approverId, comments = '', auditInfo = null) {
    try {
      const leaveRequest = await this.findOne({ requestId });
      if (!leaveRequest) throw new Error('Leave request not found');
      if (leaveRequest.status !== LEAVE_STATUS.PENDING) {
        throw new Error(`Cannot approve leave with status: ${leaveRequest.status}`);
      }

      // Approve the leave
      leaveRequest.approve(approverId, comments);
      await leaveRequest.save();

      // Update employee leave balance (move from pending to used)
      const employee = await Employee.findById(leaveRequest.employee);
      await this.updateLeaveBalance(employee, leaveRequest.leaveType, -leaveRequest.numberOfDays, 'pending');
      await this.updateLeaveBalance(employee, leaveRequest.leaveType, leaveRequest.numberOfDays, 'used');

      // Mark attendance as on leave for the leave dates
      await this.markAttendanceForLeave(leaveRequest);

      // Get approver name for notification
      const approver = await Employee.findById(approverId);
      const approverName = approver ? approver.fullName : 'HR Admin';

      // Send Discord notification to employee
      try {
        await discordNotify.notifyLeaveApproved(employee, leaveRequest, approverName, comments);
      } catch (notifyErr) {
        logger.warn('Failed to send leave approval notification:', notifyErr.message);
      }

      if (auditInfo) {
        await this.logAudit('approve', leaveRequest._id, auditInfo, 
          { status: LEAVE_STATUS.PENDING }, 
          { status: LEAVE_STATUS.APPROVED, comments }
        );
      }

      logger.info(`Leave approved: ${requestId} by ${approverId}`);
      return leaveRequest;
    } catch (error) {
      logger.error('Approve leave error:', error);
      throw error;
    }
  }

  /**
   * Reject leave request
   * @param {string} requestId 
   * @param {string} approverId 
   * @param {string} reason 
   * @param {object} auditInfo 
   * @returns {Promise<LeaveRequest>}
   */
  async rejectLeave(requestId, approverId, reason, auditInfo = null) {
    try {
      const leaveRequest = await this.findOne({ requestId });
      if (!leaveRequest) throw new Error('Leave request not found');
      if (leaveRequest.status !== LEAVE_STATUS.PENDING) {
        throw new Error(`Cannot reject leave with status: ${leaveRequest.status}`);
      }

      // Reject the leave
      leaveRequest.reject(approverId, reason);
      await leaveRequest.save();

      // Update employee leave balance (remove from pending)
      const employee = await Employee.findById(leaveRequest.employee);
      await this.updateLeaveBalance(employee, leaveRequest.leaveType, -leaveRequest.numberOfDays, 'pending');

      // Get approver name for notification
      const approver = await Employee.findById(approverId);
      const approverName = approver ? approver.fullName : 'HR Admin';

      // Send Discord notification to employee
      try {
        await discordNotify.notifyLeaveRejected(employee, leaveRequest, approverName, reason);
      } catch (notifyErr) {
        logger.warn('Failed to send leave rejection notification:', notifyErr.message);
      }

      if (auditInfo) {
        await this.logAudit('reject', leaveRequest._id, auditInfo,
          { status: LEAVE_STATUS.PENDING },
          { status: LEAVE_STATUS.REJECTED, reason }
        );
      }

      logger.info(`Leave rejected: ${requestId} by ${approverId}`);
      return leaveRequest;
    } catch (error) {
      logger.error('Reject leave error:', error);
      throw error;
    }
  }

  /**
   * Cancel leave request
   * @param {string} requestId 
   * @param {string} userId 
   * @param {string} reason 
   * @param {object} auditInfo 
   * @returns {Promise<LeaveRequest>}
   */
  async cancelLeave(requestId, userId, reason, auditInfo = null) {
    try {
      const leaveRequest = await this.findOne({ requestId });
      if (!leaveRequest) throw new Error('Leave request not found');

      const previousStatus = leaveRequest.status;
      
      if (![LEAVE_STATUS.PENDING, LEAVE_STATUS.APPROVED].includes(previousStatus)) {
        throw new Error(`Cannot cancel leave with status: ${previousStatus}`);
      }

      // Cancel the leave
      leaveRequest.cancel(userId, reason);
      await leaveRequest.save();

      // Update employee leave balance
      const employee = await Employee.findById(leaveRequest.employee);
      
      if (previousStatus === LEAVE_STATUS.PENDING) {
        await this.updateLeaveBalance(employee, leaveRequest.leaveType, -leaveRequest.numberOfDays, 'pending');
      } else if (previousStatus === LEAVE_STATUS.APPROVED) {
        await this.updateLeaveBalance(employee, leaveRequest.leaveType, -leaveRequest.numberOfDays, 'used');
        // Remove leave status from attendance
        await this.removeAttendanceForLeave(leaveRequest);
      }

      if (auditInfo) {
        await this.logAudit('cancel', leaveRequest._id, auditInfo,
          { status: previousStatus },
          { status: LEAVE_STATUS.CANCELLED, reason }
        );
      }

      logger.info(`Leave cancelled: ${requestId}`);
      return leaveRequest;
    } catch (error) {
      logger.error('Cancel leave error:', error);
      throw error;
    }
  }

  /**
   * Update employee leave balance
   * @private
   */
  async updateLeaveBalance(employee, leaveType, days, field) {
    const currentYear = new Date().getFullYear();
    const balance = employee.leaveBalances.find(
      lb => lb.leaveType === leaveType && lb.year === currentYear
    );

    if (balance) {
      balance[field] = Math.max(0, balance[field] + days);
      await employee.save();
    }
  }

  /**
   * Mark attendance as on leave for approved leave dates
   * @private
   */
  async markAttendanceForLeave(leaveRequest) {
    const { employee, fromDate, toDate, _id } = leaveRequest;
    const currentDate = new Date(fromDate);

    while (currentDate <= toDate) {
      const dayOfWeek = currentDate.getDay();
      // Skip weekends (assuming Mon-Fri working days)
      if (dayOfWeek !== 0 && dayOfWeek !== 6) {
        const date = startOfDay(currentDate);
        
        await Attendance.findOneAndUpdate(
          { employee, date },
          {
            $set: {
              status: ATTENDANCE_STATUS.ON_LEAVE,
              leaveRequest: _id,
            },
          },
          { upsert: true }
        );
      }
      currentDate.setDate(currentDate.getDate() + 1);
    }
  }

  /**
   * Remove leave status from attendance
   * @private
   */
  async removeAttendanceForLeave(leaveRequest) {
    await Attendance.updateMany(
      { leaveRequest: leaveRequest._id },
      {
        $set: { status: ATTENDANCE_STATUS.ABSENT },
        $unset: { leaveRequest: 1 },
      }
    );
  }

  /**
   * Get pending leave requests for approver
   * @param {string} approverId 
   * @returns {Promise<LeaveRequest[]>}
   */
  async getPendingForApprover(approverId) {
    return this.find(
      { approver: approverId, status: LEAVE_STATUS.PENDING },
      {
        populate: {
          path: 'employee',
          select: 'firstName lastName employeeId department',
          populate: { path: 'department', select: 'name' },
        },
        sort: { createdAt: 1 },
      }
    );
  }

  /**
   * Get leave history for employee
   * @param {string} employeeId 
   * @param {object} filters 
   * @param {number} page 
   * @param {number} limit 
   * @returns {Promise<{ data, pagination }>}
   */
  async getEmployeeLeaveHistory(employeeId, filters = {}, page = 1, limit = 20) {
    const filter = { employee: employeeId, ...filters };
    return this.paginate(filter, page, limit, {
      sort: { createdAt: -1 },
      populate: { path: 'approver', select: 'firstName lastName' },
    });
  }

  /**
   * Get leave balance for employee
   * @param {string} employeeId 
   * @param {number} year 
   * @returns {Promise<object>}
   */
  async getLeaveBalance(employeeId, year = new Date().getFullYear()) {
    const employee = await Employee.findById(employeeId);
    if (!employee) throw new Error('Employee not found');

    const balances = employee.leaveBalances.filter(lb => lb.year === year);
    
    return balances.map(balance => {
      const config = LEAVE_TYPE_CONFIG[balance.leaveType] || {};
      return {
        leaveType: balance.leaveType,
        name: config.name || balance.leaveType,
        shortCode: config.shortCode,
        totalQuota: balance.totalQuota,
        carryForward: balance.carryForward,
        used: balance.used,
        pending: balance.pending,
        remaining: balance.totalQuota + balance.carryForward - balance.used - balance.pending,
      };
    });
  }

  /**
   * Get team leave calendar for a month
   * @param {string} managerId 
   * @param {number} month 
   * @param {number} year 
   * @returns {Promise<object>}
   */
  async getTeamLeaveCalendar(managerId, month, year) {
    const teamMembers = await Employee.findTeamMembers(managerId);
    const teamIds = teamMembers.map(m => m._id);

    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0, 23, 59, 59);

    const leaves = await this.find(
      {
        employee: { $in: teamIds },
        status: { $in: [LEAVE_STATUS.PENDING, LEAVE_STATUS.APPROVED] },
        fromDate: { $lte: endDate },
        toDate: { $gte: startDate },
      },
      {
        populate: { path: 'employee', select: 'firstName lastName employeeId' },
        sort: { fromDate: 1 },
      }
    );

    return {
      month,
      year,
      teamMembers: teamMembers.map(m => ({
        _id: m._id,
        name: `${m.firstName} ${m.lastName}`,
        employeeId: m.employeeId,
      })),
      leaves,
    };
  }

  /**
   * Get all pending leaves (for HR dashboard)
   * @param {number} page 
   * @param {number} limit 
   * @returns {Promise<{ data, pagination }>}
   */
  async getAllPendingLeaves(page = 1, limit = 20) {
    return this.paginate(
      { status: LEAVE_STATUS.PENDING },
      page,
      limit,
      {
        populate: [
          {
            path: 'employee',
            select: 'firstName lastName employeeId department',
            populate: { path: 'department', select: 'name' },
          },
          { path: 'approver', select: 'firstName lastName' },
        ],
        sort: { createdAt: 1 },
      }
    );
  }
}

module.exports = new LeaveService();
