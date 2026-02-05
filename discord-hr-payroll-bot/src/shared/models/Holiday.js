/**
 * Holiday Model
 * For managing company holidays
 */

const mongoose = require('mongoose');

const holidaySchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
  },
  date: {
    type: Date,
    required: true,
  },
  type: {
    type: String,
    enum: ['public', 'company', 'optional', 'restricted'],
    default: 'public',
  },
  description: String,
  
  // Optional - specific to departments
  departments: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Department',
  }],
  
  // If holiday is optional, track who took it
  optedBy: [{
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee' },
    optedAt: { type: Date, default: Date.now },
  }],
  
  // Recurring
  isRecurring: { type: Boolean, default: false },
  recurrenceRule: String, // e.g., "yearly"
  
  // Status
  isActive: { type: Boolean, default: true },
  
  // Created by
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee' },
  
}, { timestamps: true });

// Indexes
holidaySchema.index({ date: 1 });
holidaySchema.index({ date: 1, type: 1 });
holidaySchema.index({ departments: 1, date: 1 });

// Static method to get holidays for month
holidaySchema.statics.getForMonth = function(month, year) {
  const startDate = new Date(year, month - 1, 1);
  const endDate = new Date(year, month, 0);
  
  return this.find({
    date: { $gte: startDate, $lte: endDate },
    isActive: true,
  }).sort({ date: 1 });
};

// Static method to check if date is holiday
holidaySchema.statics.isHoliday = async function(date, departmentId = null) {
  const dateOnly = new Date(date);
  dateOnly.setHours(0, 0, 0, 0);
  
  const query = {
    date: dateOnly,
    isActive: true,
  };
  
  if (departmentId) {
    query.$or = [
      { departments: { $size: 0 } },
      { departments: departmentId },
    ];
  }
  
  const holiday = await this.findOne(query);
  return holiday;
};

const Holiday = mongoose.model('Holiday', holidaySchema);

module.exports = Holiday;
