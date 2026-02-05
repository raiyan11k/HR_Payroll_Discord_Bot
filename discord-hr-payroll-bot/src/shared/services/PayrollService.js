/**
 * Payroll Service
 * Business logic for payroll calculation and processing
 */

const BaseService = require('./BaseService');
const { Payroll, Employee, Attendance, LeaveRequest, SystemSettings } = require('../models');
const { PAYROLL_STATUS, PAYSLIP_STATUS, SALARY_COMPONENTS, SALARY_COMPONENT_CONFIG, COMPONENT_TYPE } = require('../constants/payroll');
const { ATTENDANCE_STATUS } = require('../constants/attendance');
const { LEAVE_STATUS } = require('../constants/leave');
const { startOfMonth, endOfMonth, getWorkingDaysInMonth, formatMinutesToHours } = require('../utils/dateUtils');
const logger = require('../utils/logger');
const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');

class PayrollService extends BaseService {
  constructor() {
    super(Payroll, 'Payroll');
  }

  /**
   * Generate payroll for a month
   * @param {number} month 
   * @param {number} year 
   * @param {object} auditInfo 
   * @returns {Promise<Payroll>}
   */
  async generatePayroll(month, year, auditInfo = null) {
    try {
      // Check if payroll already exists
      let payroll = await this.findOne({ month, year });
      if (payroll && payroll.status !== PAYROLL_STATUS.DRAFT) {
        throw new Error(`Payroll for ${month}/${year} already processed`);
      }

      // Get all active employees with salary structure
      const employees = await Employee.find({
        isActive: true,
        'salaryStructure.baseSalary': { $exists: true, $gt: 0 },
      }).populate([
        { path: 'department', select: 'name' },
        { path: 'designation', select: 'title' },
      ]);

      if (employees.length === 0) {
        throw new Error('No employees found with salary structure');
      }

      // Get payroll settings
      const [pfPercentage, esiPercentage, esiThreshold, professionalTax] = await Promise.all([
        SystemSettings.getValue('pf_percentage', 12),
        SystemSettings.getValue('esi_percentage', 0.75),
        SystemSettings.getValue('esi_threshold', 21000),
        SystemSettings.getValue('professional_tax', 200),
      ]);

      const payrollConfig = { pfPercentage, esiPercentage, esiThreshold, professionalTax };

      // Create or update payroll
      if (!payroll) {
        payroll = new Payroll({
          month,
          year,
          status: PAYROLL_STATUS.PROCESSING,
          payslips: [],
        });
      } else {
        payroll.status = PAYROLL_STATUS.PROCESSING;
        payroll.payslips = [];
      }

      // Generate payslip for each employee
      for (const employee of employees) {
        const payslip = await this.calculatePayslip(employee, month, year, payrollConfig);
        payroll.payslips.push(payslip);
      }

      // Calculate totals
      payroll.calculateTotals();
      payroll.status = PAYROLL_STATUS.PROCESSED;
      payroll.processedBy = auditInfo?.performedBy;
      payroll.processedAt = new Date();

      await payroll.save();

      if (auditInfo) {
        await this.logAudit('payroll_process', payroll._id, auditInfo, null, {
          month,
          year,
          employeeCount: payroll.totalEmployees,
          totalAmount: payroll.totalNetAmount,
        });
      }

      logger.info(`Payroll generated: ${payroll.payrollId} with ${payroll.totalEmployees} employees`);
      return payroll;
    } catch (error) {
      logger.error('Generate payroll error:', error);
      throw error;
    }
  }

