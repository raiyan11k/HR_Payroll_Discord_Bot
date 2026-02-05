/**
 * Department Service
 * Business logic for department management
 */

const BaseService = require('./BaseService');
const { Department, Employee } = require('../models');
const logger = require('../utils/logger');

class DepartmentService extends BaseService {
  constructor() {
    super(Department, 'Department');
  }

  /**
   * Create department
   * @param {object} data 
   * @param {object} auditInfo 
   * @returns {Promise<Department>}
   */
  async createDepartment(data, auditInfo = null) {
    // Check for duplicate code
    const existing = await this.findOne({ code: data.code.toUpperCase() });
    if (existing) throw new Error('Department code already exists');

    data.code = data.code.toUpperCase();
    return this.create(data, auditInfo);
  }

  /**
   * Get all departments with employee counts
   * @returns {Promise<Department[]>}
   */
  async getAllWithCounts() {
    const departments = await Department.aggregate([
      { $match: { isActive: true } },
      {
        $lookup: {
          from: 'employees',
          let: { deptId: '$_id' },
          pipeline: [
            { $match: { $expr: { $and: [{ $eq: ['$department', '$$deptId'] }, { $eq: ['$isActive', true] }] } } },
            { $count: 'count' },
          ],
          as: 'employeeData',
        },
      },
      {
        $addFields: {
          employeeCount: { $ifNull: [{ $arrayElemAt: ['$employeeData.count', 0] }, 0] },
        },
      },
      {
        $lookup: {
          from: 'employees',
          localField: 'head',
          foreignField: '_id',
          as: 'headInfo',
        },
      },
      {
        $addFields: {
          headName: {
            $cond: {
              if: { $gt: [{ $size: '$headInfo' }, 0] },
              then: { $concat: [{ $arrayElemAt: ['$headInfo.firstName', 0] }, ' ', { $arrayElemAt: ['$headInfo.lastName', 0] }] },
              else: null,
            },
          },
        },
      },
      { $project: { employeeData: 0, headInfo: 0 } },
      { $sort: { name: 1 } },
    ]);

    return departments;
  }

  /**
   * Get department hierarchy
   * @returns {Promise<object[]>}
   */
  async getHierarchy() {
    const departments = await this.find({ isActive: true }, { sort: { name: 1 } });

    // Build tree structure
    const tree = [];
    const map = {};

    departments.forEach(dept => {
      map[dept._id.toString()] = { ...dept.toObject(), children: [] };
    });

    departments.forEach(dept => {
      if (dept.parentDepartment) {
        const parent = map[dept.parentDepartment.toString()];
        if (parent) {
          parent.children.push(map[dept._id.toString()]);
        }
      } else {
        tree.push(map[dept._id.toString()]);
      }
    });

    return tree;
  }

  /**
   * Assign department head
   * @param {string} departmentId 
   * @param {string} employeeId 
   * @param {object} auditInfo 
   * @returns {Promise<Department>}
   */
  async assignHead(departmentId, employeeId, auditInfo = null) {
    const [department, employee] = await Promise.all([
      this.findById(departmentId),
      Employee.findById(employeeId),
    ]);

    if (!department) throw new Error('Department not found');
    if (!employee) throw new Error('Employee not found');
    if (employee.department?.toString() !== departmentId) {
      throw new Error('Employee must belong to the department');
    }

    return this.update(departmentId, { head: employeeId }, auditInfo);
  }

  /**
   * Update department policies
   * @param {string} departmentId 
   * @param {object} policies 
   * @param {object} auditInfo 
   * @returns {Promise<Department>}
   */
  async updatePolicies(departmentId, policies, auditInfo = null) {
    return this.update(departmentId, { policies }, auditInfo);
  }
}

module.exports = new DepartmentService();
