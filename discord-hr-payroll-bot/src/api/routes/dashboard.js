/**
 * Dashboard Routes
 * Dashboard data endpoints
 */

const express = require('express');
const router = express.Router();
const { AttendanceService, LeaveService, PayrollService, EmployeeService, HolidayService, WorkUpdateService } = require('../../shared/services');
const { Employee, Attendance, LeaveRequest } = require('../../shared/models');
const { authenticate, authorize, managerOrAbove } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { PERMISSIONS, ROLES } = require('../../shared/constants/roles');
const { startOfDay, endOfDay } = require('../../shared/utils/dateUtils');

/**
 * @route GET /api/dashboard/hr
 * @desc Get HR dashboard data
 * @access Private - HR Admin, Super Admin
 */
router.get('/hr',
  authenticate,
  authorize(PERMISSIONS.VIEW_ALL_EMPLOYEES),
  asyncHandler(async (req, res) => {
    const today = new Date();
    const currentMonth = today.getMonth() + 1;
    const currentYear = today.getFullYear();

    const [
      totalEmployees,
      activeEmployees,
      attendanceSummary,
      pendingLeaves,
      upcomingHolidays,
      payrollSummary,
      missingUpdates,
    ] = await Promise.all([
      Employee.countDocuments({}),
      Employee.countDocuments({ isActive: true }),
      AttendanceService.getDailySummary(today),
      LeaveService.getAllPendingLeaves(1, 5),
      HolidayService.getUpcoming(3),
      PayrollService.getPayrollSummary(currentMonth, currentYear),
      WorkUpdateService.getMissingUpdatesReport(today),
    ]);

    // Get new joiners this month
    const startOfMonth = new Date(currentYear, currentMonth - 1, 1);
    const newJoiners = await Employee.countDocuments({
      joinDate: { $gte: startOfMonth },
      isActive: true,
    });

    // Get birthday today/this week
    const birthdaysToday = await Employee.find({
      isActive: true,
      $expr: {
        $and: [
          { $eq: [{ $dayOfMonth: '$dateOfBirth' }, today.getDate()] },
          { $eq: [{ $month: '$dateOfBirth' }, currentMonth] },
        ],
      },
    }).select('firstName lastName employeeId');

    res.json({
      success: true,
      data: {
        employees: {
          total: totalEmployees,
          active: activeEmployees,
          inactive: totalEmployees - activeEmployees,
          newThisMonth: newJoiners,
        },
        attendance: attendanceSummary,
        leaves: {
          pending: pendingLeaves.pagination.total,
          recentPending: pendingLeaves.data,
        },
        holidays: upcomingHolidays,
        payroll: payrollSummary,
        workUpdates: {
          missingToday: missingUpdates.missing.length,
        },
        birthdays: birthdaysToday,
      },
    });
  })
);

/**
 * @route GET /api/dashboard/manager
 * @desc Get manager dashboard data
 * @access Private - Manager
 */
router.get('/manager',
  authenticate,
  managerOrAbove,
  asyncHandler(async (req, res) => {
    const today = new Date();

    const [
      teamMembers,
      teamAttendance,
      pendingLeaves,
      teamUpdates,
    ] = await Promise.all([
      EmployeeService.getTeamMembers(req.userId),
      AttendanceService.getTeamAttendance(req.userId, today),
      LeaveService.getPendingForApprover(req.userId),
      WorkUpdateService.getTeamUpdates(req.userId, today),
    ]);

    res.json({
      success: true,
      data: {
        team: {
          total: teamMembers.length,
          members: teamMembers.map(m => ({
            _id: m._id,
            name: m.fullName,
            employeeId: m.employeeId,
          })),
        },
        attendance: teamAttendance,
        leaves: {
          pending: pendingLeaves.length,
          requests: pendingLeaves,
        },
        updates: teamUpdates,
      },
    });
  })
);

/**
 * @route GET /api/dashboard/employee
 * @desc Get employee dashboard data
 * @access Private
 */
router.get('/employee',
  authenticate,
  asyncHandler(async (req, res) => {
    const today = new Date();
    const currentMonth = today.getMonth() + 1;
    const currentYear = today.getFullYear();

    const [
      todayAttendance,
      leaveBalance,
      pendingLeaves,
      upcomingHolidays,
      todayUpdate,
      recentPayslip,
    ] = await Promise.all([
      AttendanceService.getTodayAttendance(req.userId),
      LeaveService.getLeaveBalance(req.userId, currentYear),
      LeaveService.getEmployeeLeaveHistory(req.userId, { status: 'pending' }, 1, 5),
      HolidayService.getUpcoming(3),
      WorkUpdateService.getTodayUpdate(req.userId),
      PayrollService.getEmployeePayslip(req.userId, currentMonth - 1 || 12, currentMonth === 1 ? currentYear - 1 : currentYear),
    ]);

    // Get monthly attendance stats
    const monthlyAttendance = await AttendanceService.getMonthlyReport(
      req.userId,
      currentMonth,
      currentYear
    );

    res.json({
      success: true,
      data: {
        attendance: {
          today: todayAttendance,
          monthlyStats: monthlyAttendance.stats,
        },
        leaves: {
          balance: leaveBalance,
          pending: pendingLeaves.data,
        },
        holidays: upcomingHolidays,
        workUpdate: {
          submittedToday: !!todayUpdate,
          update: todayUpdate,
        },
        payslip: recentPayslip ? {
          month: recentPayslip.month,
          year: recentPayslip.year,
          netSalary: recentPayslip.netSalary,
        } : null,
      },
    });
  })
);

/**
 * @route GET /api/dashboard/stats
 * @desc Get quick stats
 * @access Private - HR Admin, Super Admin
 */
router.get('/stats',
  authenticate,
  authorize(PERMISSIONS.VIEW_ALL_EMPLOYEES),
  asyncHandler(async (req, res) => {
    const today = startOfDay();
    const todayEnd = endOfDay();

    const [
      totalEmployees,
      signedInToday,
      onLeaveToday,
      pendingLeaves,
    ] = await Promise.all([
      Employee.countDocuments({ isActive: true }),
      Attendance.countDocuments({
        date: { $gte: today, $lte: todayEnd },
        status: { $in: ['present', 'work_from_home'] },
      }),
      Attendance.countDocuments({
        date: { $gte: today, $lte: todayEnd },
        status: 'on_leave',
      }),
      LeaveRequest.countDocuments({ status: 'pending' }),
    ]);

    res.json({
      success: true,
      data: {
        totalEmployees,
        signedInToday,
        onLeaveToday,
        notSignedIn: totalEmployees - signedInToday - onLeaveToday,
        pendingLeaves,
      },
    });
  })
);

module.exports = router;
