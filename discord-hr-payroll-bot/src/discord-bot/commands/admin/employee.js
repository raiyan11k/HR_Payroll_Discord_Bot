/**
 * Admin Employee Command
 * HR/Admin commands for employee management
 */

const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { EmployeeService, DepartmentService } = require('../../../shared/services');
const { Employee, Department, Designation } = require('../../../shared/models');
const { PERMISSIONS, hasPermission } = require('../../../shared/constants/roles');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('employee')
    .setDescription('Employee management commands (HR/Admin)')
    .addSubcommand(sub =>
      sub.setName('lookup')
        .setDescription('Look up an employee by Discord user or ID')
        .addUserOption(opt =>
          opt.setName('user')
            .setDescription('Discord user to look up')
            .setRequired(false))
        .addStringOption(opt =>
          opt.setName('employee_id')
            .setDescription('Employee ID to look up')
            .setRequired(false)))
    .addSubcommand(sub =>
      sub.setName('link')
        .setDescription('Link Discord account to employee')
        .addUserOption(opt =>
          opt.setName('user')
            .setDescription('Discord user to link')
            .setRequired(true))
        .addStringOption(opt =>
          opt.setName('employee_id')
            .setDescription('Employee ID to link')
            .setRequired(true)))
    .addSubcommand(sub =>
      sub.setName('unlink')
        .setDescription('Unlink Discord account from employee')
        .addStringOption(opt =>
          opt.setName('employee_id')
            .setDescription('Employee ID to unlink')
            .setRequired(true)))
    .addSubcommand(sub =>
      sub.setName('list')
        .setDescription('List employees')
        .addStringOption(opt =>
          opt.setName('department')
            .setDescription('Filter by department')
            .setRequired(false))
        .addStringOption(opt =>
          opt.setName('status')
            .setDescription('Filter by status')
            .setRequired(false)
            .addChoices(
              { name: 'Active', value: 'active' },
              { name: 'Inactive', value: 'inactive' },
              { name: 'All', value: 'all' }
            )))
    .addSubcommand(sub =>
      sub.setName('deactivate')
        .setDescription('Deactivate an employee')
        .addStringOption(opt =>
          opt.setName('employee_id')
            .setDescription('Employee ID to deactivate')
            .setRequired(true))
        .addStringOption(opt =>
          opt.setName('reason')
            .setDescription('Reason for deactivation')
            .setRequired(true)))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles),

  async execute(interaction) {
    const subcommand = interaction.options.getSubcommand();

    // Get actor
    const actor = await Employee.findByDiscordId(interaction.user.id);
    if (!actor || !hasPermission(actor.role, PERMISSIONS.VIEW_ALL_EMPLOYEES)) {
      return interaction.reply({
        content: '❌ You do not have permission to use this command.',
        ephemeral: true,
      });
    }

    const auditInfo = {
      performedBy: actor._id,
      performedByName: actor.fullName,
      performedByRole: actor.role,
      source: 'discord',
      discordContext: {
        userId: interaction.user.id,
        guildId: interaction.guild?.id,
        channelId: interaction.channel?.id,
      },
    };

    switch (subcommand) {
      case 'lookup':
        return this.handleLookup(interaction, actor);
      case 'link':
        return this.handleLink(interaction, actor, auditInfo);
      case 'unlink':
        return this.handleUnlink(interaction, actor, auditInfo);
      case 'list':
        return this.handleList(interaction, actor);
      case 'deactivate':
        return this.handleDeactivate(interaction, actor, auditInfo);
      default:
        return interaction.reply({ content: 'Unknown subcommand', ephemeral: true });
    }
  },

  async handleLookup(interaction, actor) {
    const discordUser = interaction.options.getUser('user');
    const employeeId = interaction.options.getString('employee_id');

    if (!discordUser && !employeeId) {
      return interaction.reply({
        content: '❌ Please provide either a Discord user or Employee ID.',
        ephemeral: true,
      });
    }

    await interaction.deferReply({ ephemeral: true });

    let employee;
    if (discordUser) {
      employee = await Employee.findByDiscordId(discordUser.id);
    } else {
      employee = await Employee.findOne({ employeeId }).populate(['department', 'designation', 'reportingManager']);
    }

    if (!employee) {
      return interaction.editReply({
        content: '❌ Employee not found.',
      });
    }

    // Populate if not already
    if (!employee.department?.name) {
      await employee.populate(['department', 'designation', 'reportingManager']);
    }

    const embed = new EmbedBuilder()
      .setTitle(`👤 ${employee.fullName}`)
      .setColor(employee.isActive ? '#00ff00' : '#ff0000')
      .addFields(
        { name: 'Employee ID', value: employee.employeeId, inline: true },
        { name: 'Email', value: employee.email, inline: true },
        { name: 'Phone', value: employee.phone || 'N/A', inline: true },
        { name: 'Department', value: employee.department?.name || 'N/A', inline: true },
        { name: 'Designation', value: employee.designation?.title || 'N/A', inline: true },
        { name: 'Role', value: employee.role.replace('_', ' ').toUpperCase(), inline: true },
        { name: 'Status', value: employee.isActive ? '✅ Active' : '❌ Inactive', inline: true },
        { name: 'Join Date', value: employee.joinDate?.toLocaleDateString() || 'N/A', inline: true },
        { name: 'Discord Linked', value: employee.discordId ? `✅ <@${employee.discordId}>` : '❌ Not linked', inline: true }
      );

    if (employee.reportingManager) {
      embed.addFields({
        name: 'Reports To',
        value: `${employee.reportingManager.fullName} (${employee.reportingManager.employeeId})`,
        inline: false,
      });
    }

    return interaction.editReply({ embeds: [embed] });
  },

  async handleLink(interaction, actor, auditInfo) {
    if (!hasPermission(actor.role, PERMISSIONS.MANAGE_EMPLOYEES)) {
      return interaction.reply({
        content: '❌ You do not have permission to link Discord accounts.',
        ephemeral: true,
      });
    }

    const discordUser = interaction.options.getUser('user');
    const employeeId = interaction.options.getString('employee_id');

    await interaction.deferReply({ ephemeral: true });

    // Find employee
    const employee = await Employee.findOne({ employeeId });
    if (!employee) {
      return interaction.editReply({ content: '❌ Employee not found.' });
    }

    // Check if Discord is already linked to another employee
    const existingLink = await Employee.findOne({ discordId: discordUser.id });
    if (existingLink && existingLink._id.toString() !== employee._id.toString()) {
      return interaction.editReply({
        content: `❌ This Discord account is already linked to **${existingLink.fullName}** (${existingLink.employeeId})`,
      });
    }

    try {
      await EmployeeService.linkDiscordAccount(
        employee._id,
        discordUser.id,
        discordUser.username,
        auditInfo
      );

      const embed = new EmbedBuilder()
        .setTitle('✅ Discord Account Linked')
        .setColor('#00ff00')
        .addFields(
          { name: 'Employee', value: `${employee.fullName} (${employee.employeeId})`, inline: true },
          { name: 'Discord', value: `<@${discordUser.id}>`, inline: true }
        )
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    } catch (error) {
      return interaction.editReply({ content: `❌ Error: ${error.message}` });
    }
  },

  async handleUnlink(interaction, actor, auditInfo) {
    if (!hasPermission(actor.role, PERMISSIONS.MANAGE_EMPLOYEES)) {
      return interaction.reply({
        content: '❌ You do not have permission to unlink Discord accounts.',
        ephemeral: true,
      });
    }

    const employeeId = interaction.options.getString('employee_id');

    await interaction.deferReply({ ephemeral: true });

    const employee = await Employee.findOne({ employeeId });
    if (!employee) {
      return interaction.editReply({ content: '❌ Employee not found.' });
    }

    if (!employee.discordId) {
      return interaction.editReply({ content: '❌ Employee does not have a linked Discord account.' });
    }

    const previousDiscordId = employee.discordId;
    employee.discordId = undefined;
    employee.discordUsername = undefined;
    employee.discordLinkedAt = undefined;
    await employee.save();

    const embed = new EmbedBuilder()
      .setTitle('✅ Discord Account Unlinked')
      .setColor('#ff9900')
      .addFields(
        { name: 'Employee', value: `${employee.fullName} (${employee.employeeId})`, inline: true },
        { name: 'Previous Discord', value: `<@${previousDiscordId}>`, inline: true }
      )
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  },

  async handleList(interaction, actor) {
    const departmentFilter = interaction.options.getString('department');
    const statusFilter = interaction.options.getString('status') || 'active';

    await interaction.deferReply({ ephemeral: true });

    const filter = {};
    if (statusFilter === 'active') filter.isActive = true;
    else if (statusFilter === 'inactive') filter.isActive = false;

    if (departmentFilter) {
      const dept = await Department.findOne({
        $or: [
          { name: new RegExp(departmentFilter, 'i') },
          { code: new RegExp(departmentFilter, 'i') },
        ],
      });
      if (dept) filter.department = dept._id;
    }

    const employees = await Employee.find(filter)
      .populate('department', 'name')
      .populate('designation', 'title')
      .sort({ firstName: 1 })
      .limit(20);

    if (employees.length === 0) {
      return interaction.editReply({ content: '📋 No employees found matching the criteria.' });
    }

    const embed = new EmbedBuilder()
      .setTitle(`📋 Employee List (${employees.length}${employees.length === 20 ? '+' : ''})`)
      .setColor('#0099ff')
      .setDescription(
        employees.map((emp, i) =>
          `${i + 1}. **${emp.fullName}** (${emp.employeeId})\n` +
          `   ${emp.designation?.title || 'N/A'} • ${emp.department?.name || 'N/A'} • ` +
          (emp.discordId ? `<@${emp.discordId}>` : '❌ Not linked')
        ).join('\n\n')
      )
      .setFooter({ text: 'Showing max 20 employees' });

    return interaction.editReply({ embeds: [embed] });
  },

  async handleDeactivate(interaction, actor, auditInfo) {
    if (!hasPermission(actor.role, PERMISSIONS.MANAGE_EMPLOYEES)) {
      return interaction.reply({
        content: '❌ You do not have permission to deactivate employees.',
        ephemeral: true,
      });
    }

    const employeeId = interaction.options.getString('employee_id');
    const reason = interaction.options.getString('reason');

    await interaction.deferReply({ ephemeral: true });

    const employee = await Employee.findOne({ employeeId });
    if (!employee) {
      return interaction.editReply({ content: '❌ Employee not found.' });
    }

    if (!employee.isActive) {
      return interaction.editReply({ content: '❌ Employee is already inactive.' });
    }

    try {
      await EmployeeService.deactivateEmployee(employee._id, reason, auditInfo);

      const embed = new EmbedBuilder()
        .setTitle('⚠️ Employee Deactivated')
        .setColor('#ff0000')
        .addFields(
          { name: 'Employee', value: `${employee.fullName} (${employee.employeeId})`, inline: true },
          { name: 'Reason', value: reason, inline: false },
          { name: 'Deactivated By', value: actor.fullName, inline: true }
        )
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    } catch (error) {
      return interaction.editReply({ content: `❌ Error: ${error.message}` });
    }
  },
};
