/**
 * Reports Routes
 * Report generation endpoints
 */

const express = require('express');
const router = express.Router();
const { AttendanceService, LeaveService, PayrollService, WorkUpdateService, EmployeeService } = require('../../shared/services');
const { authenticate, authorize } = require('../middleware/auth');
const { validate, schemas } = require('../middleware/validate');
const { asyncHandler, errors } = require('../middleware/errorHandler');
const { PERMISSIONS } = require('../../shared/constants/roles');

/**
 * @route GET /api/reports/attendance
 * @desc Get attendance report for a date range
 * @access Private - HR Admin, Super Admin
 */
router.get('/attendance',
  authenticate,
  authorize(PERMISSIONS.VIEW_REPORTS),
  validate(schemas.dateRange, 'query'),
  asyncHandler(async (req, res) => {
    const { startDate, endDate, departmentId } = req.query;

    const filter = {
      date: { $gte: new Date(startDate), $lte: new Date(endDate) },
    };

    let employeeFilter = { isActive: true };
    if (departmentId) {
      employeeFilter.department = departmentId;
    }

    const [employees, attendances] = await Promise.all([
      EmployeeService.find(employeeFilter, { select: '_id firstName lastName employeeId department' }),
      AttendanceService.find(filter, { 
        populate: { path: 'employee', select: 'firstName lastName employeeId department' },
        sort: { date: 1 } 
      }),
    ]);

    // Build report
    const report = employees.map(emp => {
      const empAttendance = attendances.filter(
        a => a.employee._id.toString() === emp._id.toString()
      );

      return {
        employee: {
          _id: emp._id,
          name: `${emp.firstName} ${emp.lastName}`,
          employeeId: emp.employeeId,
        },
        stats: {
          totalDays: empAttendance.length,
          present: empAttendance.filter(a => a.status === 'present').length,
          absent: empAttendance.filter(a => a.status === 'absent').length,
          halfDay: empAttendance.filter(a => a.status === 'half_day').length,
          onLeave: empAttendance.filter(a => a.status === 'on_leave').length,
          wfh: empAttendance.filter(a => a.status === 'work_from_home').length,
          late: empAttendance.filter(a => a.isLateArrival).length,
          early: empAttendance.filter(a => a.isEarlyDeparture).length,
        },
      };
    });

    res.json({
      success: true,
      data: {
        startDate,
        endDate,
        totalEmployees: employees.length,
        report,
      },
    });
  })
);

/**
 * @route GET /api/reports/leave
 * @desc Get leave report for a period
 * @access Private - HR Admin, Super Admin
 */
router.get('/leave',
  authenticate,
  authorize(PERMISSIONS.VIEW_REPORTS),
  validate(schemas.dateRange, 'query'),
  asyncHandler(async (req, res) => {
    const { startDate, endDate, departmentId } = req.query;

    const filter = {
      $or: [
        { fromDate: { $gte: new Date(startDate), $lte: new Date(endDate) } },
        { toDate: { $gte: new Date(startDate), $lte: new Date(endDate) } },
      ],
    };

    const leaves = await LeaveService.find(filter, {
      populate: [
        { path: 'employee', select: 'firstName lastName employeeId department' },
      ],
      sort: { fromDate: 1 },
    });

    // Aggregate by leave type and status
    const stats = {
      total: leaves.length,
      byType: {},
      byStatus: {},
      totalDays: 0,
    };

    leaves.forEach(leave => {
      // By type
      stats.byType[leave.leaveType] = (stats.byType[leave.leaveType] || 0) + 1;
      // By status
      stats.byStatus[leave.status] = (stats.byStatus[leave.status] || 0) + 1;
      // Total days
      stats.totalDays += leave.numberOfDays;
    });

    res.json({
      success: true,
      data: {
        startDate,
        endDate,
        stats,
        leaves,
      },
    });
  })
);

/**
 * @route GET /api/reports/payroll
 * @desc Get payroll report for a month
 * @access Private - HR Admin, Super Admin
 */
