/**
 * My Updates Command
 * /myupdates - View your work updates with interactive date picker
 */

const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { Employee, WorkUpdate } = require('../../../shared/models');
const { formatDate, startOfDay, endOfDay, startOfMonth, endOfMonth } = require('../../../shared/utils/dateUtils');
const logger = require('../../../shared/utils/logger');
const datePicker = require('../../utils/datePicker');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('myupdates')
    .setDescription('View your work updates'),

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

      // Show date picker
      const { embed, components, sessionKey } = datePicker.createDatePicker({
        commandName: 'myupdates',
        userId: discordId,
        title: '📝 My Updates',
        description: 'Select a date to view your work updates.\n\n📅 **Pick a month first, then a day.**',
        allowPast: true,
        metadata: { 
          employeeId: employee._id.toString(),
          employeeName: employee.fullName,
        },
      });

      return interaction.editReply({ embeds: [embed], components });

    } catch (error) {
      logger.error('Error in myupdates command:', error);
      return interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xFF0000)
            .setTitle('❌ Error')
            .setDescription('An error occurred while starting updates viewer.')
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
      const { employeeId, employeeName } = session.metadata;

      const startDate = startOfDay(date);
      const endDate = endOfDay(date);

      // Get updates
      const updates = await WorkUpdate.find({
        employee: employeeId,
        date: { $gte: startDate, $lte: endDate },
      }).sort({ date: -1 });

      const embed = new EmbedBuilder()
        .setColor(0x0099FF)
        .setTitle('📝 Your Work Updates')
        .setDescription(`**${employeeName}** - ${formatDate(date)}`)
        .setTimestamp()
        .setFooter({ text: `Total: ${updates.length} update(s)` });

      if (updates.length === 0) {
        embed.addFields({
          name: 'No Updates',
          value: 'No work updates found for this date.',
          inline: false,
        });
      } else {
        updates.forEach((update, idx) => {
          const title = updates.length > 1 
            ? `📋 Update ${idx + 1}`
            : `📋 Update`;
          
          let value = update.description.substring(0, 900);
          if (update.project) value += `\n📁 **Project:** ${update.project}`;
          if (update.hoursWorked) value += `\n⏱️ **Hours:** ${update.hoursWorked}h`;
          
          embed.addFields({
            name: title,
            value: value,
            inline: false,
          });
        });
      }

      return interaction.editReply({ embeds: [embed], components: [] });

    } catch (error) {
      logger.error('Error in myupdates handleDateSelected:', error);
      return interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xFF0000)
            .setTitle('❌ Error')
            .setDescription('An error occurred while fetching your updates.')
            .setTimestamp()
        ],
        components: [],
      });
    }
  },
};