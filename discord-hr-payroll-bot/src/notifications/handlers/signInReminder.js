/**
 * Sign-In Reminder Handler
 * Sends reminders for employees to sign in
 */

const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { BaseNotificationHandler } = require('./base');
const { Employee, Attendance, Holiday } = require('../../shared/models');
const { startOfDay, endOfDay, formatDate } = require('../../shared/utils/dateUtils');

class SignInReminder extends BaseNotificationHandler {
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

    // Get channel
    const channel = await this.getChannel('discord_attendance_channel');

    // Create sign-in reminder embed
    const embed = new EmbedBuilder()
      .setTitle('⏰ Good Morning! Time to Sign In')
      .setDescription(
        'Please sign in for today using `/signin` or click the button below.\n\n' +
        '📅 **' + formatDate(new Date()) + '**'
      )
      .setColor('#0099ff')
      .setTimestamp();

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('quick_signin')
        .setLabel('Sign In Now')
        .setStyle(ButtonStyle.Success)
        .setEmoji('✅')
    );

    if (channel) {
      await this.sendToChannel(channel, {
        content: '@everyone',
        embeds: [embed],
        components: [row],
      });
      this.log('Sent sign-in reminder to channel');
    }

    // Send DMs to employees who have DM notifications enabled
    const employeesWithDM = await Employee.find({
      isActive: true,
      discordId: { $exists: true, $ne: null },
      'preferences.notifications.signInReminder': { $ne: false },
    }).select('discordId firstName');

    const dmEmbed = new EmbedBuilder()
      .setTitle('⏰ Sign In Reminder')
      .setDescription(
        'Good morning! Don\'t forget to sign in for today.\n\n' +
        'Use `/signin` in the work server to mark your attendance.'
      )
      .setColor('#0099ff')
      .setTimestamp();

    let dmCount = 0;
    for (const emp of employeesWithDM) {
      const sent = await this.sendDM(emp.discordId, { embeds: [dmEmbed] });
      if (sent) dmCount++;
      await this.sleep(100);
    }

    this.log(`Sent ${dmCount} sign-in reminder DMs`);
  }

  async executeFollowup() {
    if (!this.isWorkingDay()) return;

    // Check holiday
    const today = startOfDay();
    const holiday = await Holiday.findOne({
      date: { $gte: today, $lte: endOfDay() },
      isActive: true,
    });

    if (holiday) return;

    // Find employees who haven't signed in yet
    const signedInToday = await Attendance.find({
      date: { $gte: today, $lte: endOfDay() },
    }).distinct('employee');

    const notSignedIn = await Employee.find({
      _id: { $nin: signedInToday },
      isActive: true,
      discordId: { $exists: true, $ne: null },
    }).select('discordId firstName');

    if (notSignedIn.length === 0) {
      this.log('All employees have signed in');
      return;
    }

    // Send follow-up DMs
    const embed = new EmbedBuilder()
      .setTitle('⚠️ Sign In Reminder - Follow Up')
      .setDescription(
        'You haven\'t signed in yet today. Please sign in as soon as possible.\n\n' +
        '⏰ Late sign-ins may be recorded.'
      )
      .setColor('#ff9900')
      .setTimestamp();

    let count = 0;
    for (const emp of notSignedIn) {
      const sent = await this.sendDM(emp.discordId, { embeds: [embed] });
      if (sent) count++;
      await this.sleep(100);
    }

    this.log(`Sent ${count} follow-up reminders to employees who haven't signed in`);

    // Notify HR channel
    const hrChannel = await this.getChannel('discord_hr_channel');
    if (hrChannel && notSignedIn.length > 0) {
      const hrEmbed = new EmbedBuilder()
        .setTitle('⚠️ Employees Not Signed In')
        .setDescription(
          `**${notSignedIn.length}** employees have not signed in yet:\n\n` +
          notSignedIn.slice(0, 20).map(e => `• <@${e.discordId}>`).join('\n') +
          (notSignedIn.length > 20 ? `\n... and ${notSignedIn.length - 20} more` : '')
        )
        .setColor('#ff9900')
        .setTimestamp();

      await this.sendToChannel(hrChannel, { embeds: [hrEmbed] });
    }
  }
}

module.exports = { SignInReminder };