  /**
   * Calculate payslip for an employee
   * @param {Employee} employee 
   * @param {number} month 
   * @param {number} year 
   * @param {object} payrollConfig 
   * @returns {Promise<object>}
   */
  async calculatePayslip(employee, month, year, payrollConfig) {
    const salary = employee.salaryStructure;
    const startDate = startOfMonth(month, year);
    const endDate = endOfMonth(month, year);

    // Get attendance data
    const attendances = await Attendance.find({
      employee: employee._id,
      date: { $gte: startDate, $lte: endDate },
    });

    // Calculate working days
    const totalWorkingDays = getWorkingDaysInMonth(month, year);
    const workingDays = {
      total: totalWorkingDays,
      present: 0,
      absent: 0,
      leaves: 0,
      holidays: 0,
      weekends: 0,
    };

    let totalOvertimeMinutes = 0;

    attendances.forEach(att => {
      switch (att.status) {
        case ATTENDANCE_STATUS.PRESENT:
          workingDays.present++;
          break;
        case ATTENDANCE_STATUS.HALF_DAY:
          workingDays.present += 0.5;
          break;
        case ATTENDANCE_STATUS.ON_LEAVE:
          workingDays.leaves++;
          break;
        case ATTENDANCE_STATUS.HOLIDAY:
          workingDays.holidays++;
          break;
        case ATTENDANCE_STATUS.WEEKEND:
          workingDays.weekends++;
          break;
        case ATTENDANCE_STATUS.WORK_FROM_HOME:
          workingDays.present++;
          break;
      }
      totalOvertimeMinutes += att.overtimeMinutes || 0;
    });

    // Calculate absent days
    workingDays.absent = totalWorkingDays - workingDays.present - workingDays.leaves - workingDays.holidays;
    workingDays.absent = Math.max(0, workingDays.absent);

    // Calculate LOP (Loss of Pay)
    const lopDays = workingDays.absent;
    const perDaySalary = salary.baseSalary / totalWorkingDays;
    const lopAmount = Math.round(lopDays * perDaySalary);

    // Calculate earnings
    const earnings = [];
    let grossEarnings = 0;

    // Basic Salary (pro-rated for LOP)
    const basicSalary = salary.baseSalary - lopAmount;
    earnings.push({
      component: SALARY_COMPONENTS.BASIC_SALARY,
      name: 'Basic Salary',
      type: COMPONENT_TYPE.EARNING,
      amount: basicSalary,
    });
    grossEarnings += basicSalary;

    // HRA
    if (salary.hra > 0) {
      earnings.push({
        component: SALARY_COMPONENTS.HRA,
        name: 'House Rent Allowance',
        type: COMPONENT_TYPE.EARNING,
        amount: salary.hra,
      });
      grossEarnings += salary.hra;
    }

    // Conveyance
    if (salary.conveyance > 0) {
      earnings.push({
        component: SALARY_COMPONENTS.CONVEYANCE,
        name: 'Conveyance Allowance',
        type: COMPONENT_TYPE.EARNING,
        amount: salary.conveyance,
      });
      grossEarnings += salary.conveyance;
    }

    // Medical
    if (salary.medical > 0) {
      earnings.push({
        component: SALARY_COMPONENTS.MEDICAL,
        name: 'Medical Allowance',
        type: COMPONENT_TYPE.EARNING,
        amount: salary.medical,
      });
      grossEarnings += salary.medical;
    }

    // Special Allowance
    if (salary.specialAllowance > 0) {
      earnings.push({
        component: SALARY_COMPONENTS.SPECIAL_ALLOWANCE,
        name: 'Special Allowance',
        type: COMPONENT_TYPE.EARNING,
        amount: salary.specialAllowance,
      });
      grossEarnings += salary.specialAllowance;
    }

    // Overtime
    const overtimeHours = Math.floor(totalOvertimeMinutes / 60);
    let overtimeAmount = 0;
    if (overtimeHours > 0) {
      const hourlyRate = salary.baseSalary / (totalWorkingDays * 8);
      overtimeAmount = Math.round(overtimeHours * hourlyRate * 1.5); // 1.5x for overtime
      earnings.push({
        component: SALARY_COMPONENTS.OVERTIME,
        name: 'Overtime Pay',
        type: COMPONENT_TYPE.EARNING,
        amount: overtimeAmount,
      });
      grossEarnings += overtimeAmount;
    }

    // Calculate deductions
    const deductions = [];
    let totalDeductions = 0;

    // PF Deduction
    const pfAmount = Math.round((basicSalary * payrollConfig.pfPercentage) / 100);
    if (pfAmount > 0) {
      deductions.push({
        component: SALARY_COMPONENTS.PF,
        name: 'Provident Fund',
        type: COMPONENT_TYPE.DEDUCTION,
        amount: pfAmount,
        isPercentage: true,
        percentageValue: payrollConfig.pfPercentage,
      });
      totalDeductions += pfAmount;
    }

    // ESI Deduction (only if gross <= threshold)
    if (grossEarnings <= payrollConfig.esiThreshold) {
      const esiAmount = Math.round((grossEarnings * payrollConfig.esiPercentage) / 100);
      deductions.push({
        component: SALARY_COMPONENTS.ESI,
        name: 'Employee State Insurance',
        type: COMPONENT_TYPE.DEDUCTION,
        amount: esiAmount,
        isPercentage: true,
        percentageValue: payrollConfig.esiPercentage,
      });
      totalDeductions += esiAmount;
    }

    // Professional Tax
    if (payrollConfig.professionalTax > 0) {
      deductions.push({
        component: SALARY_COMPONENTS.PROFESSIONAL_TAX,
        name: 'Professional Tax',
        type: COMPONENT_TYPE.DEDUCTION,
        amount: payrollConfig.professionalTax,
      });
      totalDeductions += payrollConfig.professionalTax;
    }

    // Other deductions from salary structure
    if (salary.pfDeduction > 0 && !deductions.find(d => d.component === SALARY_COMPONENTS.PF)) {
      deductions.push({
        component: SALARY_COMPONENTS.OTHER_DEDUCTIONS,
        name: 'Other Deductions',
        type: COMPONENT_TYPE.DEDUCTION,
        amount: salary.otherDeductions || 0,
      });
      totalDeductions += salary.otherDeductions || 0;
    }

    // Calculate net salary
    const netSalary = grossEarnings - totalDeductions;

    // Mask bank account
    const maskedAccount = employee.bankDetails?.accountNumber
      ? `XXXX${employee.bankDetails.accountNumber.slice(-4)}`
      : 'N/A';

    return {
      employee: employee._id,
      employeeSnapshot: {
        employeeId: employee.employeeId,
        name: employee.fullName,
        department: employee.department?.name || 'N/A',
        designation: employee.designation?.title || 'N/A',
        bankAccount: maskedAccount,
        joinDate: employee.joinDate,
      },
      month,
      year,
      workingDays,
      earnings,
      deductions,
      grossEarnings,
      totalDeductions,
      netSalary,
      lopDays,
      lopAmount,
      overtimeHours,
      overtimeAmount,
      status: PAYSLIP_STATUS.GENERATED,
    };
  }

