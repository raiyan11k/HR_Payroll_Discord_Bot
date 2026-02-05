/**
 * Base Notification Handler
 * Abstract class for all notification handlers
 */

const logger = require('../../shared/utils/logger');
const { SettingsService } = require('../../shared/services');

class BaseNotificationHandler {
  constructor(client) {
    this.client = client;
    this.name = this.constructor.name;
  }

  async execute() {
    throw new Error('execute() must be implemented');
  }

  async getChannel(settingKey) {
    const channelId = await SettingsService.getValue(settingKey);
    if (!channelId) {
      logger.warn(`No channel configured for ${settingKey}`);
      return null;
    }

    try {
      return await this.client.channels.fetch(channelId);
    } catch (error) {
      logger.error(`Failed to fetch channel ${channelId}:`, error);
      return null;
    }
  }

  async sendDM(userId, content) {
    try {
      const user = await this.client.users.fetch(userId);
      await user.send(content);
      return true;
    } catch (error) {
      if (error.code === 50007) {
        logger.warn(`Cannot DM user ${userId} - DMs disabled`);
      } else {
        logger.error(`Failed to DM user ${userId}:`, error);
      }
      return false;
    }
  }

  async sendBulkDMs(userIds, content) {
    const results = {
      success: 0,
      failed: 0,
    };

    for (const userId of userIds) {
      const success = await this.sendDM(userId, content);
      if (success) results.success++;
      else results.failed++;

      // Small delay to avoid rate limits
      await this.sleep(100);
    }

    return results;
  }

  async sendToChannel(channel, content) {
    try {
      await channel.send(content);
      return true;
    } catch (error) {
      logger.error(`Failed to send to channel ${channel.id}:`, error);
      return false;
    }
  }

  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  isWorkingDay(date = new Date()) {
    const day = date.getDay();
    // 0 = Sunday, 6 = Saturday (assuming Sat is working, Sun is not)
    return day !== 0;
  }

  log(message, level = 'info') {
    logger[level](`[${this.name}] ${message}`);
  }
}

module.exports = { BaseNotificationHandler };
