/**
 * Employee Service
 * Business logic for employee management
 */

const BaseService = require('./BaseService');
const { Employee, Department, Designation } = require('../models');
const { LEAVE_TYPES, LEAVE_TYPE_CONFIG } = require('../constants/leave');
const logger = require('../utils/logger');

class EmployeeService extends BaseService {
  constructor() {
    super(Employee, 'Employee');
  }

  /**
   * Create a new employee with initial setup
   * @param {object} employeeData 
   * @param {object} auditInfo 
   * @returns {Promise<Employee>}
   */
  async createEmployee(employeeData, auditInfo = null) {
    try {
      // Generate employee ID if not provided
      if (!employeeData.employeeId) {
        employeeData.employeeId = await this.generateEmployeeId(employeeData.department);
      }

      // Initialize leave balances for current year
      const currentYear = new Date().getFullYear();
      employeeData.leaveBalances = this.initializeLeaveBalances(currentYear);

      const employee = await this.create(employeeData, auditInfo);
      
      logger.info(`Employee created: ${employee.employeeId} - ${employee.fullName}`);
      return employee;
    } catch (error) {
      logger.error('Create employee error:', error);
      throw error;
    }
  }

  /**
   * Generate unique employee ID
   * @param {string} departmentId 
   * @returns {Promise<string>}
   */
  async generateEmployeeId(departmentId) {
    try {
      const department = await Department.findById(departmentId);
      const prefix = department ? department.code : 'EMP';
      
      // Get the latest employee ID with this prefix
      const lastEmployee = await Employee.findOne({
        employeeId: new RegExp(`^${prefix}`),
      }).sort({ employeeId: -1 });

      let sequence = 1;
      if (lastEmployee) {
        const match = lastEmployee.employeeId.match(/(\d+)$/);
        if (match) {
          sequence = parseInt(match[1], 10) + 1;
        }
      }

      return `${prefix}${sequence.toString().padStart(4, '0')}`;
    } catch (error) {
      logger.error('Generate employee ID error:', error);
      // Fallback to timestamp-based ID
      return `EMP${Date.now().toString().slice(-8)}`;
    }
  }

  /**
   * Initialize leave balances for a year
   * @param {number} year 
   * @returns {Array}
   */
  initializeLeaveBalances(year) {
    const balances = [];
    
    Object.entries(LEAVE_TYPE_CONFIG).forEach(([type, config]) => {
      if (config.defaultAnnualQuota !== null) {
        balances.push({
          leaveType: type,
          totalQuota: config.defaultAnnualQuota,
          used: 0,
          pending: 0,
          carryForward: 0,
          year,
        });
      }
    });

    return balances;
  }

  /**
   * Link Discord account to employee
   * @param {string} employeeId 
   * @param {string} discordId 
   * @param {string} discordUsername 
   * @param {object} auditInfo 
   * @returns {Promise<Employee>}
   */
  async linkDiscordAccount(employeeId, discordId, discordUsername, auditInfo = null) {
    try {
      // Check if Discord ID is already linked
      const existing = await Employee.findOne({ discordId });
      if (existing && existing._id.toString() !== employeeId) {
        throw new Error('Discord account is already linked to another employee');
      }

      const employee = await this.update(
        employeeId,
        {
          discordId,
          discordUsername,
          discordLinkedAt: new Date(),
        },
        auditInfo
      );

      logger.info(`Discord linked for employee: ${employee.employeeId}`);
      return employee;
    } catch (error) {
      logger.error('Link Discord error:', error);
      throw error;
    }
  }

  /**
   * Find employee by Discord ID
   * @param {string} discordId 
   * @returns {Promise<Employee>}
   */
  async findByDiscordId(discordId) {
    return Employee.findByDiscordId(discordId);
  }

  /**
   * Get employee with all details
   * @param {string} id 
   * @returns {Promise<Employee>}
   */
  async getEmployeeDetails(id) {
    return this.findById(id, [
      { path: 'department', select: 'name code' },
      { path: 'designation', select: 'title code level' },
      { path: 'reportingManager', select: 'firstName lastName employeeId email' },
    ]);
  }

