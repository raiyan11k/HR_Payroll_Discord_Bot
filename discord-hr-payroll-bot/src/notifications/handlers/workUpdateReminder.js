/**
 * Work Update Reminder Handler
 * Sends reminders for employees to submit daily work updates
 */

const { EmbedBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { BaseNotificationHandler } = require('./base');
const { Employee, WorkUpdate, Holiday } = require('../../shared/models');
const { startOfDay, endOfDay, formatDate } = require('../../shared/utils/dateUtils');

class WorkUpdateReminder extends BaseNotificationHandler {
  constructor(client) {
    super(client);
  }

  async execute() {
    if (!this.isWorkingDay()) {
      this.log('Skipping - not a working day');
      return;
    }

    // Check if today is a holiday
    const today = startOfDay();
    const holiday = await Holiday.findOne({
      date: { $gte: today, $lte: endOfDay() },
      isActive: true,
    });

    if (holiday) {
      this.log(`Skipping - Holiday: ${holiday.name}`);
      return;
    }

    // Find employees who haven't submitted work update today
    const submittedToday = await WorkUpdate.find({
      date: { $gte: today, $lte: endOfDay() },
    }).distinct('employee');

    const notSubmitted = await Employee.find({
      _id: { $nin: submittedToday },
      isActive: true,
      discordId: { $exists: true, $ne: null },
      role: { $ne: 'super_admin' }, // Don't remind super admins
    }).select('discordId firstName');

    if (notSubmitted.length === 0) {
      this.log('All employees have submitted updates');
      return;
    }

    // Get channel
    const channel = await this.getChannel('discord_updates_channel');

    // Create work update reminder embed
    const embed = new EmbedBuilder()
      .setTitle('📝 Daily Work Update Reminder')
      .setDescription(
        'Please submit your daily work update before the end of the day!\n\n' +
        '**Include:**\n' +
        '• Tasks completed today\n' +
        '• Tasks planned for tomorrow\n' +
        '• Any blockers or issues\n\n' +
        'Use `/work-update` to submit your update.'
      )
      .setColor('#0099ff')
      .setTimestamp();

    if (channel) {
      const mentions = notSubmitted
        .map(e => `<@${e.discordId}>`)
        .slice(0, 50)
        .join(' ');

      await this.sendToChannel(channel, {
        content: mentions || undefined,
        embeds: [embed],
      });
      this.log('Sent work update reminder to channel');
    }

    // Send DMs to employees
    const dmEmbed = new EmbedBuilder()
      .setTitle('📝 Work Update Reminder')
      .setDescription(
        'You haven\'t submitted your work update for today yet.\n\n' +
        'Please submit your update using `/work-update` in the work server.\n\n' +
        '**Remember to include:**\n' +
        '• What you completed today\n' +
        '• What you plan to do tomorrow\n' +
        '• Any blockers or concerns'
      )
      .setColor('#ff9900')
      .setTimestamp();

    let dmCount = 0;
    for (const emp of notSubmitted) {
      const sent = await this.sendDM(emp.discordId, { embeds: [dmEmbed] });
      if (sent) dmCount++;
      await this.sleep(100);
    }

    this.log(`Sent ${dmCount} work update reminder DMs`);

    // Notify managers about pending updates
    const hrChannel = await this.getChannel('discord_hr_channel');
    if (hrChannel && notSubmitted.length > 5) {
      const hrEmbed = new EmbedBuilder()
        .setTitle('⚠️ Pending Work Updates')
        .setDescription(
          `**${notSubmitted.length}** employees haven\'t submitted their work updates yet.`
        )
        .setColor('#ff9900')
        .setTimestamp();

      await this.sendToChannel(hrChannel, { embeds: [hrEmbed] });
    }
  }
}

module.exports = { WorkUpdateReminder };
