/**
 * Work Update Command
 * /update [description] - Log work update
 */

const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { Employee, WorkUpdate, AuditLog } = require('../../../shared/models');
const { formatDate, startOfDay, endOfDay } = require('../../../shared/utils/dateUtils');
const logger = require('../../../shared/utils/logger');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('update')
    .setDescription('Log your daily work update')
    .addStringOption(option =>
      option
        .setName('description')
        .setDescription('What did you work on today?')
        .setRequired(true)
        .setMaxLength(2000)
    )
    .addStringOption(option =>
      option
        .setName('project')
        .setDescription('Project name (optional)')
        .setRequired(false)
    )
    .addNumberOption(option =>
      option
        .setName('hours')
        .setDescription('Hours worked (optional)')
        .setRequired(false)
        .setMinValue(0.5)
        .setMaxValue(24)
    ),

  cooldown: 30,

  async execute(interaction) {
    await interaction.deferReply({ ephemeral: true });

    try {
      const discordId = interaction.user.id;
      const description = interaction.options.getString('description');
      const project = interaction.options.getString('project');
      const hoursWorked = interaction.options.getNumber('hours');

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

      // Check if update already exists for today
      const existingUpdate = await WorkUpdate.findOne({
        employee: employee._id,
        date: { $gte: today, $lte: endOfDay() },
      });

      let workUpdate;
      let isEdit = false;

      if (existingUpdate) {
        // Update existing
        existingUpdate.description = description;
        if (project) existingUpdate.project = project;
        if (hoursWorked) existingUpdate.hoursWorked = hoursWorked;
        workUpdate = await existingUpdate.save();
        isEdit = true;
      } else {
        // Create new
        workUpdate = await WorkUpdate.create({
          employee: employee._id,
          date: today,
          description,
          project,
          hoursWorked,
          submittedVia: 'discord',
          discordChannelId: interaction.channelId,
        });
      }

      // Log audit
      await AuditLog.log({
        action: isEdit ? 'update' : 'create',
        resourceType: 'work_update',
        resourceId: workUpdate._id,
        performedBy: employee._id,
        performedByName: employee.fullName,
        source: 'discord_bot',
        discordContext: {
          userId: discordId,
          channelId: interaction.channelId,
          guildId: interaction.guildId,
          command: 'update',
        },
      });

      const embed = new EmbedBuilder()
        .setColor(0x00FF00)
        .setTitle(isEdit ? '✅ Work Update Modified' : '✅ Work Update Logged')
        .setDescription(`Your work update for **${formatDate(today)}** has been ${isEdit ? 'updated' : 'logged'}.`)
        .addFields(
          { name: '📝 Description', value: description.substring(0, 1000), inline: false }
        )
        .setTimestamp()
        .setFooter({ text: `Employee: ${employee.fullName}` });

      if (project) {
        embed.addFields({ name: '📁 Project', value: project, inline: true });
      }
      if (hoursWorked) {
        embed.addFields({ name: '⏱️ Hours', value: `${hoursWorked}h`, inline: true });
      }

      logger.info(`Work update ${isEdit ? 'updated' : 'created'} by ${employee.employeeId}`);

      return interaction.editReply({ embeds: [embed] });

    } catch (error) {
      logger.error('Error in update command:', error);
      return interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xFF0000)
            .setTitle('❌ Error')
            .setDescription('An error occurred while logging your update.')
            .setTimestamp()
        ],
      });
    }
  },
};
