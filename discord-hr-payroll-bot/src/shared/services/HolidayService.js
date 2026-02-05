/**
 * Holiday Service
 * Business logic for holiday management
 */

const BaseService = require('./BaseService');
const { Holiday } = require('../models');
const { startOfMonth, endOfMonth } = require('../utils/dateUtils');
const logger = require('../utils/logger');

class HolidayService extends BaseService {
  constructor() {
    super(Holiday, 'Holiday');
  }

  /**
   * Create holiday
   * @param {object} data 
   * @param {object} auditInfo 
   * @returns {Promise<Holiday>}
   */
  async createHoliday(data, auditInfo = null) {
    // Check for duplicate on same date
    const existing = await this.findOne({ date: new Date(data.date), isActive: true });
    if (existing) throw new Error('Holiday already exists for this date');

    return this.create(data, auditInfo);
  }

  /**
   * Get holidays for a month
   * @param {number} month 
   * @param {number} year 
   * @returns {Promise<Holiday[]>}
   */
  async getForMonth(month, year) {
    return Holiday.getForMonth(month, year);
  }

  /**
   * Get holidays for a year
   * @param {number} year 
   * @returns {Promise<Holiday[]>}
   */
  async getForYear(year) {
    const startDate = new Date(year, 0, 1);
    const endDate = new Date(year, 11, 31, 23, 59, 59);

    return this.find(
      {
        date: { $gte: startDate, $lte: endDate },
        isActive: true,
      },
      { sort: { date: 1 } }
    );
  }

  /**
   * Check if a date is a holiday
   * @param {Date} date 
   * @param {string} departmentId 
   * @returns {Promise<Holiday|null>}
   */
  async isHoliday(date, departmentId = null) {
    return Holiday.isHoliday(date, departmentId);
  }

  /**
   * Get upcoming holidays
   * @param {number} limit 
   * @returns {Promise<Holiday[]>}
   */
  async getUpcoming(limit = 5) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return this.find(
      {
        date: { $gte: today },
        isActive: true,
      },
      {
        sort: { date: 1 },
        limit,
      }
    );
  }

  /**
   * Bulk create holidays (for importing)
   * @param {Array} holidays 
   * @param {object} auditInfo 
   * @returns {Promise<{ success: number, failed: number }>}
   */
  async bulkCreate(holidays, auditInfo = null) {
    const results = { success: 0, failed: 0, errors: [] };

    for (const holiday of holidays) {
      try {
        await this.createHoliday(holiday, auditInfo);
        results.success++;
      } catch (error) {
        results.failed++;
        results.errors.push({ date: holiday.date, error: error.message });
      }
    }

    logger.info(`Bulk holiday creation: ${results.success} success, ${results.failed} failed`);
    return results;
  }
}

module.exports = new HolidayService();
