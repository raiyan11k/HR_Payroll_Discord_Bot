/**
 * Work Update Service
 * Business logic for daily work updates
 */

const BaseService = require('./BaseService');
const { WorkUpdate, Employee } = require('../models');
const { startOfDay, endOfDay, startOfMonth, endOfMonth } = require('../utils/dateUtils');
const logger = require('../utils/logger');

class WorkUpdateService extends BaseService {
  constructor() {
    super(WorkUpdate, 'WorkUpdate');
  }

  /**
   * Create or update work update for today
   * @param {object} updateData 
   * @param {object} auditInfo 
   * @returns {Promise<{ workUpdate, isNew }>}
   */
  async createOrUpdateToday(updateData, auditInfo = null) {
    try {
      const { employeeId, description, project, category, tasks, hoursWorked } = updateData;
      const today = startOfDay();

      // Check for existing update today
      let workUpdate = await this.findOne({
        employee: employeeId,
        date: { $gte: today, $lte: endOfDay() },
      });

      let isNew = false;

      if (workUpdate) {
        // Update existing
        workUpdate.description = description;
        if (project) workUpdate.project = project;
        if (category) workUpdate.category = category;
        if (tasks) workUpdate.tasks = tasks;
        if (hoursWorked) workUpdate.hoursWorked = hoursWorked;
        workUpdate.acknowledged = false; // Reset acknowledgement on update
        workUpdate.acknowledgedBy = undefined;
        workUpdate.acknowledgedAt = undefined;
        workUpdate.feedback = undefined;

        await workUpdate.save();

        if (auditInfo) {
          await this.logAudit('update', workUpdate._id, auditInfo);
        }
      } else {
        // Create new
        isNew = true;
        workUpdate = await this.create({
          employee: employeeId,
          date: today,
          description,
          project,
          category,
          tasks,
          hoursWorked,
          submittedVia: auditInfo?.source || 'api',
        }, auditInfo);
      }

      logger.info(`Work update ${isNew ? 'created' : 'updated'} for employee ${employeeId}`);
      return { workUpdate, isNew };
    } catch (error) {
      logger.error('Create/update work update error:', error);
      throw error;
    }
  }

  /**
   * Get employee's updates for date range
   * @param {string} employeeId 
   * @param {Date} startDate 
   * @param {Date} endDate 
   * @returns {Promise<WorkUpdate[]>}
   */
  async getEmployeeUpdates(employeeId, startDate, endDate) {
    return this.find(
      {
        employee: employeeId,
        date: { $gte: startOfDay(startDate), $lte: endOfDay(endDate) },
      },
      { sort: { date: -1 } }
    );
  }

  /**
   * Get today's update for employee
   * @param {string} employeeId 
   * @returns {Promise<WorkUpdate>}
   */
  async getTodayUpdate(employeeId) {
    const today = startOfDay();
    return this.findOne({
      employee: employeeId,
      date: { $gte: today, $lte: endOfDay() },
    });
  }

  /**
   * Get team updates for a date
   * @param {string} managerId 
   * @param {Date} date 
   * @returns {Promise<object>}
   */
  async getTeamUpdates(managerId, date = new Date()) {
    const teamMembers = await Employee.findTeamMembers(managerId);
    const teamIds = teamMembers.map(m => m._id);

    const targetDate = startOfDay(date);

    const updates = await this.find(
      {
        employee: { $in: teamIds },
        date: { $gte: targetDate, $lte: endOfDay(date) },
      },
      { populate: { path: 'employee', select: 'firstName lastName employeeId' } }
    );

    // Map updates by employee ID
    const updateMap = {};
    updates.forEach(u => {
      updateMap[u.employee._id.toString()] = u;
    });

    // Build team status
    const teamStatus = teamMembers.map(member => ({
      employee: {
        _id: member._id,
        name: `${member.firstName} ${member.lastName}`,
        employeeId: member.employeeId,
      },
      update: updateMap[member._id.toString()] || null,
      submitted: !!updateMap[member._id.toString()],
    }));

    const summary = {
      total: teamMembers.length,
      submitted: updates.length,
      pending: teamMembers.length - updates.length,
    };

    return { date: targetDate, teamStatus, summary };
  }