  /**
   * Approve payroll
   * @param {string} payrollId 
   * @param {object} auditInfo 
   * @returns {Promise<Payroll>}
   */
  async approvePayroll(payrollId, auditInfo) {
    const payroll = await this.findById(payrollId);
    if (!payroll) throw new Error('Payroll not found');
    if (payroll.status !== PAYROLL_STATUS.PROCESSED) {
      throw new Error(`Cannot approve payroll with status: ${payroll.status}`);
    }

    payroll.status = PAYROLL_STATUS.APPROVED;
    payroll.approvedBy = auditInfo.performedBy;
    payroll.approvedAt = new Date();

    await payroll.save();

    if (auditInfo) {
      await this.logAudit('payroll_approve', payroll._id, auditInfo);
    }

    logger.info(`Payroll approved: ${payroll.payrollId}`);
    return payroll;
  }

  /**
   * Mark payroll as paid
   * @param {string} payrollId 
   * @param {string} paymentReference 
   * @param {object} auditInfo 
   * @returns {Promise<Payroll>}
   */
  async markAsPaid(payrollId, paymentReference, auditInfo) {
    const payroll = await this.findById(payrollId);
    if (!payroll) throw new Error('Payroll not found');
    if (payroll.status !== PAYROLL_STATUS.APPROVED) {
      throw new Error(`Cannot mark as paid. Status: ${payroll.status}`);
    }

    payroll.status = PAYROLL_STATUS.PAID;
    payroll.paidAt = new Date();
    payroll.paymentReference = paymentReference;

    await payroll.save();

    logger.info(`Payroll marked as paid: ${payroll.payrollId}`);
    return payroll;
  }

  /**
   * Get employee payslip
   * @param {string} employeeId 
   * @param {number} month 
   * @param {number} year 
   * @returns {Promise<object>}
   */
  async getEmployeePayslip(employeeId, month, year) {
    const payroll = await this.findOne({ month, year });
    if (!payroll) return null;

    const payslip = payroll.payslips.find(
      p => p.employee.toString() === employeeId.toString()
    );

    if (!payslip) return null;

    return {
      ...payslip.toObject(),
      payrollStatus: payroll.status,
      payrollId: payroll.payrollId,
    };
  }

  /**
   * Get payroll summary for dashboard
   * @param {number} month 
   * @param {number} year 
   * @returns {Promise<object>}
   */
  async getPayrollSummary(month, year) {
    const payroll = await this.findOne({ month, year });

    if (!payroll) {
      return {
        exists: false,
        month,
        year,
        status: null,
      };
    }

    return {
      exists: true,
      month,
      year,
      payrollId: payroll.payrollId,
      status: payroll.status,
      totalEmployees: payroll.totalEmployees,
      totalGrossAmount: payroll.totalGrossAmount,
      totalDeductions: payroll.totalDeductions,
      totalNetAmount: payroll.totalNetAmount,
      processedAt: payroll.processedAt,
      approvedAt: payroll.approvedAt,
      paidAt: payroll.paidAt,
    };
  }

  /**
   * Get payroll history
   * @param {number} limit 
   * @returns {Promise<Payroll[]>}
   */
  async getPayrollHistory(limit = 12) {
    return this.find(
      {},
      {
        sort: { year: -1, month: -1 },
        limit,
        select: '-payslips',
      }
    );
  }

