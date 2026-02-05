/**
 * Profile Command
 * /profile - View your employee profile
 */

const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { Employee } = require('../../../shared/models');
const { formatDate } = require('../../../shared/utils/dateUtils');
const logger = require('../../../shared/utils/logger');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('profile')
    .setDescription('View your employee profile'),

  cooldown: 10,

  async execute(interaction) {
    await interaction.deferReply({ ephemeral: true });

    try {
      const discordId = interaction.user.id;

      // Find employee with populated fields
      const employee = await Employee.findByDiscordId(discordId)
        .populate('department', 'name')
        .populate('designation', 'title')
        .populate('reportingManager', 'firstName lastName');
      
      if (!employee) {
        return interaction.editReply({
          embeds: [
            new EmbedBuilder()
              .setColor(0xFF0000)
              .setTitle('❌ Not Registered')
              .setDescription('Your Discord account is not linked to an employee profile.\n\nPlease contact HR to link your account.')
              .setTimestamp()
          ],
        });
      }

      // Calculate tenure
      const joinDate = new Date(employee.joinDate);
      const now = new Date();
      const tenureYears = Math.floor((now - joinDate) / (365.25 * 24 * 60 * 60 * 1000));
      const tenureMonths = Math.floor(((now - joinDate) % (365.25 * 24 * 60 * 60 * 1000)) / (30.44 * 24 * 60 * 60 * 1000));
      const tenureText = tenureYears > 0 
        ? `${tenureYears} year(s), ${tenureMonths} month(s)`
        : `${tenureMonths} month(s)`;

      const embed = new EmbedBuilder()
        .setColor(0x0099FF)
        .setTitle('👤 Employee Profile')
        .setThumbnail(employee.profilePhoto || interaction.user.displayAvatarURL())
        .addFields(
          { name: '📛 Name', value: employee.fullName, inline: true },
          { name: '🆔 Employee ID', value: employee.employeeId, inline: true },
          { name: '📧 Email', value: employee.email, inline: true },
          { name: '🏢 Department', value: employee.department?.name || 'N/A', inline: true },
          { name: '💼 Designation', value: employee.designation?.title || 'N/A', inline: true },
          { name: '👔 Role', value: employee.role.replace('_', ' ').toUpperCase(), inline: true },
          { name: '📅 Join Date', value: formatDate(employee.joinDate), inline: true },
          { name: '⏳ Tenure', value: tenureText, inline: true },
          { name: '📋 Employment Type', value: employee.employmentType.replace('_', ' ').toUpperCase(), inline: true }
        )
        .setTimestamp()
        .setFooter({ text: 'Contact HR to update your profile' });

      if (employee.reportingManager) {
        embed.addFields({
          name: '👤 Reporting Manager',
          value: `${employee.reportingManager.firstName} ${employee.reportingManager.lastName}`,
          inline: true,
        });
      }

      // Add leave balance summary
      const currentYear = new Date().getFullYear();
      const leaveBalances = employee.leaveBalances.filter(lb => lb.year === currentYear);
      
      if (leaveBalances.length > 0) {
        const balanceText = leaveBalances.map(lb => {
          const remaining = lb.totalQuota + lb.carryForward - lb.used - lb.pending;
          return `${lb.leaveType.toUpperCase()}: ${remaining}/${lb.totalQuota}`;
        }).join(' | ');

        embed.addFields({
          name: '🏖️ Leave Balance',
          value: balanceText,
          inline: false,
        });
      }

      return interaction.editReply({ embeds: [embed] });

    } catch (error) {
      logger.error('Error in profile command:', error);
      return interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xFF0000)
            .setTitle('❌ Error')
            .setDescription('An error occurred while fetching your profile.')
            .setTimestamp()
        ],
      });
    }
  },
};
