/**
 * Admin Leave Command
 * HR/Admin commands for leave management
 */

const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits } = require('discord.js');
const { LeaveService } = require('../../../shared/services');
const { Employee, LeaveRequest } = require('../../../shared/models');
const { PERMISSIONS, hasPermission, ROLES } = require('../../../shared/constants/roles');
const { LEAVE_TYPE_CONFIG, LEAVE_STATUS } = require('../../../shared/constants/leave');
const { formatDate } = require('../../../shared/utils/dateUtils');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('hr-leave')
    .setDescription('HR leave management commands')
    .addSubcommand(sub =>
      sub.setName('pending')
        .setDescription('View all pending leave requests'))
    .addSubcommand(sub =>
      sub.setName('approve')
        .setDescription('Approve a leave request')
        .addStringOption(opt =>
          opt.setName('request_id')
            .setDescription('Leave request ID (e.g., LR-XXXXX)')
            .setRequired(true))
        .addStringOption(opt =>
          opt.setName('comments')
            .setDescription('Approval comments')
            .setRequired(false)))
    .addSubcommand(sub =>
      sub.setName('reject')
        .setDescription('Reject a leave request')
        .addStringOption(opt =>
          opt.setName('request_id')
            .setDescription('Leave request ID')
            .setRequired(true))
        .addStringOption(opt =>
          opt.setName('reason')
            .setDescription('Rejection reason')
            .setRequired(true)))
    .addSubcommand(sub =>
      sub.setName('view')
        .setDescription('View leave request details')
        .addStringOption(opt =>
          opt.setName('request_id')
            .setDescription('Leave request ID')
            .setRequired(true)))
    .addSubcommand(sub =>
      sub.setName('balance')
        .setDescription('Check employee leave balance')
        .addStringOption(opt =>
          opt.setName('employee_id')
            .setDescription('Employee ID')
            .setRequired(true)))
    .addSubcommand(sub =>
      sub.setName('calendar')
        .setDescription('View team leave calendar')
        .addIntegerOption(opt =>
          opt.setName('month')
            .setDescription('Month (1-12)')
            .setMinValue(1)
            .setMaxValue(12)
            .setRequired(false))
        .addIntegerOption(opt =>
          opt.setName('year')
            .setDescription('Year')
            .setRequired(false)))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles),

  async execute(interaction) {
    const subcommand = interaction.options.getSubcommand();

    // Get actor
    const actor = await Employee.findByDiscordId(interaction.user.id);
    if (!actor || ![ROLES.SUPER_ADMIN, ROLES.HR_ADMIN, ROLES.MANAGER].includes(actor.role)) {
      return interaction.reply({
        content: '❌ You do not have permission to use this command.',
        ephemeral: true,
      });
    }

    const auditInfo = {
      performedBy: actor._id,
      performedByName: actor.fullName,
      performedByRole: actor.role,
      source: 'discord',
    };

    switch (subcommand) {
      case 'pending':
        return this.handlePending(interaction, actor);
      case 'approve':
        return this.handleApprove(interaction, actor, auditInfo);
      case 'reject':
        return this.handleReject(interaction, actor, auditInfo);
      case 'view':
        return this.handleView(interaction, actor);
      case 'balance':
        return this.handleBalance(interaction, actor);
      case 'calendar':
        return this.handleCalendar(interaction, actor);
      default:
        return interaction.reply({ content: 'Unknown subcommand', ephemeral: true });
    }
  },

  async handlePending(interaction, actor) {
    await interaction.deferReply({ ephemeral: true });

    let pendingLeaves;

    if ([ROLES.SUPER_ADMIN, ROLES.HR_ADMIN].includes(actor.role)) {
      // HR sees all pending
      const result = await LeaveService.getAllPendingLeaves(1, 10);
      pendingLeaves = result.data;
    } else {
      // Manager sees their team's pending
      pendingLeaves = await LeaveService.getPendingForApprover(actor._id);
    }

    if (pendingLeaves.length === 0) {
      const embed = new EmbedBuilder()
        .setTitle('📋 Pending Leave Requests')
        .setColor('#00ff00')
        .setDescription('✅ No pending leave requests!')
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    const embed = new EmbedBuilder()
      .setTitle(`📋 Pending Leave Requests (${pendingLeaves.length})`)
      .setColor('#ff9900')
      .setTimestamp();

    const fields = pendingLeaves.slice(0, 10).map(leave => {
      const config = LEAVE_TYPE_CONFIG[leave.leaveType] || {};
      return {
        name: `${leave.requestId} - ${leave.employee.fullName}`,
        value: 
          `**Type:** ${config.name || leave.leaveType}\n` +
          `**Dates:** ${formatDate(leave.fromDate)} to ${formatDate(leave.toDate)}\n` +
          `**Days:** ${leave.numberOfDays}\n` +
          `**Reason:** ${leave.reason.substring(0, 100)}${leave.reason.length > 100 ? '...' : ''}`,
        inline: false,
      };
    });

    embed.addFields(fields);

    if (pendingLeaves.length > 10) {
      embed.setFooter({ text: `Showing 10 of ${pendingLeaves.length} requests` });
    }

    return interaction.editReply({ embeds: [embed] });
  },

  async handleApprove(interaction, actor, auditInfo) {
    const requestId = interaction.options.getString('request_id').toUpperCase();
    const comments = interaction.options.getString('comments') || '';

    await interaction.deferReply({ ephemeral: true });

    try {
      const leave = await LeaveService.approveLeave(requestId, actor._id, comments, auditInfo);

      // Populate employee info
      const employee = await Employee.findById(leave.employee);
      const config = LEAVE_TYPE_CONFIG[leave.leaveType] || {};

      const embed = new EmbedBuilder()
        .setTitle('✅ Leave Request Approved')
        .setColor('#00ff00')
        .addFields(
          { name: 'Request ID', value: requestId, inline: true },
          { name: 'Employee', value: employee.fullName, inline: true },
          { name: 'Leave Type', value: config.name || leave.leaveType, inline: true },
          { name: 'Dates', value: `${formatDate(leave.fromDate)} to ${formatDate(leave.toDate)}`, inline: true },
          { name: 'Days', value: leave.numberOfDays.toString(), inline: true },
          { name: 'Approved By', value: actor.fullName, inline: true }
        )
        .setTimestamp();

      if (comments) {
        embed.addFields({ name: 'Comments', value: comments, inline: false });
      }

      // Notify employee if they have Discord linked
      if (employee.discordId) {
        try {
          const user = await interaction.client.users.fetch(employee.discordId);
          const notifyEmbed = new EmbedBuilder()
            .setTitle('✅ Your Leave Request Approved!')
            .setColor('#00ff00')
            .addFields(
              { name: 'Leave Type', value: config.name || leave.leaveType, inline: true },
              { name: 'Dates', value: `${formatDate(leave.fromDate)} to ${formatDate(leave.toDate)}`, inline: true },
              { name: 'Days', value: leave.numberOfDays.toString(), inline: true }
            )
            .setTimestamp();

          await user.send({ embeds: [notifyEmbed] });
        } catch (err) {
          // Could not DM user
        }
      }

      return interaction.editReply({ embeds: [embed] });
    } catch (error) {
      return interaction.editReply({ content: `❌ Error: ${error.message}` });
    }
  },

  async handleReject(interaction, actor, auditInfo) {
    const requestId = interaction.options.getString('request_id').toUpperCase();
    const reason = interaction.options.getString('reason');

    await interaction.deferReply({ ephemeral: true });

    try {
      const leave = await LeaveService.rejectLeave(requestId, actor._id, reason, auditInfo);

      const employee = await Employee.findById(leave.employee);
      const config = LEAVE_TYPE_CONFIG[leave.leaveType] || {};

      const embed = new EmbedBuilder()
        .setTitle('❌ Leave Request Rejected')
        .setColor('#ff0000')
        .addFields(
          { name: 'Request ID', value: requestId, inline: true },
          { name: 'Employee', value: employee.fullName, inline: true },
          { name: 'Leave Type', value: config.name || leave.leaveType, inline: true },
          { name: 'Dates', value: `${formatDate(leave.fromDate)} to ${formatDate(leave.toDate)}`, inline: true },
          { name: 'Rejected By', value: actor.fullName, inline: true },
          { name: 'Reason', value: reason, inline: false }
        )
        .setTimestamp();

      // Notify employee
      if (employee.discordId) {
        try {
          const user = await interaction.client.users.fetch(employee.discordId);
          const notifyEmbed = new EmbedBuilder()
            .setTitle('❌ Your Leave Request Rejected')
            .setColor('#ff0000')
            .addFields(
              { name: 'Leave Type', value: config.name || leave.leaveType, inline: true },
              { name: 'Dates', value: `${formatDate(leave.fromDate)} to ${formatDate(leave.toDate)}`, inline: true },
              { name: 'Reason', value: reason, inline: false }
            )
            .setTimestamp();

          await user.send({ embeds: [notifyEmbed] });
        } catch (err) {
          // Could not DM user
        }
      }

      return interaction.editReply({ embeds: [embed] });
    } catch (error) {
      return interaction.editReply({ content: `❌ Error: ${error.message}` });
    }
  },

  async handleView(interaction, actor) {
    const requestId = interaction.options.getString('request_id').toUpperCase();

    await interaction.deferReply({ ephemeral: true });

    const leave = await LeaveRequest.findOne({ requestId })
      .populate('employee', 'firstName lastName employeeId department')
      .populate('approver', 'firstName lastName');

    if (!leave) {
      return interaction.editReply({ content: '❌ Leave request not found.' });
    }

    const config = LEAVE_TYPE_CONFIG[leave.leaveType] || {};

    const statusEmoji = {
      [LEAVE_STATUS.PENDING]: '⏳',
      [LEAVE_STATUS.APPROVED]: '✅',
      [LEAVE_STATUS.REJECTED]: '❌',
      [LEAVE_STATUS.CANCELLED]: '🚫',
    };

    const embed = new EmbedBuilder()
      .setTitle(`📄 Leave Request - ${requestId}`)
      .setColor(leave.status === LEAVE_STATUS.APPROVED ? '#00ff00' : 
                leave.status === LEAVE_STATUS.REJECTED ? '#ff0000' : '#ff9900')
      .addFields(
        { name: 'Employee', value: `${leave.employee.fullName} (${leave.employee.employeeId})`, inline: true },
        { name: 'Leave Type', value: config.name || leave.leaveType, inline: true },
        { name: 'Status', value: `${statusEmoji[leave.status] || ''} ${leave.status.toUpperCase()}`, inline: true },
        { name: 'From', value: formatDate(leave.fromDate), inline: true },
        { name: 'To', value: formatDate(leave.toDate), inline: true },
        { name: 'Days', value: leave.numberOfDays.toString(), inline: true },
        { name: 'Reason', value: leave.reason, inline: false },
        { name: 'Applied On', value: formatDate(leave.createdAt), inline: true }
      );

    if (leave.approver) {
      embed.addFields({ name: 'Approver', value: leave.approver.fullName, inline: true });
    }

    if (leave.rejectionReason) {
      embed.addFields({ name: 'Rejection Reason', value: leave.rejectionReason, inline: false });
    }

    // Add action buttons if pending
    if (leave.status === LEAVE_STATUS.PENDING) {
      const row = new ActionRowBuilder()
        .addComponents(
          new ButtonBuilder()
            .setCustomId(`leave_approve_${requestId}`)
            .setLabel('Approve')
            .setStyle(ButtonStyle.Success),
          new ButtonBuilder()
            .setCustomId(`leave_reject_${requestId}`)
            .setLabel('Reject')
            .setStyle(ButtonStyle.Danger)
        );

      return interaction.editReply({ embeds: [embed], components: [row] });
    }

    return interaction.editReply({ embeds: [embed] });
  },

  async handleBalance(interaction, actor) {
    const employeeId = interaction.options.getString('employee_id');

    await interaction.deferReply({ ephemeral: true });

    const employee = await Employee.findOne({ employeeId });
    if (!employee) {
      return interaction.editReply({ content: '❌ Employee not found.' });
    }

    const balance = await LeaveService.getLeaveBalance(employee._id);

    const embed = new EmbedBuilder()
      .setTitle(`🌴 Leave Balance - ${employee.fullName}`)
      .setColor('#0099ff')
      .setDescription(`Employee ID: ${employee.employeeId}`)
      .setTimestamp();

    balance.forEach(b => {
      embed.addFields({
        name: b.name,
        value: `**Quota:** ${b.totalQuota}\n` +
               `**Used:** ${b.used}\n` +
               `**Pending:** ${b.pending}\n` +
               `**Remaining:** ${b.remaining}`,
        inline: true,
      });
    });

    return interaction.editReply({ embeds: [embed] });
  },

  async handleCalendar(interaction, actor) {
    const month = interaction.options.getInteger('month') || new Date().getMonth() + 1;
    const year = interaction.options.getInteger('year') || new Date().getFullYear();

    await interaction.deferReply({ ephemeral: true });

    const calendar = await LeaveService.getTeamLeaveCalendar(actor._id, month, year);

    if (calendar.leaves.length === 0) {
      const embed = new EmbedBuilder()
        .setTitle(`📅 Leave Calendar - ${month}/${year}`)
        .setColor('#00ff00')
        .setDescription('No leaves scheduled for this month!')
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    const embed = new EmbedBuilder()
      .setTitle(`📅 Leave Calendar - ${month}/${year}`)
      .setColor('#0099ff')
      .setTimestamp();

    const leavesByEmployee = {};
    calendar.leaves.forEach(leave => {
      const empId = leave.employee._id.toString();
      if (!leavesByEmployee[empId]) {
        leavesByEmployee[empId] = {
          name: leave.employee.fullName,
          leaves: [],
        };
      }
      leavesByEmployee[empId].leaves.push(leave);
    });

    Object.values(leavesByEmployee).slice(0, 10).forEach(emp => {
      embed.addFields({
        name: emp.name,
        value: emp.leaves.map(l => {
          const config = LEAVE_TYPE_CONFIG[l.leaveType] || {};
          const statusIcon = l.status === LEAVE_STATUS.APPROVED ? '✅' : '⏳';
          return `${statusIcon} ${formatDate(l.fromDate)} - ${formatDate(l.toDate)} (${config.shortCode || l.leaveType})`;
        }).join('\n'),
        inline: false,
      });
    });

    return interaction.editReply({ embeds: [embed] });
  },
};
