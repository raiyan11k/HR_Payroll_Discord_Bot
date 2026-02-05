/**
 * Leave Routes
 * Leave management endpoints
 */

const express = require('express');
const router = express.Router();
const { LeaveService } = require('../../shared/services');
const { authenticate, authorize, selfOrAdmin, managerOrAbove } = require('../middleware/auth');
const { validate, schemas } = require('../middleware/validate');
const { asyncHandler, errors } = require('../middleware/errorHandler');
const { PERMISSIONS, ROLES } = require('../../shared/constants/roles');
const { LEAVE_TYPE_CONFIG } = require('../../shared/constants/leave');

/**
 * @route GET /api/leave/all
 * @desc Get all leave requests with pagination (for HR dashboard)
 * @access Private - HR Admin, Super Admin
 */
router.get('/all',
  authenticate,
  authorize(PERMISSIONS.VIEW_ALL_EMPLOYEES),
  asyncHandler(async (req, res) => {
    const { page = 1, limit = 10, status, leaveType, employeeId } = req.query;

    const filters = {};
    if (status && status !== 'all') filters.status = status;
    if (leaveType) filters.leaveType = leaveType;
    if (employeeId) filters.employee = employeeId;

    const result = await LeaveService.paginate(
      filters,
      parseInt(page),
      parseInt(limit),
      {
        populate: [
          { path: 'employee', select: 'firstName lastName employeeId department' },
          { path: 'approver', select: 'firstName lastName' },
        ],
        sort: { createdAt: -1 },
      }
    );

    res.json({
      success: true,
      data: {
        leaves: result.data,
        pagination: result.pagination,
      },
    });
  })
);

/**
 * @route POST /api/leave/apply
 * @desc Apply for leave
 * @access Private
 */
router.post('/apply',
  authenticate,
  validate(schemas.applyLeave),
  asyncHandler(async (req, res) => {
    const leaveData = {
      employeeId: req.userId,
      ...req.body,
    };

    const leaveRequest = await LeaveService.applyLeave(
      leaveData,
      req.auditInfo
    );

    res.status(201).json({
      success: true,
      data: { leaveRequest },
      message: 'Leave request submitted successfully',
    });
  })
);

/**
 * @route GET /api/leave/balance
 * @desc Get leave balance for current user
 * @access Private
 */
router.get('/balance',
  authenticate,
  asyncHandler(async (req, res) => {
    const { year } = req.query;

    const balance = await LeaveService.getLeaveBalance(
      req.userId,
      year ? parseInt(year) : undefined
    );

    res.json({
      success: true,
      data: { balance },
    });
  })
);

/**
 * @route GET /api/leave/balance/:employeeId
 * @desc Get leave balance for specific employee
 * @access Private - Self, HR
 */
router.get('/balance/:employeeId',
  authenticate,
  selfOrAdmin(req => req.params.employeeId),
  asyncHandler(async (req, res) => {
    const { year } = req.query;

    const balance = await LeaveService.getLeaveBalance(
      req.params.employeeId,
      year ? parseInt(year) : undefined
    );

    res.json({
      success: true,
      data: { balance },
    });
  })
);

/**
 * @route GET /api/leave/history
 * @desc Get leave history for current user
 * @access Private
 */
router.get('/history',
  authenticate,
  validate(schemas.pagination, 'query'),
  asyncHandler(async (req, res) => {
    const { page, limit, status, leaveType } = req.query;

    const filters = {};
    if (status) filters.status = status;
    if (leaveType) filters.leaveType = leaveType;

    const result = await LeaveService.getEmployeeLeaveHistory(
      req.userId,
      filters,
      parseInt(page) || 1,
      parseInt(limit) || 20
    );

    res.json({
      success: true,
      data: result,
    });
  })
);

/**
 * @route GET /api/leave/pending
 * @desc Get pending leave requests for approval (for managers)
 * @access Private - Manager, HR
 */
router.get('/pending',
  authenticate,
  managerOrAbove,
  asyncHandler(async (req, res) => {
    let pendingLeaves;

    if ([ROLES.SUPER_ADMIN, ROLES.HR_ADMIN].includes(req.userRole)) {
      // HR can see all pending leaves
      const result = await LeaveService.getAllPendingLeaves();
      pendingLeaves = result.data;
    } else {
      // Manager sees only their team's leaves
      pendingLeaves = await LeaveService.getPendingForApprover(req.userId);
    }

    res.json({
      success: true,
      data: { leaves: pendingLeaves },
    });
  })
);

