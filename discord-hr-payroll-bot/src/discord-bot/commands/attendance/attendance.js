/**
 * Attendance History Command
 * /attendance [month] - View attendance history
 */

const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { Employee, Attendance } = require('../../../shared/models');
const { ATTENDANCE_STATUS_DISPLAY } = require('../../../shared/constants/attendance');
const { startOfMonth, endOfMonth, formatDate, getMonthName, formatMinutesToHours } = require('../../../shared/utils/dateUtils');
const logger = require('../../../shared/utils/logger');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('attendance')
    .setDescription('View your attendance history')
    .addIntegerOption(option =>
      option
        .setName('month')
        .setDescription('Month (1-12, default: current month)')
        .setRequired(false)
        .setMinValue(1)
        .setMaxValue(12)
    )
    .addIntegerOption(option =>
      option
        .setName('year')
        .setDescription('Year (default: current year)')
        .setRequired(false)
        .setMinValue(2020)
        .setMaxValue(2030)
    ),

  cooldown: 15,

  async execute(interaction) {
    await interaction.deferReply({ ephemeral: true });

    try {
      const discordId = interaction.user.id;
      const now = new Date();
      const month = interaction.options.getInteger('month') || (now.getMonth() + 1);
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

      // Get attendance for the month
      const start = startOfMonth(month, year);
      const end = endOfMonth(month, year);

      const attendances = await Attendance.find({
        employee: employee._id,
        date: { $gte: start, $lte: end },
      }).sort({ date: 1 });

      // Calculate statistics
      const stats = {
        present: 0,
        absent: 0,
        halfDay: 0,
        onLeave: 0,
        wfh: 0,
        lateArrivals: 0,
        earlyDepartures: 0,
        totalWorkMinutes: 0,
      };

      attendances.forEach(att => {
        switch (att.status) {
          case 'present': stats.present++; break;
          case 'absent': stats.absent++; break;
          case 'half_day': stats.halfDay++; break;
          case 'on_leave': stats.onLeave++; break;
          case 'wfh': stats.wfh++; break;
        }
        if (att.isLateArrival) stats.lateArrivals++;
        if (att.isEarlyDeparture) stats.earlyDepartures++;
        stats.totalWorkMinutes += att.effectiveWorkMinutes || 0;
      });

      const embed = new EmbedBuilder()
        .setColor(0x0099FF)
        .setTitle(`📊 Attendance Report - ${getMonthName(month)} ${year}`)
        .setDescription(`**${employee.fullName}** (${employee.employeeId})`)
        .addFields(
          { name: '✅ Present', value: `${stats.present} days`, inline: true },
          { name: '❌ Absent', value: `${stats.absent} days`, inline: true },
          { name: '🌓 Half Day', value: `${stats.halfDay} days`, inline: true },
          { name: '🏖️ On Leave', value: `${stats.onLeave} days`, inline: true },
          { name: '🏠 WFH', value: `${stats.wfh} days`, inline: true },
          { name: '⏱️ Total Hours', value: formatMinutesToHours(stats.totalWorkMinutes), inline: true }
        )
        .setTimestamp()
        .setFooter({ text: `Period: ${formatDate(start)} - ${formatDate(end)}` });

      // Add warnings if any
      if (stats.lateArrivals > 0 || stats.earlyDepartures > 0) {
        embed.addFields({
          name: '⚠️ Flags',
          value: `Late Arrivals: ${stats.lateArrivals}\nEarly Departures: ${stats.earlyDepartures}`,
          inline: false,
        });
      }

      // Show recent entries (last 10)
      if (attendances.length > 0) {
        const recentEntries = attendances.slice(-10).reverse();
        const entriesText = recentEntries.map(att => {
          const statusInfo = ATTENDANCE_STATUS_DISPLAY[att.status] || { emoji: '❓', label: 'Unknown' };
          const dateStr = formatDate(att.date, 'DD MMM (ddd)');
          const hours = att.effectiveWorkMinutes > 0 ? ` - ${formatMinutesToHours(att.effectiveWorkMinutes)}` : '';
          return `${statusInfo.emoji} ${dateStr}: ${statusInfo.label}${hours}`;
        }).join('\n');

        embed.addFields({
          name: '📅 Recent Entries',
          value: entriesText || 'No entries',
          inline: false,
        });
      }

      return interaction.editReply({ embeds: [embed] });

    } catch (error) {
      logger.error('Error in attendance command:', error);
      return interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xFF0000)
            .setTitle('❌ Error')
            .setDescription('An error occurred while fetching attendance history.')
            .setTimestamp()
        ],
      });
    }
  },
};
