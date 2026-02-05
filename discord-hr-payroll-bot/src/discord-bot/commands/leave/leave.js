/**
 * Leave Apply Command
 * /leave apply [type] [from] [to] [reason] - Request leave
 */

const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');
const { Employee, LeaveRequest, AuditLog } = require('../../../shared/models');
const { LEAVE_TYPES, LEAVE_TYPE_CONFIG, LEAVE_STATUS } = require('../../../shared/constants/leave');
const { formatDate, getBusinessDaysBetween } = require('../../../shared/utils/dateUtils');
const logger = require('../../../shared/utils/logger');

// Store temporary leave data during interactive selection
const pendingLeaveRequests = new Map();

module.exports = {
  data: new SlashCommandBuilder()
    .setName('leave')
    .setDescription('Leave management commands')
    .addSubcommand(subcommand =>
      subcommand
        .setName('apply')
        .setDescription('Apply for leave (with interactive calendar)')
        .addStringOption(option =>
          option
            .setName('type')
            .setDescription('Type of leave')
            .setRequired(true)
            .addChoices(
              { name: 'Casual Leave (CL)', value: LEAVE_TYPES.CASUAL },
              { name: 'Sick Leave (SL)', value: LEAVE_TYPES.SICK },
              { name: 'Earned Leave (EL)', value: LEAVE_TYPES.EARNED },
              { name: 'Unpaid Leave', value: LEAVE_TYPES.UNPAID }
            )
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('quick')
        .setDescription('Quick leave apply (type dates manually)')
        .addStringOption(option =>
          option
            .setName('type')
            .setDescription('Type of leave')
            .setRequired(true)
            .addChoices(
              { name: 'Casual Leave (CL)', value: LEAVE_TYPES.CASUAL },
              { name: 'Sick Leave (SL)', value: LEAVE_TYPES.SICK },
              { name: 'Earned Leave (EL)', value: LEAVE_TYPES.EARNED },
              { name: 'Unpaid Leave', value: LEAVE_TYPES.UNPAID }
            )
        )
        .addStringOption(option =>
          option
            .setName('from')
            .setDescription('Start date (DD-MM-YYYY)')
            .setRequired(true)
        )
        .addStringOption(option =>
          option
            .setName('to')
            .setDescription('End date (DD-MM-YYYY)')
            .setRequired(true)
        )
        .addStringOption(option =>
          option
            .setName('reason')
            .setDescription('Reason for leave')
            .setRequired(true)
        )
        .addBooleanOption(option =>
          option
            .setName('halfday')
            .setDescription('Is this a half day leave?')
            .setRequired(false)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('history')
        .setDescription('View your leave history')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('balance')
        .setDescription('View your leave balance')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('cancel')
        .setDescription('Cancel a pending leave request')
        .addStringOption(option =>
          option
            .setName('id')
            .setDescription('Leave request ID (e.g., LR2601001)')
            .setRequired(true)
        )
    ),

  cooldown: 10,

  async execute(interaction) {
    const subcommand = interaction.options.getSubcommand();

    switch (subcommand) {
      case 'apply':
        return this.startInteractiveLeave(interaction);
      case 'quick':
        return this.applyLeave(interaction);
      case 'history':
        return this.viewHistory(interaction);
      case 'balance':
        return this.viewBalance(interaction);
      case 'cancel':
        return this.cancelLeave(interaction);
    }
  },

  // Interactive leave apply with calendar-like date picker
  async startInteractiveLeave(interaction) {
    await interaction.deferReply({ ephemeral: true });

    try {
      const discordId = interaction.user.id;
      const leaveType = interaction.options.getString('type');

      // Find employee
      const employee = await Employee.findByDiscordId(discordId)
        .populate('reportingManager', 'firstName lastName discordId');
      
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

      const leaveConfig = LEAVE_TYPE_CONFIG[leaveType];
      const remainingLeave = employee.getRemainingLeave(leaveType);

      // Store pending request data
      const requestKey = `${discordId}-${Date.now()}`;
      pendingLeaveRequests.set(requestKey, {
        discordId,
        leaveType,
        employee: employee._id,
        employeeName: employee.fullName,
        reportingManager: employee.reportingManager?._id,
        fromDate: null,
        toDate: null,
        reason: null,
        isHalfDay: false,
        step: 'from_month',
        createdAt: Date.now(),
      });

      // Clean up old pending requests (older than 10 minutes)
      const now = Date.now();
      for (const [key, data] of pendingLeaveRequests.entries()) {
        if (now - data.createdAt > 10 * 60 * 1000) {
          pendingLeaveRequests.delete(key);
        }
      }

      // Create month selector for FROM date
      const monthOptions = getMonthOptions();
      const monthRow = new ActionRowBuilder()
        .addComponents(
          new StringSelectMenuBuilder()
            .setCustomId(`leave_from_month:${requestKey}`)
            .setPlaceholder('📅 Select START month')
            .addOptions(monthOptions)
        );

      const embed = new EmbedBuilder()
        .setColor(0x0099FF)
        .setTitle('📅 Leave Application')
        .setDescription(`Applying for **${leaveConfig.name}**\n\n**Step 1/4:** Select the **start month** for your leave.`)
        .addFields(
          { name: '📊 Available Balance', value: `${remainingLeave} days`, inline: true },
          { name: '📋 Leave Type', value: leaveConfig.name, inline: true }
        )
        .setFooter({ text: 'This selection will expire in 10 minutes' })
        .setTimestamp();

      return interaction.editReply({ embeds: [embed], components: [monthRow] });

    } catch (error) {
      logger.error('Error starting interactive leave:', error);
      return interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xFF0000)
            .setTitle('❌ Error')
            .setDescription('An error occurred. Please try again.')
            .setTimestamp()
        ],
      });
    }
  },

  // Handle component interactions for date selection
  async handleComponent(interaction) {
    const customId = interaction.customId;
    const [action, requestKey] = customId.split(':');

    const pendingData = pendingLeaveRequests.get(requestKey);
    if (!pendingData || pendingData.discordId !== interaction.user.id) {
      return interaction.reply({
        content: '❌ This selection has expired. Please start a new leave request.',
        ephemeral: true,
      });
    }

    try {
      if (action === 'leave_from_month') {
        await interaction.deferUpdate();
        const selectedMonth = interaction.values[0];
        pendingData.fromMonth = parseInt(selectedMonth);
        pendingData.step = 'from_day';

        const dayOptions = getDayOptions(pendingData.fromMonth);
        const dayRow = new ActionRowBuilder()
          .addComponents(
            new StringSelectMenuBuilder()
              .setCustomId(`leave_from_day:${requestKey}`)
              .setPlaceholder('📅 Select START day')
              .addOptions(dayOptions)
          );

        const monthName = getMonthName(pendingData.fromMonth);
        const embed = new EmbedBuilder()
          .setColor(0x0099FF)
          .setTitle('📅 Leave Application')
          .setDescription(`**Step 2/4:** Select the **start day** in **${monthName}**.`)
          .setTimestamp();

        return interaction.editReply({ embeds: [embed], components: [dayRow] });

      } else if (action === 'leave_from_day') {
        await interaction.deferUpdate();
        const selectedDay = parseInt(interaction.values[0]);
        const year = new Date().getFullYear();
        
        // If selected month is in the past, use next year
        const currentMonth = new Date().getMonth();
        const useYear = pendingData.fromMonth < currentMonth ? year + 1 : year;
        
        pendingData.fromDate = new Date(useYear, pendingData.fromMonth, selectedDay);
        pendingData.step = 'to_month';

        const monthOptions = getMonthOptions(pendingData.fromMonth);
        const monthRow = new ActionRowBuilder()
          .addComponents(
            new StringSelectMenuBuilder()
              .setCustomId(`leave_to_month:${requestKey}`)
              .setPlaceholder('📅 Select END month')
              .addOptions(monthOptions)
          );

        const embed = new EmbedBuilder()
          .setColor(0x0099FF)
          .setTitle('📅 Leave Application')
          .setDescription(`**Step 3/4:** Select the **end month** for your leave.`)
          .addFields(
            { name: '🗓️ Start Date', value: formatDate(pendingData.fromDate), inline: true }
          )
          .setTimestamp();

        return interaction.editReply({ embeds: [embed], components: [monthRow] });

      } else if (action === 'leave_to_month') {
        await interaction.deferUpdate();
        const selectedMonth = parseInt(interaction.values[0]);
        pendingData.toMonth = selectedMonth;
        pendingData.step = 'to_day';

        const dayOptions = getDayOptions(selectedMonth, pendingData.fromDate.getMonth() === selectedMonth ? pendingData.fromDate.getDate() : 1);
        const dayRow = new ActionRowBuilder()
          .addComponents(
            new StringSelectMenuBuilder()
              .setCustomId(`leave_to_day:${requestKey}`)
              .setPlaceholder('📅 Select END day')
              .addOptions(dayOptions)
          );

        const monthName = getMonthName(selectedMonth);
        const embed = new EmbedBuilder()
          .setColor(0x0099FF)
          .setTitle('📅 Leave Application')
          .setDescription(`**Step 4/4:** Select the **end day** in **${monthName}**.`)
          .addFields(
            { name: '🗓️ Start Date', value: formatDate(pendingData.fromDate), inline: true }
          )
          .setTimestamp();

        return interaction.editReply({ embeds: [embed], components: [dayRow] });

      } else if (action === 'leave_to_day') {
        const selectedDay = parseInt(interaction.values[0]);
        const year = pendingData.fromDate.getFullYear();
        
        // If end month is before start month, use next year
        const useYear = pendingData.toMonth < pendingData.fromDate.getMonth() ? year + 1 : year;
        
        pendingData.toDate = new Date(useYear, pendingData.toMonth, selectedDay);
        pendingData.step = 'reason';

        // Show modal for reason
        const modal = new ModalBuilder()
          .setCustomId(`leave_reason:${requestKey}`)
          .setTitle('Leave Reason');

        const reasonInput = new TextInputBuilder()
          .setCustomId('reason')
          .setLabel('Why are you taking leave?')
          .setStyle(TextInputStyle.Paragraph)
          .setPlaceholder('Enter the reason for your leave request...')
          .setRequired(true)
          .setMinLength(5)
          .setMaxLength(500);

        const halfDayInput = new TextInputBuilder()
          .setCustomId('halfday')
          .setLabel('Half day? (Type YES or NO)')
          .setStyle(TextInputStyle.Short)
          .setPlaceholder('NO')
          .setRequired(false)
          .setMaxLength(3);

        modal.addComponents(
          new ActionRowBuilder().addComponents(reasonInput),
          new ActionRowBuilder().addComponents(halfDayInput)
        );

        return interaction.showModal(modal);

      } else if (action === 'leave_confirm') {
        await interaction.deferUpdate();
        return this.submitLeaveRequest(interaction, pendingData, requestKey);

      } else if (action === 'leave_cancel') {
        await interaction.deferUpdate();
        pendingLeaveRequests.delete(requestKey);
        
        const embed = new EmbedBuilder()
          .setColor(0xFF0000)
          .setTitle('❌ Cancelled')
          .setDescription('Leave application has been cancelled.')
          .setTimestamp();

        return interaction.editReply({ embeds: [embed], components: [] });
      }

    } catch (error) {
      logger.error('Error handling leave component:', error);
      return interaction.reply({
        content: '❌ An error occurred. Please try again.',
        ephemeral: true,
      });
    }
  },

  // Handle modal submission
  async handleModal(interaction) {
    const customId = interaction.customId;
    const [action, requestKey] = customId.split(':');

    if (action !== 'leave_reason') return;

    const pendingData = pendingLeaveRequests.get(requestKey);
    if (!pendingData || pendingData.discordId !== interaction.user.id) {
      return interaction.reply({
        content: '❌ This selection has expired. Please start a new leave request.',
        ephemeral: true,
      });
    }

    await interaction.deferUpdate();

    try {
      const reason = interaction.fields.getTextInputValue('reason');
      const halfDayStr = interaction.fields.getTextInputValue('halfday') || 'NO';
      const isHalfDay = halfDayStr.toUpperCase() === 'YES';

      pendingData.reason = reason;
      pendingData.isHalfDay = isHalfDay;

      // Calculate days
      const numberOfDays = isHalfDay ? 0.5 : getBusinessDaysBetween(pendingData.fromDate, pendingData.toDate);
      pendingData.numberOfDays = numberOfDays;

      // Show confirmation
      const leaveConfig = LEAVE_TYPE_CONFIG[pendingData.leaveType];
      
      const confirmRow = new ActionRowBuilder()
        .addComponents(
          new ButtonBuilder()
            .setCustomId(`leave_confirm:${requestKey}`)
            .setLabel('✅ Submit Leave Request')
            .setStyle(ButtonStyle.Success),
          new ButtonBuilder()
            .setCustomId(`leave_cancel:${requestKey}`)
            .setLabel('❌ Cancel')
            .setStyle(ButtonStyle.Danger)
        );

      const embed = new EmbedBuilder()
        .setColor(0xFFA500)
        .setTitle('📋 Confirm Leave Request')
        .setDescription('Please review your leave request details:')
        .addFields(
          { name: '📋 Leave Type', value: leaveConfig.name, inline: true },
          { name: '📅 Duration', value: `${numberOfDays} day(s)`, inline: true },
          { name: '🕐 Half Day', value: isHalfDay ? 'Yes' : 'No', inline: true },
          { name: '🗓️ From', value: formatDate(pendingData.fromDate), inline: true },
          { name: '🗓️ To', value: formatDate(pendingData.toDate), inline: true },
          { name: '\u200b', value: '\u200b', inline: true },
          { name: '📝 Reason', value: reason, inline: false }
        )
        .setTimestamp();

      return interaction.editReply({ embeds: [embed], components: [confirmRow] });

    } catch (error) {
      logger.error('Error handling leave modal:', error);
      return interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xFF0000)
            .setTitle('❌ Error')
            .setDescription('An error occurred. Please try again.')
            .setTimestamp()
        ],
        components: [],
      });
    }
  },

  // Submit the final leave request
  async submitLeaveRequest(interaction, pendingData, requestKey) {
    try {
      const employee = await Employee.findById(pendingData.employee)
        .populate('reportingManager', 'firstName lastName discordId');

      // Check for overlapping leaves
      const hasOverlap = await LeaveRequest.hasOverlap(employee._id, pendingData.fromDate, pendingData.toDate);
      if (hasOverlap) {
        pendingLeaveRequests.delete(requestKey);
        return interaction.editReply({
          embeds: [
            new EmbedBuilder()
              .setColor(0xFF0000)
              .setTitle('❌ Overlapping Leave')
              .setDescription('You already have a leave request for these dates.')
              .setTimestamp()
          ],
          components: [],
        });
      }

      // Check leave balance
      const leaveConfig = LEAVE_TYPE_CONFIG[pendingData.leaveType];
      const remainingLeave = employee.getRemainingLeave(pendingData.leaveType);
      
      if (leaveConfig.defaultAnnualQuota !== null && pendingData.numberOfDays > remainingLeave) {
        pendingLeaveRequests.delete(requestKey);
        return interaction.editReply({
          embeds: [
            new EmbedBuilder()
              .setColor(0xFF0000)
              .setTitle('❌ Insufficient Leave Balance')
              .setDescription(`You have only **${remainingLeave}** ${leaveConfig.name} remaining.\nRequested: **${pendingData.numberOfDays}** days`)
              .setTimestamp()
          ],
          components: [],
        });
      }

      // Create leave request
      const leaveRequest = new LeaveRequest({
        employee: employee._id,
        leaveType: pendingData.leaveType,
        fromDate: pendingData.fromDate,
        toDate: pendingData.toDate,
        isHalfDay: pendingData.isHalfDay,
        numberOfDays: pendingData.numberOfDays,
        reason: pendingData.reason,
        status: LEAVE_STATUS.PENDING,
        approver: employee.reportingManager?._id,
        appliedVia: 'discord',
        approvalHistory: [{
          action: 'submitted',
          actionBy: employee._id,
          comments: pendingData.reason,
        }],
      });

      await leaveRequest.save();

      // Update employee's pending leave balance
      const leaveBalance = employee.leaveBalances.find(
        lb => lb.leaveType === pendingData.leaveType && lb.year === new Date().getFullYear()
      );
      if (leaveBalance) {
        leaveBalance.pending += pendingData.numberOfDays;
        await employee.save();
      }

      // Log audit
      await AuditLog.log({
        action: 'create',
        resourceType: 'leave_request',
        resourceId: leaveRequest._id,
        resourceName: leaveRequest.requestId,
        performedBy: employee._id,
        performedByName: employee.fullName,
        source: 'discord_bot',
        discordContext: {
          userId: pendingData.discordId,
          channelId: interaction.channelId,
          guildId: interaction.guildId,
          command: 'leave apply',
        },
      });

      // Clean up
      pendingLeaveRequests.delete(requestKey);

      // Build response
      const embed = new EmbedBuilder()
        .setColor(0x00FF00)
        .setTitle('✅ Leave Request Submitted')
        .setDescription(`Your leave request has been submitted for approval.`)
        .addFields(
          { name: '🎫 Request ID', value: leaveRequest.requestId, inline: true },
          { name: '📋 Type', value: leaveConfig.name, inline: true },
          { name: '📅 Duration', value: `${pendingData.numberOfDays} day(s)`, inline: true },
          { name: '🗓️ From', value: formatDate(pendingData.fromDate), inline: true },
          { name: '🗓️ To', value: formatDate(pendingData.toDate), inline: true },
          { name: '📊 Status', value: '⏳ Pending', inline: true },
          { name: '📝 Reason', value: pendingData.reason, inline: false }
        )
        .setTimestamp()
        .setFooter({ text: `Employee: ${employee.fullName}` });

      if (employee.reportingManager) {
        embed.addFields({
          name: '👤 Approver',
          value: `${employee.reportingManager.firstName} ${employee.reportingManager.lastName}`,
          inline: false,
        });
      }

      logger.info(`Leave request ${leaveRequest.requestId} created by ${employee.employeeId} (interactive)`);

      return interaction.editReply({ embeds: [embed], components: [] });

    } catch (error) {
      logger.error('Error submitting leave request:', error);
      pendingLeaveRequests.delete(requestKey);
      return interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xFF0000)
            .setTitle('❌ Error')
            .setDescription('An error occurred while submitting your leave request.')
            .setTimestamp()
        ],
        components: [],
      });
    }
  },

  // Quick apply (original method with typed dates)
  async applyLeave(interaction) {
    await interaction.deferReply({ ephemeral: true });

    try {
      const discordId = interaction.user.id;
      const leaveType = interaction.options.getString('type');
      const fromStr = interaction.options.getString('from');
      const toStr = interaction.options.getString('to');
      const reason = interaction.options.getString('reason');
      const isHalfDay = interaction.options.getBoolean('halfday') || false;

      // Find employee
      const employee = await Employee.findByDiscordId(discordId)
        .populate('reportingManager', 'firstName lastName discordId');
      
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

      // Parse dates
      const [fromDay, fromMonth, fromYear] = fromStr.split('-').map(Number);
      const [toDay, toMonth, toYear] = toStr.split('-').map(Number);
      
      const fromDate = new Date(fromYear, fromMonth - 1, fromDay);
      const toDate = new Date(toYear, toMonth - 1, toDay);

      // Validate dates
      if (isNaN(fromDate.getTime()) || isNaN(toDate.getTime())) {
        return interaction.editReply({
          embeds: [
            new EmbedBuilder()
              .setColor(0xFF0000)
              .setTitle('❌ Invalid Date')
              .setDescription('Please enter dates in DD-MM-YYYY format.')
              .setTimestamp()
          ],
        });
      }

      if (fromDate > toDate) {
        return interaction.editReply({
          embeds: [
            new EmbedBuilder()
              .setColor(0xFF0000)
              .setTitle('❌ Invalid Date Range')
              .setDescription('From date must be before or equal to To date.')
              .setTimestamp()
          ],
        });
      }

      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      if (fromDate < today) {
        return interaction.editReply({
          embeds: [
            new EmbedBuilder()
              .setColor(0xFF0000)
              .setTitle('❌ Invalid Date')
              .setDescription('Cannot apply for leave in the past.')
              .setTimestamp()
          ],
        });
      }

      // Check for overlapping leaves
      const hasOverlap = await LeaveRequest.hasOverlap(employee._id, fromDate, toDate);
      if (hasOverlap) {
        return interaction.editReply({
          embeds: [
            new EmbedBuilder()
              .setColor(0xFF0000)
              .setTitle('❌ Overlapping Leave')
              .setDescription('You already have a leave request for these dates.')
              .setTimestamp()
          ],
        });
      }

      // Calculate number of days
      const numberOfDays = isHalfDay ? 0.5 : getBusinessDaysBetween(fromDate, toDate);

      // Check leave balance
      const leaveConfig = LEAVE_TYPE_CONFIG[leaveType];
      const remainingLeave = employee.getRemainingLeave(leaveType);
      
      if (leaveConfig.defaultAnnualQuota !== null && numberOfDays > remainingLeave) {
        return interaction.editReply({
          embeds: [
            new EmbedBuilder()
              .setColor(0xFF0000)
              .setTitle('❌ Insufficient Leave Balance')
              .setDescription(`You have only **${remainingLeave}** ${leaveConfig.name} remaining.\nRequested: **${numberOfDays}** days`)
              .setTimestamp()
          ],
        });
      }

      // Create leave request
      const leaveRequest = new LeaveRequest({
        employee: employee._id,
        leaveType,
        fromDate,
        toDate,
        isHalfDay,
        numberOfDays,
        reason,
        status: LEAVE_STATUS.PENDING,
        approver: employee.reportingManager?._id,
        appliedVia: 'discord',
        approvalHistory: [{
          action: 'submitted',
          actionBy: employee._id,
          comments: reason,
        }],
      });

      await leaveRequest.save();

      // Update employee's pending leave balance
      const leaveBalance = employee.leaveBalances.find(
        lb => lb.leaveType === leaveType && lb.year === new Date().getFullYear()
      );
      if (leaveBalance) {
        leaveBalance.pending += numberOfDays;
        await employee.save();
      }

      // Log audit
      await AuditLog.log({
        action: 'create',
        resourceType: 'leave_request',
        resourceId: leaveRequest._id,
        resourceName: leaveRequest.requestId,
        performedBy: employee._id,
        performedByName: employee.fullName,
        source: 'discord_bot',
        discordContext: {
          userId: discordId,
          channelId: interaction.channelId,
          guildId: interaction.guildId,
          command: 'leave quick',
        },
      });

      // Build response
      const embed = new EmbedBuilder()
        .setColor(0x00FF00)
        .setTitle('✅ Leave Request Submitted')
        .setDescription(`Your leave request has been submitted for approval.`)
        .addFields(
          { name: '🎫 Request ID', value: leaveRequest.requestId, inline: true },
          { name: '📋 Type', value: leaveConfig.name, inline: true },
          { name: '📅 Duration', value: `${numberOfDays} day(s)`, inline: true },
          { name: '🗓️ From', value: formatDate(fromDate), inline: true },
          { name: '🗓️ To', value: formatDate(toDate), inline: true },
          { name: '📊 Status', value: '⏳ Pending', inline: true },
          { name: '📝 Reason', value: reason, inline: false }
        )
        .setTimestamp()
        .setFooter({ text: `Employee: ${employee.fullName}` });

      if (employee.reportingManager) {
        embed.addFields({
          name: '👤 Approver',
          value: `${employee.reportingManager.firstName} ${employee.reportingManager.lastName}`,
          inline: false,
        });
      }

      logger.info(`Leave request ${leaveRequest.requestId} created by ${employee.employeeId}`);

      return interaction.editReply({ embeds: [embed] });

    } catch (error) {
      logger.error('Error in leave quick command:', error);
      return interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xFF0000)
            .setTitle('❌ Error')
            .setDescription('An error occurred while submitting your leave request.')
            .setTimestamp()
        ],
      });
    }
  },

  async viewHistory(interaction) {
    await interaction.deferReply({ ephemeral: true });

    try {
      const discordId = interaction.user.id;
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

      // Get recent leave requests
      const leaves = await LeaveRequest.find({ employee: employee._id })
        .sort({ createdAt: -1 })
        .limit(10);

      const embed = new EmbedBuilder()
        .setColor(0x0099FF)
        .setTitle('📋 Your Leave History')
        .setDescription(`**${employee.fullName}** - Recent leave requests`)
        .setTimestamp();

      if (leaves.length === 0) {
        embed.addFields({
          name: 'No Records',
          value: 'You have no leave requests.',
          inline: false,
        });
      } else {
        const leavesList = leaves.map(leave => {
          const statusEmoji = {
            pending: '⏳',
            approved: '✅',
            rejected: '❌',
            cancelled: '🚫',
          };
          const config = LEAVE_TYPE_CONFIG[leave.leaveType] || { shortCode: 'N/A' };
          return `${statusEmoji[leave.status] || '❓'} **${leave.requestId}** - ${config.shortCode} | ${formatDate(leave.fromDate)} - ${formatDate(leave.toDate)} (${leave.numberOfDays}d)`;
        }).join('\n');

        embed.addFields({
          name: 'Recent Requests',
          value: leavesList,
          inline: false,
        });
      }

      return interaction.editReply({ embeds: [embed] });

    } catch (error) {
      logger.error('Error in leave history command:', error);
      return interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xFF0000)
            .setTitle('❌ Error')
            .setDescription('An error occurred while fetching leave history.')
            .setTimestamp()
        ],
      });
    }
  },

  async viewBalance(interaction) {
    await interaction.deferReply({ ephemeral: true });

    try {
      const discordId = interaction.user.id;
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

      const currentYear = new Date().getFullYear();
      const balances = employee.leaveBalances.filter(lb => lb.year === currentYear);

      const embed = new EmbedBuilder()
        .setColor(0x00FF00)
        .setTitle('📊 Leave Balance')
        .setDescription(`**${employee.fullName}** - Year ${currentYear}`)
        .setTimestamp();

      if (balances.length === 0) {
        embed.addFields({
          name: 'No Balance Set',
          value: 'Leave balance has not been initialized. Please contact HR.',
          inline: false,
        });
      } else {
        balances.forEach(balance => {
          const config = LEAVE_TYPE_CONFIG[balance.leaveType] || { name: balance.leaveType };
          const remaining = balance.totalQuota + balance.carryForward - balance.used - balance.pending;
          
          embed.addFields({
            name: `${config.name}`,
            value: `📦 Total: ${balance.totalQuota}\n✅ Used: ${balance.used}\n⏳ Pending: ${balance.pending}\n💰 Remaining: **${remaining}**`,
            inline: true,
          });
        });
      }

      return interaction.editReply({ embeds: [embed] });

    } catch (error) {
      logger.error('Error in leave balance command:', error);
      return interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xFF0000)
            .setTitle('❌ Error')
            .setDescription('An error occurred while fetching leave balance.')
            .setTimestamp()
        ],
      });
    }
  },

  async cancelLeave(interaction) {
    await interaction.deferReply({ ephemeral: true });

    try {
      const discordId = interaction.user.id;
      const requestId = interaction.options.getString('id').toUpperCase();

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

      const leaveRequest = await LeaveRequest.findOne({
        requestId,
        employee: employee._id,
      });

      if (!leaveRequest) {
        return interaction.editReply({
          embeds: [
            new EmbedBuilder()
              .setColor(0xFF0000)
              .setTitle('❌ Not Found')
              .setDescription(`Leave request **${requestId}** not found.`)
              .setTimestamp()
          ],
        });
      }

      if (leaveRequest.status !== LEAVE_STATUS.PENDING) {
        return interaction.editReply({
          embeds: [
            new EmbedBuilder()
              .setColor(0xFF0000)
              .setTitle('❌ Cannot Cancel')
              .setDescription(`Only pending leave requests can be cancelled.\nCurrent status: **${leaveRequest.status}**`)
              .setTimestamp()
          ],
        });
      }

      // Cancel the request
      leaveRequest.cancel(employee._id, 'Cancelled by employee');
      await leaveRequest.save();

      // Update pending balance
      const leaveBalance = employee.leaveBalances.find(
        lb => lb.leaveType === leaveRequest.leaveType && lb.year === new Date().getFullYear()
      );
      if (leaveBalance) {
        leaveBalance.pending -= leaveRequest.numberOfDays;
        await employee.save();
      }

      const embed = new EmbedBuilder()
        .setColor(0x00FF00)
        .setTitle('✅ Leave Cancelled')
        .setDescription(`Leave request **${requestId}** has been cancelled.`)
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });

    } catch (error) {
      logger.error('Error in leave cancel command:', error);
      return interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xFF0000)
            .setTitle('❌ Error')
            .setDescription('An error occurred while cancelling the leave request.')
            .setTimestamp()
        ],
      });
    }
  },
};

