/**
 * Daily Summary Handler
 * Sends daily HR summary at end of day
 */

const { EmbedBuilder } = require('discord.js');
const { BaseNotificationHandler } = require('./base');
const { Employee, Attendance, LeaveRequest, WorkUpdate, Holiday } = require('../../shared/models');
const { AttendanceService } = require('../../shared/services');
const { LEAVE_STATUS } = require('../../shared/constants/leave');
const { startOfDay, endOfDay, formatDate } = require('../../shared/utils/dateUtils');

class DailySummary extends BaseNotificationHandler {
  constructor(client) {
    super(client);
  }

  async execute() {
    if (!this.isWorkingDay()) {
      this.log('Skipping - not a working day');
      return;
    }

    // Check if today is a holiday
    const today = startOfDay();
    const todayEnd = endOfDay();
    const holiday = await Holiday.findOne({
      date: { $gte: today, $lte: todayEnd },
      isActive: true,
    });

    if (holiday) {
      this.log(`Skipping - Holiday: ${holiday.name}`);
      return;
    }

    const hrChannel = await this.getChannel('discord_hr_channel');
    if (!hrChannel) {
      this.log('HR channel not configured');
      return;
    }

    // Gather statistics
    const stats = await this.gatherDailyStats();

    // Create summary embed
    const embed = new EmbedBuilder()
      .setTitle(`📊 Daily HR Summary - ${formatDate(new Date())}`)
      .setColor('#0099ff')
      .addFields(
        { name: '─── Attendance ───', value: '\u200B', inline: false },
        { name: '👥 Total Employees', value: stats.totalEmployees.toString(), inline: true },
        { name: '✅ Present', value: stats.attendance.present.toString(), inline: true },
        { name: '🏠 WFH', value: stats.attendance.wfh.toString(), inline: true },
        { name: '❌ Absent', value: stats.attendance.absent.toString(), inline: true },
        { name: '🌴 On Leave', value: stats.attendance.onLeave.toString(), inline: true },
        { name: '⚠️ Not Signed In', value: stats.attendance.notSignedIn.toString(), inline: true },
        { name: '⏰ Late Arrivals', value: stats.attendance.late.toString(), inline: true },
        { name: '🚪 Early Departures', value: stats.attendance.early.toString(), inline: true },
        { name: '⏱️ Avg. Work Hours', value: `${stats.attendance.avgHours.toFixed(1)}h`, inline: true },
        { name: '─── Leaves ───', value: '\u200B', inline: false },
        { name: '📥 New Requests', value: stats.leaves.newRequests.toString(), inline: true },
        { name: '✅ Approved', value: stats.leaves.approved.toString(), inline: true },
        { name: '⏳ Pending', value: stats.leaves.pending.toString(), inline: true },
        { name: '─── Work Updates ───', value: '\u200B', inline: false },
        { name: '📝 Submitted', value: stats.workUpdates.submitted.toString(), inline: true },
        { name: '⚠️ Not Submitted', value: stats.workUpdates.notSubmitted.toString(), inline: true },
        { name: '✅ Acknowledged', value: stats.workUpdates.acknowledged.toString(), inline: true }
      )
      .setFooter({ text: 'End of Day Summary' })
      .setTimestamp();

    // Add alerts section if there are issues
    const alerts = [];
    if (stats.attendance.notSignedIn > 5) {
      alerts.push(`⚠️ ${stats.attendance.notSignedIn} employees did not sign in today`);
    }
    if (stats.attendance.late > 5) {
      alerts.push(`⏰ ${stats.attendance.late} employees were late today`);
    }
    if (stats.leaves.pending > 10) {
      alerts.push(`📋 ${stats.leaves.pending} leave requests pending approval`);
    }
    if (stats.workUpdates.notSubmitted > stats.workUpdates.submitted) {
      alerts.push(`📝 More employees haven't submitted work updates than those who have`);
    }

    if (alerts.length > 0) {
      embed.addFields({
        name: '⚠️ Alerts',
        value: alerts.join('\n'),
        inline: false,
      });
    }

    await this.sendToChannel(hrChannel, { embeds: [embed] });
    this.log('Sent daily summary');
  }

  async gatherDailyStats() {
    const today = startOfDay();
    const todayEnd = endOfDay();

    // Total active employees
    const totalEmployees = await Employee.countDocuments({ isActive: true });

    // Attendance stats
    const attendanceRecords = await Attendance.find({
      date: { $gte: today, $lte: todayEnd },
    });

    const signedInIds = attendanceRecords.map(a => a.employee.toString());
    const notSignedInCount = totalEmployees - signedInIds.length;

    const attendance = {
      present: attendanceRecords.filter(a => a.status === 'present').length,
      wfh: attendanceRecords.filter(a => a.status === 'work_from_home').length,
      absent: attendanceRecords.filter(a => a.status === 'absent').length,
      onLeave: attendanceRecords.filter(a => a.status === 'on_leave').length,
      halfDay: attendanceRecords.filter(a => a.status === 'half_day').length,
      late: attendanceRecords.filter(a => a.isLateArrival).length,
      early: attendanceRecords.filter(a => a.isEarlyDeparture).length,
      notSignedIn: notSignedInCount,
      avgHours: 0,
    };

    // Calculate average work hours
    const withHours = attendanceRecords.filter(a => a.totalWorkMinutes > 0);
    if (withHours.length > 0) {
      const totalMinutes = withHours.reduce((sum, a) => sum + a.totalWorkMinutes, 0);
      attendance.avgHours = (totalMinutes / withHours.length) / 60;
    }

    // Leave stats
    const newLeaveRequests = await LeaveRequest.countDocuments({
      createdAt: { $gte: today, $lte: todayEnd },
    });
    const approvedToday = await LeaveRequest.countDocuments({
      approvedAt: { $gte: today, $lte: todayEnd },
      status: LEAVE_STATUS.APPROVED,
    });
    const pendingLeaves = await LeaveRequest.countDocuments({
      status: LEAVE_STATUS.PENDING,
    });

    const leaves = {
      newRequests: newLeaveRequests,
      approved: approvedToday,
      pending: pendingLeaves,
    };

    // Work update stats
    const workUpdatesSubmitted = await WorkUpdate.countDocuments({
      date: { $gte: today, $lte: todayEnd },
    });
    const workUpdatesAcknowledged = await WorkUpdate.countDocuments({
      date: { $gte: today, $lte: todayEnd },
      'acknowledgements.0': { $exists: true },
    });

    const workUpdates = {
      submitted: workUpdatesSubmitted,
      notSubmitted: totalEmployees - workUpdatesSubmitted,
      acknowledged: workUpdatesAcknowledged,
    };

    return {
      totalEmployees,
      attendance,
      leaves,
      workUpdates,
    };
  }
}

module.exports = { DailySummary };
