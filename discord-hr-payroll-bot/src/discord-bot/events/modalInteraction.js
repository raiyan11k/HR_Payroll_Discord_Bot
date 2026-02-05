/**
 * Modal Interaction Handler
 * Handles all modal submissions for the bot
 */

const { EmbedBuilder } = require('discord.js');
const { Employee, LeaveRequest, WorkUpdate } = require('../../shared/models');
const { LeaveService, WorkUpdateService } = require('../../shared/services');
const { ROLES } = require('../../shared/constants/roles');
const { LEAVE_TYPE_CONFIG } = require('../../shared/constants/leave');
const { formatDate } = require('../../shared/utils/dateUtils');

// Import leave command for interactive calendar handlers
const leaveCommand = require('../commands/leave/leave');

module.exports = {
  name: 'interactionCreate',

  async execute(interaction) {
    if (!interaction.isModalSubmit()) return;

    const customId = interaction.customId;

    // Handle leave calendar reason modal
    if (customId.startsWith('leave_reason:')) {
      return leaveCommand.handleModal(interaction);
    }

    // Get actor
    const actor = await Employee.findByDiscordId(interaction.user.id);
    if (!actor) {
      return interaction.reply({
        content: '❌ You are not registered in the system.',
        ephemeral: true,
      });
    }

    const auditInfo = {
      performedBy: actor._id,
      performedByName: actor.fullName,
      performedByRole: actor.role,
      source: 'discord',
    };

    // Leave rejection modal
    if (customId.startsWith('leave_reject_confirm_')) {
      return this.handleLeaveRejectConfirm(interaction, actor, auditInfo);
    }

    // Work update submission modal
    if (customId === 'work_update_submit') {
      return this.handleWorkUpdateSubmit(interaction, actor, auditInfo);
    }

    // Leave request modal (for quick apply)
    if (customId.startsWith('leave_apply_')) {
      return this.handleLeaveApply(interaction, actor, auditInfo);
    }
  },

  async handleLeaveRejectConfirm(interaction, actor, auditInfo) {
    const requestId = interaction.customId.replace('leave_reject_confirm_', '');
    const reason = interaction.fields.getTextInputValue('rejection_reason');

    await interaction.deferUpdate();

    try {
      const leave = await LeaveService.rejectLeave(requestId, actor._id, reason, auditInfo);
      const employee = await Employee.findById(leave.employee);
      const config = LEAVE_TYPE_CONFIG[leave.leaveType] || {};

      const embed = new EmbedBuilder()
        .setTitle('❌ Leave Request Rejected')
        .setColor('#ff0000')
        .addFields(
          { name: 'Request ID', value: requestId, inline: true },
          { name: 'Employee', value: employee.fullName, inline: true },
          { name: 'Leave Type', value: config.name || leave.leaveType, inline: true },
          { name: 'Dates', value: `${formatDate(leave.fromDate)} to ${formatDate(leave.toDate)}`, inline: true },
          { name: 'Rejected By', value: actor.fullName, inline: true },
          { name: 'Reason', value: reason, inline: false }
        )
        .setTimestamp();

      // Update the original message
      await interaction.editReply({ embeds: [embed], components: [] });

      // Notify employee
      if (employee.discordId) {
        try {
          const user = await interaction.client.users.fetch(employee.discordId);
          await user.send({
            embeds: [
              new EmbedBuilder()
                .setTitle('❌ Your Leave Request Rejected')
                .setColor('#ff0000')
                .addFields(
                  { name: 'Leave Type', value: config.name || leave.leaveType, inline: true },
                  { name: 'Dates', value: `${formatDate(leave.fromDate)} to ${formatDate(leave.toDate)}`, inline: true },
                  { name: 'Reason', value: reason, inline: false }
                )
                .setTimestamp(),
            ],
          });
        } catch (err) {
          // Could not DM
        }
      }
    } catch (error) {
      await interaction.followUp({
        content: `❌ Error: ${error.message}`,
        ephemeral: true,
      });
    }
  },

  async handleWorkUpdateSubmit(interaction, actor, auditInfo) {
    const tasksCompleted = interaction.fields.getTextInputValue('tasks_completed');
    const tasksPlanned = interaction.fields.getTextInputValue('tasks_planned');
    const blockers = interaction.fields.getTextInputValue('blockers') || '';
    const notes = interaction.fields.getTextInputValue('notes') || '';

    await interaction.deferReply({ ephemeral: true });

    try {
      // Parse tasks (one per line)
      const completedTasks = tasksCompleted.split('\n').filter(t => t.trim()).map(t => ({
        description: t.trim(),
        status: 'completed',
      }));

      const plannedTasks = tasksPlanned.split('\n').filter(t => t.trim()).map(t => ({
        description: t.trim(),
        status: 'planned',
      }));

      const update = await WorkUpdateService.submitUpdate(
        actor._id,
        {
          tasksCompleted: completedTasks,
          tasksPlanned: plannedTasks,
          blockers: blockers ? blockers.split('\n').filter(b => b.trim()) : [],
          notes,
        },
        auditInfo
      );

      const embed = new EmbedBuilder()
        .setTitle('✅ Work Update Submitted')
        .setColor('#00ff00')
        .addFields(
          { name: '✅ Completed Tasks', value: completedTasks.length.toString(), inline: true },
          { name: '📋 Planned Tasks', value: plannedTasks.length.toString(), inline: true },
          { name: '🚧 Blockers', value: (update.blockers?.length || 0).toString(), inline: true }
        )
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });

      // Post to updates channel if configured
      const { SettingsService } = require('../../shared/services');
      const channelId = await SettingsService.getValue('discord_updates_channel');

      if (channelId) {
        const channel = await interaction.client.channels.fetch(channelId);
        if (channel) {
          const updateEmbed = new EmbedBuilder()
            .setTitle(`📝 Work Update - ${actor.fullName}`)
            .setColor('#0099ff')
            .addFields(
              { name: '✅ Completed Today', value: completedTasks.map(t => `• ${t.description}`).join('\n') || 'None', inline: false },
              { name: '📋 Planned Tomorrow', value: plannedTasks.map(t => `• ${t.description}`).join('\n') || 'None', inline: false }
            )
            .setTimestamp();

          if (blockers) {
            updateEmbed.addFields({
              name: '🚧 Blockers',
              value: blockers.split('\n').map(b => `• ${b.trim()}`).join('\n'),
              inline: false,
            });
          }

          const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
          const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId(`update_ack_${update._id}`)
              .setLabel('Acknowledge')
              .setStyle(ButtonStyle.Primary)
              .setEmoji('✅')
          );

          await channel.send({ embeds: [updateEmbed], components: [row] });
        }
      }
    } catch (error) {
      await interaction.editReply({
        content: `❌ Error: ${error.message}`,
      });
    }
  },

  async handleLeaveApply(interaction, actor, auditInfo) {
    const leaveType = interaction.customId.replace('leave_apply_', '');
    const fromDate = interaction.fields.getTextInputValue('from_date');
    const toDate = interaction.fields.getTextInputValue('to_date');
    const reason = interaction.fields.getTextInputValue('reason');
    const halfDay = interaction.fields.getTextInputValue('half_day')?.toLowerCase() === 'yes';

    await interaction.deferReply({ ephemeral: true });

    try {
      const leave = await LeaveService.applyLeave(
        actor._id,
        {
          leaveType,
          fromDate: new Date(fromDate),
          toDate: new Date(toDate),
          reason,
          isHalfDay: halfDay,
        },
        auditInfo
      );

      const config = LEAVE_TYPE_CONFIG[leaveType] || {};

      const embed = new EmbedBuilder()
        .setTitle('✅ Leave Request Submitted')
        .setColor('#00ff00')
        .addFields(
          { name: 'Request ID', value: leave.requestId, inline: true },
          { name: 'Type', value: config.name || leaveType, inline: true },
          { name: 'Status', value: '⏳ PENDING', inline: true },
          { name: 'From', value: formatDate(leave.fromDate), inline: true },
          { name: 'To', value: formatDate(leave.toDate), inline: true },
          { name: 'Days', value: leave.numberOfDays.toString(), inline: true },
          { name: 'Reason', value: reason, inline: false }
        )
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });

      // Notify manager/HR
      const { SettingsService } = require('../../shared/services');
      const channelId = await SettingsService.getValue('discord_leave_channel');

      if (channelId) {
        const channel = await interaction.client.channels.fetch(channelId);
        if (channel) {
          const requestEmbed = new EmbedBuilder()
            .setTitle(`🌴 New Leave Request - ${leave.requestId}`)
            .setColor('#ff9900')
            .addFields(
              { name: 'Employee', value: actor.fullName, inline: true },
              { name: 'Type', value: config.name || leaveType, inline: true },
              { name: 'Days', value: leave.numberOfDays.toString(), inline: true },
              { name: 'From', value: formatDate(leave.fromDate), inline: true },
              { name: 'To', value: formatDate(leave.toDate), inline: true },
              { name: 'Reason', value: reason, inline: false }
            )
            .setTimestamp();

          const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
          const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId(`leave_approve_${leave.requestId}`)
              .setLabel('Approve')
              .setStyle(ButtonStyle.Success),
            new ButtonBuilder()
              .setCustomId(`leave_reject_${leave.requestId}`)
              .setLabel('Reject')
              .setStyle(ButtonStyle.Danger)
          );

          await channel.send({ embeds: [requestEmbed], components: [row] });
        }
      }
    } catch (error) {
      await interaction.editReply({
        content: `❌ Error: ${error.message}`,
      });
    }
  },
};
