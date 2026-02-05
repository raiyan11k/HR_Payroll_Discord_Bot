/**
 * Payslip Notifier Handler
 * Sends payslip notifications when payroll is processed
 */

const { EmbedBuilder, AttachmentBuilder } = require('discord.js');
const { BaseNotificationHandler } = require('./base');
const { Employee, Payroll, Payslip } = require('../../shared/models');
const { PayrollService, SettingsService } = require('../../shared/services');
const { PAYROLL_STATUS } = require('../../shared/constants/payroll');
const { formatDate } = require('../../shared/utils/dateUtils');

class PayslipNotifier extends BaseNotificationHandler {
  constructor(client) {
    super(client);
  }

  async execute() {
    // This is typically called manually after payroll approval
    // or can be scheduled for specific dates (e.g., 1st of every month)
    this.log('Payslip notifier check');
  }

  /**
   * Send payslips to all employees for a given month
   */
  async sendPayslips(month, year) {
    this.log(`Sending payslips for ${month}/${year}`);

    // Get payroll
    const payroll = await Payroll.findOne({ month, year });
    if (!payroll) {
      this.log('No payroll found', 'error');
      return { success: false, message: 'Payroll not found' };
    }

    if (payroll.status !== PAYROLL_STATUS.APPROVED && payroll.status !== PAYROLL_STATUS.PAID) {
      this.log('Payroll not yet approved', 'warn');
      return { success: false, message: 'Payroll must be approved first' };
    }

    // Get all payslips
    const payslips = await Payslip.find({ payroll: payroll._id }).populate('employee');

    let sent = 0;
    let failed = 0;

    for (const payslip of payslips) {
      if (!payslip.employee?.discordId) {
        failed++;
        continue;
      }

      try {
        await this.sendPayslipToEmployee(payslip, month, year);
        sent++;
        await this.sleep(500); // Rate limiting
      } catch (error) {
        this.log(`Failed to send payslip to ${payslip.employee.fullName}: ${error.message}`, 'error');
        failed++;
      }
    }

    this.log(`Sent ${sent} payslips, ${failed} failed`);

    // Notify HR channel
    const hrChannel = await this.getChannel('discord_hr_channel');
    if (hrChannel) {
      const embed = new EmbedBuilder()
        .setTitle('💰 Payslips Sent')
        .setDescription(
          `Payslips for **${month}/${year}** have been sent to employees.\n\n` +
          `✅ **Sent:** ${sent}\n` +
          `❌ **Failed:** ${failed}`
        )
        .setColor('#00ff00')
        .setTimestamp();

      await this.sendToChannel(hrChannel, { embeds: [embed] });
    }

    return { success: true, sent, failed };
  }

  async sendPayslipToEmployee(payslip, month, year) {
    const employee = payslip.employee;
    if (!employee.discordId) throw new Error('No Discord ID');

    // Create payslip embed
    const embed = new EmbedBuilder()
      .setTitle(`💰 Your Payslip - ${month}/${year}`)
      .setColor('#00ff00')
      .setDescription('Your monthly payslip is ready. Details below:')
      .addFields(
        { name: '👤 Employee', value: payslip.employeeSnapshot?.name || employee.fullName, inline: true },
        { name: '🆔 Employee ID', value: payslip.employeeSnapshot?.employeeId || employee.employeeId, inline: true },
        { name: '\u200B', value: '\u200B', inline: true },
        { name: '─── Working Days ───', value: '\u200B', inline: false },
        { name: 'Total', value: (payslip.workingDays?.total || 0).toString(), inline: true },
        { name: 'Present', value: (payslip.workingDays?.present || 0).toString(), inline: true },
        { name: 'Absent', value: (payslip.workingDays?.absent || 0).toString(), inline: true },
        { name: '─── Earnings ───', value: '\u200B', inline: false }
      );

    // Add earnings
    if (payslip.earnings && payslip.earnings.length > 0) {
      payslip.earnings.slice(0, 6).forEach(e => {
        embed.addFields({
          name: e.name,
          value: `₹${(e.amount || 0).toLocaleString('en-IN')}`,
          inline: true,
        });
      });
    }

    embed.addFields(
      { name: 'Gross Earnings', value: `**₹${(payslip.grossEarnings || 0).toLocaleString('en-IN')}**`, inline: false },
      { name: '─── Deductions ───', value: '\u200B', inline: false }
    );

    // Add deductions
    if (payslip.deductions && payslip.deductions.length > 0) {
      payslip.deductions.slice(0, 6).forEach(d => {
        embed.addFields({
          name: d.name,
          value: `₹${(d.amount || 0).toLocaleString('en-IN')}`,
          inline: true,
        });
      });
    }

    embed.addFields(
      { name: 'Total Deductions', value: `**₹${(payslip.totalDeductions || 0).toLocaleString('en-IN')}**`, inline: false },
      { name: '────────────────', value: '\u200B', inline: false },
      { name: '💵 NET SALARY', value: `**₹${(payslip.netSalary || 0).toLocaleString('en-IN')}**`, inline: false }
    );

    embed.setFooter({ text: 'Confidential - For Employee Use Only' });
    embed.setTimestamp();

    // Send DM
    await this.sendDM(employee.discordId, {
      content: '📨 Your payslip has arrived!',
      embeds: [embed],
    });
  }

  /**
   * Notify employees that payroll has been processed
   */
  async notifyPayrollProcessed(month, year) {
    this.log(`Notifying employees about payroll for ${month}/${year}`);

    const employees = await Employee.find({
      isActive: true,
      discordId: { $exists: true, $ne: null },
    }).select('discordId firstName');

    const embed = new EmbedBuilder()
      .setTitle('💰 Payroll Processed')
      .setDescription(
        `Payroll for **${month}/${year}** has been processed.\n\n` +
        `Your payslip will be sent to you shortly. You can also use \`/payslip\` to view it.`
      )
      .setColor('#00ff00')
      .setTimestamp();

    let sent = 0;
    for (const emp of employees) {
      const success = await this.sendDM(emp.discordId, { embeds: [embed] });
      if (success) sent++;
      await this.sleep(100);
    }

    this.log(`Notified ${sent} employees about payroll`);

    return sent;
  }
}

module.exports = { PayslipNotifier };
