/**
 * Sign Out Command
 * /signout - Clock out for the day
 */

const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { Employee, Attendance, AuditLog } = require('../../../shared/models');
const { SIGN_TYPE } = require('../../../shared/constants/attendance');
const { formatTime, formatDate, startOfDay, formatMinutesToHours } = require('../../../shared/utils/dateUtils');
const logger = require('../../../shared/utils/logger');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('signout')
    .setDescription('Clock out for the day')
    .addStringOption(option =>
      option
        .setName('note')
        .setDescription('Optional note')
        .setRequired(false)
    ),

  cooldown: 30,

  async execute(interaction) {
    await interaction.deferReply({ ephemeral: true });

    try {
      const discordId = interaction.user.id;
      const note = interaction.options.getString('note');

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

      // Check if signed in today
      if (!attendance || !attendance.signLogs.some(log => log.type === SIGN_TYPE.SIGN_IN)) {
        return interaction.editReply({
          embeds: [
            new EmbedBuilder()
              .setColor(0xFF0000)
              .setTitle('❌ Not Signed In')
              .setDescription('You have not signed in today. Please sign in first using `/signin`')
              .setTimestamp()
          ],
        });
      }

      // Check if already signed out
      const signOuts = attendance.signLogs.filter(log => log.type === SIGN_TYPE.SIGN_OUT);
      const signIns = attendance.signLogs.filter(log => log.type === SIGN_TYPE.SIGN_IN);
      
      if (signOuts.length >= signIns.length) {
        const lastSignOut = signOuts[signOuts.length - 1];
        return interaction.editReply({
          embeds: [
            new EmbedBuilder()
              .setColor(0xFFA500)
              .setTitle('⚠️ Already Signed Out')
              .setDescription(`You have already signed out at **${formatTime(lastSignOut.timestamp)}**`)
              .setTimestamp()
          ],
        });
      }

      // Add sign out
      const signOutTime = new Date();
      attendance.addSignLog(SIGN_TYPE.SIGN_OUT, {
        note,
        timestamp: signOutTime,
      });

      // Check for early departure
      const workEndTime = new Date(today);
      workEndTime.setHours(17, 45, 0, 0); // 5:45 PM (6:00 - 15 min grace)
      
      if (signOutTime < workEndTime) {
        attendance.isEarlyDeparture = true;
        attendance.earlyDepartureMinutes = Math.floor((workEndTime - signOutTime) / (1000 * 60));
      }

      await attendance.save();

      // Log audit
      await AuditLog.log({
        action: 'sign_out',
        resourceType: 'attendance',
        resourceId: attendance._id,
        performedBy: employee._id,
        performedByName: employee.fullName,
        performedByRole: employee.role,
        source: 'discord_bot',
        discordContext: {
          userId: discordId,
          channelId: interaction.channelId,
          guildId: interaction.guildId,
          command: 'signout',
        },
        metadata: { note, signOutTime },
      });

      // Build response
      const embed = new EmbedBuilder()
        .setColor(0x00FF00)
        .setTitle('✅ Signed Out Successfully')
        .setDescription(`Goodbye, **${employee.firstName}**! See you tomorrow!`)
        .addFields(
          { name: '⏰ Sign Out Time', value: formatTime(signOutTime), inline: true },
          { name: '📅 Date', value: formatDate(today), inline: true },
          { name: '⏱️ Total Hours', value: formatMinutesToHours(attendance.effectiveWorkMinutes), inline: true }
        )
        .setTimestamp()
        .setFooter({ text: `Employee ID: ${employee.employeeId}` });

      if (attendance.isEarlyDeparture) {
        embed.addFields({
          name: '⚠️ Early Departure',
          value: `You left ${attendance.earlyDepartureMinutes} minutes early`,
          inline: false,
        });
        embed.setColor(0xFFA500);
      }

      logger.info(`Employee ${employee.employeeId} signed out at ${signOutTime}`);

      return interaction.editReply({ embeds: [embed] });

    } catch (error) {
      logger.error('Error in signout command:', error);
      return interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xFF0000)
            .setTitle('❌ Error')
            .setDescription('An error occurred while signing out. Please try again.')
            .setTimestamp()
        ],
      });
    }
  },
};
