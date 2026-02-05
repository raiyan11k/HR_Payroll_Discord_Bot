/**
 * Department Routes
 * Department management endpoints
 */

const express = require('express');
const router = express.Router();
const { DepartmentService } = require('../../shared/services');
const { authenticate, authorize } = require('../middleware/auth');
const { validate, schemas } = require('../middleware/validate');
const { asyncHandler, errors } = require('../middleware/errorHandler');
const { PERMISSIONS } = require('../../shared/constants/roles');

/**
 * @route GET /api/departments
 * @desc Get all departments
 * @access Private
 */
router.get('/',
  authenticate,
  asyncHandler(async (req, res) => {
    const { withCounts } = req.query;

    let departments;
    if (withCounts === 'true') {
      departments = await DepartmentService.getAllWithCounts();
    } else {
      departments = await DepartmentService.find(
        { isActive: true },
        { sort: { name: 1 } }
      );
    }

    res.json({
      success: true,
      data: { departments },
    });
  })
);

/**
 * @route GET /api/departments/hierarchy
 * @desc Get department hierarchy
 * @access Private
 */
router.get('/hierarchy',
  authenticate,
  asyncHandler(async (req, res) => {
    const hierarchy = await DepartmentService.getHierarchy();

    res.json({
      success: true,
      data: { hierarchy },
    });
  })
);

/**
 * @route GET /api/departments/:id
 * @desc Get department by ID
 * @access Private
 */
router.get('/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const department = await DepartmentService.findById(req.params.id, [
      { path: 'head', select: 'firstName lastName employeeId' },
      { path: 'parentDepartment', select: 'name code' },
    ]);

    if (!department) {
      throw errors.NotFound('Department not found');
    }

    res.json({
      success: true,
      data: { department },
    });
  })
);

/**
 * @route POST /api/departments
 * @desc Create new department
 * @access Private - Super Admin
 */
router.post('/',
  authenticate,
  authorize(PERMISSIONS.MANAGE_DEPARTMENTS),
  validate(schemas.department),
  asyncHandler(async (req, res) => {
    const department = await DepartmentService.createDepartment(
      req.body,
      req.auditInfo
    );

    res.status(201).json({
      success: true,
      data: { department },
      message: 'Department created successfully',
    });
  })
);

/**
 * @route PUT /api/departments/:id
 * @desc Update department
 * @access Private - Super Admin
 */
router.put('/:id',
  authenticate,
  authorize(PERMISSIONS.MANAGE_DEPARTMENTS),
  validate(schemas.department),
  asyncHandler(async (req, res) => {
    const department = await DepartmentService.update(
      req.params.id,
      req.body,
      req.auditInfo
    );

    if (!department) {
      throw errors.NotFound('Department not found');
    }

    res.json({
      success: true,
      data: { department },
      message: 'Department updated successfully',
    });
  })
);

/**
 * @route DELETE /api/departments/:id
 * @desc Deactivate department
 * @access Private - Super Admin
 */
router.delete('/:id',
  authenticate,
  authorize(PERMISSIONS.MANAGE_DEPARTMENTS),
  asyncHandler(async (req, res) => {
    const department = await DepartmentService.update(
      req.params.id,
      { isActive: false },
      req.auditInfo
    );

    if (!department) {
      throw errors.NotFound('Department not found');
    }

    res.json({
      success: true,
      message: 'Department deactivated successfully',
    });
  })
);

/**
 * @route PUT /api/departments/:id/head
 * @desc Assign department head
 * @access Private - Super Admin
 */
router.put('/:id/head',
  authenticate,
  authorize(PERMISSIONS.MANAGE_DEPARTMENTS),
  asyncHandler(async (req, res) => {
    const { employeeId } = req.body;

    if (!employeeId) {
      throw errors.BadRequest('Employee ID is required');
    }

    const department = await DepartmentService.assignHead(
      req.params.id,
      employeeId,
      req.auditInfo
    );

    res.json({
      success: true,
      data: { department },
      message: 'Department head assigned successfully',
    });
  })
);

/**
 * @route PUT /api/departments/:id/policies
 * @desc Update department policies
 * @access Private - Super Admin, HR Admin
 */
router.put('/:id/policies',
  authenticate,
  authorize(PERMISSIONS.MANAGE_DEPARTMENTS),
  asyncHandler(async (req, res) => {
    const department = await DepartmentService.updatePolicies(
      req.params.id,
      req.body,
      req.auditInfo
    );

    if (!department) {
      throw errors.NotFound('Department not found');
    }

    res.json({
      success: true,
      data: { department },
      message: 'Department policies updated successfully',
    });
  })
);

/**
 * @route GET /api/departments/designations/all
 * @desc Get all designations
 * @access Private
 */
router.get('/designations/all',
  authenticate,
  asyncHandler(async (req, res) => {
    const { Designation } = require('../../shared/models');
    const designations = await Designation.find({ isActive: true })
      .sort({ level: 1, title: 1 })
      .lean();

    res.json({
      success: true,
      data: { designations },
    });
  })
);

module.exports = router;
