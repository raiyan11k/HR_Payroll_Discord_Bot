/**
 * Help Command
 * /help - Show available commands
 */

const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('Show available commands and their usage'),

  cooldown: 5,

  async execute(interaction) {
    const embed = new EmbedBuilder()
      .setColor(0x0099FF)
      .setTitle('📚 HR Payroll Bot - Help')
      .setDescription('Here are all the available commands:')
      .addFields(
        {
          name: '⏰ **Attendance Commands**',
          value: [
            '`/signin [note]` - Clock in for the day',
            '`/signout [note]` - Clock out for the day',
            '`/status` - View today\'s attendance status',
            '`/attendance [month] [year]` - View attendance history',
          ].join('\n'),
          inline: false,
        },
        {
          name: '🏖️ **Leave Commands**',
          value: [
            '`/leave apply <type> <from> <to> <reason>` - Apply for leave',
            '`/leave balance` - View your leave balance',
            '`/leave history` - View leave history',
            '`/leave cancel <id>` - Cancel a pending request',
          ].join('\n'),
          inline: false,
        },
        {
          name: '📝 **Work Update Commands**',
          value: [
            '`/update <description> [project] [hours]` - Log work update',
            '`/myupdates [date]` - View your work updates',
            '`/teamupdates [date]` - View team updates (Managers)',
          ].join('\n'),
          inline: false,
        },
        {
          name: '💰 **Payroll Commands**',
          value: [
            '`/payslip [month] [year]` - Get your payslip via DM',
          ].join('\n'),
          inline: false,
        },
        {
          name: '👤 **Profile Commands**',
          value: [
            '`/profile` - View your profile',
            '`/link` - Link Discord account (if not linked)',
          ].join('\n'),
          inline: false,
        }
      )
      .setFooter({ text: 'Need help? Contact HR or your manager.' })
      .setTimestamp();

    return interaction.reply({ embeds: [embed], ephemeral: true });
  },
};
