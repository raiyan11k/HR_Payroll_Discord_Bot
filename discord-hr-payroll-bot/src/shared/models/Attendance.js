/**
 * Attendance Model
 * Based on SRS Section 3.3
 */

const mongoose = require('mongoose');
const { ATTENDANCE_STATUS, SIGN_TYPE } = require('../constants/attendance');

const signLogSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: Object.values(SIGN_TYPE),
    required: true,
  },
  timestamp: {
    type: Date,
    required: true,
    default: Date.now,
  },
  location: {
    type: { type: String, enum: ['Point'] },
    coordinates: [Number], // [longitude, latitude]
  },
  ipAddress: String,
  deviceInfo: String,
  note: String,
}, { _id: false });

const attendanceSchema = new mongoose.Schema({
  employee: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    required: true,
  },
  date: {
    type: Date,
    required: true,
  },
  
  // Sign in/out records
  signLogs: [signLogSchema],
  
  // Calculated fields
  firstSignIn: Date,
  lastSignOut: Date,
  
  // Work hours
  totalWorkMinutes: { type: Number, default: 0 },
  totalBreakMinutes: { type: Number, default: 0 },
  effectiveWorkMinutes: { type: Number, default: 0 },
  overtimeMinutes: { type: Number, default: 0 },
  
  // Status
  status: {
    type: String,
    enum: Object.values(ATTENDANCE_STATUS),
    default: ATTENDANCE_STATUS.ABSENT,
  },
  
  // Flags
  isLateArrival: { type: Boolean, default: false },
  lateArrivalMinutes: { type: Number, default: 0 },
  isEarlyDeparture: { type: Boolean, default: false },
  earlyDepartureMinutes: { type: Number, default: 0 },
  
  // Leave reference (if on leave)
  leaveRequest: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'LeaveRequest',
  },
  
  // Holiday reference (if holiday)
  holiday: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Holiday',
  },
  
  // Manual adjustments
  manualAdjustment: {
    adjusted: { type: Boolean, default: false },
    adjustedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee' },
    adjustedAt: Date,
    reason: String,
    originalStatus: String,
  },
  
  // Remarks
  remarks: String,
  
}, { timestamps: true });

// Compound index for unique employee attendance per day
attendanceSchema.index({ employee: 1, date: 1 }, { unique: true });
attendanceSchema.index({ date: 1, status: 1 });
attendanceSchema.index({ employee: 1, date: -1 });

// Pre-save middleware to calculate work hours
attendanceSchema.pre('save', function(next) {
  if (this.signLogs && this.signLogs.length > 0) {
    const signIns = this.signLogs.filter(log => log.type === SIGN_TYPE.SIGN_IN);
    const signOuts = this.signLogs.filter(log => log.type === SIGN_TYPE.SIGN_OUT);
    const breakStarts = this.signLogs.filter(log => log.type === SIGN_TYPE.BREAK_START);
    const breakEnds = this.signLogs.filter(log => log.type === SIGN_TYPE.BREAK_END);
    
    // Set first sign in and last sign out
    if (signIns.length > 0) {
      this.firstSignIn = signIns[0].timestamp;
    }
    if (signOuts.length > 0) {
      this.lastSignOut = signOuts[signOuts.length - 1].timestamp;
    }
    
    // Calculate total work minutes
    if (this.firstSignIn && this.lastSignOut) {
      this.totalWorkMinutes = Math.floor(
        (this.lastSignOut - this.firstSignIn) / (1000 * 60)
      );
    }
    
    // Calculate break minutes
    let breakMinutes = 0;
    for (let i = 0; i < Math.min(breakStarts.length, breakEnds.length); i++) {
      breakMinutes += Math.floor(
        (breakEnds[i].timestamp - breakStarts[i].timestamp) / (1000 * 60)
      );
    }
    this.totalBreakMinutes = breakMinutes;
    
    // Calculate effective work minutes
    this.effectiveWorkMinutes = this.totalWorkMinutes - this.totalBreakMinutes;
  }
  
  next();
});

// Method to add sign log
attendanceSchema.methods.addSignLog = function(type, options = {}) {
  this.signLogs.push({
    type,
    timestamp: options.timestamp || new Date(),
    location: options.location,
    ipAddress: options.ipAddress,
    deviceInfo: options.deviceInfo,
    note: options.note,
  });
  
  // Update status based on sign type
  if (type === SIGN_TYPE.SIGN_IN && this.status === ATTENDANCE_STATUS.ABSENT) {
    this.status = ATTENDANCE_STATUS.PRESENT;
  }
  
  return this;
};

// Static method to get today's attendance for employee
attendanceSchema.statics.getTodayAttendance = async function(employeeId) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  return this.findOne({
    employee: employeeId,
    date: today,
  });
};

// Static method to get attendance for date range
attendanceSchema.statics.getAttendanceRange = async function(employeeId, startDate, endDate) {
  return this.find({
    employee: employeeId,
    date: { $gte: startDate, $lte: endDate },
  }).sort({ date: 1 });
};

const Attendance = mongoose.model('Attendance', attendanceSchema);

module.exports = Attendance;