  /**
   * Get team members for a manager
   * @param {string} managerId 
   * @returns {Promise<Employee[]>}
   */
  async getTeamMembers(managerId) {
    return this.find(
      { reportingManager: managerId, isActive: true },
      {
        populate: [
          { path: 'department', select: 'name' },
          { path: 'designation', select: 'title' },
        ],
        sort: { firstName: 1 },
      }
    );
  }

  /**
   * Search employees
   * @param {string} query 
   * @param {object} filters 
   * @param {number} page 
   * @param {number} limit 
   * @returns {Promise<{ data, pagination }>}
   */
  async searchEmployees(query, filters = {}, page = 1, limit = 20) {
    // Only add isActive filter if explicitly provided in filters
    const searchFilter = { ...filters };

    if (query) {
      searchFilter.$or = [
        { firstName: new RegExp(query, 'i') },
        { lastName: new RegExp(query, 'i') },
        { email: new RegExp(query, 'i') },
        { employeeId: new RegExp(query, 'i') },
      ];
    }

    return this.paginate(searchFilter, page, limit, {
      populate: [
        { path: 'department', select: 'name' },
        { path: 'designation', select: 'title' },
      ],
      sort: { firstName: 1 },
      select: '-bankDetails -salaryStructure -salaryHistory',
    });
  }

  /**
   * Deactivate employee
   * @param {string} employeeId 
   * @param {string} reason 
   * @param {object} auditInfo 
   * @returns {Promise<Employee>}
   */
  async deactivateEmployee(employeeId, reason, auditInfo) {
    return this.update(
      employeeId,
      {
        isActive: false,
        deactivatedAt: new Date(),
        deactivatedBy: auditInfo.performedBy,
        deactivationReason: reason,
      },
      auditInfo
    );
  }

  /**
   * Reactivate employee
   * @param {string} employeeId 
   * @param {object} auditInfo 
   * @returns {Promise<Employee>}
   */
  async reactivateEmployee(employeeId, auditInfo) {
    return this.update(
      employeeId,
      {
        isActive: true,
        $unset: { deactivatedAt: 1, deactivatedBy: 1, deactivationReason: 1 },
      },
      auditInfo
    );
  }

  /**
   * Update salary structure
   * @param {string} employeeId 
   * @param {object} salaryData 
   * @param {object} auditInfo 
   * @returns {Promise<Employee>}
   */
  async updateSalaryStructure(employeeId, salaryData, auditInfo) {
    const employee = await this.findById(employeeId);
    if (!employee) throw new Error('Employee not found');

    // Push current salary to history
    if (employee.salaryStructure) {
      employee.salaryHistory.push(employee.salaryStructure);
    }

    employee.salaryStructure = {
      ...salaryData,
      effectiveFrom: salaryData.effectiveFrom || new Date(),
    };

    await employee.save();
    
    if (auditInfo) {
      await this.logAudit('update', employeeId, auditInfo, 
        { salaryStructure: employee.salaryHistory[employee.salaryHistory.length - 1] },
        { salaryStructure: employee.salaryStructure }
      );
    }

    logger.info(`Salary updated for employee: ${employee.employeeId}`);
    return employee;
  }

  /**
   * Get employees by department
   * @param {string} departmentId 
   * @returns {Promise<Employee[]>}
   */
  async getByDepartment(departmentId) {
    return this.find(
      { department: departmentId, isActive: true },
      {
        populate: { path: 'designation', select: 'title' },
        sort: { firstName: 1 },
      }
    );
  }

  /**
   * Get all active employees for payroll
   * @returns {Promise<Employee[]>}
   */
  async getActiveEmployeesForPayroll() {
    return this.find(
      { isActive: true },
      {
        populate: [
          { path: 'department', select: 'name' },
          { path: 'designation', select: 'title' },
        ],
      }
    );
  }

  /**
   * Bulk import employees from CSV data
   * @param {Array} employeesData 
   * @param {object} auditInfo 
   * @returns {Promise<{ success: number, failed: number, errors: Array }>}
   */
  async bulkImport(employeesData, auditInfo) {
    const results = { success: 0, failed: 0, errors: [] };

    for (const data of employeesData) {
      try {
        await this.createEmployee(data, auditInfo);
        results.success++;
      } catch (error) {
        results.failed++;
        results.errors.push({
          data,
          error: error.message,
        });
      }
    }

    logger.info(`Bulk import completed: ${results.success} success, ${results.failed} failed`);
    return results;
  }
}

module.exports = new EmployeeService();
