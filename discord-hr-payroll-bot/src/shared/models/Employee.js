/**
 * Employee Model
 * Based on SRS Section 3.2.1 - Employee Profile
 */

const mongoose = require('mongoose');
const CryptoJS = require('crypto-js');
const config = require('../../config');

const emergencyContactSchema = new mongoose.Schema({
  name: { type: String, required: true },
  relationship: { type: String, required: true },
  phone: { type: String, required: true },
  alternatePhone: String,
}, { _id: false });

const bankDetailsSchema = new mongoose.Schema({
  accountNumber: { type: String, required: true }, // Encrypted
  ifscCode: { type: String, required: true },
  bankName: { type: String, required: true },
  branchName: String,
  accountHolderName: { type: String, required: true },
}, { _id: false });

const documentSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['resume', 'id_proof', 'address_proof', 'contract', 'offer_letter', 'education', 'other'],
    required: true,
  },
  name: { type: String, required: true },
  url: { type: String, required: true },
  uploadedAt: { type: Date, default: Date.now },
  verified: { type: Boolean, default: false },
  verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee' },
  verifiedAt: Date,
});

const salaryStructureSchema = new mongoose.Schema({
  baseSalary: { type: Number, required: true },
  hra: { type: Number, default: 0 },
  conveyance: { type: Number, default: 0 },
  medical: { type: Number, default: 0 },
  specialAllowance: { type: Number, default: 0 },
  pfDeduction: { type: Number, default: 0 },
  esiDeduction: { type: Number, default: 0 },
  professionalTax: { type: Number, default: 0 },
  otherDeductions: { type: Number, default: 0 },
  effectiveFrom: { type: Date, default: Date.now },
}, { _id: false });

const leaveBalanceSchema = new mongoose.Schema({
  leaveType: { type: String, required: true },
  totalQuota: { type: Number, required: true },
  used: { type: Number, default: 0 },
  pending: { type: Number, default: 0 }, // Pending approval
  carryForward: { type: Number, default: 0 },
  year: { type: Number, required: true },
}, { _id: false });

const employeeSchema = new mongoose.Schema({
  // Personal Information
  firstName: { type: String, required: true, trim: true },
  lastName: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, select: false }, // Hidden by default, use +password to select
  phone: { type: String, required: true },
  alternatePhone: String,
  dateOfBirth: { type: Date, required: true },
  gender: { type: String, enum: ['male', 'female', 'other'], required: true },
  address: {
    street: String,
    city: String,
    state: String,
    country: { type: String, default: 'India' },
    pincode: String,
  },
  profilePhoto: String,

  // Employment Details
  employeeId: { type: String, required: true, unique: true, uppercase: true },
  department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', required: true },
  designation: { type: mongoose.Schema.Types.ObjectId, ref: 'Designation', required: true },
  reportingManager: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee' },
  joinDate: { type: Date, required: true },
  confirmationDate: Date,
  employmentType: {
    type: String,
    enum: ['full_time', 'part_time', 'contract', 'intern', 'probation'],
    default: 'full_time',
  },
  workLocation: { type: String, default: 'Office' },

  // Discord Integration
  discordId: { type: String, unique: true, sparse: true },
  discordUsername: String,
  discordLinkedAt: Date,

  // Role & Permissions
  role: {
    type: String,
    enum: ['super_admin', 'hr_admin', 'manager', 'employee'],
    default: 'employee',
  },

  // Salary Information
  salaryStructure: salaryStructureSchema,
  salaryHistory: [salaryStructureSchema],

  // Bank Details (Encrypted)
  bankDetails: bankDetailsSchema,

  // Emergency Contacts
  emergencyContacts: [emergencyContactSchema],

  // Documents
  documents: [documentSchema],

  // Leave Balances
  leaveBalances: [leaveBalanceSchema],

  // Status
  isActive: { type: Boolean, default: true },
  deactivatedAt: Date,
  deactivatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee' },
  deactivationReason: String,

  // Timestamps handled by mongoose
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true },
});

// Indexes for better query performance
// Note: email, employeeId, discordId indexes are auto-created by unique: true
employeeSchema.index({ department: 1, isActive: 1 });
employeeSchema.index({ reportingManager: 1, isActive: 1 });
employeeSchema.index({ role: 1, isActive: 1 });
employeeSchema.index({ firstName: 'text', lastName: 'text', email: 'text', employeeId: 'text' });

// Virtual for full name
employeeSchema.virtual('fullName').get(function() {
  return `${this.firstName} ${this.lastName}`;
});

// Virtual for current year leave balance
employeeSchema.virtual('currentLeaveBalance').get(function() {
  const currentYear = new Date().getFullYear();
  return (this.leaveBalances || []).filter(lb => lb.year === currentYear);
});

// Encrypt bank account number before saving
employeeSchema.pre('save', function(next) {
  if (this.isModified('bankDetails.accountNumber') && this.bankDetails?.accountNumber) {
    const encryptionKey = config.encryption.key || 'default-key-change-in-production';
    this.bankDetails.accountNumber = CryptoJS.AES.encrypt(
      this.bankDetails.accountNumber,
      encryptionKey
    ).toString();
  }
  next();
});

// Method to decrypt bank account number
employeeSchema.methods.getDecryptedBankAccount = function() {
  if (!this.bankDetails?.accountNumber) return null;
  const encryptionKey = config.encryption.key || 'default-key-change-in-production';
  const bytes = CryptoJS.AES.decrypt(this.bankDetails.accountNumber, encryptionKey);
  return bytes.toString(CryptoJS.enc.Utf8);
};

// Method to get remaining leave balance for a type
employeeSchema.methods.getRemainingLeave = function(leaveType, year = new Date().getFullYear()) {
  const balance = this.leaveBalances.find(lb => lb.leaveType === leaveType && lb.year === year);
  if (!balance) return 0;
  return balance.totalQuota + balance.carryForward - balance.used - balance.pending;
};

// Static method to find by Discord ID
employeeSchema.statics.findByDiscordId = function(discordId) {
  return this.findOne({ discordId, isActive: true });
};

// Static method to find team members (for managers)
employeeSchema.statics.findTeamMembers = function(managerId) {
  return this.find({ reportingManager: managerId, isActive: true });
};

const Employee = mongoose.model('Employee', employeeSchema);

module.exports = Employee;
