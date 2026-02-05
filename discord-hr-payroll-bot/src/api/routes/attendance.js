/**
 * Attendance Routes
 * Attendance management endpoints
 */

const express = require('express');
const router = express.Router();
const { AttendanceService } = require('../../shared/services');
const { authenticate, authorize, selfOrAdmin, managerOrAbove } = require('../middleware/auth');
const { validate, schemas } = require('../middleware/validate');
const { asyncHandler, errors } = require('../middleware/errorHandler');
const { PERMISSIONS } = require('../../shared/constants/roles');

/**
 * @route GET /api/attendance/all
 * @desc Get all attendance records with pagination (for HR dashboard)
 * @access Private - HR Admin, Super Admin
 */
router.get('/all',
  authenticate,
  authorize(PERMISSIONS.VIEW_ALL_EMPLOYEES),
  asyncHandler(async (req, res) => {
    const { page = 1, limit = 20, date, employeeId, status } = req.query;

    const filters = {};
    if (date) {
      const targetDate = new Date(date);
      const startOfDay = new Date(targetDate.setHours(0, 0, 0, 0));
      const endOfDay = new Date(targetDate.setHours(23, 59, 59, 999));
      filters.date = { $gte: startOfDay, $lte: endOfDay };
    }
    if (employeeId) filters.employee = employeeId;
    if (status) filters.status = status;

    const result = await AttendanceService.paginate(
      filters,
      parseInt(page),
      parseInt(limit),
      {
        populate: [
          { path: 'employee', select: 'firstName lastName employeeId department' },
        ],
        sort: { date: -1, signInTime: -1 },
      }
    );

    res.json({
      success: true,
      data: {
        attendances: result.data,
        pagination: result.pagination,
      },
    });
  })
);

/**
 * @route POST /api/attendance/sign-in
 * @desc Sign in for the day
 * @access Private
 */
router.post('/sign-in',
  authenticate,
  asyncHandler(async (req, res) => {
    const { note, location } = req.body;

    const result = await AttendanceService.signIn(
      req.userId,
      {
        note,
        location,
        ipAddress: req.ip,
        deviceInfo: req.get('User-Agent'),
      },
      req.auditInfo
    );

    res.json({
      success: true,
      data: result,
      message: result.isLate
        ? `Signed in (${result.lateMinutes} minutes late)`
        : 'Signed in successfully',
    });
  })
);

/**
 * @route POST /api/attendance/sign-out
 * @desc Sign out for the day
 * @access Private
 */
router.post('/sign-out',
  authenticate,
  asyncHandler(async (req, res) => {
    const { note } = req.body;

    const result = await AttendanceService.signOut(
      req.userId,
      {
        note,
        ipAddress: req.ip,
        deviceInfo: req.get('User-Agent'),
      },
      req.auditInfo
    );

    res.json({
      success: true,
      data: result,
      message: result.isEarly
        ? `Signed out early (${result.earlyMinutes} minutes)`
        : `Signed out successfully. Worked ${result.workHours.toFixed(2)} hours`,
    });
  })
);

/**
 * @route GET /api/attendance/today
 * @desc Get today's attendance for current user
 * @access Private
 */
router.get('/today',
  authenticate,
  asyncHandler(async (req, res) => {
    const attendance = await AttendanceService.getTodayAttendance(req.userId);

    res.json({
      success: true,
      data: { attendance },
    });
  })
);

/**
 * @route GET /api/attendance/employee/:employeeId
 * @desc Get attendance for specific employee
 * @access Private - Self, Manager, HR
 */
router.get('/employee/:employeeId',
  authenticate,
  selfOrAdmin(req => req.params.employeeId),
  validate(schemas.dateRange, 'query'),
  asyncHandler(async (req, res) => {
    const { startDate, endDate } = req.query;

    const attendances = await AttendanceService.getAttendanceRange(
      req.params.employeeId,
      new Date(startDate),
      new Date(endDate)
    );

    res.json({
      success: true,
      data: { attendances },
    });
  })
);

