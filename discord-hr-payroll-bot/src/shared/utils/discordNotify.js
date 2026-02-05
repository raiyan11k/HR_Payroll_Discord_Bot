/**
 * Discord Notification Utility
 * Sends DM notifications to employees via Discord
 */

const { EmbedBuilder } = require('discord.js');
const logger = require('./logger');

// Store reference to Discord client
let discordClient = null;

/**
 * Set the Discord client reference
 * @param {Client} client - Discord.js client
 */
function setClient(client) {
  discordClient = client;
  logger.info('Discord notification client set');
}

/**
 * Get the Discord client
 * @returns {Client|null}
 */
function getClient() {
  return discordClient;
}

/**
 * Send a DM to a user by Discord ID
 * @param {string} discordId - User's Discord ID
 * @param {object} options - { embeds, content }
 * @returns {Promise<boolean>} - Whether the message was sent
 */
async function sendDM(discordId, options) {
  if (!discordClient) {
    logger.warn('Discord client not set, cannot send DM');
    return false;
  }

  try {
    const user = await discordClient.users.fetch(discordId);
    if (!user) {
      logger.warn(`User not found: ${discordId}`);
      return false;
    }

    await user.send(options);
    logger.debug(`DM sent to ${discordId}`);
    return true;
  } catch (error) {
    logger.warn(`Failed to send DM to ${discordId}:`, error.message);
    return false;
  }
}

/**
 * Notify employee about leave approval
 * @param {object} employee - Employee document
 * @param {object} leave - Leave request document
 * @param {string} approverName - Name of the approver
 * @param {string} comments - Optional comments
 */
async function notifyLeaveApproved(employee, leave, approverName, comments = '') {
  if (!employee.discordId) return false;

  const embed = new EmbedBuilder()
    .setTitle('✅ Your Leave Request has been Approved!')
    .setColor(0x00FF00)
    .setDescription(`Great news! Your leave request has been approved by **${approverName}**.`)
    .addFields(
      { name: '📋 Request ID', value: leave.requestId, inline: true },
      { name: '📅 From', value: formatDate(leave.fromDate), inline: true },
      { name: '📅 To', value: formatDate(leave.toDate), inline: true },
      { name: '📆 Days', value: leave.numberOfDays.toString(), inline: true },
      { name: '🏷️ Leave Type', value: leave.leaveType.replace('_', ' ').toUpperCase(), inline: true },
      { name: '👤 Approved By', value: approverName, inline: true }
    )
    .setTimestamp()
    .setFooter({ text: 'HR Payroll Bot' });

  if (comments) {
    embed.addFields({ name: '💬 Comments', value: comments, inline: false });
  }

  return sendDM(employee.discordId, { embeds: [embed] });
}

/**
 * Notify employee about leave rejection
 * @param {object} employee - Employee document
 * @param {object} leave - Leave request document
 * @param {string} approverName - Name of the approver
 * @param {string} reason - Rejection reason
 */
async function notifyLeaveRejected(employee, leave, approverName, reason) {
  if (!employee.discordId) return false;

  const embed = new EmbedBuilder()
    .setTitle('❌ Your Leave Request has been Rejected')
    .setColor(0xFF0000)
    .setDescription(`Unfortunately, your leave request has been rejected by **${approverName}**.`)
    .addFields(
      { name: '📋 Request ID', value: leave.requestId, inline: true },
      { name: '📅 From', value: formatDate(leave.fromDate), inline: true },
      { name: '📅 To', value: formatDate(leave.toDate), inline: true },
      { name: '📆 Days', value: leave.numberOfDays.toString(), inline: true },
      { name: '🏷️ Leave Type', value: leave.leaveType.replace('_', ' ').toUpperCase(), inline: true },
      { name: '👤 Rejected By', value: approverName, inline: true },
      { name: '📝 Reason', value: reason, inline: false }
    )
    .setTimestamp()
    .setFooter({ text: 'HR Payroll Bot • You can apply for a different date if needed' });

  return sendDM(employee.discordId, { embeds: [embed] });
}

/**
 * Notify employee about leave cancellation
 * @param {object} employee - Employee document
 * @param {object} leave - Leave request document
 * @param {string} cancelledBy - Name of who cancelled it
 * @param {string} reason - Cancellation reason
 */
async function notifyLeaveCancelled(employee, leave, cancelledBy, reason = '') {
  if (!employee.discordId) return false;

  const embed = new EmbedBuilder()
    .setTitle('🚫 Leave Request Cancelled')
    .setColor(0xFFA500)
    .setDescription(`Your leave request has been cancelled.`)
    .addFields(
      { name: '📋 Request ID', value: leave.requestId, inline: true },
      { name: '📅 From', value: formatDate(leave.fromDate), inline: true },
      { name: '📅 To', value: formatDate(leave.toDate), inline: true },
      { name: '🏷️ Leave Type', value: leave.leaveType.replace('_', ' ').toUpperCase(), inline: true },
      { name: '👤 Cancelled By', value: cancelledBy, inline: true }
    )
    .setTimestamp()
    .setFooter({ text: 'HR Payroll Bot' });

  if (reason) {
    embed.addFields({ name: '📝 Reason', value: reason, inline: false });
  }

  return sendDM(employee.discordId, { embeds: [embed] });
}

/**
 * Notify employee about new leave request (confirmation)
 * @param {object} employee - Employee document
 * @param {object} leave - Leave request document
 */
async function notifyLeaveApplied(employee, leave) {
  if (!employee.discordId) return false;

  const embed = new EmbedBuilder()
    .setTitle('📤 Leave Request Submitted')
    .setColor(0x3498DB)
    .setDescription('Your leave request has been submitted and is pending approval.')
    .addFields(
      { name: '📋 Request ID', value: leave.requestId, inline: true },
      { name: '📅 From', value: formatDate(leave.fromDate), inline: true },
      { name: '📅 To', value: formatDate(leave.toDate), inline: true },
      { name: '📆 Days', value: leave.numberOfDays.toString(), inline: true },
      { name: '🏷️ Leave Type', value: leave.leaveType.replace('_', ' ').toUpperCase(), inline: true },
      { name: '⏳ Status', value: 'Pending Approval', inline: true }
    )
    .setTimestamp()
    .setFooter({ text: 'HR Payroll Bot • You will be notified once approved/rejected' });

  if (leave.reason) {
    embed.addFields({ name: '📝 Reason', value: leave.reason, inline: false });
  }

  return sendDM(employee.discordId, { embeds: [embed] });
}

/**
 * Helper function to format date
 * @param {Date} date 
 * @returns {string}
 */
function formatDate(date) {
  return new Date(date).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

module.exports = {
  setClient,
  getClient,
  sendDM,
  notifyLeaveApproved,
  notifyLeaveRejected,
  notifyLeaveCancelled,
  notifyLeaveApplied,
};
