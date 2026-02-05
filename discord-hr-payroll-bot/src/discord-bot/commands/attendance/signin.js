/**
 * Sign In Command
 * /signin - Clock in for the day
 */

const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { Employee, Attendance, AuditLog } = require('../../../shared/models');
const { AttendanceService } = require('../../../shared/services');
const { ATTENDANCE_STATUS, SIGN_TYPE, ATTENDANCE_STATUS_DISPLAY } = require('../../../shared/constants/attendance');
const { formatTime, formatDate, startOfDay } = require('../../../shared/utils/dateUtils');
const logger = require('../../../shared/utils/logger');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('signin')
    .setDescription('Clock in for the day')
    .addStringOption(option =>
      option
        .setName('note')
        .setDescription('Optional note (e.g., WFH, client site)')
        .setRequired(false)
    ),

  cooldown: 30, // 30 seconds cooldown

  async execute(interaction) {
    await interaction.deferReply({ ephemeral: true });

    try {
      const discordId = interaction.user.id;
      const note = interaction.options.getString('note');

      // Find employee by Discord ID
      const employee = await Employee.findByDiscordId(discordId);
      
      if (!employee) {
        return interaction.editReply({
          embeds: [
            new EmbedBuilder()
              .setColor(0xFF0000)
              .setTitle('❌ Not Registered')
              .setDescription('Your Discord account is not linked to an employee profile.\nPlease contact HR to link your account.')
              .setTimestamp()
          ],
        });
      }

      const today = startOfDay();
      
      // Get or create today's attendance record
      let attendance = await Attendance.findOne({
        employee: employee._id,
        date: today,
      });

      // Check if already signed in today
      if (attendance && attendance.signLogs.some(log => log.type === SIGN_TYPE.SIGN_IN)) {
        const firstSignIn = attendance.signLogs.find(log => log.type === SIGN_TYPE.SIGN_IN);
        
        return interaction.editReply({
          embeds: [
            new EmbedBuilder()
              .setColor(0xFFA500)
              .setTitle('⚠️ Already Signed In')
              .setDescription(`You have already signed in today at **${formatTime(firstSignIn.timestamp)}**`)
              .addFields(
                { name: 'Status', value: ATTENDANCE_STATUS_DISPLAY[attendance.status]?.label || 'Present', inline: true },
                { name: 'Date', value: formatDate(today), inline: true }
              )
              .setTimestamp()
          ],
        });
      }

      // Create new attendance record if doesn't exist
      if (!attendance) {
        attendance = new Attendance({
          employee: employee._id,
          date: today,
          status: ATTENDANCE_STATUS.PRESENT,
        });
      }

      // Use AttendanceService to handle sign-in (respects late counting setting)
      const signInTime = new Date();
      const config = await AttendanceService.getWorkConfig();
      
      // Add sign in log
      attendance.addSignLog(SIGN_TYPE.SIGN_IN, {
        note,
        timestamp: signInTime,
      });

      // Check for late arrival (only if late counting is enabled)
      let isLate = false;
      let lateMinutes = 0;
      
      if (config.lateCountingEnabled) {
        const workStart = new Date(today);
        const [startHour, startMin] = config.workStartTime.split(':').map(Number);
        workStart.setHours(startHour, startMin + config.graceMinutesLateArrival, 0, 0);
        
        if (signInTime > workStart && !attendance.firstSignIn) {
          isLate = true;
          lateMinutes = Math.floor((signInTime - workStart) / (1000 * 60));
          attendance.isLateArrival = true;
          attendance.lateArrivalMinutes = lateMinutes;
        }
      }

      await attendance.save();

      // Log audit
      await AuditLog.log({
        action: 'sign_in',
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
          command: 'signin',
        },
        metadata: { note, signInTime },
      });

      // Build response embed
      const embed = new EmbedBuilder()
        .setColor(0x00FF00)
        .setTitle('✅ Signed In Successfully')
        .setDescription(`Good morning, **${employee.firstName}**! Have a productive day!`)
        .addFields(
          { name: '⏰ Time', value: formatTime(signInTime), inline: true },
          { name: '📅 Date', value: formatDate(today), inline: true },
          { name: '🏢 Status', value: note || 'Office', inline: true }
        )
        .setTimestamp()
        .setFooter({ text: `Employee ID: ${employee.employeeId}` });

      if (isLate) {
        embed.addFields({
          name: '⚠️ Late Arrival',
          value: `You are ${lateMinutes} minutes late`,
          inline: false,
        });
        embed.setColor(0xFFA500);
      }

      logger.info(`Employee ${employee.employeeId} signed in at ${signInTime}`);

      return interaction.editReply({ embeds: [embed] });

    } catch (error) {
      logger.error('Error in signin command:', error);
      return interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xFF0000)
            .setTitle('❌ Error')
            .setDescription('An error occurred while signing in. Please try again.')
            .setTimestamp()
        ],
      });
    }
  },
};