/**
 * @route GET /api/attendance/monthly/:employeeId
 * @desc Get monthly attendance report
 * @access Private - Self, Manager, HR
 */
router.get('/monthly/:employeeId',
  authenticate,
  selfOrAdmin(req => req.params.employeeId),
  validate(schemas.monthYear, 'query'),
  asyncHandler(async (req, res) => {
    const { month, year } = req.query;

    const report = await AttendanceService.getMonthlyReport(
      req.params.employeeId,
      parseInt(month),
      parseInt(year)
    );

    res.json({
      success: true,
      data: report,
    });
  })
);

/**
 * @route GET /api/attendance/team
 * @desc Get team attendance for today
 * @access Private - Manager, HR
 */
router.get('/team',
  authenticate,
  managerOrAbove,
  asyncHandler(async (req, res) => {
    const { date } = req.query;
    const targetDate = date ? new Date(date) : new Date();

    const teamAttendance = await AttendanceService.getTeamAttendance(
      req.userId,
      targetDate
    );

    res.json({
      success: true,
      data: teamAttendance,
    });
  })
);

/**
 * @route GET /api/attendance/summary
 * @desc Get daily attendance summary (dashboard)
 * @access Private - HR Admin, Super Admin
 */
router.get('/summary',
  authenticate,
  authorize(PERMISSIONS.VIEW_ALL_EMPLOYEES),
  asyncHandler(async (req, res) => {
    const { date } = req.query;
    const targetDate = date ? new Date(date) : new Date();

    const summary = await AttendanceService.getDailySummary(targetDate);

    res.json({
      success: true,
      data: summary,
    });
  })
);

/**
 * @route POST /api/attendance/mark
 * @desc Manually mark attendance (HR override)
 * @access Private - HR Admin, Super Admin
 */
router.post('/mark',
  authenticate,
  authorize(PERMISSIONS.MANAGE_ATTENDANCE),
  validate(schemas.markAttendance),
  asyncHandler(async (req, res) => {
    const { employeeId, date, status, reason } = req.body;

    const attendance = await AttendanceService.markAttendance(
      employeeId,
      new Date(date),
      status,
      reason,
      req.auditInfo
    );

    res.json({
      success: true,
      data: { attendance },
      message: 'Attendance marked successfully',
    });
  })
);

/**
 * @route GET /api/attendance/late-arrivals
 * @desc Get late arrivals for a date range
 * @access Private - HR Admin, Super Admin
 */
router.get('/late-arrivals',
  authenticate,
  authorize(PERMISSIONS.VIEW_ALL_EMPLOYEES),
  validate(schemas.dateRange, 'query'),
  asyncHandler(async (req, res) => {
    const { startDate, endDate } = req.query;

    const lateArrivals = await AttendanceService.find(
      {
        date: { $gte: new Date(startDate), $lte: new Date(endDate) },
        isLateArrival: true,
      },
      {
        populate: { path: 'employee', select: 'firstName lastName employeeId department' },
        sort: { date: -1 },
      }
    );

    res.json({
      success: true,
      data: { lateArrivals },
    });
  })
);

/**
 * @route GET /api/attendance/not-signed-in
 * @desc Get employees who haven't signed in today
 * @access Private - HR Admin, Super Admin
 */
router.get('/not-signed-in',
  authenticate,
  authorize(PERMISSIONS.VIEW_ALL_EMPLOYEES),
  asyncHandler(async (req, res) => {
    const { Employee, Attendance } = require('../../shared/models');
    const { startOfDay, endOfDay } = require('../../shared/utils/dateUtils');

    const today = startOfDay();

    // Get all signed in employees today
    const signedIn = await Attendance.find({
      date: { $gte: today, $lte: endOfDay() },
    }).distinct('employee');

    // Get active employees not in signedIn list
    const notSignedIn = await Employee.find({
      _id: { $nin: signedIn },
      isActive: true,
    })
      .select('firstName lastName employeeId department')
      .populate('department', 'name');

    res.json({
      success: true,
      data: {
        count: notSignedIn.length,
        employees: notSignedIn,
      },
    });
  })
);

module.exports = router;
