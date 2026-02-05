/**
 * Attendance Service
 * Business logic for attendance and time tracking
 */

const BaseService = require('./BaseService');
const { Attendance, Employee, Holiday, SystemSettings } = require('../models');
const { ATTENDANCE_STATUS, SIGN_TYPE, DEFAULT_WORK_CONFIG } = require('../constants/attendance');
const { startOfDay, endOfDay, parseTimeToDate, getMinutesDiff, isWeekend, getWorkingDaysInMonth } = require('../utils/dateUtils');
const logger = require('../utils/logger');

class AttendanceService extends BaseService {
  constructor() {
    super(Attendance, 'Attendance');
    this.workConfig = null;
  }

  /**
   * Load work configuration from settings
   * @returns {Promise<object>}
   */
  /**
   * Clear the work config cache (call when settings change)
   */
  clearConfigCache() {
    this.workConfig = null;
  }

  async getWorkConfig() {
    if (this.workConfig) return this.workConfig;

    try {
      const [startTime, endTime, graceLate, graceEarly, minFull, minHalf, workingDays, lateCountingEnabled] = await Promise.all([
        SystemSettings.getValue('work_start_time', DEFAULT_WORK_CONFIG.workStartTime),
        SystemSettings.getValue('work_end_time', DEFAULT_WORK_CONFIG.workEndTime),
        SystemSettings.getValue('late_grace_minutes', DEFAULT_WORK_CONFIG.graceMinutesLateArrival),
        SystemSettings.getValue('early_leave_grace_minutes', DEFAULT_WORK_CONFIG.graceMinutesEarlyDeparture),
        SystemSettings.getValue('min_hours_full_day', DEFAULT_WORK_CONFIG.minHoursForFullDay),
        SystemSettings.getValue('min_hours_half_day', DEFAULT_WORK_CONFIG.minHoursForHalfDay),
        SystemSettings.getValue('working_days', DEFAULT_WORK_CONFIG.workingDays),
        SystemSettings.getValue('late_counting_enabled', true),
      ]);

      this.workConfig = {
        workStartTime: startTime,
        workEndTime: endTime,
        graceMinutesLateArrival: graceLate,
        graceMinutesEarlyDeparture: graceEarly,
        minHoursForFullDay: minFull,
        minHoursForHalfDay: minHalf,
        workingDays: workingDays,
        lateCountingEnabled: lateCountingEnabled !== false && lateCountingEnabled !== 'false',
      };

      return this.workConfig;
    } catch (error) {
      logger.error('Error loading work config:', error);
      return DEFAULT_WORK_CONFIG;
    }
  }

  /**
   * Sign in employee
   * @param {string} employeeId 
   * @param {object} options - { note, location, ipAddress, deviceInfo }
   * @param {object} auditInfo 
   * @returns {Promise<{ attendance, isLate, lateMinutes }>}
   */
  async signIn(employeeId, options = {}, auditInfo = null) {
    try {
      const today = startOfDay();
      const now = new Date();
      const config = await this.getWorkConfig();

      // Check if already signed in
      let attendance = await Attendance.findOne({
        employee: employeeId,
        date: today,
      });

      if (attendance && attendance.signLogs.some(log => log.type === SIGN_TYPE.SIGN_IN)) {
        const lastSignOut = attendance.signLogs
          .filter(log => log.type === SIGN_TYPE.SIGN_OUT)
          .pop();
        const lastSignIn = attendance.signLogs
          .filter(log => log.type === SIGN_TYPE.SIGN_IN)
          .pop();

        // Allow re-signin only if signed out
        if (!lastSignOut || lastSignIn.timestamp > lastSignOut.timestamp) {
          throw new Error('Already signed in today');
        }
      }

      // Create attendance if doesn't exist
      if (!attendance) {
        attendance = new Attendance({
          employee: employeeId,
          date: today,
          status: ATTENDANCE_STATUS.PRESENT,
        });
      }

      // Add sign in log
      attendance.addSignLog(SIGN_TYPE.SIGN_IN, {
        timestamp: now,
        ...options,
      });

      // Check for late arrival (only if late counting is enabled)
      const workStart = parseTimeToDate(config.workStartTime);
      workStart.setMinutes(workStart.getMinutes() + config.graceMinutesLateArrival);

      let isLate = false;
      let lateMinutes = 0;

      if (config.lateCountingEnabled && now > workStart && !attendance.firstSignIn) {
        isLate = true;
        lateMinutes = getMinutesDiff(workStart, now);
        attendance.isLateArrival = true;
        attendance.lateArrivalMinutes = lateMinutes;
      }

      await attendance.save();

      if (auditInfo) {
        await this.logAudit('sign_in', attendance._id, auditInfo, null, {
          signInTime: now,
          isLate,
          lateMinutes,
        });
      }

      logger.info(`Sign in: Employee ${employeeId} at ${now.toISOString()}${isLate ? ' (LATE)' : ''}`);

      return { attendance, isLate, lateMinutes };
    } catch (error) {
      logger.error('Sign in error:', error);
      throw error;
    }
  }

