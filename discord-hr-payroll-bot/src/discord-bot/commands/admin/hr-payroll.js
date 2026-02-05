/**
 * Admin Payroll Command
 * HR/Admin commands for payroll management
 */

const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { PayrollService, EmployeeService } = require('../../../shared/services');
const { Employee } = require('../../../shared/models');
const { PERMISSIONS, hasPermission, ROLES } = require('../../../shared/constants/roles');
const { PAYROLL_STATUS } = require('../../../shared/constants/payroll');
const { formatDate } = require('../../../shared/utils/dateUtils');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('hr-payroll')
    .setDescription('HR payroll management commands')
    .addSubcommand(sub =>
      sub.setName('generate')
        .setDescription('Generate payroll for a month')
        .addIntegerOption(opt =>
          opt.setName('month')
            .setDescription('Month (1-12)')
            .setMinValue(1)
            .setMaxValue(12)
            .setRequired(true))
        .addIntegerOption(opt =>
          opt.setName('year')
            .setDescription('Year')
            .setRequired(true)))
    .addSubcommand(sub =>
      sub.setName('status')
        .setDescription('Check payroll status for a month')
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
      sub.setName('approve')
        .setDescription('Approve generated payroll')
        .addStringOption(opt =>
          opt.setName('payroll_id')
            .setDescription('Payroll ID (e.g., PAY-XXXXX)')
            .setRequired(true)))
    .addSubcommand(sub =>
      sub.setName('history')
        .setDescription('View payroll history'))
    .addSubcommand(sub =>
      sub.setName('send-payslip')
        .setDescription('Send payslip to employee via DM')
        .addStringOption(opt =>
          opt.setName('employee_id')
            .setDescription('Employee ID')
            .setRequired(true))
        .addIntegerOption(opt =>
          opt.setName('month')
            .setDescription('Month')
            .setMinValue(1)
            .setMaxValue(12)
            .setRequired(true))
        .addIntegerOption(opt =>
          opt.setName('year')
            .setDescription('Year')
            .setRequired(true)))
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  async execute(interaction) {
    const subcommand = interaction.options.getSubcommand();

    // Get actor
    const actor = await Employee.findByDiscordId(interaction.user.id);
    if (!actor || !hasPermission(actor.role, PERMISSIONS.VIEW_PAYROLL)) {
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
      case 'generate':
        return this.handleGenerate(interaction, actor, auditInfo);
      case 'status':
        return this.handleStatus(interaction, actor);
      case 'approve':
        return this.handleApprove(interaction, actor, auditInfo);
      case 'history':
        return this.handleHistory(interaction, actor);
      case 'send-payslip':
        return this.handleSendPayslip(interaction, actor);
      default:
        return interaction.reply({ content: 'Unknown subcommand', ephemeral: true });
    }
  },

  async handleGenerate(interaction, actor, auditInfo) {
    if (!hasPermission(actor.role, PERMISSIONS.MANAGE_PAYROLL)) {
      return interaction.reply({
        content: '❌ You do not have permission to generate payroll.',
        ephemeral: true,
      });
    }

    const month = interaction.options.getInteger('month');
    const year = interaction.options.getInteger('year');

    await interaction.deferReply({ ephemeral: true });

    try {
      // Show processing message
      await interaction.editReply({
        content: `⏳ Generating payroll for ${month}/${year}... This may take a moment.`,
      });

      const payroll = await PayrollService.generatePayroll(month, year, auditInfo);

      const embed = new EmbedBuilder()
        .setTitle('✅ Payroll Generated Successfully')
        .setColor('#00ff00')
        .addFields(
          { name: 'Payroll ID', value: payroll.payrollId, inline: true },
          { name: 'Period', value: `${month}/${year}`, inline: true },
          { name: 'Status', value: payroll.status.toUpperCase(), inline: true },
          { name: 'Total Employees', value: payroll.totalEmployees.toString(), inline: true },
          { name: 'Total Gross', value: `₹${payroll.totalGrossAmount.toLocaleString('en-IN')}`, inline: true },
          { name: 'Total Net', value: `₹${payroll.totalNetAmount.toLocaleString('en-IN')}`, inline: true },
          { name: 'Total Deductions', value: `₹${payroll.totalDeductions.toLocaleString('en-IN')}`, inline: true }
        )
        .setFooter({ text: 'Use /hr-payroll approve to approve this payroll' })
        .setTimestamp();

      return interaction.editReply({ content: null, embeds: [embed] });
    } catch (error) {
      return interaction.editReply({ content: `❌ Error: ${error.message}` });
    }
  },

  async handleStatus(interaction, actor) {
    const month = interaction.options.getInteger('month') || new Date().getMonth() + 1;
    const year = interaction.options.getInteger('year') || new Date().getFullYear();

    await interaction.deferReply({ ephemeral: true });

    const summary = await PayrollService.getPayrollSummary(month, year);

    if (!summary.exists) {
      const embed = new EmbedBuilder()
        .setTitle(`📊 Payroll Status - ${month}/${year}`)
        .setColor('#ff9900')
        .setDescription('⚠️ Payroll not yet generated for this month.')
        .addFields({
          name: 'Action Required',
          value: 'Use `/hr-payroll generate` to generate payroll.',
        })
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    const statusEmoji = {
      [PAYROLL_STATUS.DRAFT]: '📝',
      [PAYROLL_STATUS.PROCESSING]: '⏳',
      [PAYROLL_STATUS.PROCESSED]: '✅',
      [PAYROLL_STATUS.APPROVED]: '✔️',
      [PAYROLL_STATUS.PAID]: '💰',
    };

    const statusColor = {
      [PAYROLL_STATUS.DRAFT]: '#808080',
      [PAYROLL_STATUS.PROCESSING]: '#ff9900',
      [PAYROLL_STATUS.PROCESSED]: '#00ff00',
      [PAYROLL_STATUS.APPROVED]: '#00aa00',
      [PAYROLL_STATUS.PAID]: '#00ff00',
    };

    const embed = new EmbedBuilder()
      .setTitle(`📊 Payroll Status - ${month}/${year}`)
      .setColor(statusColor[summary.status] || '#0099ff')
      .addFields(
        { name: 'Payroll ID', value: summary.payrollId, inline: true },
        { name: 'Status', value: `${statusEmoji[summary.status] || ''} ${summary.status.toUpperCase()}`, inline: true },
        { name: 'Employees', value: summary.totalEmployees.toString(), inline: true },
        { name: 'Total Gross', value: `₹${summary.totalGrossAmount.toLocaleString('en-IN')}`, inline: true },
        { name: 'Total Deductions', value: `₹${summary.totalDeductions.toLocaleString('en-IN')}`, inline: true },
        { name: 'Total Net', value: `₹${summary.totalNetAmount.toLocaleString('en-IN')}`, inline: true }
      )
      .setTimestamp();

    if (summary.processedAt) {
      embed.addFields({ name: 'Processed At', value: formatDate(summary.processedAt), inline: true });
    }
    if (summary.approvedAt) {
      embed.addFields({ name: 'Approved At', value: formatDate(summary.approvedAt), inline: true });
    }
    if (summary.paidAt) {
      embed.addFields({ name: 'Paid At', value: formatDate(summary.paidAt), inline: true });
    }

    return interaction.editReply({ embeds: [embed] });
  },

  async handleApprove(interaction, actor, auditInfo) {
    if (!hasPermission(actor.role, PERMISSIONS.APPROVE_PAYROLL)) {
      return interaction.reply({
        content: '❌ You do not have permission to approve payroll.',
        ephemeral: true,
      });
    }

    const payrollId = interaction.options.getString('payroll_id').toUpperCase();

    await interaction.deferReply({ ephemeral: true });

    try {
      const payroll = await PayrollService.findOne({ payrollId });
      if (!payroll) {
        return interaction.editReply({ content: '❌ Payroll not found.' });
      }

      const updatedPayroll = await PayrollService.approvePayroll(payroll._id, auditInfo);

      const embed = new EmbedBuilder()
        .setTitle('✅ Payroll Approved')
        .setColor('#00ff00')
        .addFields(
          { name: 'Payroll ID', value: payrollId, inline: true },
          { name: 'Period', value: `${updatedPayroll.month}/${updatedPayroll.year}`, inline: true },
          { name: 'Status', value: updatedPayroll.status.toUpperCase(), inline: true },
          { name: 'Total Net Amount', value: `₹${updatedPayroll.totalNetAmount.toLocaleString('en-IN')}`, inline: true },
          { name: 'Approved By', value: actor.fullName, inline: true }
        )
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    } catch (error) {
      return interaction.editReply({ content: `❌ Error: ${error.message}` });
    }
  },

  async handleHistory(interaction, actor) {
    await interaction.deferReply({ ephemeral: true });

    const payrolls = await PayrollService.getPayrollHistory(6);

    if (payrolls.length === 0) {
      return interaction.editReply({ content: '📋 No payroll history found.' });
    }

    const statusEmoji = {
      [PAYROLL_STATUS.DRAFT]: '📝',
      [PAYROLL_STATUS.PROCESSING]: '⏳',
      [PAYROLL_STATUS.PROCESSED]: '✅',
      [PAYROLL_STATUS.APPROVED]: '✔️',
      [PAYROLL_STATUS.PAID]: '💰',
    };

    const embed = new EmbedBuilder()
      .setTitle('📋 Payroll History')
      .setColor('#0099ff')
      .setDescription(
        payrolls.map(p =>
          `**${p.month}/${p.year}** - ${p.payrollId}\n` +
          `${statusEmoji[p.status] || ''} ${p.status.toUpperCase()} | ` +
          `${p.totalEmployees} employees | ` +
          `₹${p.totalNetAmount.toLocaleString('en-IN')}`
        ).join('\n\n')
      )
      .setFooter({ text: 'Last 6 payroll runs' })
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  },

  async handleSendPayslip(interaction, actor) {
    if (!hasPermission(actor.role, PERMISSIONS.MANAGE_PAYROLL)) {
      return interaction.reply({
        content: '❌ You do not have permission to send payslips.',
        ephemeral: true,
      });
    }

    const employeeId = interaction.options.getString('employee_id');
    const month = interaction.options.getInteger('month');
    const year = interaction.options.getInteger('year');

    await interaction.deferReply({ ephemeral: true });

    const employee = await Employee.findOne({ employeeId });
    if (!employee) {
      return interaction.editReply({ content: '❌ Employee not found.' });
    }

    if (!employee.discordId) {
      return interaction.editReply({ content: '❌ Employee does not have Discord linked.' });
    }

    try {
      const payslip = await PayrollService.getEmployeePayslip(employee._id, month, year);
      if (!payslip) {
        return interaction.editReply({ content: '❌ Payslip not found for this month.' });
      }

      // Create payslip embed
      const embed = new EmbedBuilder()
        .setTitle(`💰 Payslip - ${month}/${year}`)
        .setColor('#00ff00')
        .addFields(
          { name: 'Employee', value: payslip.employeeSnapshot.name, inline: true },
          { name: 'Employee ID', value: payslip.employeeSnapshot.employeeId, inline: true },
          { name: 'Department', value: payslip.employeeSnapshot.department, inline: true },
          { name: '─── Working Days ───', value: '\u200B', inline: false },
          { name: 'Total', value: payslip.workingDays.total.toString(), inline: true },
          { name: 'Present', value: payslip.workingDays.present.toString(), inline: true },
          { name: 'Absent', value: payslip.workingDays.absent.toString(), inline: true },
          { name: '─── Earnings ───', value: '\u200B', inline: false }
        );

      payslip.earnings.forEach(e => {
        embed.addFields({ name: e.name, value: `₹${e.amount.toLocaleString('en-IN')}`, inline: true });
      });

      embed.addFields(
        { name: 'Gross Earnings', value: `₹${payslip.grossEarnings.toLocaleString('en-IN')}`, inline: false },
        { name: '─── Deductions ───', value: '\u200B', inline: false }
      );

      payslip.deductions.forEach(d => {
        embed.addFields({ name: d.name, value: `₹${d.amount.toLocaleString('en-IN')}`, inline: true });
      });

      embed.addFields(
        { name: 'Total Deductions', value: `₹${payslip.totalDeductions.toLocaleString('en-IN')}`, inline: false },
        { name: '─────────────', value: '\u200B', inline: false },
        { name: '💵 Net Salary', value: `**₹${payslip.netSalary.toLocaleString('en-IN')}**`, inline: false }
      );

      embed.setFooter({ text: 'Confidential - For Employee Use Only' });
      embed.setTimestamp();

      // Send to employee
      const user = await interaction.client.users.fetch(employee.discordId);
      await user.send({ embeds: [embed] });

      return interaction.editReply({
        content: `✅ Payslip sent to **${employee.fullName}** via DM.`,
      });
    } catch (error) {
      if (error.code === 50007) {
        return interaction.editReply({
          content: '❌ Cannot send DM to this user. They may have DMs disabled.',
        });
      }
      return interaction.editReply({ content: `❌ Error: ${error.message}` });
    }
  },
};
