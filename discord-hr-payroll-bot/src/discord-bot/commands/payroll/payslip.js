/**
 * Payslip Command
 * /payslip [month] - Get payslip via DM
 */

const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { Employee, Payroll, AuditLog } = require('../../../shared/models');
const { getMonthName, getShortMonthName } = require('../../../shared/utils/dateUtils');
const logger = require('../../../shared/utils/logger');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('payslip')
    .setDescription('Get your payslip (sent via DM)')
    .addIntegerOption(option =>
      option
        .setName('month')
        .setDescription('Month (1-12)')
        .setRequired(false)
        .setMinValue(1)
        .setMaxValue(12)
    )
    .addIntegerOption(option =>
      option
        .setName('year')
        .setDescription('Year')
        .setRequired(false)
        .setMinValue(2020)
        .setMaxValue(2030)
    ),

  cooldown: 60, // 1 minute cooldown

  async execute(interaction) {
    await interaction.deferReply({ ephemeral: true });

    try {
      const discordId = interaction.user.id;
      const now = new Date();
      const month = interaction.options.getInteger('month') || now.getMonth() + 1;
      const year = interaction.options.getInteger('year') || now.getFullYear();

      // Find employee
      const employee = await Employee.findByDiscordId(discordId);
      
      if (!employee) {
        return interaction.editReply({
          embeds: [
            new EmbedBuilder()
              .setColor(0xFF0000)
              .setTitle('❌ Not Registered')
              .setDescription('Your Discord account is not linked to an employee profile.')
              .setTimestamp()
          ],
        });
      }

      // Get payslip
      const payslip = await Payroll.getEmployeePayslip(employee._id, month, year);

      if (!payslip) {
        return interaction.editReply({
          embeds: [
            new EmbedBuilder()
              .setColor(0xFF0000)
              .setTitle('❌ Payslip Not Found')
              .setDescription(`No payslip found for **${getMonthName(month)} ${year}**.\nPayslip may not have been generated yet.`)
              .setTimestamp()
          ],
        });
      }

      // Build payslip embed
      const payslipEmbed = new EmbedBuilder()
        .setColor(0x00FF00)
        .setTitle(`💰 Payslip - ${getMonthName(month)} ${year}`)
        .setDescription(`**${employee.fullName}** (${employee.employeeId})`)
        .setTimestamp();

      // Add working days info
      payslipEmbed.addFields({
        name: '📅 Working Days',
        value: `Present: ${payslip.workingDays.present}/${payslip.workingDays.total}\nLeaves: ${payslip.workingDays.leaves}\nAbsent: ${payslip.workingDays.absent}`,
        inline: true,
      });

      // Add earnings
      if (payslip.earnings && payslip.earnings.length > 0) {
        const earningsText = payslip.earnings
          .map(e => `${e.name}: ₹${e.amount.toLocaleString('en-IN')}`)
          .join('\n');
        
        payslipEmbed.addFields({
          name: '💵 Earnings',
          value: earningsText || 'N/A',
          inline: true,
        });
      }

      // Add deductions
      if (payslip.deductions && payslip.deductions.length > 0) {
        const deductionsText = payslip.deductions
          .map(d => `${d.name}: ₹${d.amount.toLocaleString('en-IN')}`)
          .join('\n');
        
        payslipEmbed.addFields({
          name: '📉 Deductions',
          value: deductionsText || 'N/A',
          inline: true,
        });
      }

      // Add totals
      payslipEmbed.addFields(
        { name: '💰 Gross Earnings', value: `₹${payslip.grossEarnings.toLocaleString('en-IN')}`, inline: true },
        { name: '📊 Total Deductions', value: `₹${payslip.totalDeductions.toLocaleString('en-IN')}`, inline: true },
        { name: '✅ Net Salary', value: `**₹${payslip.netSalary.toLocaleString('en-IN')}**`, inline: true }
      );

      // LOP if any
      if (payslip.lopDays > 0) {
        payslipEmbed.addFields({
          name: '⚠️ Loss of Pay',
          value: `${payslip.lopDays} days - ₹${payslip.lopAmount.toLocaleString('en-IN')}`,
          inline: false,
        });
      }

      payslipEmbed.setFooter({ 
        text: '🔒 This payslip is confidential. Do not share.' 
      });

      // Try to send via DM
      try {
        await interaction.user.send({ embeds: [payslipEmbed] });
        
        // Log audit
        await AuditLog.log({
          action: 'read',
          resourceType: 'payslip',
          resourceId: payslip._id,
          performedBy: employee._id,
          performedByName: employee.fullName,
          source: 'discord_bot',
          discordContext: {
            userId: discordId,
            channelId: interaction.channelId,
            guildId: interaction.guildId,
            command: 'payslip',
          },
          metadata: { month, year },
        });

        return interaction.editReply({
          embeds: [
            new EmbedBuilder()
              .setColor(0x00FF00)
              .setTitle('✅ Payslip Sent')
              .setDescription(`Your payslip for **${getMonthName(month)} ${year}** has been sent to your DMs.`)
              .setTimestamp()
          ],
        });
      } catch (dmError) {
        logger.warn(`Could not send DM to user ${discordId}:`, dmError.message);
        
        // If DM fails, show in ephemeral reply
        return interaction.editReply({
          content: '⚠️ Could not send DM. Showing payslip here (only you can see this):',
          embeds: [payslipEmbed],
        });
      }

    } catch (error) {
      logger.error('Error in payslip command:', error);
      return interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xFF0000)
            .setTitle('❌ Error')
            .setDescription('An error occurred while fetching your payslip.')
            .setTimestamp()
        ],
      });
    }
  },
};
