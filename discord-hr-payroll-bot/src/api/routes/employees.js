/**
 * Employee Routes
 * CRUD operations for employees
 */

const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { EmployeeService } = require('../../shared/services');
const { authenticate, authorize, selfOrAdmin } = require('../middleware/auth');
const { validate, schemas } = require('../middleware/validate');
const { asyncHandler, errors } = require('../middleware/errorHandler');
const { PERMISSIONS } = require('../../shared/constants/roles');

/**
 * @route GET /api/employees
 * @desc Get all employees with pagination
 * @access Private - HR Admin, Super Admin
 */
router.get('/',
  authenticate,
  authorize(PERMISSIONS.VIEW_ALL_EMPLOYEES),
  validate(schemas.pagination, 'query'),
  asyncHandler(async (req, res) => {
    const { page, limit, sort, order } = req.query;
    const { search, department, role, isActive } = req.query;

    const filters = {};
    if (department) filters.department = department;
    if (role) filters.role = role;
    if (isActive !== undefined) filters.isActive = isActive === 'true';

    const result = await EmployeeService.searchEmployees(
      search,
      filters,
      page,
      limit
    );

    res.json({
      success: true,
      data: result,
    });
  })
);

/**
 * @route GET /api/employees/:id
 * @desc Get employee by ID
 * @access Private - Self, HR Admin, Super Admin
 */
router.get('/:id',
  authenticate,
  selfOrAdmin(req => req.params.id),
  asyncHandler(async (req, res) => {
    const employee = await EmployeeService.getEmployeeDetails(req.params.id);

    if (!employee) {
      throw errors.NotFound('Employee not found');
    }

    res.json({
      success: true,
      data: { employee },
    });
  })
);

/**
 * @route POST /api/employees
 * @desc Create new employee
 * @access Private - HR Admin, Super Admin
 */
router.post('/',
  authenticate,
  authorize(PERMISSIONS.MANAGE_EMPLOYEES),
  validate(schemas.createEmployee),
  asyncHandler(async (req, res) => {
    const employeeData = req.body;

    // Generate temporary password
    const tempPassword = Math.random().toString(36).slice(-8) + 'A1!';
    const salt = await bcrypt.genSalt(10);
    employeeData.password = await bcrypt.hash(tempPassword, salt);

    const employee = await EmployeeService.createEmployee(
      employeeData,
      req.auditInfo
    );

    // In production, send email with temp password
    // For now, return it in response (remove in production!)

    res.status(201).json({
      success: true,
      data: {
        employee,
        tempPassword, // Remove in production!
      },
      message: 'Employee created successfully',
    });
  })
);

/**
 * @route PUT /api/employees/:id
 * @desc Update employee
 * @access Private - HR Admin, Super Admin
 */
router.put('/:id',
  authenticate,
  authorize(PERMISSIONS.MANAGE_EMPLOYEES),
  validate(schemas.updateEmployee),
  asyncHandler(async (req, res) => {
    const employee = await EmployeeService.update(
      req.params.id,
      req.body,
      req.auditInfo
    );

    if (!employee) {
      throw errors.NotFound('Employee not found');
    }

    res.json({
      success: true,
      data: { employee },
      message: 'Employee updated successfully',
    });
  })
);

/**
 * @route DELETE /api/employees/:id
 * @desc Delete employee permanently
 * @access Private - Super Admin only
 */
router.delete('/:id',
  authenticate,
  authorize(PERMISSIONS.MANAGE_EMPLOYEES),
  asyncHandler(async (req, res) => {
    const employee = await EmployeeService.findById(req.params.id);
    
    if (!employee) {
      throw errors.NotFound('Employee not found');
    }

    // Delete the employee
    await EmployeeService.delete(req.params.id, req.auditInfo);

    res.json({
      success: true,
      message: 'Employee deleted successfully',
    });
  })
);

/**
 * @route PUT /api/employees/:id/bank-details
 * @desc Update employee bank details
 * @access Private - HR Admin, Super Admin
 */
router.put('/:id/bank-details',
  authenticate,
  authorize(PERMISSIONS.MANAGE_PAYROLL),
  validate(schemas.bankDetails),
  asyncHandler(async (req, res) => {
    const employee = await EmployeeService.findById(req.params.id);
    if (!employee) {
      throw errors.NotFound('Employee not found');
    }

    employee.bankDetails = req.body;
    await employee.save();

    res.json({
      success: true,
      message: 'Bank details updated successfully',
    });
  })
);

