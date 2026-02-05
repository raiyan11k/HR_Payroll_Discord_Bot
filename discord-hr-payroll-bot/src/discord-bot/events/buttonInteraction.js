/**
 * Button Interaction Handler
 * Handles all button interactions for the bot
 */

const { EmbedBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require('discord.js');
const { Employee, LeaveRequest, Attendance, WorkUpdate } = require('../../shared/models');
const { LeaveService, AttendanceService, EmployeeService } = require('../../shared/services');
const { ROLES, hasPermission, PERMISSIONS } = require('../../shared/constants/roles');
const { LEAVE_TYPE_CONFIG, LEAVE_STATUS } = require('../../shared/constants/leave');
const { formatDate } = require('../../shared/utils/dateUtils');
const logger = require('../../shared/utils/logger');

// Import leave command for interactive calendar handlers
const leaveCommand = require('../commands/leave/leave');

// Import date picker utility
const datePicker = require('../utils/datePicker');

// Import commands that use date picker
const teamupdatesCommand = require('../commands/updates/teamupdates');
const myupdatesCommand = require('../commands/updates/myupdates');
const hrAttendanceCommand = require('../commands/admin/hr-attendance');
const announceCommand = require('../commands/admin/announce');

module.exports = {
  name: 'interactionCreate',

  async execute(interaction) {
    // Handle string select menus for leave calendar
    if (interaction.isStringSelectMenu()) {
      const customId = interaction.customId;
      logger.debug(`Select menu interaction: ${customId}`);
      
      // Handle legacy leave calendar menus
      if (customId.startsWith('leave_from_month:') || 
          customId.startsWith('leave_from_day:') ||
          customId.startsWith('leave_to_month:') ||
          customId.startsWith('leave_to_day:')) {
        logger.debug('Routing to leave command handler');
        return leaveCommand.handleComponent(interaction);
      }
      
      // Handle generic date picker interactions
      if (datePicker.isDatePickerInteraction(customId)) {
        return this.handleDatePickerSelect(interaction);
      }
    }

    if (!interaction.isButton()) return;

    const customId = interaction.customId;

    // Handle leave calendar buttons
    if (customId.startsWith('leave_confirm:') || customId.startsWith('leave_cancel:')) {
      return leaveCommand.handleComponent(interaction);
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

    // Leave approval buttons
    if (customId.startsWith('leave_approve_')) {
      return this.handleLeaveApprove(interaction, actor, auditInfo);
    }

    if (customId.startsWith('leave_reject_')) {
      return this.handleLeaveRejectModal(interaction);
    }

    // Work update acknowledgment
    if (customId.startsWith('update_ack_')) {
      return this.handleUpdateAcknowledge(interaction, actor, auditInfo);
    }

    // Attendance buttons
    if (customId === 'quick_signin') {
      return this.handleQuickSignIn(interaction, actor, auditInfo);
    }

    if (customId === 'quick_signout') {
      return this.handleQuickSignOut(interaction, actor, auditInfo);
    }
  },

  async handleLeaveApprove(interaction, actor, auditInfo) {
    // Check permissions
    if (![ROLES.SUPER_ADMIN, ROLES.HR_ADMIN, ROLES.MANAGER].includes(actor.role)) {
      return interaction.reply({
        content: '❌ You do not have permission to approve leaves.',
        ephemeral: true,
      });
    }

    const requestId = interaction.customId.replace('leave_approve_', '');

    await interaction.deferUpdate();

    try {
      const leave = await LeaveService.approveLeave(requestId, actor._id, '', auditInfo);
      const employee = await Employee.findById(leave.employee);
      const config = LEAVE_TYPE_CONFIG[leave.leaveType] || {};

      const embed = new EmbedBuilder()
        .setTitle('✅ Leave Request Approved')
        .setColor('#00ff00')
        .addFields(
          { name: 'Request ID', value: requestId, inline: true },
          { name: 'Employee', value: employee.fullName, inline: true },
          { name: 'Leave Type', value: config.name || leave.leaveType, inline: true },
          { name: 'Dates', value: `${formatDate(leave.fromDate)} to ${formatDate(leave.toDate)}`, inline: true },
          { name: 'Days', value: leave.numberOfDays.toString(), inline: true },
          { name: 'Approved By', value: actor.fullName, inline: true }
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
                .setTitle('✅ Your Leave Request Approved!')
                .setColor('#00ff00')
                .addFields(
                  { name: 'Leave Type', value: config.name || leave.leaveType, inline: true },
                  { name: 'Dates', value: `${formatDate(leave.fromDate)} to ${formatDate(leave.toDate)}`, inline: true }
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

  async handleLeaveRejectModal(interaction) {
    // Check permissions
    const actor = await Employee.findByDiscordId(interaction.user.id);
    if (![ROLES.SUPER_ADMIN, ROLES.HR_ADMIN, ROLES.MANAGER].includes(actor.role)) {
      return interaction.reply({
        content: '❌ You do not have permission to reject leaves.',
        ephemeral: true,
      });
    }

    const requestId = interaction.customId.replace('leave_reject_', '');

    // Show modal for rejection reason
    const modal = new ModalBuilder()
      .setCustomId(`leave_reject_confirm_${requestId}`)
      .setTitle('Reject Leave Request');

    const reasonInput = new TextInputBuilder()
      .setCustomId('rejection_reason')
      .setLabel('Rejection Reason')
      .setStyle(TextInputStyle.Paragraph)
      .setPlaceholder('Enter the reason for rejecting this leave request...')
      .setRequired(true)
      .setMinLength(10)
      .setMaxLength(500);

    const actionRow = new ActionRowBuilder().addComponents(reasonInput);
    modal.addComponents(actionRow);

    await interaction.showModal(modal);
  },

  async handleUpdateAcknowledge(interaction, actor, auditInfo) {
    // Check permissions
    if (![ROLES.SUPER_ADMIN, ROLES.HR_ADMIN, ROLES.MANAGER].includes(actor.role)) {
      return interaction.reply({
        content: '❌ You do not have permission to acknowledge updates.',
        ephemeral: true,
      });
    }

    const updateId = interaction.customId.replace('update_ack_', '');

    await interaction.deferUpdate();

    try {
      const update = await WorkUpdate.findById(updateId);
      if (!update) {
        return interaction.followUp({
          content: '❌ Work update not found.',
          ephemeral: true,
        });
      }

      // Check if already acknowledged
      const alreadyAcked = update.acknowledgements?.some(
        ack => ack.acknowledgedBy.toString() === actor._id.toString()
      );

      if (alreadyAcked) {
        return interaction.followUp({
          content: '✅ You have already acknowledged this update.',
          ephemeral: true,
        });
      }

      // Add acknowledgement
      if (!update.acknowledgements) update.acknowledgements = [];
      update.acknowledgements.push({
        acknowledgedBy: actor._id,
        acknowledgedAt: new Date(),
      });
      await update.save();

      // Update the button to show acknowledged
      const employee = await Employee.findById(update.employee);
      const originalEmbed = interaction.message.embeds[0];

      const updatedEmbed = EmbedBuilder.from(originalEmbed)
        .addFields({
          name: '✅ Acknowledged by',
          value: actor.fullName,
          inline: true,
        });

      await interaction.editReply({
        embeds: [updatedEmbed],
        components: [], // Remove the button
      });

      // Notify the employee
      if (employee.discordId) {
        try {
          const user = await interaction.client.users.fetch(employee.discordId);
          await user.send({
            content: `✅ Your work update from ${formatDate(update.date)} has been acknowledged by ${actor.fullName}.`,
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

  async handleQuickSignIn(interaction, actor, auditInfo) {
    await interaction.deferReply({ ephemeral: true });

    try {
      const attendance = await AttendanceService.signIn(
        actor._id,
        {
          discordMessageId: interaction.message.id,
        },
        auditInfo
      );

      const embed = new EmbedBuilder()
        .setTitle('✅ Signed In Successfully!')
        .setColor('#00ff00')
        .addFields(
          { name: 'Time', value: new Date().toLocaleTimeString(), inline: true },
          { name: 'Status', value: attendance.isLateArrival ? '⏰ Late' : '✅ On Time', inline: true }
        )
        .setTimestamp();

      if (attendance.isLateArrival) {
        embed.addFields({
          name: 'Late By',
          value: `${attendance.lateArrivalMinutes} minutes`,
          inline: true,
        });
      }

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      await interaction.editReply({
        content: `❌ Error: ${error.message}`,
      });
    }
  },

  async handleQuickSignOut(interaction, actor, auditInfo) {
    await interaction.deferReply({ ephemeral: true });

    try {
      const attendance = await AttendanceService.signOut(
        actor._id,
        {
          discordMessageId: interaction.message.id,
        },
        auditInfo
      );

      const embed = new EmbedBuilder()
        .setTitle('✅ Signed Out Successfully!')
        .setColor('#ff9900')
        .addFields(
          { name: 'Sign Out Time', value: attendance.signOutTime.toLocaleTimeString(), inline: true },
          { name: 'Total Hours', value: ((attendance.totalWorkMinutes || 0) / 60).toFixed(2), inline: true }
        )
        .setTimestamp();

      if (attendance.isEarlyDeparture) {
        embed.addFields({
          name: 'Early By',
          value: `${attendance.earlyDepartureMinutes} minutes`,
          inline: true,
        });
      }

      if (attendance.overtimeMinutes > 0) {
        embed.addFields({
          name: '⚡ Overtime',
          value: `${(attendance.overtimeMinutes / 60).toFixed(1)} hours`,
          inline: true,
        });
      }

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      await interaction.editReply({
        content: `❌ Error: ${error.message}`,
      });
    }
  },

  /**
   * Handle date picker select menu interactions
   */
  async handleDatePickerSelect(interaction) {
    const customId = interaction.customId;
    const sessionKey = datePicker.extractSessionKey(customId);
    const session = datePicker.getSession(sessionKey);
    
    if (!session || session.userId !== interaction.user.id) {
      return interaction.reply({
        content: '❌ This selection has expired. Please run the command again.',
        ephemeral: true,
      });
    }
    
    await interaction.deferUpdate();
    
    try {
      if (customId.startsWith('datepicker_month:')) {
        // Month selected, show day picker
        const result = datePicker.handleMonthSelection(sessionKey, interaction.values[0]);
        
        if (result.error) {
          return interaction.editReply({
            content: `❌ ${result.message}`,
            embeds: [],
            components: [],
          });
        }
        
        return interaction.editReply({
          embeds: [result.embed],
          components: result.components,
        });
        
      } else if (customId.startsWith('datepicker_day:')) {
        // Day selected, process the date
        const result = datePicker.handleDaySelection(sessionKey, interaction.values[0]);
        
        if (!result) {
          return interaction.editReply({
            content: '❌ Session expired. Please run the command again.',
            embeds: [],
            components: [],
          });
        }
        
        // Route to the appropriate command handler based on commandName
        const commandName = result.session.commandName;
        
        switch (commandName) {
          case 'teamupdates':
            return teamupdatesCommand.handleDateSelected(interaction, result);
          case 'myupdates':
            return myupdatesCommand.handleDateSelected(interaction, result);
          case 'hr-attendance-summary':
          case 'hr-attendance-mark':
          case 'hr-attendance-late':
            return hrAttendanceCommand.handleDateSelected(interaction, result);
          case 'announce-holiday':
            return announceCommand.handleDateSelected(interaction, result);
          default:
            logger.error(`Unknown date picker command: ${commandName}`);
            return interaction.editReply({
              content: '❌ Unknown command. Please try again.',
              embeds: [],
              components: [],
            });
        }
      }
    } catch (error) {
      logger.error('Error in date picker handler:', error);
      return interaction.editReply({
        content: '❌ An error occurred. Please try again.',
        embeds: [],
        components: [],
      });
    }
  },
};
