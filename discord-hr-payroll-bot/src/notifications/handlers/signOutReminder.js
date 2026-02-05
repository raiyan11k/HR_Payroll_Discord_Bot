/**
 * Sign-Out Reminder Handler
 * Sends reminders for employees to sign out
 */

const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { BaseNotificationHandler } = require('./base');
const { Employee, Attendance, Holiday } = require('../../shared/models');
const { startOfDay, endOfDay, formatDate } = require('../../shared/utils/dateUtils');

class SignOutReminder extends BaseNotificationHandler {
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

    // Find employees who have signed in but not signed out
    const signedInNotOut = await Attendance.find({
      date: { $gte: today, $lte: endOfDay() },
      signInTime: { $exists: true },
      signOutTime: { $exists: false },
    }).populate('employee', 'discordId firstName');

    if (signedInNotOut.length === 0) {
      this.log('No employees need sign-out reminder');
      return;
    }

    // Get channel
    const channel = await this.getChannel('discord_attendance_channel');

    // Create sign-out reminder embed
    const embed = new EmbedBuilder()
      .setTitle('🏠 End of Day Reminder')
      .setDescription(
        'Work hours are ending soon! Please remember to sign out before leaving.\n\n' +
        'Use `/signout` or click the button below.'
      )
      .setColor('#ff9900')
      .setTimestamp();

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('quick_signout')
        .setLabel('Sign Out Now')
        .setStyle(ButtonStyle.Primary)
        .setEmoji('🏠')
    );

    if (channel) {
      const mentions = signedInNotOut
        .filter(a => a.employee?.discordId)
        .map(a => `<@${a.employee.discordId}>`)
        .slice(0, 50)
        .join(' ');

      await this.sendToChannel(channel, {
        content: mentions || undefined,
        embeds: [embed],
        components: [row],
      });
      this.log('Sent sign-out reminder to channel');
    }

    // Send DMs
    const dmEmbed = new EmbedBuilder()
      .setTitle('🏠 Sign Out Reminder')
      .setDescription(
        'Work hours are ending. Don\'t forget to sign out!\n\n' +
        'Use `/signout` in the work server to mark your departure.'
      )
      .setColor('#ff9900')
      .setTimestamp();

    let dmCount = 0;
    for (const attendance of signedInNotOut) {
      if (attendance.employee?.discordId) {
        const sent = await this.sendDM(attendance.employee.discordId, { embeds: [dmEmbed] });
        if (sent) dmCount++;
        await this.sleep(100);
      }
    }

    this.log(`Sent ${dmCount} sign-out reminder DMs`);
  }
}

module.exports = { SignOutReminder };