  /**
   * Acknowledge team member's update
   * @param {string} updateId 
   * @param {string} managerId 
   * @param {string} feedback 
   * @param {object} auditInfo 
   * @returns {Promise<WorkUpdate>}
   */
  async acknowledgeUpdate(updateId, managerId, feedback = '', auditInfo = null) {
    const update = await this.findById(updateId);
    if (!update) throw new Error('Work update not found');

    // Verify manager has authority
    const employee = await Employee.findById(update.employee);
    if (employee.reportingManager?.toString() !== managerId) {
      throw new Error('You are not authorized to acknowledge this update');
    }

    update.acknowledged = true;
    update.acknowledgedBy = managerId;
    update.acknowledgedAt = new Date();
    update.feedback = feedback;

    await update.save();

    if (auditInfo) {
      await this.logAudit('update', updateId, auditInfo, null, { acknowledged: true, feedback });
    }

    logger.info(`Work update ${updateId} acknowledged by ${managerId}`);
    return update;
  }

  /**
   * Get monthly work update report
   * @param {string} employeeId 
   * @param {number} month 
   * @param {number} year 
   * @returns {Promise<object>}
   */
  async getMonthlyReport(employeeId, month, year) {
    const start = startOfMonth(month, year);
    const end = endOfMonth(month, year);

    const updates = await this.getEmployeeUpdates(employeeId, start, end);

    // Calculate stats
    const totalDays = new Date(year, month, 0).getDate();
    const now = new Date();
    const relevantDays = now < end ? now.getDate() : totalDays;

    // Count working days (Mon-Fri)
    let workingDays = 0;
    for (let d = 1; d <= relevantDays; d++) {
      const date = new Date(year, month - 1, d);
      const day = date.getDay();
      if (day !== 0 && day !== 6) workingDays++;
    }

    const stats = {
      totalUpdates: updates.length,
      workingDays,
      submissionRate: workingDays > 0 ? ((updates.length / workingDays) * 100).toFixed(1) : 0,
      acknowledged: updates.filter(u => u.acknowledged).length,
      totalHoursLogged: updates.reduce((sum, u) => sum + (u.hoursWorked || 0), 0),
      projects: [...new Set(updates.map(u => u.project).filter(Boolean))],
    };

    return { month, year, stats, updates };
  }

  /**
   * Search updates
   * @param {object} query 
   * @param {number} page 
   * @param {number} limit 
   * @returns {Promise<{ data, pagination }>}
   */
  async searchUpdates(query, page = 1, limit = 20) {
    const filter = {};

    if (query.employeeId) filter.employee = query.employeeId;
    if (query.project) filter.project = new RegExp(query.project, 'i');
    if (query.category) filter.category = new RegExp(query.category, 'i');
    if (query.search) {
      filter.$or = [
        { description: new RegExp(query.search, 'i') },
        { project: new RegExp(query.search, 'i') },
      ];
    }
    if (query.startDate && query.endDate) {
      filter.date = {
        $gte: startOfDay(new Date(query.startDate)),
        $lte: endOfDay(new Date(query.endDate)),
      };
    }
    if (query.acknowledged !== undefined) {
      filter.acknowledged = query.acknowledged;
    }

    return this.paginate(filter, page, limit, {
      populate: { path: 'employee', select: 'firstName lastName employeeId' },
      sort: { date: -1 },
    });
  }

  /**
   * Get missing updates report (employees who haven't submitted)
   * @param {Date} date 
   * @returns {Promise<object>}
   */
  async getMissingUpdatesReport(date = new Date()) {
    const targetDate = startOfDay(date);
    
    // Skip weekends
    const dayOfWeek = targetDate.getDay();
    if (dayOfWeek === 0 || dayOfWeek === 6) {
      return { date: targetDate, isWeekend: true, missing: [] };
    }

    // Get all active employees
    const allEmployees = await Employee.find({ isActive: true })
      .select('_id firstName lastName employeeId department')
      .populate('department', 'name');

    // Get employees who submitted
    const submittedUpdates = await this.find(
      { date: { $gte: targetDate, $lte: endOfDay(date) } },
      { select: 'employee' }
    );
    const submittedIds = new Set(submittedUpdates.map(u => u.employee.toString()));

    // Find missing
    const missing = allEmployees.filter(emp => !submittedIds.has(emp._id.toString()));

    return {
      date: targetDate,
      isWeekend: false,
      totalEmployees: allEmployees.length,
      submitted: submittedIds.size,
      missing: missing.map(emp => ({
        _id: emp._id,
        name: `${emp.firstName} ${emp.lastName}`,
        employeeId: emp.employeeId,
        department: emp.department?.name,
      })),
    };
  }
}

module.exports = new WorkUpdateService();
