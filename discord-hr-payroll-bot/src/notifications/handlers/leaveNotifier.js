/**
 * Leave Notifier Handler
 * Sends notifications about leave approvals, rejections, and upcoming leaves
 */

const { EmbedBuilder } = require('discord.js');
const { BaseNotificationHandler } = require('./base');
const { Employee, LeaveRequest } = require('../../shared/models');
const { LEAVE_STATUS, LEAVE_TYPE_CONFIG } = require('../../shared/constants/leave');
const { startOfDay, endOfDay, addDays, formatDate } = require('../../shared/utils/dateUtils');

class LeaveNotifier extends BaseNotificationHandler {
  constructor(client) {
    super(client);
  }

  async execute() {
    await this.notifyUpcomingLeaves();
    await this.notifyLeavesEndingTomorrow();
    await this.notifyPendingApprovals();
  }

  async notifyUpcomingLeaves() {
    const tomorrow = addDays(startOfDay(), 1);
    const tomorrowEnd = endOfDay(tomorrow);

    // Find leaves starting tomorrow
    const leavesStartingTomorrow = await LeaveRequest.find({
      fromDate: { $gte: tomorrow, $lte: tomorrowEnd },
      status: LEAVE_STATUS.APPROVED,
    }).populate('employee', 'firstName lastName discordId department reportingManager');

    if (leavesStartingTomorrow.length === 0) return;

    // Get HR channel
    const hrChannel = await this.getChannel('discord_hr_channel');

    // Group by department
    const byDept = {};
    for (const leave of leavesStartingTomorrow) {
      const deptId = leave.employee?.department?.toString() || 'unassigned';
      if (!byDept[deptId]) byDept[deptId] = [];
      byDept[deptId].push(leave);
    }

    if (hrChannel) {
      const embed = new EmbedBuilder()
        .setTitle('📅 Leaves Starting Tomorrow')
        .setColor('#0099ff')
        .setDescription(
          leavesStartingTomorrow.map(l => {
            const config = LEAVE_TYPE_CONFIG[l.leaveType] || {};
            return `• **${l.employee.fullName}** - ${config.shortCode || l.leaveType} (${l.numberOfDays} days)`;
          }).join('\n')
        )
        .setFooter({ text: `${leavesStartingTomorrow.length} employee(s) on leave` })
        .setTimestamp();

      await this.sendToChannel(hrChannel, { embeds: [embed] });
      this.log(`Notified about ${leavesStartingTomorrow.length} leaves starting tomorrow`);
    }

    // Notify managers about their team members
    for (const leave of leavesStartingTomorrow) {
      if (leave.employee?.reportingManager) {
        const manager = await Employee.findById(leave.employee.reportingManager);
        if (manager?.discordId) {
          const config = LEAVE_TYPE_CONFIG[leave.leaveType] || {};
          const embed = new EmbedBuilder()
            .setTitle('📅 Team Member on Leave Tomorrow')
            .setDescription(
              `**${leave.employee.fullName}** will be on ${config.name || leave.leaveType} tomorrow.\n\n` +
              `**Period:** ${formatDate(leave.fromDate)} to ${formatDate(leave.toDate)}\n` +
              `**Days:** ${leave.numberOfDays}`
            )
            .setColor('#0099ff')
            .setTimestamp();

          await this.sendDM(manager.discordId, { embeds: [embed] });
        }
      }
    }
  }

  async notifyLeavesEndingTomorrow() {
    const tomorrow = addDays(startOfDay(), 1);
    const tomorrowEnd = endOfDay(tomorrow);

    // Find leaves ending tomorrow
    const leavesEndingTomorrow = await LeaveRequest.find({
      toDate: { $gte: tomorrow, $lte: tomorrowEnd },
      status: LEAVE_STATUS.APPROVED,
    }).populate('employee', 'firstName lastName discordId');

    if (leavesEndingTomorrow.length === 0) return;

    // Notify employees that their leave ends tomorrow
    for (const leave of leavesEndingTomorrow) {
      if (leave.employee?.discordId) {
        const config = LEAVE_TYPE_CONFIG[leave.leaveType] || {};
        const embed = new EmbedBuilder()
          .setTitle('📅 Your Leave Ends Tomorrow')
          .setDescription(
            `Your ${config.name || leave.leaveType} ends tomorrow.\n\n` +
            `Please remember to sign in the day after! 🙌`
          )
          .setColor('#00ff00')
          .setTimestamp();

        await this.sendDM(leave.employee.discordId, { embeds: [embed] });
      }
    }

    this.log(`Notified ${leavesEndingTomorrow.length} employees about leaves ending tomorrow`);
  }

  async notifyPendingApprovals() {
    // Get leaves pending for more than 24 hours
    const yesterday = addDays(new Date(), -1);

    const pendingLeaves = await LeaveRequest.find({
      status: LEAVE_STATUS.PENDING,
      createdAt: { $lte: yesterday },
    }).populate('employee', 'firstName lastName reportingManager');

    if (pendingLeaves.length === 0) return;

    // Notify HR about pending approvals
    const hrChannel = await this.getChannel('discord_hr_channel');
    if (hrChannel) {
      const embed = new EmbedBuilder()
        .setTitle('⚠️ Pending Leave Approvals')
        .setDescription(
          `**${pendingLeaves.length}** leave requests have been pending for more than 24 hours:\n\n` +
          pendingLeaves.slice(0, 10).map(l => {
            const config = LEAVE_TYPE_CONFIG[l.leaveType] || {};
            return `• **${l.employee.fullName}** - ${l.requestId} (${config.shortCode || l.leaveType})`;
          }).join('\n') +
          (pendingLeaves.length > 10 ? `\n... and ${pendingLeaves.length - 10} more` : '')
        )
        .setColor('#ff9900')
        .setTimestamp();

      await this.sendToChannel(hrChannel, { embeds: [embed] });
    }

    // Notify managers about their pending approvals
    const managerPending = {};
    for (const leave of pendingLeaves) {
      if (leave.employee?.reportingManager) {
        const managerId = leave.employee.reportingManager.toString();
        if (!managerPending[managerId]) managerPending[managerId] = [];
        managerPending[managerId].push(leave);
      }
    }

    for (const [managerId, leaves] of Object.entries(managerPending)) {
      const manager = await Employee.findById(managerId);
      if (manager?.discordId) {
        const embed = new EmbedBuilder()
          .setTitle('⚠️ Pending Leave Approvals')
          .setDescription(
            `You have **${leaves.length}** pending leave request(s) to review:\n\n` +
            leaves.map(l => {
              const config = LEAVE_TYPE_CONFIG[l.leaveType] || {};
              return `• **${l.employee.fullName}** - ${config.shortCode || l.leaveType} (${formatDate(l.fromDate)})`;
            }).join('\n')
          )
          .setColor('#ff9900')
          .setTimestamp();

        await this.sendDM(manager.discordId, { embeds: [embed] });
      }
    }

    this.log(`Notified about ${pendingLeaves.length} pending approvals`);
  }
}

module.exports = { LeaveNotifier };
