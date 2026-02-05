/**
 * Leave Request Model
 * Based on SRS Section 3.5
 */

const mongoose = require('mongoose');
const { LEAVE_TYPES, LEAVE_STATUS } = require('../constants/leave');

const approvalHistorySchema = new mongoose.Schema({
  action: {
    type: String,
    enum: ['submitted', 'approved', 'rejected', 'cancelled', 'withdrawn', 'modified'],
    required: true,
  },
  actionBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    required: true,
  },
  actionAt: {
    type: Date,
    default: Date.now,
  },
  comments: String,
  previousStatus: String,
  newStatus: String,
}, { _id: false });

const leaveRequestSchema = new mongoose.Schema({
  // Request ID (human readable) - generated automatically in pre-save hook
  requestId: {
    type: String,
    unique: true,
    sparse: true, // Allow null during creation, will be set by pre-save hook
  },
  
  // Employee
  employee: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    required: true,
  },
  
  // Leave Type
  leaveType: {
    type: String,
    enum: Object.values(LEAVE_TYPES),
    required: true,
  },
  
  // Date Range
  fromDate: {
    type: Date,
    required: true,
  },
  toDate: {
    type: Date,
    required: true,
  },
  
  // Half day options
  isHalfDay: { type: Boolean, default: false },
  halfDayType: {
    type: String,
    enum: ['first_half', 'second_half'],
  },
  
  // Number of days
  numberOfDays: {
    type: Number,
    required: true,
    min: 0.5,
  },
  
  // Reason
  reason: {
    type: String,
    required: true,
    trim: true,
    maxlength: 1000,
  },
  
  // Supporting documents
  documents: [{
    name: String,
    url: String,
    uploadedAt: { type: Date, default: Date.now },
  }],
  
  // Status
  status: {
    type: String,
    enum: Object.values(LEAVE_STATUS),
    default: LEAVE_STATUS.PENDING,
  },
  
  // Approval chain
  approver: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
  },
  approvalHistory: [approvalHistorySchema],
  
  // Rejection reason
  rejectionReason: String,
  
  // Cancellation
  cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee' },
  cancelledAt: Date,
  cancellationReason: String,
  
  // Discord message reference (for notifications)
  discordMessageId: String,
  discordChannelId: String,
  
  // Metadata
  appliedVia: {
    type: String,
    enum: ['discord', 'admin_panel', 'api'],
    default: 'discord',
  },
  
}, { timestamps: true });

// Indexes
// Note: requestId index is auto-created by unique: true
leaveRequestSchema.index({ employee: 1, status: 1 });
leaveRequestSchema.index({ employee: 1, fromDate: 1, toDate: 1 });
leaveRequestSchema.index({ approver: 1, status: 1 });
leaveRequestSchema.index({ status: 1, createdAt: -1 });
leaveRequestSchema.index({ fromDate: 1, toDate: 1 });

// Generate request ID before saving
leaveRequestSchema.pre('save', async function(next) {
  if (!this.requestId) {
    const count = await mongoose.model('LeaveRequest').countDocuments();
    const date = new Date();
    const year = date.getFullYear().toString().slice(-2);
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    this.requestId = `LR${year}${month}${(count + 1).toString().padStart(5, '0')}`;
  }
  next();
});

// Method to approve leave
leaveRequestSchema.methods.approve = function(approverId, comments) {
  this.status = LEAVE_STATUS.APPROVED;
  this.approver = approverId;
  this.approvalHistory.push({
    action: 'approved',
    actionBy: approverId,
    comments,
    previousStatus: LEAVE_STATUS.PENDING,
    newStatus: LEAVE_STATUS.APPROVED,
  });
  return this;
};

// Method to reject leave
leaveRequestSchema.methods.reject = function(approverId, reason) {
  this.status = LEAVE_STATUS.REJECTED;
  this.approver = approverId;
  this.rejectionReason = reason;
  this.approvalHistory.push({
    action: 'rejected',
    actionBy: approverId,
    comments: reason,
    previousStatus: LEAVE_STATUS.PENDING,
    newStatus: LEAVE_STATUS.REJECTED,
  });
  return this;
};

// Method to cancel leave
leaveRequestSchema.methods.cancel = function(userId, reason) {
  const previousStatus = this.status;
  this.status = LEAVE_STATUS.CANCELLED;
  this.cancelledBy = userId;
  this.cancelledAt = new Date();
  this.cancellationReason = reason;
  this.approvalHistory.push({
    action: 'cancelled',
    actionBy: userId,
    comments: reason,
    previousStatus,
    newStatus: LEAVE_STATUS.CANCELLED,
  });
  return this;
};

// Static method to get pending requests for approver
leaveRequestSchema.statics.getPendingForApprover = function(approverId) {
  return this.find({ approver: approverId, status: LEAVE_STATUS.PENDING })
    .populate('employee', 'firstName lastName employeeId department')
    .sort({ createdAt: 1 });
};

// Static method to check for overlapping leaves
leaveRequestSchema.statics.hasOverlap = async function(employeeId, fromDate, toDate, excludeId = null) {
  const query = {
    employee: employeeId,
    status: { $in: [LEAVE_STATUS.PENDING, LEAVE_STATUS.APPROVED] },
    $or: [
      { fromDate: { $lte: toDate }, toDate: { $gte: fromDate } },
    ],
  };
  
  if (excludeId) {
    query._id = { $ne: excludeId };
  }
  
  const count = await this.countDocuments(query);
  return count > 0;
};

const LeaveRequest = mongoose.model('LeaveRequest', leaveRequestSchema);

module.exports = LeaveRequest;
