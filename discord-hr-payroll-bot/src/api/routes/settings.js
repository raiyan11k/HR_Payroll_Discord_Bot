/**
 * Settings Routes
 * System settings management endpoints
 */

const express = require('express');
const router = express.Router();
const { SettingsService } = require('../../shared/services');
const { authenticate, authorize } = require('../middleware/auth');
const { asyncHandler, errors } = require('../middleware/errorHandler');
const { PERMISSIONS } = require('../../shared/constants/roles');

/**
 * @route GET /api/settings
 * @desc Get all settings grouped by category
 * @access Private - Super Admin
 */
router.get('/',
  authenticate,
  authorize(PERMISSIONS.MANAGE_SETTINGS),
  asyncHandler(async (req, res) => {
    const settings = await SettingsService.getAllGrouped();

    res.json({
      success: true,
      data: { settings },
    });
  })
);

/**
 * @route GET /api/settings/category/:category
 * @desc Get settings by category
 * @access Private - Super Admin
 */
router.get('/category/:category',
  authenticate,
  authorize(PERMISSIONS.MANAGE_SETTINGS),
  asyncHandler(async (req, res) => {
    const settings = await SettingsService.getByCategory(req.params.category);

    res.json({
      success: true,
      data: { settings },
    });
  })
);

/**
 * @route GET /api/settings/discord
 * @desc Get Discord configuration settings
 * @access Private - Super Admin
 */
router.get('/discord',
  authenticate,
  authorize(PERMISSIONS.MANAGE_SETTINGS),
  asyncHandler(async (req, res) => {
    const [roles, channels] = await Promise.all([
      SettingsService.getDiscordRoles(),
      SettingsService.getDiscordChannels(),
    ]);

    res.json({
      success: true,
      data: { roles, channels },
    });
  })
);

/**
 * @route GET /api/settings/public
 * @desc Get public settings (company info, etc.)
 * @access Private
 */
router.get('/public',
  authenticate,
  asyncHandler(async (req, res) => {
    const publicSettings = {};
    const publicKeys = [
      'company_name',
      'company_logo',
      'work_start_time',
      'work_end_time',
      'working_days',
      'timezone',
    ];

    for (const key of publicKeys) {
      publicSettings[key] = await SettingsService.getValue(key);
    }

    res.json({
      success: true,
      data: { settings: publicSettings },
    });
  })
);

/**
 * @route GET /api/settings/:key
 * @desc Get a single setting value
 * @access Private - Super Admin
 */
router.get('/:key',
  authenticate,
  authorize(PERMISSIONS.MANAGE_SETTINGS),
  asyncHandler(async (req, res) => {
    const value = await SettingsService.getValue(req.params.key);

    if (value === null) {
      throw errors.NotFound('Setting not found');
    }

    res.json({
      success: true,
      data: { key: req.params.key, value },
    });
  })
);

/**
 * @route PUT /api/settings/:key
 * @desc Update a single setting
 * @access Private - Super Admin
 */
router.put('/:key',
  authenticate,
  authorize(PERMISSIONS.MANAGE_SETTINGS),
  asyncHandler(async (req, res) => {
    const { value } = req.body;

    if (value === undefined) {
      throw errors.BadRequest('Value is required');
    }

    const setting = await SettingsService.setValue(
      req.params.key,
      value,
      req.auditInfo
    );

    res.json({
      success: true,
      data: { setting },
      message: 'Setting updated successfully',
    });
  })
);

/**
 * @route PUT /api/settings
 * @desc Bulk update settings
 * @access Private - Super Admin
 */
router.put('/',
  authenticate,
  authorize(PERMISSIONS.MANAGE_SETTINGS),
  asyncHandler(async (req, res) => {
    const { settings } = req.body;

    if (!settings || typeof settings !== 'object') {
      throw errors.BadRequest('Settings object is required');
    }

    const result = await SettingsService.bulkUpdate(settings, req.auditInfo);

    res.json({
      success: true,
      data: result,
      message: `Updated ${result.success} settings, ${result.failed} failed`,
    });
  })
);

/**
 * @route POST /api/settings/cache/clear
 * @desc Clear settings cache
 * @access Private - Super Admin
 */
router.post('/cache/clear',
  authenticate,
  authorize(PERMISSIONS.MANAGE_SETTINGS),
  asyncHandler(async (req, res) => {
    SettingsService.clearCache();

    res.json({
      success: true,
      message: 'Settings cache cleared',
    });
  })
);

module.exports = router;
