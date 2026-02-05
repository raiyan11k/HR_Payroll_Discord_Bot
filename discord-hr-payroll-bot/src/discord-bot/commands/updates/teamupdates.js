/**
 * Team Updates Command (Manager Only)
 * /teamupdates - View team work updates with interactive date picker
 */

const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { Employee, WorkUpdate } = require('../../../shared/models');
const { ROLES, hasPermission, PERMISSIONS } = require('../../../shared/constants/roles');
const { formatDate, startOfDay, endOfDay } = require('../../../shared/utils/dateUtils');
const logger = require('../../../shared/utils/logger');
const datePicker = require('../../utils/datePicker');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('teamupdates')
    .setDescription('View your team\'s work updates (Managers only)'),

  cooldown: 15,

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

      // Check permission
      if (!hasPermission(employee.role, PERMISSIONS.WORK_UPDATE_VIEW_TEAM)) {
        return interaction.editReply({
          embeds: [
            new EmbedBuilder()
              .setColor(0xFF0000)
              .setTitle('❌ Permission Denied')
              .setDescription('You do not have permission to view team updates.')
              .setTimestamp()
          ],
        });
      }

      // Show date picker
      const { embed, components, sessionKey } = datePicker.createDatePicker({
        commandName: 'teamupdates',
        userId: discordId,
        title: '👥 Team Updates',
        description: 'Select a date to view your team\'s work updates.\n\n📅 **Pick a month first, then a day.**',
        allowPast: true,
        metadata: { employeeId: employee._id.toString() },
      });

      return interaction.editReply({ embeds: [embed], components });

    } catch (error) {
      logger.error('Error in teamupdates command:', error);
      return interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xFF0000)
            .setTitle('❌ Error')
            .setDescription('An error occurred while starting team updates viewer.')
            .setTimestamp()
        ],
      });
    }
  },

  /**
   * Handle when a date is selected from the date picker
   */
  async handleDateSelected(interaction, result) {
    try {
      const { date, formattedDate, session } = result;
      const employeeId = session.metadata.employeeId;

      const employee = await Employee.findById(employeeId);
      if (!employee) {
        return interaction.editReply({
          content: '❌ Employee not found.',
          embeds: [],
          components: [],
        });
      }

      const start = startOfDay(date);
      const end = endOfDay(date);

      // Get team members
      const teamMembers = await Employee.findTeamMembers(employee._id);
      
      if (teamMembers.length === 0) {
        return interaction.editReply({
          embeds: [
            new EmbedBuilder()
              .setColor(0xFFA500)
              .setTitle('👥 Team Updates')
              .setDescription('You have no team members reporting to you.')
              .setTimestamp()
          ],
          components: [],
        });
      }

      const teamIds = teamMembers.map(m => m._id);

      // Get updates
      const updates = await WorkUpdate.find({
        employee: { $in: teamIds },
        date: { $gte: start, $lte: end },
      }).populate('employee', 'firstName lastName employeeId');

      // Create response
      const embed = new EmbedBuilder()
        .setColor(0x0099FF)
        .setTitle('👥 Team Updates')
        .setDescription(`**${formatDate(date)}** - ${teamMembers.length} team member(s)`)
        .setTimestamp();

      // Group by employee
      const updatesByEmployee = {};
      teamMembers.forEach(member => {
        updatesByEmployee[member._id.toString()] = {
          name: `${member.firstName} ${member.lastName}`,
          employeeId: member.employeeId,
          update: null,
        };
      });

      updates.forEach(update => {
        const empId = update.employee._id.toString();
        if (updatesByEmployee[empId]) {
          updatesByEmployee[empId].update = update;
        }
      });

      // Build fields
      let submittedCount = 0;
      Object.values(updatesByEmployee).forEach(emp => {
        if (emp.update) {
          submittedCount++;
          embed.addFields({
            name: `✅ ${emp.name} (${emp.employeeId})`,
            value: emp.update.description.substring(0, 500) + 
                   (emp.update.project ? `\n📁 ${emp.update.project}` : ''),
            inline: false,
          });
        } else {
          embed.addFields({
            name: `❌ ${emp.name} (${emp.employeeId})`,
            value: '_No update submitted_',
            inline: true,
          });
        }
      });

      embed.setFooter({ 
        text: `Submitted: ${submittedCount}/${teamMembers.length}` 
      });

      return interaction.editReply({ embeds: [embed], components: [] });

    } catch (error) {
      logger.error('Error in teamupdates handleDateSelected:', error);
      return interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xFF0000)
            .setTitle('❌ Error')
            .setDescription('An error occurred while fetching team updates.')
            .setTimestamp()
        ],
        components: [],
      });
    }
  },
};