/**
 * Anniversary Wisher Handler
 * Sends work anniversary wishes to employees
 */

const { EmbedBuilder } = require('discord.js');
const { BaseNotificationHandler } = require('./base');
const { Employee } = require('../../shared/models');
const { formatDate } = require('../../shared/utils/dateUtils');

class AnniversaryWisher extends BaseNotificationHandler {
  constructor(client) {
    super(client);
  }

  async execute() {
    const today = new Date();
    const todayMonth = today.getMonth() + 1;
    const todayDate = today.getDate();

    // Find employees with work anniversaries today
    const anniversaryEmployees = await Employee.find({
      isActive: true,
      joinDate: { $exists: true },
    }).populate('department', 'name').then(employees => {
      return employees.filter(emp => {
        if (!emp.joinDate) return false;
        const joinDate = new Date(emp.joinDate);
        // Must be at least 1 year
        if (today.getFullYear() === joinDate.getFullYear()) return false;
        return joinDate.getMonth() + 1 === todayMonth && joinDate.getDate() === todayDate;
      });
    });

    if (anniversaryEmployees.length === 0) {
      this.log('No work anniversaries today');
      return;
    }

    this.log(`Found ${anniversaryEmployees.length} work anniversary(s) today`);

    // Get HR channel
    const hrChannel = await this.getChannel('discord_hr_channel');

    // Anniversary messages based on years
    const getAnniversaryMessage = (years) => {
      if (years === 1) {
        return 'Congratulations on completing your first year with us! Here\'s to many more! 🎊';
      } else if (years < 5) {
        return `Congratulations on ${years} amazing years with us! Thank you for your dedication! 🌟`;
      } else if (years < 10) {
        return `Wow! ${years} years of excellence! You're truly a valuable member of our team! 💎`;
      } else {
        return `Incredible ${years} years of service! Your dedication and loyalty are truly inspiring! 🏆`;
      }
    };

    for (const employee of anniversaryEmployees) {
      const years = this.calculateYears(employee.joinDate);
      if (years < 1) continue;

      const message = getAnniversaryMessage(years);

      // Milestone emoji
      const milestoneEmoji = years >= 10 ? '🏆' : years >= 5 ? '💎' : years >= 3 ? '⭐' : '🎉';

      // Send personal DM
      if (employee.discordId) {
        const personalEmbed = new EmbedBuilder()
          .setTitle(`${milestoneEmoji} Happy Work Anniversary! ${milestoneEmoji}`)
          .setDescription(
            `**Congratulations on ${years} year${years > 1 ? 's' : ''} with us, ${employee.firstName}!**\n\n` +
            `${message}\n\n` +
            `Thank you for being part of our journey! 🙏`
          )
          .setColor('#ffd700')
          .addFields(
            { name: '📅 Join Date', value: formatDate(employee.joinDate), inline: true },
            { name: '📊 Years of Service', value: years.toString(), inline: true }
          )
          .setTimestamp();

        await this.sendDM(employee.discordId, { embeds: [personalEmbed] });
        this.log(`Sent anniversary DM to ${employee.fullName}`);
      }

      // Announce in HR channel
      if (hrChannel) {
        const announcementEmbed = new EmbedBuilder()
          .setTitle(`${milestoneEmoji} Work Anniversary Celebration! ${milestoneEmoji}`)
          .setDescription(
            `🎊 **Please join us in congratulating ${employee.fullName}** 🎊\n\n` +
            (employee.discordId ? `<@${employee.discordId}>\n\n` : '') +
            `**${years} year${years > 1 ? 's' : ''} of service!**\n\n` +
            `${message}`
          )
          .setColor('#ffd700')
          .addFields(
            { name: '🏢 Department', value: employee.department?.name || 'N/A', inline: true },
            { name: '📅 Join Date', value: formatDate(employee.joinDate), inline: true }
          )
          .setFooter({ text: 'Thank you for your dedication!' })
          .setTimestamp();

        await this.sendToChannel(hrChannel, {
          content: employee.discordId ? `🎊 Congratulations <@${employee.discordId}>! 🎊` : undefined,
          embeds: [announcementEmbed],
        });
        this.log(`Announced anniversary for ${employee.fullName} (${years} years)`);
      }
    }
  }

  calculateYears(joinDate) {
    if (!joinDate) return 0;
    
    const today = new Date();
    const join = new Date(joinDate);
    let years = today.getFullYear() - join.getFullYear();
    const monthDiff = today.getMonth() - join.getMonth();
    
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < join.getDate())) {
      years--;
    }
    
    return years;
  }
}

module.exports = { AnniversaryWisher };
