/**
 * Ready Event
 * Triggered when the bot successfully connects to Discord
 */

const { Events, ActivityType } = require('discord.js');
const logger = require('../../shared/utils/logger');

module.exports = {
  name: Events.ClientReady,
  once: true,
  
  async execute(client) {
    logger.info(`✅ Bot ready! Logged in as ${client.user.tag}`);
    logger.info(`📊 Serving ${client.guilds.cache.size} guild(s)`);
    logger.info(`👥 Total members: ${client.guilds.cache.reduce((acc, guild) => acc + guild.memberCount, 0)}`);
    
    // Set bot presence/activity
    client.user.setPresence({
      activities: [{
        name: '/help | HR Payroll Bot',
        type: ActivityType.Watching,
      }],
      status: 'online',
    });

    // Log all guilds
    client.guilds.cache.forEach(guild => {
      logger.debug(`Connected to guild: ${guild.name} (${guild.id}) - ${guild.memberCount} members`);
    });
  },
};
