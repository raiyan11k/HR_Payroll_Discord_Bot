/**
 * Status Command
 * /status - View today's attendance status
 */

const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { Employee, Attendance } = require('../../../shared/models');
const { ATTENDANCE_STATUS_DISPLAY, SIGN_TYPE } = require('../../../shared/constants/attendance');
const { formatTime, formatDate, startOfDay, formatMinutesToHours } = require('../../../shared/utils/dateUtils');
const logger = require('../../../shared/utils/logger');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('status')
    .setDescription('View your attendance status for today'),

  cooldown: 10,

  async execute(interaction) {
    await interaction.deferReply({ ephemeral: true });

    try {
      const discordId = interaction.user.id;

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

      const today = startOfDay();
      
      // Get today's attendance
      const attendance = await Attendance.findOne({
        employee: employee._id,
        date: today,
      });

      if (!attendance || attendance.signLogs.length === 0) {
        return interaction.editReply({
          embeds: [
            new EmbedBuilder()
              .setColor(0xFF0000)
              .setTitle('📋 Today\'s Status')
              .setDescription(`**${employee.fullName}**`)
              .addFields(
                { name: '📅 Date', value: formatDate(today), inline: true },
                { name: '🔴 Status', value: 'Not Signed In', inline: true }
              )
              .setTimestamp()
              .setFooter({ text: 'Use /signin to clock in' })
          ],
        });
      }

      // Get sign logs
      const signIns = attendance.signLogs.filter(log => log.type === SIGN_TYPE.SIGN_IN);
      const signOuts = attendance.signLogs.filter(log => log.type === SIGN_TYPE.SIGN_OUT);
      
      const firstSignIn = signIns[0];
      const lastSignOut = signOuts[signOuts.length - 1];

      const statusInfo = ATTENDANCE_STATUS_DISPLAY[attendance.status] || { label: 'Unknown', emoji: '❓', color: 0x808080 };

      const embed = new EmbedBuilder()
        .setColor(statusInfo.color)
        .setTitle('📋 Today\'s Attendance Status')
        .setDescription(`**${employee.fullName}** (${employee.employeeId})`)
        .addFields(
          { name: '📅 Date', value: formatDate(today), inline: true },
          { name: `${statusInfo.emoji} Status`, value: statusInfo.label, inline: true },
          { name: '\u200B', value: '\u200B', inline: true }
        )
        .setTimestamp();

      // Add sign in/out times
      if (firstSignIn) {
        embed.addFields({
          name: '🟢 First Sign In',
          value: formatTime(firstSignIn.timestamp),
          inline: true,
        });
      }

      if (lastSignOut) {
        embed.addFields({
          name: '🔴 Last Sign Out',
          value: formatTime(lastSignOut.timestamp),
          inline: true,
        });
      } else {
        embed.addFields({
          name: '🟡 Sign Out',
          value: 'Not yet',
          inline: true,
        });
      }

      // Add work hours if available
      if (attendance.effectiveWorkMinutes > 0) {
        embed.addFields({
          name: '⏱️ Work Hours',
          value: formatMinutesToHours(attendance.effectiveWorkMinutes),
          inline: true,
        });
      }

      // Add flags
      const flags = [];
      if (attendance.isLateArrival) {
        flags.push(`⚠️ Late Arrival (${attendance.lateArrivalMinutes} min)`);
      }
      if (attendance.isEarlyDeparture) {
        flags.push(`⚠️ Early Departure (${attendance.earlyDepartureMinutes} min)`);
      }

      if (flags.length > 0) {
        embed.addFields({
          name: '🚩 Flags',
          value: flags.join('\n'),
          inline: false,
        });
      }

      // Add all sign logs
      if (attendance.signLogs.length > 2) {
        const logsText = attendance.signLogs
          .map(log => {
            const icon = log.type === SIGN_TYPE.SIGN_IN ? '🟢' : '🔴';
            const action = log.type === SIGN_TYPE.SIGN_IN ? 'In' : 'Out';
            return `${icon} ${action}: ${formatTime(log.timestamp)}${log.note ? ` (${log.note})` : ''}`;
          })
          .join('\n');

        embed.addFields({
          name: '📝 All Logs',
          value: logsText,
          inline: false,
        });
      }

      return interaction.editReply({ embeds: [embed] });

    } catch (error) {
      logger.error('Error in status command:', error);
      return interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xFF0000)
            .setTitle('❌ Error')
            .setDescription('An error occurred while fetching your status.')
            .setTimestamp()
        ],
      });
    }
  },
};