  /**
   * Sign out employee
   * @param {string} employeeId 
   * @param {object} options 
   * @param {object} auditInfo 
   * @returns {Promise<{ attendance, isEarly, earlyMinutes, workHours }>}
   */
  async signOut(employeeId, options = {}, auditInfo = null) {
    try {
      const today = startOfDay();
      const now = new Date();
      const config = await this.getWorkConfig();

      // Get today's attendance
      const attendance = await Attendance.findOne({
        employee: employeeId,
        date: today,
      });

      if (!attendance || !attendance.signLogs.some(log => log.type === SIGN_TYPE.SIGN_IN)) {
        throw new Error('Not signed in today');
      }

      // Check if already signed out (without signing back in)
      const signOuts = attendance.signLogs.filter(log => log.type === SIGN_TYPE.SIGN_OUT);
      const signIns = attendance.signLogs.filter(log => log.type === SIGN_TYPE.SIGN_IN);

      if (signOuts.length >= signIns.length) {
        throw new Error('Already signed out');
      }

      // Add sign out log
      attendance.addSignLog(SIGN_TYPE.SIGN_OUT, {
        timestamp: now,
        ...options,
      });

      // Check for early departure
      const workEnd = parseTimeToDate(config.workEndTime);
      workEnd.setMinutes(workEnd.getMinutes() - config.graceMinutesEarlyDeparture);

      let isEarly = false;
      let earlyMinutes = 0;

      if (now < workEnd) {
        isEarly = true;
        earlyMinutes = getMinutesDiff(now, workEnd);
        attendance.isEarlyDeparture = true;
        attendance.earlyDepartureMinutes = earlyMinutes;
      }

      // Update status based on work hours
      const workHours = attendance.effectiveWorkMinutes / 60;
      if (workHours >= config.minHoursForFullDay) {
        attendance.status = ATTENDANCE_STATUS.PRESENT;
      } else if (workHours >= config.minHoursForHalfDay) {
        attendance.status = ATTENDANCE_STATUS.HALF_DAY;
      }

      // Calculate overtime
      if (workHours > config.minHoursForFullDay + 1) {
        attendance.overtimeMinutes = (workHours - config.minHoursForFullDay) * 60;
      }

      await attendance.save();

      if (auditInfo) {
        await this.logAudit('sign_out', attendance._id, auditInfo, null, {
          signOutTime: now,
          isEarly,
          earlyMinutes,
          workHours,
        });
      }

      logger.info(`Sign out: Employee ${employeeId} at ${now.toISOString()}, worked ${workHours.toFixed(2)}h`);

      return { attendance, isEarly, earlyMinutes, workHours };
    } catch (error) {
      logger.error('Sign out error:', error);
      throw error;
    }
  }

  /**
   * Get today's attendance for employee
   * @param {string} employeeId 
   * @returns {Promise<Attendance>}
   */
  async getTodayAttendance(employeeId) {
    return Attendance.getTodayAttendance(employeeId);
  }

  /**
   * Get attendance for date range
   * @param {string} employeeId 
   * @param {Date} startDate 
   * @param {Date} endDate 
   * @returns {Promise<Attendance[]>}
   */
  async getAttendanceRange(employeeId, startDate, endDate) {
    return Attendance.getAttendanceRange(employeeId, startDate, endDate);
  }