// Export pending requests for interaction handler
module.exports.pendingLeaveRequests = pendingLeaveRequests;

// Helper functions for calendar date picker
function getMonthOptions(startMonth = null) {
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  
  const currentMonth = new Date().getMonth();
  const options = [];
  
  // Show current month and next 11 months
  for (let i = 0; i < 12; i++) {
    const monthIndex = (currentMonth + i) % 12;
    const yearOffset = currentMonth + i >= 12 ? 1 : 0;
    const year = new Date().getFullYear() + yearOffset;
    
    // If startMonth is provided, only show months >= startMonth
    if (startMonth !== null && i === 0 && monthIndex < startMonth) continue;
    
    options.push({
      label: `${months[monthIndex]} ${year}`,
      value: monthIndex.toString(),
      emoji: '📅',
    });
  }
  
  return options.slice(0, 12); // Discord limit
}

function getDayOptions(month, startDay = 1) {
  const year = new Date().getFullYear();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = new Date();
  const currentDay = today.getDate();
  const currentMonth = today.getMonth();
  
  const options = [];
  
  for (let day = startDay; day <= daysInMonth; day++) {
    // Skip past days in current month
    if (month === currentMonth && day < currentDay) continue;
    
    const date = new Date(year, month, day);
    const dayName = date.toLocaleDateString('en-US', { weekday: 'short' });
    const isWeekend = date.getDay() === 0 || date.getDay() === 6;
    
    options.push({
      label: `${day} - ${dayName}${isWeekend ? ' (Weekend)' : ''}`,
      value: day.toString(),
      emoji: isWeekend ? '🔴' : '🟢',
    });
    
    if (options.length >= 25) break; // Discord limit
  }
  
  return options;
}

function getMonthName(monthIndex) {
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  return months[monthIndex];
}
