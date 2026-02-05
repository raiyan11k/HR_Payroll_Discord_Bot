/**
 * Admin Attendance Command
 * HR/Admin commands for attendance management with interactive date picker
 */

const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { AttendanceService, EmployeeService } = require('../../../shared/services');
const { Employee } = require('../../../shared/models');
const { PERMISSIONS, hasPermission, ROLES } = require('../../../shared/constants/roles');
const { ATTENDANCE_STATUS } = require('../../../shared/constants/attendance');
const { formatDate, startOfDay, endOfDay } = require('../../../shared/utils/dateUtils');
const datePicker = require('../../utils/datePicker');
const logger = require('../../../shared/utils/logger');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('hr-attendance')
    .setDescription('HR attendance management commands')
    .addSubcommand(sub =>
      sub.setName('summary')
        .setDescription('Get attendance summary (with date picker)'))
    .addSubcommand(sub =>
      sub.setName('mark')
        .setDescription('Mark attendance for an employee (with date picker)')
        .addStringOption(opt =>
          opt.setName('employee_id')
            .setDescription('Employee ID')
            .setRequired(true))
        .addStringOption(opt =>
          opt.setName('status')
            .setDescription('Attendance status')
            .setRequired(true)
            .addChoices(
              { name: 'Present', value: 'present' },
              { name: 'Absent', value: 'absent' },
              { name: 'Half Day', value: 'half_day' },
              { name: 'On Leave', value: 'on_leave' },
              { name: 'Work From Home', value: 'work_from_home' }
            ))
        .addStringOption(opt =>
          opt.setName('reason')
            .setDescription('Reason for marking')
            .setRequired(true)))
    .addSubcommand(sub =>
      sub.setName('late')
        .setDescription('Get late arrivals report (with date picker)'))
    .addSubcommand(sub =>
      sub.setName('not-signed-in')
        .setDescription('List employees who haven\'t signed in today'))
    .addSubcommand(sub =>
      sub.setName('report')
        .setDescription('Get attendance report for an employee')
        .addStringOption(opt =>
          opt.setName('employee_id')
            .setDescription('Employee ID')
            .setRequired(true))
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
    if (!actor || !hasPermission(actor.role, PERMISSIONS.VIEW_ALL_EMPLOYEES)) {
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
      case 'summary':
        return this.showSummaryDatePicker(interaction, actor);
      case 'mark':
        return this.showMarkDatePicker(interaction, actor, auditInfo);
      case 'late':
        return this.showLateDatePicker(interaction, actor);
      case 'not-signed-in':
        return this.handleNotSignedIn(interaction, actor);
      case 'report':
        return this.handleReport(interaction, actor);
      default:
        return interaction.reply({ content: 'Unknown subcommand', ephemeral: true });
    }
  },

  async showSummaryDatePicker(interaction, actor) {
    await interaction.deferReply({ ephemeral: true });

    const { embed, components, sessionKey } = datePicker.createDatePicker({
      commandName: 'hr-attendance-summary',
      userId: interaction.user.id,
      title: '📊 Attendance Summary',
      description: 'Select a date to view attendance summary.\n\n📅 **Pick a month first, then a day.**',
      allowPast: true,
      metadata: { actorId: actor._id.toString() },
    });

    return interaction.editReply({ embeds: [embed], components });
  },

  async showMarkDatePicker(interaction, actor, auditInfo) {
    if (!hasPermission(actor.role, PERMISSIONS.MANAGE_ATTENDANCE)) {
      return interaction.reply({
        content: '❌ You do not have permission to mark attendance.',
        ephemeral: true,
      });
    }

    const employeeId = interaction.options.getString('employee_id');
    const status = interaction.options.getString('status');
    const reason = interaction.options.getString('reason');

    // Validate employee exists
    const employee = await Employee.findOne({ employeeId });
    if (!employee) {
      return interaction.reply({ content: '❌ Employee not found.', ephemeral: true });
    }

    await interaction.deferReply({ ephemeral: true });

    const { embed, components, sessionKey } = datePicker.createDatePicker({
      commandName: 'hr-attendance-mark',
      userId: interaction.user.id,
      title: '📝 Mark Attendance',
      description: `Marking attendance for **${employee.fullName}** (${employeeId})\n\nSelect a date:\n📅 **Pick a month first, then a day.**`,
      allowPast: true,
      metadata: {
        actorId: actor._id.toString(),
        actorName: actor.fullName,
        employeeId: employee._id.toString(),
        employeeName: employee.fullName,
        employeeCode: employeeId,
        status,
        reason,
        auditInfo,
      },
    });

    return interaction.editReply({ embeds: [embed], components });
  },

  async showLateDatePicker(interaction, actor) {
    await interaction.deferReply({ ephemeral: true });

    const { embed, components, sessionKey } = datePicker.createDatePicker({
      commandName: 'hr-attendance-late',
      userId: interaction.user.id,
      title: '⏰ Late Arrivals Report',
      description: 'Select a date to view late arrivals.\n\n📅 **Pick a month first, then a day.**',
      allowPast: true,
      metadata: { actorId: actor._id.toString() },
    });

    return interaction.editReply({ embeds: [embed], components });
  },

  /**
   * Handle date selection for hr-attendance commands
   */
  async handleDateSelected(interaction, result) {
    try {
      const { date, formattedDate, session } = result;
      const commandName = session.commandName;

      switch (commandName) {
        case 'hr-attendance-summary':
          return this.executeSummary(interaction, date);
        case 'hr-attendance-mark':
          return this.executeMark(interaction, date, session.metadata);
        case 'hr-attendance-late':
          return this.executeLateReport(interaction, date);
        default:
          return interaction.editReply({
            content: '❌ Unknown command.',
            embeds: [],
            components: [],
          });
      }
    } catch (error) {
      logger.error('Error in hr-attendance handleDateSelected:', error);
      return interaction.editReply({
        content: '❌ An error occurred.',
        embeds: [],
        components: [],
      });
    }
  },

  async executeSummary(interaction, date) {
    const summary = await AttendanceService.getDailySummary(date);

    const embed = new EmbedBuilder()
      .setTitle(`📊 Attendance Summary - ${formatDate(summary.date)}`)
      .setColor('#0099ff')
      .addFields(
        { name: '👥 Total Employees', value: summary.totalEmployees.toString(), inline: true },
        { name: '✅ Present', value: summary.present.toString(), inline: true },
        { name: '🏠 WFH', value: summary.wfh.toString(), inline: true },
        { name: '❌ Absent', value: summary.absent.toString(), inline: true },
        { name: '🌴 On Leave', value: summary.onLeave.toString(), inline: true },
        { name: '🕐 Half Day', value: summary.halfDay.toString(), inline: true },
        { name: '⏰ Late Arrivals', value: summary.late.toString(), inline: true },
        { name: '🚪 Early Departures', value: summary.early.toString(), inline: true },
        { name: '⚠️ Not Signed In', value: summary.notSignedIn.toString(), inline: true }
      )
      .setTimestamp();

    return interaction.editReply({ embeds: [embed], components: [] });
  },

  async executeMark(interaction, date, metadata) {
    const { employeeId, employeeName, employeeCode, status, reason, actorName, auditInfo } = metadata;

    try {
      const attendance = await AttendanceService.markAttendance(
        employeeId,
        date,
        status,
        reason,
        auditInfo
      );

      const statusEmoji = {
        present: '✅',
        absent: '❌',
        half_day: '🕐',
        on_leave: '🌴',
        work_from_home: '🏠',
      };

      const embed = new EmbedBuilder()
        .setTitle('✅ Attendance Marked')
        .setColor('#00ff00')
        .addFields(
          { name: 'Employee', value: `${employeeName} (${employeeCode})`, inline: true },
          { name: 'Date', value: formatDate(date), inline: true },
          { name: 'Status', value: `${statusEmoji[status] || ''} ${status.replace('_', ' ').toUpperCase()}`, inline: true },
          { name: 'Reason', value: reason, inline: false },
          { name: 'Marked By', value: actorName, inline: true }
        )
        .setTimestamp();

      return interaction.editReply({ embeds: [embed], components: [] });
    } catch (error) {
      return interaction.editReply({ content: `❌ Error: ${error.message}`, components: [] });
    }
  },

  async executeLateReport(interaction, date) {
    const lateArrivals = await AttendanceService.find(
      {
        date: { $gte: startOfDay(date), $lte: endOfDay(date) },
        isLateArrival: true,
      },
      {
        populate: { path: 'employee', select: 'firstName lastName employeeId department' },
        sort: { lateArrivalMinutes: -1 },
      }
    );

    if (lateArrivals.length === 0) {
      const embed = new EmbedBuilder()
        .setTitle(`⏰ Late Arrivals - ${formatDate(date)}`)
        .setColor('#00ff00')
        .setDescription('🎉 No late arrivals on this day!')
        .setTimestamp();

      return interaction.editReply({ embeds: [embed], components: [] });
    }

    const embed = new EmbedBuilder()
      .setTitle(`⏰ Late Arrivals - ${formatDate(date)}`)
      .setColor('#ff9900')
      .setDescription(
        lateArrivals.map((att, i) =>
          `${i + 1}. **${att.employee.fullName}** (${att.employee.employeeId})\n` +
          `   ⏱️ ${att.lateArrivalMinutes} minutes late`
        ).join('\n\n')
      )
      .setFooter({ text: `Total: ${lateArrivals.length} employee(s)` })
      .setTimestamp();

    return interaction.editReply({ embeds: [embed], components: [] });
  },

  async handleNotSignedIn(interaction, actor) {
    await interaction.deferReply({ ephemeral: true });

    const { Attendance } = require('../../../shared/models');

    const today = startOfDay();

    // Get all employees who have signed in
    const signedIn = await Attendance.find({
      date: { $gte: today, $lte: endOfDay() },
    }).distinct('employee');

    // Get active employees not signed in
    const notSignedIn = await Employee.find({
      _id: { $nin: signedIn },
      isActive: true,
    })
      .select('firstName lastName employeeId department discordId')
      .populate('department', 'name')
      .limit(25);

    if (notSignedIn.length === 0) {
      const embed = new EmbedBuilder()
        .setTitle('✅ All Employees Signed In')
        .setColor('#00ff00')
        .setDescription('Everyone has signed in for today!')
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    const embed = new EmbedBuilder()
      .setTitle('⚠️ Employees Not Signed In Today')
      .setColor('#ff9900')
      .setDescription(
        notSignedIn.map((emp, i) =>
          `${i + 1}. **${emp.fullName}** (${emp.employeeId})` +
          (emp.discordId ? ` - <@${emp.discordId}>` : '') +
          `\n   ${emp.department?.name || 'N/A'}`
        ).join('\n\n')
      )
      .setFooter({ text: `Showing up to 25 employees` })
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  },

  async handleReport(interaction, actor) {
    const employeeId = interaction.options.getString('employee_id');
    const month = interaction.options.getInteger('month') || new Date().getMonth() + 1;
    const year = interaction.options.getInteger('year') || new Date().getFullYear();

    await interaction.deferReply({ ephemeral: true });

    const employee = await Employee.findOne({ employeeId });
    if (!employee) {
      return interaction.editReply({ content: '❌ Employee not found.' });
    }

    try {
      const report = await AttendanceService.getMonthlyReport(employee._id, month, year);

      const embed = new EmbedBuilder()
        .setTitle(`📊 Attendance Report - ${employee.fullName}`)
        .setColor('#0099ff')
        .setDescription(`**Period:** ${month}/${year}`)
        .addFields(
          { name: '📅 Total Working Days', value: report.stats.effectiveWorkingDays.toString(), inline: true },
          { name: '✅ Present', value: report.stats.present.toString(), inline: true },
          { name: '❌ Absent', value: report.stats.absent.toString(), inline: true },
          { name: '🕐 Half Days', value: report.stats.halfDay.toString(), inline: true },
          { name: '🌴 On Leave', value: report.stats.onLeave.toString(), inline: true },
          { name: '🏠 WFH', value: report.stats.wfh.toString(), inline: true },
          { name: '⏰ Late Arrivals', value: report.stats.lateArrivals.toString(), inline: true },
          { name: '🚪 Early Departures', value: report.stats.earlyDepartures.toString(), inline: true },
          { name: '⏱️ Total Hours', value: (report.stats.totalWorkMinutes / 60).toFixed(1) + 'h', inline: true }
        )
        .setTimestamp();

      if (report.stats.totalOvertimeMinutes > 0) {
        embed.addFields({
          name: '⚡ Overtime',
          value: (report.stats.totalOvertimeMinutes / 60).toFixed(1) + ' hours',
          inline: true,
        });
      }

      return interaction.editReply({ embeds: [embed] });
    } catch (error) {
      return interaction.editReply({ content: `❌ Error: ${error.message}` });
    }
  },
};
