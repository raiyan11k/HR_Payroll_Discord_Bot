/**
 * Guild Member Add Event
 * Triggered when a new member joins the server
 */

const { Events } = require('discord.js');
const logger = require('../../shared/utils/logger');

module.exports = {
  name: Events.GuildMemberAdd,
  once: false,
  
  async execute(member) {
    logger.info(`New member joined: ${member.user.tag} in ${member.guild.name}`);
    
    // You can add welcome DM or auto-role assignment here
    // This is a placeholder for future employee onboarding features
  },
};
