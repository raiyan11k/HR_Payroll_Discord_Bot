/**
 * Birthday Wisher Handler
 * Sends birthday wishes to employees
 */

const { EmbedBuilder } = require('discord.js');
const { BaseNotificationHandler } = require('./base');
const { Employee } = require('../../shared/models');
const { startOfDay, endOfDay, formatDate } = require('../../shared/utils/dateUtils');

class BirthdayWisher extends BaseNotificationHandler {
  constructor(client) {
    super(client);
  }

  async execute() {
    const today = new Date();
    const todayMonth = today.getMonth() + 1;
    const todayDate = today.getDate();

    // Find employees with birthdays today
    // We need to match month and day regardless of year
    const birthdayEmployees = await Employee.find({
      isActive: true,
      dateOfBirth: { $exists: true },
    }).then(employees => {
      return employees.filter(emp => {
        if (!emp.dateOfBirth) return false;
        const dob = new Date(emp.dateOfBirth);
        return dob.getMonth() + 1 === todayMonth && dob.getDate() === todayDate;
      });
    });

    if (birthdayEmployees.length === 0) {
      this.log('No birthdays today');
      return;
    }

    this.log(`Found ${birthdayEmployees.length} birthday(s) today`);

    // Get HR channel for announcement
    const hrChannel = await this.getChannel('discord_hr_channel');

    // Birthday messages
    const birthdayMessages = [
      'Wishing you a day filled with happiness and a year filled with joy! 🎂',
      'May your birthday be the start of a year filled with good luck, good health, and much happiness! 🎉',
      'Hope your special day brings you all that your heart desires! 🎈',
      'Another year older, another year wiser! Have a fantastic birthday! 🎁',
      'May this birthday be the beginning of a great adventure! 🌟',
    ];

    for (const employee of birthdayEmployees) {
      const age = this.calculateAge(employee.dateOfBirth);
      const message = birthdayMessages[Math.floor(Math.random() * birthdayMessages.length)];

      // Send personal DM
      if (employee.discordId) {
        const personalEmbed = new EmbedBuilder()
          .setTitle('🎂 Happy Birthday! 🎉')
          .setDescription(
            `**Happy ${age ? `${age}th ` : ''}Birthday, ${employee.firstName}!**\n\n` +
            `${message}\n\n` +
            `From your friends at work! 🎊`
          )
          .setColor('#ff69b4')
          .setImage('https://media.giphy.com/media/feio2yIUMtdqWjRiaF/giphy.gif')
          .setTimestamp();

        await this.sendDM(employee.discordId, { embeds: [personalEmbed] });
        this.log(`Sent birthday DM to ${employee.fullName}`);
      }

      // Announce in HR channel
      if (hrChannel) {
        const announcementEmbed = new EmbedBuilder()
          .setTitle('🎂 Birthday Celebration! 🎉')
          .setDescription(
            `🎈 **Let's wish ${employee.fullName} a very Happy Birthday!** 🎈\n\n` +
            (employee.discordId ? `${employee.discordId ? `<@${employee.discordId}>` : employee.fullName}\n\n` : '') +
            `${message}`
          )
          .setColor('#ff69b4')
          .setThumbnail(employee.discordId ? 
            `https://cdn.discordapp.com/avatars/${employee.discordId}/placeholder.png` : 
            null)
          .setFooter({ text: `${employee.department || 'Team'} Member` })
          .setTimestamp();

        await this.sendToChannel(hrChannel, {
          content: employee.discordId ? `🎂 Happy Birthday <@${employee.discordId}>! 🎂` : undefined,
          embeds: [announcementEmbed],
        });
        this.log(`Announced birthday for ${employee.fullName}`);
      }
    }
  }

  calculateAge(dateOfBirth) {
    if (!dateOfBirth) return null;
    
    const today = new Date();
    const birthDate = new Date(dateOfBirth);
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();
    
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    
    return age;
  }
}

module.exports = { BirthdayWisher };