  /**
   * Get monthly attendance report for employee
   * @param {string} employeeId 
   * @param {number} month 
   * @param {number} year 
   * @returns {Promise<object>}
   */
  async getMonthlyReport(employeeId, month, year) {
    const config = await this.getWorkConfig();
    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0, 23, 59, 59, 999);

    const [attendances, holidays] = await Promise.all([
      this.getAttendanceRange(employeeId, startDate, endDate),
      Holiday.getForMonth(month, year),
    ]);

    const totalWorkingDays = getWorkingDaysInMonth(month, year, config.workingDays);
    const holidayCount = holidays.filter(h => config.workingDays.includes(h.date.getDay())).length;

    const stats = {
      totalDays: new Date(year, month, 0).getDate(),
      totalWorkingDays,
      holidays: holidayCount,
      effectiveWorkingDays: totalWorkingDays - holidayCount,
      present: 0,
      absent: 0,
      halfDay: 0,
      onLeave: 0,
      wfh: 0,
      weekend: 0,
      lateArrivals: 0,
      earlyDepartures: 0,
      totalWorkMinutes: 0,
      totalOvertimeMinutes: 0,
    };

    attendances.forEach(att => {
      switch (att.status) {
        case ATTENDANCE_STATUS.PRESENT: stats.present++; break;
        case ATTENDANCE_STATUS.ABSENT: stats.absent++; break;
        case ATTENDANCE_STATUS.HALF_DAY: stats.halfDay++; break;
        case ATTENDANCE_STATUS.ON_LEAVE: stats.onLeave++; break;
        case ATTENDANCE_STATUS.WORK_FROM_HOME: stats.wfh++; break;
        case ATTENDANCE_STATUS.WEEKEND: stats.weekend++; break;
      }
      if (att.isLateArrival) stats.lateArrivals++;
      if (att.isEarlyDeparture) stats.earlyDepartures++;
      stats.totalWorkMinutes += att.effectiveWorkMinutes || 0;
      stats.totalOvertimeMinutes += att.overtimeMinutes || 0;
    });

    // Calculate absent days (working days with no attendance)
    const attendedDates = attendances.map(a => a.date.toDateString());
    const holidayDates = holidays.map(h => h.date.toDateString());

