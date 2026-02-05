/**
 * Designation Model
 * Based on SRS Section 3.2.2
 */

const mongoose = require('mongoose');

const designationSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true,
  },
  code: {
    type: String,
    required: true,
    unique: true,
    uppercase: true,
    trim: true,
  },
  description: String,
  
  // Department (optional - designation can be company-wide)
  department: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Department',
  },
  
  // Level in hierarchy (for reporting structure)
  level: {
    type: Number,
    required: true,
    min: 1,
    max: 10,
    default: 5,
  },
  
  // Salary band
  salaryBand: {
    minSalary: Number,
    maxSalary: Number,
  },
  
  // Default role for this designation
  defaultRole: {
    type: String,
    enum: ['super_admin', 'hr_admin', 'manager', 'employee'],
    default: 'employee',
  },
  
  // Status
  isActive: { type: Boolean, default: true },
  
}, { timestamps: true });

// Compound index for unique title within department
designationSchema.index({ title: 1, department: 1 }, { unique: true });
designationSchema.index({ level: 1 });
designationSchema.index({ isActive: 1 });

// Virtual for employee count
designationSchema.virtual('employeeCount', {
  ref: 'Employee',
  localField: '_id',
  foreignField: 'designation',
  count: true,
  match: { isActive: true },
});

const Designation = mongoose.model('Designation', designationSchema);

module.exports = Designation;