/**
 * @route PUT /api/employees/:id/salary
 * @desc Update employee salary structure
 * @access Private - HR Admin, Super Admin
 */
router.put('/:id/salary',
  authenticate,
  authorize(PERMISSIONS.MANAGE_PAYROLL),
  validate(schemas.salaryStructure),
  asyncHandler(async (req, res) => {
    const employee = await EmployeeService.updateSalaryStructure(
      req.params.id,
      req.body,
      req.auditInfo
    );

    if (!employee) {
      throw errors.NotFound('Employee not found');
    }

    res.json({
      success: true,
      message: 'Salary structure updated successfully',
    });
  })
);

/**
 * @route POST /api/employees/:id/link-discord
 * @desc Link Discord account to employee
 * @access Private - HR Admin, Super Admin
 */
router.post('/:id/link-discord',
  authenticate,
  authorize(PERMISSIONS.MANAGE_EMPLOYEES),
  asyncHandler(async (req, res) => {
    const { discordId, discordUsername } = req.body;

    if (!discordId || !discordUsername) {
      throw errors.BadRequest('Discord ID and username are required');
    }

    const employee = await EmployeeService.linkDiscordAccount(
      req.params.id,
      discordId,
      discordUsername,
      req.auditInfo
    );

    res.json({
      success: true,
      data: { employee },
      message: 'Discord account linked successfully',
    });
  })
);

/**
 * @route POST /api/employees/:id/deactivate
 * @desc Deactivate employee
 * @access Private - Super Admin
 */
router.post('/:id/deactivate',
  authenticate,
  authorize(PERMISSIONS.MANAGE_EMPLOYEES),
  asyncHandler(async (req, res) => {
    const { reason } = req.body;

    if (!reason) {
      throw errors.BadRequest('Deactivation reason is required');
    }

    const employee = await EmployeeService.deactivateEmployee(
      req.params.id,
      reason,
      req.auditInfo
    );

    res.json({
      success: true,
      message: 'Employee deactivated successfully',
    });
  })
);

/**
 * @route POST /api/employees/:id/reactivate
 * @desc Reactivate employee
 * @access Private - Super Admin
 */
router.post('/:id/reactivate',
  authenticate,
  authorize(PERMISSIONS.MANAGE_EMPLOYEES),
  asyncHandler(async (req, res) => {
    const employee = await EmployeeService.reactivateEmployee(
      req.params.id,
      req.auditInfo
    );

    res.json({
      success: true,
      message: 'Employee reactivated successfully',
    });
  })
);

/**
 * @route GET /api/employees/:id/team
 * @desc Get employee's team members (direct reports)
 * @access Private - Manager, HR Admin, Super Admin
 */
router.get('/:id/team',
  authenticate,
  selfOrAdmin(req => req.params.id),
  asyncHandler(async (req, res) => {
    const teamMembers = await EmployeeService.getTeamMembers(req.params.id);

    res.json({
      success: true,
      data: { teamMembers },
    });
  })
);

/**
 * @route GET /api/employees/department/:departmentId
 * @desc Get employees by department
 * @access Private - HR Admin, Super Admin
 */
router.get('/department/:departmentId',
  authenticate,
  authorize(PERMISSIONS.VIEW_ALL_EMPLOYEES),
  asyncHandler(async (req, res) => {
    const employees = await EmployeeService.getByDepartment(req.params.departmentId);

    res.json({
      success: true,
      data: { employees },
    });
  })
);

/**
 * @route POST /api/employees/bulk-import
 * @desc Bulk import employees from CSV
 * @access Private - Super Admin
 */
router.post('/bulk-import',
  authenticate,
  authorize(PERMISSIONS.MANAGE_EMPLOYEES),
  asyncHandler(async (req, res) => {
    const { employees } = req.body;

    if (!Array.isArray(employees) || employees.length === 0) {
      throw errors.BadRequest('Employees array is required');
    }

    const result = await EmployeeService.bulkImport(employees, req.auditInfo);

    res.json({
      success: true,
      data: result,
      message: `Import completed: ${result.success} success, ${result.failed} failed`,
    });
  })
);

module.exports = router;