    for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
      const dateStr = d.toDateString();
      if (
        config.workingDays.includes(d.getDay()) &&
        !attendedDates.includes(dateStr) &&
        !holidayDates.includes(dateStr) &&
        d <= new Date()
      ) {
        stats.absent++;
      }
    }

    return {
      employee: employeeId,
      month,
      year,
      stats,
      attendances,
      holidays,
    };
  }

  /**
   * Get team attendance for today (for managers)
   * @param {string} managerId 
   * @param {Date} date 
   * @returns {Promise<object>}
   */
  async getTeamAttendance(managerId, date = new Date()) {
    const targetDate = startOfDay(date);

    // Get team members
    const teamMembers = await Employee.findTeamMembers(managerId);
    const teamIds = teamMembers.map(m => m._id);

    // Get attendance records
    const attendances = await this.find(
      {
        employee: { $in: teamIds },
        date: targetDate,
      },
      { populate: { path: 'employee', select: 'firstName lastName employeeId' } }
    );

    // Map attendance by employee
    const attendanceMap = {};
    attendances.forEach(att => {
      attendanceMap[att.employee._id.toString()] = att;
    });

    // Build team status
    const teamStatus = teamMembers.map(member => {
      const att = attendanceMap[member._id.toString()];
      return {
        employee: {
          _id: member._id,
          name: `${member.firstName} ${member.lastName}`,
          employeeId: member.employeeId,
        },
        attendance: att || null,
        status: att ? att.status : ATTENDANCE_STATUS.ABSENT,
        signedIn: att ? att.signLogs.some(l => l.type === SIGN_TYPE.SIGN_IN) : false,
        signedOut: att ? att.signLogs.some(l => l.type === SIGN_TYPE.SIGN_OUT) : false,
      };
    });

    // Calculate summary
    const summary = {
      total: teamMembers.length,
      present: teamStatus.filter(t => t.status === ATTENDANCE_STATUS.PRESENT).length,
      absent: teamStatus.filter(t => t.status === ATTENDANCE_STATUS.ABSENT).length,
      onLeave: teamStatus.filter(t => t.status === ATTENDANCE_STATUS.ON_LEAVE).length,
      wfh: teamStatus.filter(t => t.status === ATTENDANCE_STATUS.WORK_FROM_HOME).length,
    };

    return { date: targetDate, teamStatus, summary };
  }

  /**
   * Mark attendance manually (HR/Admin)
   * @param {string} employeeId 
   * @param {Date} date 
   * @param {string} status 
   * @param {string} reason 
   * @param {object} auditInfo 
   * @returns {Promise<Attendance>}
   */
  async markAttendance(employeeId, date, status, reason, auditInfo) {
    const targetDate = startOfDay(date);

    let attendance = await Attendance.findOne({
      employee: employeeId,
      date: targetDate,
    });

    const previousStatus = attendance?.status;

    if (!attendance) {
      attendance = new Attendance({
        employee: employeeId,
        date: targetDate,
      });
    }

    attendance.status = status;
    attendance.manualAdjustment = {
      adjusted: true,
      adjustedBy: auditInfo.performedBy,
      adjustedAt: new Date(),
      reason,
      originalStatus: previousStatus,
    };

    await attendance.save();

    if (auditInfo) {
      await this.logAudit('update', attendance._id, auditInfo, { status: previousStatus }, { status, reason });
    }

    logger.info(`Manual attendance: Employee ${employeeId} marked as ${status} for ${date}`);
    return attendance;
  }

  /**
   * Get attendance summary for dashboard
   * @param {Date} date 
   * @returns {Promise<object>}
   */
  async getDailySummary(date = new Date()) {
    const targetDate = startOfDay(date);

    const [totalEmployees, attendances] = await Promise.all([
      Employee.countDocuments({ isActive: true }),
      this.find(
        { date: targetDate },
        {
          populate: [
            { path: 'employee', select: 'firstName lastName employeeId department fullName' },
          ],
        }
      ),
    ]);

    const summary = {
      date: targetDate,
      totalEmployees,
      present: 0,
      absent: 0,
      onLeave: 0,
      wfh: 0,
      halfDay: 0,
      late: 0,
      early: 0,
      notSignedIn: 0,
      records: [], // Include the actual records
    };

    const signedInEmployees = new Set();

    attendances.forEach(att => {
      signedInEmployees.add(att.employee?._id?.toString() || att.employee?.toString());

      // Add to records array with formatted data
      summary.records.push({
        _id: att._id,
        employee: att.employee,
        status: att.status,
        signInTime: att.firstSignIn,
        signOutTime: att.lastSignOut,
        isLateArrival: att.isLateArrival,
        isEarlyDeparture: att.isEarlyDeparture,
        lateMinutes: att.lateArrivalMinutes,
        earlyMinutes: att.earlyDepartureMinutes,
        totalWorkMinutes: att.effectiveWorkMinutes,
        remarks: att.remarks,
        signInNote: att.signLogs?.[0]?.note,
      });

      switch (att.status) {
        case ATTENDANCE_STATUS.PRESENT: summary.present++; break;
        case ATTENDANCE_STATUS.HALF_DAY: summary.halfDay++; break;
        case ATTENDANCE_STATUS.ON_LEAVE: summary.onLeave++; break;
        case ATTENDANCE_STATUS.WORK_FROM_HOME: summary.wfh++; break;
      }

      if (att.isLateArrival) summary.late++;
      if (att.isEarlyDeparture) summary.early++;
    });

    summary.notSignedIn = totalEmployees - signedInEmployees.size;
    // Absent = those who haven't signed in at all AND are not on leave
    // Don't count early departures as absent - they have attendance records
    summary.absent = summary.notSignedIn - summary.onLeave;

    return summary;
  }
}

module.exports = new AttendanceService();
