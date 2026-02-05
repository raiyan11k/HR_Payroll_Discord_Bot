/**
 * Admin Settings Command
 * HR/Admin commands for bot settings
 */

const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { Employee } = require('../../../shared/models');
const { PERMISSIONS, hasPermission, ROLES } = require('../../../shared/constants/roles');
const { SettingsService } = require('../../../shared/services');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('settings')
    .setDescription('Bot settings management')
    .addSubcommand(sub =>
      sub.setName('view')
        .setDescription('View current settings'))
    .addSubcommand(sub =>
      sub.setName('set-channel')
        .setDescription('Set a channel for notifications')
        .addStringOption(opt =>
          opt.setName('type')
            .setDescription('Channel type')
            .setRequired(true)
            .addChoices(
              { name: 'HR Notifications', value: 'discord_hr_channel' },
              { name: 'Attendance Logs', value: 'discord_attendance_channel' },
              { name: 'Leave Requests', value: 'discord_leave_channel' },
              { name: 'Work Updates', value: 'discord_updates_channel' }
            ))
        .addChannelOption(opt =>
          opt.setName('channel')
            .setDescription('Channel to use')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(true)))
    .addSubcommand(sub =>
      sub.setName('set-role')
        .setDescription('Map a Discord role to a system role')
        .addStringOption(opt =>
          opt.setName('type')
            .setDescription('Role type')
            .setRequired(true)
            .addChoices(
              { name: 'Super Admin', value: 'discord_super_admin_role' },
              { name: 'HR Admin', value: 'discord_hr_admin_role' },
              { name: 'Manager', value: 'discord_manager_role' },
              { name: 'Employee', value: 'discord_employee_role' }
            ))
        .addRoleOption(opt =>
          opt.setName('role')
            .setDescription('Discord role')
            .setRequired(true)))
    .addSubcommand(sub =>
      sub.setName('work-hours')
        .setDescription('Set work hours')
        .addStringOption(opt =>
          opt.setName('start_time')
            .setDescription('Work start time (HH:MM, e.g., 09:00)')
            .setRequired(true))
        .addStringOption(opt =>
          opt.setName('end_time')
            .setDescription('Work end time (HH:MM, e.g., 18:00)')
            .setRequired(true)))
    .addSubcommand(sub =>
      sub.setName('grace-period')
        .setDescription('Set late arrival/early departure grace period')
        .addIntegerOption(opt =>
          opt.setName('late_minutes')
            .setDescription('Grace minutes for late arrival')
            .setMinValue(0)
            .setMaxValue(60)
            .setRequired(true))
        .addIntegerOption(opt =>
          opt.setName('early_minutes')
            .setDescription('Grace minutes for early departure')
            .setMinValue(0)
            .setMaxValue(60)
            .setRequired(true)))
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  async execute(interaction) {
    const subcommand = interaction.options.getSubcommand();

    // Get actor
    const actor = await Employee.findByDiscordId(interaction.user.id);
    if (!actor || actor.role !== ROLES.SUPER_ADMIN) {
      return interaction.reply({
        content: '❌ Only Super Admin can manage settings.',
        ephemeral: true,
      });
    }

    const auditInfo = {
      performedBy: actor._id,
      performedByName: actor.fullName,
      performedByRole: actor.role,
      source: 'discord',
    };

    switch (subcommand) {
      case 'view':
        return this.handleView(interaction);
      case 'set-channel':
        return this.handleSetChannel(interaction, auditInfo);
      case 'set-role':
        return this.handleSetRole(interaction, auditInfo);
      case 'work-hours':
        return this.handleWorkHours(interaction, auditInfo);
      case 'grace-period':
        return this.handleGracePeriod(interaction, auditInfo);
      default:
        return interaction.reply({ content: 'Unknown subcommand', ephemeral: true });
    }
  },

  async handleView(interaction) {
    await interaction.deferReply({ ephemeral: true });

    const [roles, channels] = await Promise.all([
      SettingsService.getDiscordRoles(),
      SettingsService.getDiscordChannels(),
    ]);

    const [startTime, endTime, lateGrace, earlyGrace] = await Promise.all([
      SettingsService.getValue('work_start_time', '09:00'),
      SettingsService.getValue('work_end_time', '18:00'),
      SettingsService.getValue('late_grace_minutes', 15),
      SettingsService.getValue('early_leave_grace_minutes', 15),
    ]);

    const embed = new EmbedBuilder()
      .setTitle('⚙️ Bot Settings')
      .setColor('#0099ff')
      .addFields(
        { name: '─── Discord Roles ───', value: '\u200B', inline: false },
        { name: 'Super Admin', value: roles.super_admin ? `<@&${roles.super_admin}>` : 'Not set', inline: true },
        { name: 'HR Admin', value: roles.hr_admin ? `<@&${roles.hr_admin}>` : 'Not set', inline: true },
        { name: 'Manager', value: roles.manager ? `<@&${roles.manager}>` : 'Not set', inline: true },
        { name: 'Employee', value: roles.employee ? `<@&${roles.employee}>` : 'Not set', inline: true },
        { name: '─── Discord Channels ───', value: '\u200B', inline: false },
        { name: 'HR Notifications', value: channels.hr ? `<#${channels.hr}>` : 'Not set', inline: true },
        { name: 'Attendance Logs', value: channels.attendance ? `<#${channels.attendance}>` : 'Not set', inline: true },
        { name: 'Leave Requests', value: channels.leave ? `<#${channels.leave}>` : 'Not set', inline: true },
        { name: 'Work Updates', value: channels.updates ? `<#${channels.updates}>` : 'Not set', inline: true },
        { name: '─── Work Configuration ───', value: '\u200B', inline: false },
        { name: 'Work Hours', value: `${startTime} - ${endTime}`, inline: true },
        { name: 'Late Grace', value: `${lateGrace} minutes`, inline: true },
        { name: 'Early Leave Grace', value: `${earlyGrace} minutes`, inline: true }
      )
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  },

  async handleSetChannel(interaction, auditInfo) {
    const type = interaction.options.getString('type');
    const channel = interaction.options.getChannel('channel');

    await interaction.deferReply({ ephemeral: true });

    try {
      await SettingsService.setValue(type, channel.id, auditInfo);

      const typeNames = {
        discord_hr_channel: 'HR Notifications',
        discord_attendance_channel: 'Attendance Logs',
        discord_leave_channel: 'Leave Requests',
        discord_updates_channel: 'Work Updates',
      };

      return interaction.editReply({
        content: `✅ **${typeNames[type]}** channel set to ${channel}`,
      });
    } catch (error) {
      return interaction.editReply({ content: `❌ Error: ${error.message}` });
    }
  },

  async handleSetRole(interaction, auditInfo) {
    const type = interaction.options.getString('type');
    const role = interaction.options.getRole('role');

    await interaction.deferReply({ ephemeral: true });

    try {
      await SettingsService.setValue(type, role.id, auditInfo);

      const typeNames = {
        discord_super_admin_role: 'Super Admin',
        discord_hr_admin_role: 'HR Admin',
        discord_manager_role: 'Manager',
        discord_employee_role: 'Employee',
      };

      return interaction.editReply({
        content: `✅ **${typeNames[type]}** role mapped to ${role}`,
      });
    } catch (error) {
      return interaction.editReply({ content: `❌ Error: ${error.message}` });
    }
  },

  async handleWorkHours(interaction, auditInfo) {
    const startTime = interaction.options.getString('start_time');
    const endTime = interaction.options.getString('end_time');

    // Validate time format
    const timeRegex = /^([01]?[0-9]|2[0-3]):[0-5][0-9]$/;
    if (!timeRegex.test(startTime) || !timeRegex.test(endTime)) {
      return interaction.reply({
        content: '❌ Invalid time format. Use HH:MM (e.g., 09:00)',
        ephemeral: true,
      });
    }

    await interaction.deferReply({ ephemeral: true });

    try {
      await SettingsService.setValue('work_start_time', startTime, auditInfo);
      await SettingsService.setValue('work_end_time', endTime, auditInfo);

      return interaction.editReply({
        content: `✅ Work hours updated to **${startTime} - ${endTime}**`,
      });
    } catch (error) {
      return interaction.editReply({ content: `❌ Error: ${error.message}` });
    }
  },

  async handleGracePeriod(interaction, auditInfo) {
    const lateMinutes = interaction.options.getInteger('late_minutes');
    const earlyMinutes = interaction.options.getInteger('early_minutes');

    await interaction.deferReply({ ephemeral: true });

    try {
      await SettingsService.setValue('late_grace_minutes', lateMinutes, auditInfo);
      await SettingsService.setValue('early_leave_grace_minutes', earlyMinutes, auditInfo);

      return interaction.editReply({
        content: `✅ Grace periods updated:\n` +
                 `• Late arrival: **${lateMinutes} minutes**\n` +
                 `• Early departure: **${earlyMinutes} minutes**`,
      });
    } catch (error) {
      return interaction.editReply({ content: `❌ Error: ${error.message}` });
    }
  },
};
