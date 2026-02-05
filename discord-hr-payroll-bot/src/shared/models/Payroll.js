/**
 * Payroll Model
 * Based on SRS Section 3.6
 */

const mongoose = require('mongoose');
const { PAYROLL_STATUS, PAYSLIP_STATUS } = require('../constants/payroll');

const salaryComponentSchema = new mongoose.Schema({
  component: { type: String, required: true },
  name: { type: String, required: true },
  type: { type: String, enum: ['earning', 'deduction'], required: true },
  amount: { type: Number, required: true, default: 0 },
  isPercentage: { type: Boolean, default: false },
  percentageValue: Number,
  remarks: String,
}, { _id: false });

const payslipSchema = new mongoose.Schema({
  employee: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    required: true,
  },
  
  // Employee snapshot (in case details change)
  employeeSnapshot: {
    employeeId: String,
    name: String,
    department: String,
    designation: String,
    bankAccount: String, // Masked
    joinDate: Date,
  },
  
  // Period
  month: { type: Number, required: true, min: 1, max: 12 },
  year: { type: Number, required: true },
  
  // Working days
  workingDays: {
    total: { type: Number, required: true },
    present: { type: Number, required: true },
    absent: { type: Number, default: 0 },
    leaves: { type: Number, default: 0 },
    holidays: { type: Number, default: 0 },
    weekends: { type: Number, default: 0 },
  },
  
  // Salary components
  earnings: [salaryComponentSchema],
  deductions: [salaryComponentSchema],
  
  // Totals
  grossEarnings: { type: Number, required: true },
  totalDeductions: { type: Number, required: true },
  netSalary: { type: Number, required: true },
  
  // LOP (Loss of Pay)
  lopDays: { type: Number, default: 0 },
  lopAmount: { type: Number, default: 0 },
  
  // Overtime
  overtimeHours: { type: Number, default: 0 },
  overtimeAmount: { type: Number, default: 0 },
  
  // Status
  status: {
    type: String,
    enum: Object.values(PAYSLIP_STATUS),
    default: PAYSLIP_STATUS.GENERATED,
  },
  
  // PDF
  pdfUrl: String,
  pdfGeneratedAt: Date,
  pdfPassword: String, // Encrypted
  
  // Discord delivery
  discordDelivered: { type: Boolean, default: false },
  discordDeliveredAt: Date,
  discordMessageId: String,
  
  // Email delivery
  emailDelivered: { type: Boolean, default: false },
  emailDeliveredAt: Date,
  
}, { timestamps: true });

const payrollSchema = new mongoose.Schema({
  // Period
  month: { type: Number, required: true, min: 1, max: 12 },
  year: { type: Number, required: true },
  
  // Payroll ID
  payrollId: {
    type: String,
    unique: true,
    required: true,
  },
  
  // Status
  status: {
    type: String,
    enum: Object.values(PAYROLL_STATUS),
    default: PAYROLL_STATUS.DRAFT,
  },
  
  // Employee count
  totalEmployees: { type: Number, default: 0 },
  processedEmployees: { type: Number, default: 0 },
  
  // Totals
  totalGrossAmount: { type: Number, default: 0 },
  totalDeductions: { type: Number, default: 0 },
  totalNetAmount: { type: Number, default: 0 },
  
  // Payslips
  payslips: [payslipSchema],
  
  // Processing info
  processedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee' },
  processedAt: Date,
  
  // Approval
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee' },
  approvedAt: Date,
  
  // Payment
  paidAt: Date,
  paymentReference: String,
  bankFileUrl: String, // Bank transfer file
  
  // Notes
  notes: String,
  
}, { timestamps: true });

// Indexes
// Note: payrollId index is auto-created by unique: true
payrollSchema.index({ month: 1, year: 1 }, { unique: true });
payrollSchema.index({ status: 1 });

payslipSchema.index({ employee: 1, month: 1, year: 1 });

// Generate payroll ID before saving
payrollSchema.pre('save', function(next) {
  if (!this.payrollId) {
    this.payrollId = `PR${this.year}${this.month.toString().padStart(2, '0')}`;
  }
  next();
});

// Method to calculate totals from payslips
payrollSchema.methods.calculateTotals = function() {
  this.totalEmployees = this.payslips.length;
  this.processedEmployees = this.payslips.length;
  this.totalGrossAmount = this.payslips.reduce((sum, p) => sum + p.grossEarnings, 0);
  this.totalDeductions = this.payslips.reduce((sum, p) => sum + p.totalDeductions, 0);
  this.totalNetAmount = this.payslips.reduce((sum, p) => sum + p.netSalary, 0);
  return this;
};

// Static method to get current month payroll
payrollSchema.statics.getCurrentPayroll = function() {
  const now = new Date();
  return this.findOne({
    month: now.getMonth() + 1,
    year: now.getFullYear(),
  });
};

// Static method to get employee's payslip
payrollSchema.statics.getEmployeePayslip = async function(employeeId, month, year) {
  const payroll = await this.findOne({ month, year });
  if (!payroll) return null;
  
  return payroll.payslips.find(
    p => p.employee.toString() === employeeId.toString()
  );
};

const Payroll = mongoose.model('Payroll', payrollSchema);

module.exports = Payroll;