router.get('/payroll',
  authenticate,
  authorize(PERMISSIONS.VIEW_REPORTS),
  validate(schemas.monthYear, 'query'),
  asyncHandler(async (req, res) => {
    const { month, year } = req.query;

    const summary = await PayrollService.getPayrollSummary(
      parseInt(month),
      parseInt(year)
    );

    if (!summary.exists) {
      throw errors.NotFound('Payroll not found for this month');
    }

    const payroll = await PayrollService.findOne({ 
      month: parseInt(month), 
      year: parseInt(year) 
    });

    // Department-wise breakdown
    const departmentBreakdown = {};
    payroll.payslips.forEach(slip => {
      const dept = slip.employeeSnapshot.department;
      if (!departmentBreakdown[dept]) {
        departmentBreakdown[dept] = {
          count: 0,
          grossTotal: 0,
          deductionsTotal: 0,
          netTotal: 0,
        };
      }
      departmentBreakdown[dept].count++;
      departmentBreakdown[dept].grossTotal += slip.grossEarnings;
      departmentBreakdown[dept].deductionsTotal += slip.totalDeductions;
      departmentBreakdown[dept].netTotal += slip.netSalary;
    });

    res.json({
      success: true,
      data: {
        ...summary,
        departmentBreakdown,
      },
    });
  })
);

/**
 * @route GET /api/reports/work-updates
 * @desc Get work updates report
 * @access Private - HR Admin, Super Admin
 */
router.get('/work-updates',
  authenticate,
  authorize(PERMISSIONS.VIEW_REPORTS),
  validate(schemas.dateRange, 'query'),
  asyncHandler(async (req, res) => {
    const { startDate, endDate, departmentId } = req.query;

    // Get all employees
    let employeeFilter = { isActive: true };
    if (departmentId) {
      employeeFilter.department = departmentId;
    }

    const employees = await EmployeeService.find(employeeFilter, {
      select: '_id firstName lastName employeeId department',
    });

    // Get updates for each employee
    const report = await Promise.all(
      employees.map(async (emp) => {
        const updates = await WorkUpdateService.getEmployeeUpdates(
          emp._id,
          new Date(startDate),
          new Date(endDate)
        );

        return {
          employee: {
            _id: emp._id,
            name: `${emp.firstName} ${emp.lastName}`,
            employeeId: emp.employeeId,
          },
          stats: {
            totalUpdates: updates.length,
            acknowledged: updates.filter(u => u.acknowledged).length,
            totalHours: updates.reduce((sum, u) => sum + (u.hoursWorked || 0), 0),
          },
        };
      })
    );

    res.json({
      success: true,
      data: {
        startDate,
        endDate,
        totalEmployees: employees.length,
        report,
      },
    });
  })
);

/**
 * @route GET /api/reports/employee-summary/:employeeId
 * @desc Get comprehensive summary for an employee
 * @access Private - Self, HR
 */
router.get('/employee-summary/:employeeId',
  authenticate,
  asyncHandler(async (req, res) => {
    const { month, year } = req.query;
    const m = parseInt(month) || new Date().getMonth() + 1;
    const y = parseInt(year) || new Date().getFullYear();

    const [
      employee,
      attendanceReport,
      leaveBalance,
      workUpdateReport,
    ] = await Promise.all([
      EmployeeService.getEmployeeDetails(req.params.employeeId),
      AttendanceService.getMonthlyReport(req.params.employeeId, m, y),
      LeaveService.getLeaveBalance(req.params.employeeId, y),
      WorkUpdateService.getMonthlyReport(req.params.employeeId, m, y),
    ]);

    if (!employee) {
      throw errors.NotFound('Employee not found');
    }

    res.json({
      success: true,
      data: {
        employee: {
          _id: employee._id,
          name: employee.fullName,
          employeeId: employee.employeeId,
          department: employee.department,
          designation: employee.designation,
        },
        month: m,
        year: y,
        attendance: attendanceReport.stats,
        leaveBalance,
        workUpdates: workUpdateReport.stats,
      },
    });
  })
);

module.exports = router;
