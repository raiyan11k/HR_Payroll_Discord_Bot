/**
 * Settings Service
 * Business logic for system settings management
 */

const BaseService = require('./BaseService');
const { SystemSettings } = require('../models');
const logger = require('../utils/logger');

class SettingsService extends BaseService {
  constructor() {
    super(SystemSettings, 'SystemSettings');
    this.cache = new Map();
    this.cacheTimeout = 5 * 60 * 1000; // 5 minutes
  }

  /**
   * Get setting value with caching
   * @param {string} key 
   * @param {*} defaultValue 
   * @returns {Promise<*>}
   */
  async getValue(key, defaultValue = null) {
    const cacheKey = key.toLowerCase();
    const cached = this.cache.get(cacheKey);

    if (cached && Date.now() - cached.timestamp < this.cacheTimeout) {
      return cached.value;
    }

    const value = await SystemSettings.getValue(key, defaultValue);
    this.cache.set(cacheKey, { value, timestamp: Date.now() });

    return value;
  }

  /**
   * Set setting value
   * @param {string} key 
   * @param {*} value 
   * @param {object} auditInfo 
   * @returns {Promise<SystemSettings>}
   */
  async setValue(key, value, auditInfo = null) {
    const normalizedKey = key.toLowerCase();
    let setting = await SystemSettings.findOne({ key: normalizedKey });
    
    // Helper function to determine category and dataType
    const determineMetadata = (keyName, val) => {
      let category = 'company';
      let dataType = 'string';
      
      if (keyName.includes('attendance') || keyName.includes('work_') || keyName.includes('late') || keyName.includes('early') || keyName.includes('threshold')) {
        category = 'attendance';
      } else if (keyName.includes('leave')) {
        category = 'leave';
      } else if (keyName.includes('payroll') || keyName.includes('pf_') || keyName.includes('esi_') || keyName.includes('tax')) {
        category = 'payroll';
      } else if (keyName.includes('discord')) {
        category = 'discord';
      } else if (keyName.includes('notify') || keyName.includes('reminder') || keyName.includes('enabled') || keyName.includes('birthday') || keyName.includes('wishes')) {
        category = 'notifications';
      }
      
      // Determine dataType based on value
      if (typeof val === 'boolean' || val === 'true' || val === 'false') {
        dataType = 'boolean';
      } else if (typeof val === 'number' || (!isNaN(val) && val !== '' && val !== null)) {
        dataType = 'number';
      } else if (Array.isArray(val)) {
        dataType = 'array';
      } else if (typeof val === 'object' && val !== null) {
        dataType = 'object';
      }
      
      return { category, dataType };
    };
    
    // If setting doesn't exist, create it with sensible defaults
    if (!setting) {
      const { category, dataType } = determineMetadata(normalizedKey, value);
      
      setting = new SystemSettings({
        key: normalizedKey,
        value,
        category,
        dataType,
        description: `Auto-created setting: ${key}`,
        isEditable: true,
        lastModifiedBy: auditInfo?.performedBy,
      });
      
      await setting.save();
      logger.info(`Setting created: ${key}`);
    } else {
      // Update existing setting
      if (!setting.isEditable) {
        throw new Error(`Setting '${key}' is not editable`);
      }

      const previousValue = setting.value;
      setting.value = value;
      setting.lastModifiedBy = auditInfo?.performedBy;
      
      // Fix missing dataType or category for existing settings
      if (!setting.dataType) {
        const { dataType } = determineMetadata(normalizedKey, value);
        setting.dataType = dataType;
      }
      if (!setting.category) {
        const { category } = determineMetadata(normalizedKey, value);
        setting.category = category;
      }
      
      await setting.save();

      if (auditInfo) {
        await this.logAudit('settings_change', setting._id, auditInfo, 
          { key, value: previousValue }, 
          { key, value }
        );
      }
      
      logger.info(`Setting updated: ${key}`);
    }

    // Update cache
    this.cache.set(normalizedKey, { value, timestamp: Date.now() });

    // Clear attendance service cache if work settings changed
    if (normalizedKey.includes('work_') || normalizedKey.includes('grace') || normalizedKey.includes('hours') || normalizedKey.includes('late_counting')) {
      try {
        const AttendanceService = require('./AttendanceService');
        AttendanceService.clearConfigCache();
      } catch (e) {
        // Ignore if AttendanceService not loaded yet
      }
    }

    return setting;
  }

  /**
   * Get all settings by category
   * @param {string} category 
   * @returns {Promise<SystemSettings[]>}
   */
  async getByCategory(category) {
    return SystemSettings.getByCategory(category);
  }

  /**
   * Get all settings grouped by category
   * @returns {Promise<object>}
   */
  async getAllGrouped() {
    try {
      const settings = await this.find({}, { sort: { category: 1, key: 1 } });

      const grouped = {};
      settings.forEach(setting => {
        const category = setting.category || 'other';
        if (!grouped[category]) {
          grouped[category] = [];
        }
        grouped[category].push(setting);
      });

      return grouped;
    } catch (error) {
      logger.error('getAllGrouped error:', error);
      throw error;
    }
  }

  /**
   * Bulk update settings
   * @param {object} settings - { key: value, ... }
   * @param {object} auditInfo 
   * @returns {Promise<{ success: number, failed: number }>}
   */
  async bulkUpdate(settings, auditInfo = null) {
    const results = { success: 0, failed: 0, errors: [] };

    for (const [key, value] of Object.entries(settings)) {
      try {
        await this.setValue(key, value, auditInfo);
        results.success++;
      } catch (error) {
        results.failed++;
        results.errors.push({ key, error: error.message });
      }
    }

    return results;
  }

  /**
   * Clear settings cache
   */
  clearCache() {
    this.cache.clear();
    logger.debug('Settings cache cleared');
  }

  /**
   * Get Discord role mappings
   * @returns {Promise<object>}
   */
  async getDiscordRoles() {
    const [superAdmin, hrAdmin, manager, employee] = await Promise.all([
      this.getValue('discord_super_admin_role'),
      this.getValue('discord_hr_admin_role'),
      this.getValue('discord_manager_role'),
      this.getValue('discord_employee_role'),
    ]);

    return {
      super_admin: superAdmin,
      hr_admin: hrAdmin,
      manager: manager,
      employee: employee,
    };
  }

  /**
   * Get Discord channel mappings
   * @returns {Promise<object>}
   */
  async getDiscordChannels() {
    const [hr, attendance, leave, updates] = await Promise.all([
      this.getValue('discord_hr_channel'),
      this.getValue('discord_attendance_channel'),
      this.getValue('discord_leave_channel'),
      this.getValue('discord_updates_channel'),
    ]);

    return {
      hr,
      attendance,
      leave,
      updates,
    };
  }
}

module.exports = new SettingsService();
