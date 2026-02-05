/**
 * Discord Routes
 * Endpoints for Discord-related operations
 */

const express = require('express');
const router = express.Router();
const bot = require('../../discord-bot/index');
const { authenticate, authorize } = require('../middleware/auth');
const { asyncHandler, errors } = require('../middleware/errorHandler');
const { PERMISSIONS } = require('../../shared/constants/roles');
const Employee = require('../../shared/models/Employee');

/**
 * @route GET /api/discord/members
 * @desc Get all Discord members from the guild (excluding bots and already linked employees)
 * @access Private - HR Admin, Super Admin
 */
router.get('/members',
  authenticate,
  authorize(PERMISSIONS.VIEW_ALL_EMPLOYEES),
  asyncHandler(async (req, res) => {
    const client = bot.client;
    
    if (!client || !client.isReady()) {
      throw errors.ServiceUnavailable('Discord bot is not connected');
    }

    // Get the first guild (or use a specific guild ID from config)
    const guild = client.guilds.cache.first();
    
    if (!guild) {
      throw errors.NotFound('No Discord guild found');
    }

    // Fetch all members
    await guild.members.fetch();

    // Get already linked Discord IDs
    const linkedEmployees = await Employee.find(
      { discordId: { $exists: true, $ne: null } },
      { discordId: 1 }
    ).lean();
    const linkedDiscordIds = new Set(linkedEmployees.map(e => e.discordId));

    // Filter out bots and already linked members
    const members = guild.members.cache
      .filter(member => !member.user.bot && !linkedDiscordIds.has(member.id))
      .map(member => ({
        discordId: member.id,
        username: member.user.username,
        displayName: member.displayName || member.user.globalName || member.user.username,
        discriminator: member.user.discriminator,
        avatar: member.user.displayAvatarURL({ size: 64 }),
        joinedAt: member.joinedAt,
        roles: member.roles.cache
          .filter(role => role.name !== '@everyone')
          .map(role => ({ id: role.id, name: role.name, color: role.hexColor })),
      }))
      .sort((a, b) => a.displayName.localeCompare(b.displayName));

    res.json({
      success: true,
      data: {
        members,
        guildName: guild.name,
        guildId: guild.id,
        totalMembers: members.length,
      },
    });
  })
);

/**
 * @route GET /api/discord/members/all
 * @desc Get all Discord members from the guild (including linked ones)
 * @access Private - HR Admin, Super Admin
 */
router.get('/members/all',
  authenticate,
  authorize(PERMISSIONS.VIEW_ALL_EMPLOYEES),
  asyncHandler(async (req, res) => {
    const client = bot.client;
    
    if (!client || !client.isReady()) {
      throw errors.ServiceUnavailable('Discord bot is not connected');
    }

    const guild = client.guilds.cache.first();
    
    if (!guild) {
      throw errors.NotFound('No Discord guild found');
    }

    await guild.members.fetch();

    // Get linked employees with their Discord IDs
    const linkedEmployees = await Employee.find(
      { discordId: { $exists: true, $ne: null } },
      { discordId: 1, firstName: 1, lastName: 1, employeeId: 1 }
    ).lean();
    const linkedMap = new Map(linkedEmployees.map(e => [e.discordId, e]));

    const members = guild.members.cache
      .filter(member => !member.user.bot)
      .map(member => ({
        discordId: member.id,
        username: member.user.username,
        displayName: member.displayName || member.user.globalName || member.user.username,
        discriminator: member.user.discriminator,
        avatar: member.user.displayAvatarURL({ size: 64 }),
        joinedAt: member.joinedAt,
        isLinked: linkedMap.has(member.id),
        linkedEmployee: linkedMap.get(member.id) || null,
        roles: member.roles.cache
          .filter(role => role.name !== '@everyone')
          .map(role => ({ id: role.id, name: role.name, color: role.hexColor })),
      }))
      .sort((a, b) => a.displayName.localeCompare(b.displayName));

    res.json({
      success: true,
      data: {
        members,
        guildName: guild.name,
        guildId: guild.id,
        totalMembers: members.length,
        linkedCount: linkedEmployees.length,
      },
    });
  })
);

/**
 * @route GET /api/discord/guild
 * @desc Get guild information
 * @access Private
 */
router.get('/guild',
  authenticate,
  asyncHandler(async (req, res) => {
    const client = bot.client;
    
    if (!client || !client.isReady()) {
      throw errors.ServiceUnavailable('Discord bot is not connected');
    }

    const guild = client.guilds.cache.first();
    
    if (!guild) {
      throw errors.NotFound('No Discord guild found');
    }

    res.json({
      success: true,
      data: {
        guild: {
          id: guild.id,
          name: guild.name,
          icon: guild.iconURL({ size: 128 }),
          memberCount: guild.memberCount,
          createdAt: guild.createdAt,
        },
      },
    });
  })
);

module.exports = router;
