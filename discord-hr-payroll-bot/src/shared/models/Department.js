/**
 * Department Model
 * Based on SRS Section 3.2.2
 */

const mongoose = require('mongoose');

const departmentSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    unique: true,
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
  
  // Department Head
  head: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
  },
  
  // Parent Department (for hierarchy)
  parentDepartment: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Department',
  },
  
  // Department-specific policies
  policies: {
    workStartTime: { type: String, default: '09:00' },
    workEndTime: { type: String, default: '18:00' },
    workingDays: { type: [Number], default: [1, 2, 3, 4, 5] }, // Mon-Fri
    allowRemoteWork: { type: Boolean, default: false },
    customLeaveQuota: { type: Map, of: Number }, // e.g., { casual: 15, sick: 10 }
  },
  
  // Status
  isActive: { type: Boolean, default: true },
  
}, { timestamps: true });

// Indexes
// Note: code index is auto-created by unique: true
departmentSchema.index({ name: 'text' });
departmentSchema.index({ isActive: 1 });

// Virtual for employee count
departmentSchema.virtual('employeeCount', {
  ref: 'Employee',
  localField: '_id',
  foreignField: 'department',
  count: true,
  match: { isActive: true },
});

// Pre-remove middleware to prevent deletion if employees exist
departmentSchema.pre('deleteOne', { document: true }, async function(next) {
  const Employee = mongoose.model('Employee');
  const count = await Employee.countDocuments({ department: this._id, isActive: true });
  if (count > 0) {
    throw new Error('Cannot delete department with active employees');
  }
  next();
});

const Department = mongoose.model('Department', departmentSchema);

module.exports = Department;
