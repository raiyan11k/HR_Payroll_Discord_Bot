/**
 * Payroll Routes
 * Payroll management endpoints
 */

const express = require('express');
const router = express.Router();
const { PayrollService } = require('../../shared/services');
const { authenticate, authorize, selfOrAdmin } = require('../middleware/auth');
const { validate, schemas } = require('../middleware/validate');
const { asyncHandler, errors } = require('../middleware/errorHandler');
const { PERMISSIONS } = require('../../shared/constants/roles');

/**
 * @route POST /api/payroll/generate
 * @desc Generate payroll for a month
 * @access Private - HR Admin, Super Admin
 */
router.post('/generate',
  authenticate,
  authorize(PERMISSIONS.MANAGE_PAYROLL),
  validate(schemas.monthYear),
  asyncHandler(async (req, res) => {
    const { month, year } = req.body;

    const payroll = await PayrollService.generatePayroll(
      parseInt(month),
      parseInt(year),
      req.auditInfo
    );

    res.status(201).json({
      success: true,
      data: { payroll },
      message: 'Payroll generated successfully',
    });
  })
);

/**
 * @route GET /api/payroll
 * @desc Get payroll history
 * @access Private - HR Admin, Super Admin
 */
router.get('/',
  authenticate,
  authorize(PERMISSIONS.VIEW_PAYROLL),
  asyncHandler(async (req, res) => {
    const { limit } = req.query;

    const payrolls = await PayrollService.getPayrollHistory(
      parseInt(limit) || 12
    );

    res.json({
      success: true,
      data: { payrolls },
    });
  })
);

/**
 * @route GET /api/payroll/summary
 * @desc Get payroll summary for a month
 * @access Private - HR Admin, Super Admin
 */
router.get('/summary',
  authenticate,
  authorize(PERMISSIONS.VIEW_PAYROLL),
  validate(schemas.monthYear, 'query'),
  asyncHandler(async (req, res) => {
    const { month, year } = req.query;

    const summary = await PayrollService.getPayrollSummary(
      parseInt(month),
      parseInt(year)
    );

    res.json({
      success: true,
      data: summary,
    });
  })
);

/**
 * @route GET /api/payroll/:payrollId
 * @desc Get payroll details
 * @access Private - HR Admin, Super Admin
 */
router.get('/:payrollId',
  authenticate,
  authorize(PERMISSIONS.VIEW_PAYROLL),
  asyncHandler(async (req, res) => {
    const payroll = await PayrollService.findOne({ payrollId: req.params.payrollId });

    if (!payroll) {
      throw errors.NotFound('Payroll not found');
    }

    res.json({
      success: true,
      data: { payroll },
    });
  })
);

/**
 * @route POST /api/payroll/:payrollId/approve
 * @desc Approve payroll
 * @access Private - Super Admin
 */
router.post('/:payrollId/approve',
  authenticate,
  authorize(PERMISSIONS.APPROVE_PAYROLL),
  asyncHandler(async (req, res) => {
    const payroll = await PayrollService.findOne({ payrollId: req.params.payrollId });

    if (!payroll) {
      throw errors.NotFound('Payroll not found');
    }

    const updatedPayroll = await PayrollService.approvePayroll(
      payroll._id,
      req.auditInfo
    );

    res.json({
      success: true,
      data: { payroll: updatedPayroll },
      message: 'Payroll approved successfully',
    });
  })
);

/**
 * @route POST /api/payroll/:payrollId/mark-paid
 * @desc Mark payroll as paid
 * @access Private - Super Admin
 */
router.post('/:payrollId/mark-paid',
  authenticate,
  authorize(PERMISSIONS.APPROVE_PAYROLL),
  asyncHandler(async (req, res) => {
    const { paymentReference } = req.body;

    const payroll = await PayrollService.findOne({ payrollId: req.params.payrollId });

    if (!payroll) {
      throw errors.NotFound('Payroll not found');
    }

    const updatedPayroll = await PayrollService.markAsPaid(
      payroll._id,
      paymentReference,
      req.auditInfo
    );

    res.json({
      success: true,
      data: { payroll: updatedPayroll },
      message: 'Payroll marked as paid',
    });
  })
);

/**
 * @route GET /api/payroll/:payrollId/bank-file
 * @desc Generate bank transfer file
 * @access Private - HR Admin, Super Admin
 */
router.get('/:payrollId/bank-file',
  authenticate,
  authorize(PERMISSIONS.MANAGE_PAYROLL),
  asyncHandler(async (req, res) => {
    const payroll = await PayrollService.findOne({ payrollId: req.params.payrollId });

    if (!payroll) {
      throw errors.NotFound('Payroll not found');
    }

    const filePath = await PayrollService.generateBankFile(payroll._id);

    res.download(filePath);
  })
);

/**
 * @route GET /api/payroll/payslip/my
 * @desc Get current user's payslip
 * @access Private
 */
router.get('/payslip/my',
  authenticate,
  validate(schemas.monthYear, 'query'),
  asyncHandler(async (req, res) => {
    const { month, year } = req.query;

    const payslip = await PayrollService.getEmployeePayslip(
      req.userId,
      parseInt(month),
      parseInt(year)
    );

    if (!payslip) {
      throw errors.NotFound('Payslip not found for this month');
    }

    res.json({
      success: true,
      data: { payslip },
    });
  })
);

/**
 * @route GET /api/payroll/payslip/:employeeId
 * @desc Get employee payslip
 * @access Private - Self, HR
 */
router.get('/payslip/:employeeId',
  authenticate,
  selfOrAdmin(req => req.params.employeeId),
  validate(schemas.monthYear, 'query'),
  asyncHandler(async (req, res) => {
    const { month, year } = req.query;

    const payslip = await PayrollService.getEmployeePayslip(
      req.params.employeeId,
      parseInt(month),
      parseInt(year)
    );

    if (!payslip) {
      throw errors.NotFound('Payslip not found for this month');
    }

    res.json({
      success: true,
      data: { payslip },
    });
  })
);

/**
 * @route GET /api/payroll/payslip/:employeeId/pdf
 * @desc Download payslip as PDF
 * @access Private - Self, HR
 */
router.get('/payslip/:employeeId/pdf',
  authenticate,
  selfOrAdmin(req => req.params.employeeId),
  validate(schemas.monthYear, 'query'),
  asyncHandler(async (req, res) => {
    const { month, year } = req.query;

    const pdfBuffer = await PayrollService.generatePayslipPDF(
      req.params.employeeId,
      parseInt(month),
      parseInt(year)
    );

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=payslip-${month}-${year}.pdf`);
    res.send(pdfBuffer);
  })
);

module.exports = router;