  /**
   * Generate bank transfer file
   * @param {string} payrollId 
   * @returns {Promise<string>}
   */
  async generateBankFile(payrollId) {
    const payroll = await this.findById(payrollId);
    if (!payroll) throw new Error('Payroll not found');

    // Get employee bank details
    const employeeIds = payroll.payslips.map(p => p.employee);
    const employees = await Employee.find({ _id: { $in: employeeIds } });

    const employeeMap = {};
    employees.forEach(emp => {
      employeeMap[emp._id.toString()] = emp;
    });

    // Generate CSV content
    const headers = ['Employee ID', 'Name', 'Bank Name', 'Account Number', 'IFSC Code', 'Amount'];
    const rows = [];

    for (const payslip of payroll.payslips) {
      const emp = employeeMap[payslip.employee.toString()];
      if (emp && emp.bankDetails) {
        rows.push([
          emp.employeeId,
          emp.fullName,
          emp.bankDetails.bankName,
          emp.getDecryptedBankAccount(),
          emp.bankDetails.ifscCode,
          payslip.netSalary,
        ].join(','));
      }
    }

    const csvContent = [headers.join(','), ...rows].join('\n');

    // Save file
    const fileName = `bank_transfer_${payroll.payrollId}.csv`;
    const filePath = path.join(process.cwd(), 'exports', fileName);

    // Ensure exports directory exists
    const exportDir = path.join(process.cwd(), 'exports');
    if (!fs.existsSync(exportDir)) {
      fs.mkdirSync(exportDir, { recursive: true });
    }

    fs.writeFileSync(filePath, csvContent);

    // Update payroll with file path
    payroll.bankFileUrl = filePath;
    await payroll.save();

    logger.info(`Bank transfer file generated: ${fileName}`);
    return filePath;
  }

  /**
   * Generate PDF payslip
   * @param {string} employeeId 
   * @param {number} month 
   * @param {number} year 
   * @returns {Promise<Buffer>}
   */
  async generatePayslipPDF(employeeId, month, year) {
    const payslip = await this.getEmployeePayslip(employeeId, month, year);
    if (!payslip) throw new Error('Payslip not found');

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 50 });
      const chunks = [];

      doc.on('data', chunk => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Header
      doc.fontSize(20).text('PAYSLIP', { align: 'center' });
      doc.moveDown();
      doc.fontSize(12).text(`Month: ${month}/${year}`, { align: 'center' });
      doc.moveDown(2);

      // Employee Info
      doc.fontSize(14).text('Employee Information', { underline: true });
      doc.moveDown(0.5);
      doc.fontSize(10);
      doc.text(`Name: ${payslip.employeeSnapshot.name}`);
      doc.text(`Employee ID: ${payslip.employeeSnapshot.employeeId}`);
      doc.text(`Department: ${payslip.employeeSnapshot.department}`);
      doc.text(`Designation: ${payslip.employeeSnapshot.designation}`);
      doc.moveDown();

      // Working Days
      doc.fontSize(14).text('Attendance Summary', { underline: true });
      doc.moveDown(0.5);
      doc.fontSize(10);
      doc.text(`Total Working Days: ${payslip.workingDays.total}`);
      doc.text(`Days Present: ${payslip.workingDays.present}`);
      doc.text(`Days Absent: ${payslip.workingDays.absent}`);
      doc.text(`Leave Days: ${payslip.workingDays.leaves}`);
      doc.moveDown();

      // Earnings
      doc.fontSize(14).text('Earnings', { underline: true });
      doc.moveDown(0.5);
      doc.fontSize(10);
      payslip.earnings.forEach(e => {
        doc.text(`${e.name}: ₹${e.amount.toLocaleString('en-IN')}`, { align: 'left' });
      });
      doc.moveDown(0.5);
      doc.text(`Gross Earnings: ₹${payslip.grossEarnings.toLocaleString('en-IN')}`, { bold: true });
      doc.moveDown();

      // Deductions
      doc.fontSize(14).text('Deductions', { underline: true });
      doc.moveDown(0.5);
      doc.fontSize(10);
      payslip.deductions.forEach(d => {
        doc.text(`${d.name}: ₹${d.amount.toLocaleString('en-IN')}`);
      });
      if (payslip.lopAmount > 0) {
        doc.text(`Loss of Pay (${payslip.lopDays} days): ₹${payslip.lopAmount.toLocaleString('en-IN')}`);
      }
      doc.moveDown(0.5);
      doc.text(`Total Deductions: ₹${payslip.totalDeductions.toLocaleString('en-IN')}`);
      doc.moveDown();

      // Net Salary
      doc.fontSize(14).text('Net Salary', { underline: true });
      doc.moveDown(0.5);
      doc.fontSize(16).text(`₹${payslip.netSalary.toLocaleString('en-IN')}`, { bold: true });
      doc.moveDown(2);

      // Footer
      doc.fontSize(8).text('This is a computer generated payslip', { align: 'center' });
      doc.text('Confidential - For Employee Use Only', { align: 'center' });

      doc.end();
    });
  }
}

module.exports = new PayrollService();
