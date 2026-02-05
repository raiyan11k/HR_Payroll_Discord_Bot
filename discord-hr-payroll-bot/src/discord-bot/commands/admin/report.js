/**
 * Admin Reports Command
 * HR/Admin commands for generating reports
 */

const { SlashCommandBuilder, EmbedBuilder, AttachmentBuilder, PermissionFlagsBits } = require('discord.js');
const { Employee, Attendance, LeaveRequest, Payroll } = require('../../../shared/models');
const { PERMISSIONS, hasPermission, ROLES } = require('../../../shared/constants/roles');
const { AttendanceService, LeaveService, PayrollService } = require('../../../shared/services');
const { formatDate, startOfMonth, endOfMonth } = require('../../../shared/utils/dateUtils');
const PDFDocument = require('pdfkit');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('report')
    .setDescription('Generate HR reports')
    .addSubcommand(sub =>
      sub.setName('attendance')
        .setDescription('Generate attendance report')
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
    .addSubcommand(sub =>
      sub.setName('leave')
        .setDescription('Generate leave report')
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
    .addSubcommand(sub =>
      sub.setName('payroll')
        .setDescription('Generate payroll summary report')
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
    .addSubcommand(sub =>
      sub.setName('employee-summary')
        .setDescription('Generate employee summary report'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles),

  async execute(interaction) {
    const subcommand = interaction.options.getSubcommand();

    // Get actor
    const actor = await Employee.findByDiscordId(interaction.user.id);
    if (!actor || !hasPermission(actor.role, PERMISSIONS.VIEW_ALL_EMPLOYEES)) {
      return interaction.reply({
        content: '❌ You do not have permission to generate reports.',
        ephemeral: true,
      });
    }

    switch (subcommand) {
      case 'attendance':
        return this.handleAttendanceReport(interaction, actor);
      case 'leave':
        return this.handleLeaveReport(interaction, actor);
      case 'payroll':
        return this.handlePayrollReport(interaction, actor);
      case 'employee-summary':
        return this.handleEmployeeSummary(interaction, actor);
      default:
        return interaction.reply({ content: 'Unknown subcommand', ephemeral: true });
    }
  },

  async handleAttendanceReport(interaction, actor) {
    const month = interaction.options.getInteger('month') || new Date().getMonth() + 1;
    const year = interaction.options.getInteger('year') || new Date().getFullYear();

    await interaction.deferReply({ ephemeral: true });

    const startDate = startOfMonth(year, month);
    const endDate = endOfMonth(year, month);

    // Get attendance stats
    const attendanceRecords = await Attendance.find({
      date: { $gte: startDate, $lte: endDate },
    }).populate('employee', 'firstName lastName employeeId department');

    // Aggregate stats
    const stats = {
      totalRecords: attendanceRecords.length,
      present: 0,
      absent: 0,
      halfDay: 0,
      onLeave: 0,
      wfh: 0,
      lateArrivals: 0,
      earlyDepartures: 0,
    };

    attendanceRecords.forEach(record => {
      if (record.status === 'present') stats.present++;
      else if (record.status === 'absent') stats.absent++;
      else if (record.status === 'half_day') stats.halfDay++;
      else if (record.status === 'on_leave') stats.onLeave++;
      else if (record.status === 'work_from_home') stats.wfh++;

      if (record.isLateArrival) stats.lateArrivals++;
      if (record.isEarlyDeparture) stats.earlyDepartures++;
    });

    // Calculate averages
    const totalEmployees = await Employee.countDocuments({ isActive: true });
    const workingDays = this.getWorkingDays(year, month);

    const embed = new EmbedBuilder()
      .setTitle(`📊 Attendance Report - ${month}/${year}`)
      .setColor('#0099ff')
      .addFields(
        { name: '📅 Period', value: `${formatDate(startDate)} to ${formatDate(endDate)}`, inline: false },
        { name: '👥 Total Employees', value: totalEmployees.toString(), inline: true },
        { name: '📆 Working Days', value: workingDays.toString(), inline: true },
        { name: '📋 Total Records', value: stats.totalRecords.toString(), inline: true },
        { name: '\u200B', value: '─── Attendance Breakdown ───', inline: false },
        { name: '✅ Present', value: stats.present.toString(), inline: true },
        { name: '❌ Absent', value: stats.absent.toString(), inline: true },
        { name: '🕐 Half Day', value: stats.halfDay.toString(), inline: true },
        { name: '🌴 On Leave', value: stats.onLeave.toString(), inline: true },
        { name: '🏠 WFH', value: stats.wfh.toString(), inline: true },
        { name: '\u200B', value: '─── Punctuality ───', inline: false },
        { name: '⏰ Late Arrivals', value: stats.lateArrivals.toString(), inline: true },
        { name: '🚪 Early Departures', value: stats.earlyDepartures.toString(), inline: true }
      )
      .setFooter({ text: `Generated by ${actor.fullName}` })
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  },

  async handleLeaveReport(interaction, actor) {
    const month = interaction.options.getInteger('month') || new Date().getMonth() + 1;
    const year = interaction.options.getInteger('year') || new Date().getFullYear();

    await interaction.deferReply({ ephemeral: true });

    const startDate = startOfMonth(year, month);
    const endDate = endOfMonth(year, month);

    // Get leave requests
    const leaveRequests = await LeaveRequest.find({
      $or: [
        { fromDate: { $gte: startDate, $lte: endDate } },
        { toDate: { $gte: startDate, $lte: endDate } },
      ],
    }).populate('employee', 'firstName lastName employeeId');

    // Aggregate by type and status
    const byType = {};
    const byStatus = {
      pending: 0,
      approved: 0,
      rejected: 0,
      cancelled: 0,
    };
    let totalDays = 0;

    leaveRequests.forEach(leave => {
      const type = leave.leaveType;
      byType[type] = (byType[type] || 0) + leave.numberOfDays;
      byStatus[leave.status]++;
      if (leave.status === 'approved') totalDays += leave.numberOfDays;
    });

    const embed = new EmbedBuilder()
      .setTitle(`🌴 Leave Report - ${month}/${year}`)
      .setColor('#ff9900')
      .addFields(
        { name: '📅 Period', value: `${formatDate(startDate)} to ${formatDate(endDate)}`, inline: false },
        { name: '📋 Total Requests', value: leaveRequests.length.toString(), inline: true },
        { name: '📆 Total Days', value: totalDays.toString(), inline: true },
        { name: '\u200B', value: '─── By Status ───', inline: false },
        { name: '⏳ Pending', value: byStatus.pending.toString(), inline: true },
        { name: '✅ Approved', value: byStatus.approved.toString(), inline: true },
        { name: '❌ Rejected', value: byStatus.rejected.toString(), inline: true },
        { name: '🚫 Cancelled', value: byStatus.cancelled.toString(), inline: true },
        { name: '\u200B', value: '─── By Type (Days) ───', inline: false }
      )
      .setFooter({ text: `Generated by ${actor.fullName}` })
      .setTimestamp();

    // Add leave type breakdown
    Object.entries(byType).forEach(([type, days]) => {
      embed.addFields({
        name: type.replace('_', ' ').toUpperCase(),
        value: `${days} days`,
        inline: true,
      });
    });

    return interaction.editReply({ embeds: [embed] });
  },

  async handlePayrollReport(interaction, actor) {
    if (!hasPermission(actor.role, PERMISSIONS.VIEW_PAYROLL)) {
      return interaction.reply({
        content: '❌ You do not have permission to view payroll reports.',
        ephemeral: true,
      });
    }

    const month = interaction.options.getInteger('month') || new Date().getMonth() + 1;
    const year = interaction.options.getInteger('year') || new Date().getFullYear();

    await interaction.deferReply({ ephemeral: true });

    const payroll = await Payroll.findOne({ month, year });

    if (!payroll) {
      return interaction.editReply({
        content: `❌ No payroll found for ${month}/${year}`,
      });
    }

    const embed = new EmbedBuilder()
      .setTitle(`💰 Payroll Report - ${month}/${year}`)
      .setColor('#00ff00')
      .addFields(
        { name: 'Payroll ID', value: payroll.payrollId, inline: true },
        { name: 'Status', value: payroll.status.toUpperCase(), inline: true },
        { name: '\u200B', value: '─── Summary ───', inline: false },
        { name: '👥 Employees', value: payroll.totalEmployees.toString(), inline: true },
        { name: '💵 Total Gross', value: `₹${payroll.totalGrossAmount.toLocaleString('en-IN')}`, inline: true },
        { name: '📉 Total Deductions', value: `₹${payroll.totalDeductions.toLocaleString('en-IN')}`, inline: true },
        { name: '💰 Total Net', value: `₹${payroll.totalNetAmount.toLocaleString('en-IN')}`, inline: true }
      );

    if (payroll.deductionSummary) {
      embed.addFields(
        { name: '\u200B', value: '─── Deduction Breakdown ───', inline: false },
        { name: '🏦 PF', value: `₹${(payroll.deductionSummary.pf || 0).toLocaleString('en-IN')}`, inline: true },
        { name: '🏥 ESI', value: `₹${(payroll.deductionSummary.esi || 0).toLocaleString('en-IN')}`, inline: true },
        { name: '📝 Professional Tax', value: `₹${(payroll.deductionSummary.pt || 0).toLocaleString('en-IN')}`, inline: true },
        { name: '📑 TDS', value: `₹${(payroll.deductionSummary.tds || 0).toLocaleString('en-IN')}`, inline: true }
      );
    }

    embed
      .setFooter({ text: `Generated by ${actor.fullName}` })
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  },

  async handleEmployeeSummary(interaction, actor) {
    await interaction.deferReply({ ephemeral: true });

    // Get employee stats
    const totalEmployees = await Employee.countDocuments();
    const activeEmployees = await Employee.countDocuments({ isActive: true });
    const inactiveEmployees = await Employee.countDocuments({ isActive: false });
    const linkedDiscord = await Employee.countDocuments({ discordId: { $exists: true, $ne: null } });

    // Get by department
    const byDepartment = await Employee.aggregate([
      { $match: { isActive: true } },
      { $group: { _id: '$department', count: { $sum: 1 } } },
      { $lookup: { from: 'departments', localField: '_id', foreignField: '_id', as: 'dept' } },
      { $unwind: { path: '$dept', preserveNullAndEmptyArrays: true } },
      { $project: { name: { $ifNull: ['$dept.name', 'Unassigned'] }, count: 1 } },
      { $sort: { count: -1 } },
    ]);

    // Get by role
    const byRole = await Employee.aggregate([
      { $match: { isActive: true } },
      { $group: { _id: '$role', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]);

    const embed = new EmbedBuilder()
      .setTitle('👥 Employee Summary Report')
      .setColor('#0099ff')
      .addFields(
        { name: '\u200B', value: '─── Overview ───', inline: false },
        { name: 'Total Employees', value: totalEmployees.toString(), inline: true },
        { name: 'Active', value: `✅ ${activeEmployees}`, inline: true },
        { name: 'Inactive', value: `❌ ${inactiveEmployees}`, inline: true },
        { name: 'Discord Linked', value: `🔗 ${linkedDiscord}`, inline: true },
        { name: '\u200B', value: '─── By Department ───', inline: false }
      );

    byDepartment.slice(0, 6).forEach(dept => {
      embed.addFields({
        name: dept.name,
        value: dept.count.toString(),
        inline: true,
      });
    });

    embed.addFields({ name: '\u200B', value: '─── By Role ───', inline: false });

    byRole.forEach(role => {
      embed.addFields({
        name: role._id.replace('_', ' ').toUpperCase(),
        value: role.count.toString(),
        inline: true,
      });
    });

    embed
      .setFooter({ text: `Generated by ${actor.fullName}` })
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  },

  getWorkingDays(year, month) {
    const date = new Date(year, month - 1, 1);
    let workingDays = 0;

    while (date.getMonth() === month - 1) {
      const dayOfWeek = date.getDay();
      if (dayOfWeek !== 0 && dayOfWeek !== 6) {
        workingDays++;
      }
      date.setDate(date.getDate() + 1);
    }

    return workingDays;
  },
};
