/**
 * Admin Announcement Command
 * HR/Admin commands for making announcements with interactive date picker
 */

const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { Employee } = require('../../../shared/models');
const { PERMISSIONS, hasPermission } = require('../../../shared/constants/roles');
const { SettingsService, HolidayService } = require('../../../shared/services');
const datePicker = require('../../utils/datePicker');
const logger = require('../../../shared/utils/logger');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('announce')
    .setDescription('Make HR announcements')
    .addSubcommand(sub =>
      sub.setName('general')
        .setDescription('Make a general announcement')
        .addStringOption(opt =>
          opt.setName('title')
            .setDescription('Announcement title')
            .setRequired(true))
        .addStringOption(opt =>
          opt.setName('message')
            .setDescription('Announcement message')
            .setRequired(true))
        .addChannelOption(opt =>
          opt.setName('channel')
            .setDescription('Channel to post in')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(false))
        .addBooleanOption(opt =>
          opt.setName('mention_everyone')
            .setDescription('Mention @everyone')
            .setRequired(false)))
    .addSubcommand(sub =>
      sub.setName('holiday')
        .setDescription('Announce an upcoming holiday (with date picker)')
        .addStringOption(opt =>
          opt.setName('name')
            .setDescription('Holiday name')
            .setRequired(true))
        .addStringOption(opt =>
          opt.setName('description')
            .setDescription('Additional details')
            .setRequired(false)))
    .addSubcommand(sub =>
      sub.setName('birthday')
        .setDescription('Wish happy birthday to an employee')
        .addUserOption(opt =>
          opt.setName('user')
            .setDescription('Employee to wish')
            .setRequired(true))
        .addStringOption(opt =>
          opt.setName('message')
            .setDescription('Custom message')
            .setRequired(false)))
    .addSubcommand(sub =>
      sub.setName('welcome')
        .setDescription('Welcome a new team member')
        .addUserOption(opt =>
          opt.setName('user')
            .setDescription('New team member')
            .setRequired(true))
        .addStringOption(opt =>
          opt.setName('role')
            .setDescription('Their role/designation')
            .setRequired(false))
        .addStringOption(opt =>
          opt.setName('department')
            .setDescription('Their department')
            .setRequired(false)))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),

  async execute(interaction) {
    const subcommand = interaction.options.getSubcommand();

    // Get actor
    const actor = await Employee.findByDiscordId(interaction.user.id);
    if (!actor || !hasPermission(actor.role, PERMISSIONS.VIEW_ALL_EMPLOYEES)) {
      return interaction.reply({
        content: '❌ You do not have permission to make announcements.',
        ephemeral: true,
      });
    }

    switch (subcommand) {
      case 'general':
        return this.handleGeneral(interaction, actor);
      case 'holiday':
        return this.showHolidayDatePicker(interaction, actor);
      case 'birthday':
        return this.handleBirthday(interaction, actor);
      case 'welcome':
        return this.handleWelcome(interaction, actor);
      default:
        return interaction.reply({ content: 'Unknown subcommand', ephemeral: true });
    }
  },

  async handleGeneral(interaction, actor) {
    const title = interaction.options.getString('title');
    const message = interaction.options.getString('message');
    const channel = interaction.options.getChannel('channel') || interaction.channel;
    const mentionEveryone = interaction.options.getBoolean('mention_everyone') || false;

    const embed = new EmbedBuilder()
      .setTitle(`📢 ${title}`)
      .setDescription(message)
      .setColor('#0099ff')
      .setFooter({ text: `Announced by ${actor.fullName}` })
      .setTimestamp();

    try {
      const content = mentionEveryone ? '@everyone' : '';
      await channel.send({ content, embeds: [embed] });

      return interaction.reply({
        content: `✅ Announcement posted in ${channel}`,
        ephemeral: true,
      });
    } catch (error) {
      return interaction.reply({
        content: `❌ Failed to post announcement: ${error.message}`,
        ephemeral: true,
      });
    }
  },

  async showHolidayDatePicker(interaction, actor) {
    const name = interaction.options.getString('name');
    const description = interaction.options.getString('description') || '';

    await interaction.deferReply({ ephemeral: true });

    const { embed, components, sessionKey } = datePicker.createDatePicker({
      commandName: 'announce-holiday',
      userId: interaction.user.id,
      title: '🎉 Holiday Announcement',
      description: `Announcing holiday: **${name}**\n\nSelect the date for the holiday:\n📅 **Pick a month first, then a day.**`,
      allowPast: false, // Holidays should be in the future
      metadata: {
        actorId: actor._id.toString(),
        actorName: actor.fullName,
        actorRole: actor.role,
        holidayName: name,
        holidayDescription: description,
        channelId: interaction.channel.id,
        guildId: interaction.guild.id,
      },
    });

    return interaction.editReply({ embeds: [embed], components });
  },

  /**
   * Handle date selection for holiday announcement
   */
  async handleDateSelected(interaction, result) {
    try {
      const { date, formattedDate, session } = result;
      const { actorId, actorName, actorRole, holidayName, holidayDescription, channelId, guildId } = session.metadata;

      // Format date nicely
      const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
      const formattedDateDisplay = date.toLocaleDateString('en-US', options);

      // Calculate days until holiday
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const targetDate = new Date(date);
      targetDate.setHours(0, 0, 0, 0);
      const daysUntil = Math.ceil((targetDate - today) / (1000 * 60 * 60 * 24));

      let daysText = '';
      if (daysUntil === 0) daysText = '**Today!**';
      else if (daysUntil === 1) daysText = '**Tomorrow!**';
      else if (daysUntil > 0) daysText = `**In ${daysUntil} days**`;
      else daysText = `*${Math.abs(daysUntil)} days ago*`;

      const embed = new EmbedBuilder()
        .setTitle(`🎉 Holiday Announcement: ${holidayName}`)
        .setColor('#ff9900')
        .addFields(
          { name: '📅 Date', value: formattedDateDisplay, inline: true },
          { name: '⏱️ When', value: daysText, inline: true }
        )
        .setFooter({ text: `Announced by HR` })
        .setTimestamp();

      if (holidayDescription) {
        embed.setDescription(holidayDescription);
      }

      // Try to create the holiday in the system
      try {
        await HolidayService.createHoliday({
          date,
          name: holidayName,
          description: holidayDescription,
          type: 'public',
        }, {
          performedBy: actorId,
          performedByName: actorName,
          performedByRole: actorRole,
          source: 'discord',
        });
      } catch (err) {
        // Holiday might already exist, that's OK
        logger.debug('Holiday may already exist:', err.message);
      }

      // Get the channel to post in
      const channel = await interaction.client.channels.fetch(channelId);
      if (channel) {
        await channel.send({ content: '@everyone', embeds: [embed] });
      }

      return interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setColor(0x00FF00)
            .setTitle('✅ Holiday Announcement Posted!')
            .setDescription(`**${holidayName}** on ${formattedDateDisplay}`)
            .setTimestamp()
        ],
        components: [],
      });
    } catch (error) {
      logger.error('Error in announce holiday handleDateSelected:', error);
      return interaction.editReply({
        content: '❌ An error occurred while posting the announcement.',
        embeds: [],
        components: [],
      });
    }
  },

  async handleBirthday(interaction, actor) {
    const user = interaction.options.getUser('user');
    const customMessage = interaction.options.getString('message');

    // Get employee info
    const employee = await Employee.findByDiscordId(user.id);

    const defaultMessages = [
      'Wishing you a fantastic birthday filled with joy and happiness!',
      'May this special day bring you endless happiness and wonderful memories!',
      'Hope your birthday is as wonderful as you are!',
      'Happy Birthday! May all your dreams come true!',
    ];

    const message = customMessage || defaultMessages[Math.floor(Math.random() * defaultMessages.length)];

    const embed = new EmbedBuilder()
      .setTitle('🎂 Happy Birthday! 🎉')
      .setDescription(`**${employee ? employee.fullName : user.username}**\n\n${message}`)
      .setColor('#ff69b4')
      .setThumbnail(user.displayAvatarURL({ dynamic: true }))
      .setFooter({ text: 'Wishing you the best! - HR Team' })
      .setTimestamp();

    await interaction.channel.send({
      content: `🎈 ${user} 🎈`,
      embeds: [embed],
    });

    return interaction.reply({
      content: '✅ Birthday wish posted!',
      ephemeral: true,
    });
  },

  async handleWelcome(interaction, actor) {
    const user = interaction.options.getUser('user');
    const role = interaction.options.getString('role') || 'Team Member';
    const department = interaction.options.getString('department') || 'Our Company';

    // Get employee info if available
    const employee = await Employee.findByDiscordId(user.id);

    const embed = new EmbedBuilder()
      .setTitle('👋 Welcome to the Team!')
      .setDescription(
        `Please join us in welcoming **${employee ? employee.fullName : user.username}** to ${department}!\n\n` +
        `**Role:** ${role}\n\n` +
        `We're excited to have you on board! Feel free to introduce yourself and don't hesitate to ask if you need any help. 🙌`
      )
      .setColor('#00ff00')
      .setThumbnail(user.displayAvatarURL({ dynamic: true }))
      .setFooter({ text: 'Welcome aboard! - HR Team' })
      .setTimestamp();

    await interaction.channel.send({
      content: `🎉 Welcome ${user}! 🎉`,
      embeds: [embed],
    });

    return interaction.reply({
      content: '✅ Welcome message posted!',
      ephemeral: true,
    });
  },
};