/**
 * @route GET /api/leave/:requestId
 * @desc Get leave request details
 * @access Private
 */
router.get('/:requestId',
  authenticate,
  asyncHandler(async (req, res) => {
    const leave = await LeaveService.findOne(
      { requestId: req.params.requestId },
      {
        populate: [
          { path: 'employee', select: 'firstName lastName employeeId' },
          { path: 'approver', select: 'firstName lastName' },
        ],
      }
    );

    if (!leave) {
      throw errors.NotFound('Leave request not found');
    }

    // Check if user can view this leave
    const canView = 
      leave.employee._id.toString() === req.userId.toString() ||
      leave.approver?._id.toString() === req.userId.toString() ||
      [ROLES.SUPER_ADMIN, ROLES.HR_ADMIN].includes(req.userRole);

    if (!canView) {
      throw errors.Forbidden('You cannot view this leave request');
    }

    res.json({
      success: true,
      data: { leave },
    });
  })
);

/**
 * @route POST /api/leave/:requestId/approve
 * @desc Approve leave request
 * @access Private - Manager, HR
 */
router.post('/:requestId/approve',
  authenticate,
  managerOrAbove,
  asyncHandler(async (req, res) => {
    const { comments } = req.body;

    const leave = await LeaveService.approveLeave(
      req.params.requestId,
      req.userId,
      comments,
      req.auditInfo
    );

    res.json({
      success: true,
      data: { leave },
      message: 'Leave request approved',
    });
  })
);

/**
 * @route POST /api/leave/:requestId/reject
 * @desc Reject leave request
 * @access Private - Manager, HR
 */
router.post('/:requestId/reject',
  authenticate,
  managerOrAbove,
  asyncHandler(async (req, res) => {
    const { reason } = req.body;

    if (!reason) {
      throw errors.BadRequest('Rejection reason is required');
    }

    const leave = await LeaveService.rejectLeave(
      req.params.requestId,
      req.userId,
      reason,
      req.auditInfo
    );

    res.json({
      success: true,
      data: { leave },
      message: 'Leave request rejected',
    });
  })
);

/**
 * @route POST /api/leave/:requestId/cancel
 * @desc Cancel leave request
 * @access Private - Self, HR
 */
router.post('/:requestId/cancel',
  authenticate,
  asyncHandler(async (req, res) => {
    const { reason } = req.body;

    const leave = await LeaveService.findOne({ requestId: req.params.requestId });
    if (!leave) {
      throw errors.NotFound('Leave request not found');
    }

    // Check if user can cancel
    const canCancel = 
      leave.employee.toString() === req.userId.toString() ||
      [ROLES.SUPER_ADMIN, ROLES.HR_ADMIN].includes(req.userRole);

    if (!canCancel) {
      throw errors.Forbidden('You cannot cancel this leave request');
    }

    const updatedLeave = await LeaveService.cancelLeave(
      req.params.requestId,
      req.userId,
      reason,
      req.auditInfo
    );

    res.json({
      success: true,
      data: { leave: updatedLeave },
      message: 'Leave request cancelled',
    });
  })
);

/**
 * @route GET /api/leave/team/calendar
 * @desc Get team leave calendar
 * @access Private - Manager, HR
 */
router.get('/team/calendar',
  authenticate,
  managerOrAbove,
  validate(schemas.monthYear, 'query'),
  asyncHandler(async (req, res) => {
    const { month, year } = req.query;

    const calendar = await LeaveService.getTeamLeaveCalendar(
      req.userId,
      parseInt(month),
      parseInt(year)
    );

    res.json({
      success: true,
      data: calendar,
    });
  })
);

/**
 * @route GET /api/leave/types
 * @desc Get available leave types with configuration
 * @access Private
 */
router.get('/types',
  authenticate,
  asyncHandler(async (req, res) => {
    const leaveTypes = Object.entries(LEAVE_TYPE_CONFIG).map(([key, config]) => ({
      type: key,
      ...config,
    }));

    res.json({
      success: true,
      data: { leaveTypes },
    });
  })
);

module.exports = router;
