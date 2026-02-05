/**
 * Work Update Model
 * Based on SRS Section 3.4
 */

const mongoose = require('mongoose');

const workUpdateSchema = new mongoose.Schema({
  employee: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    required: true,
  },
  
  // Date of work
  date: {
    type: Date,
    required: true,
    default: () => {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      return today;
    },
  },
  
  // Update content
  description: {
    type: String,
    required: true,
    trim: true,
    maxlength: 2000,
  },
  
  // Category/Project (optional)
  category: {
    type: String,
    trim: true,
  },
  project: {
    type: String,
    trim: true,
  },
  
  // Tasks completed
  tasks: [{
    title: { type: String, required: true },
    status: {
      type: String,
      enum: ['completed', 'in_progress', 'blocked'],
      default: 'completed',
    },
    hoursSpent: Number,
  }],
  
  // Hours worked (optional manual input)
  hoursWorked: {
    type: Number,
    min: 0,
    max: 24,
  },
  
  // Attachments
  attachments: [{
    name: String,
    url: String,
    type: String,
  }],
  
  // Discord metadata
  discordMessageId: String,
  discordChannelId: String,
  submittedVia: {
    type: String,
    enum: ['discord', 'admin_panel', 'api'],
    default: 'discord',
  },
  
  // Manager acknowledgement
  acknowledged: { type: Boolean, default: false },
  acknowledgedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee' },
  acknowledgedAt: Date,
  feedback: String,
  
}, { timestamps: true });

// Indexes
workUpdateSchema.index({ employee: 1, date: -1 });
workUpdateSchema.index({ date: 1 });
workUpdateSchema.index({ employee: 1, createdAt: -1 });
workUpdateSchema.index({ description: 'text', category: 'text', project: 'text' });

// Virtual for formatted date
workUpdateSchema.virtual('formattedDate').get(function() {
  return this.date.toLocaleDateString('en-IN', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
});

// Static method to get updates for date range
workUpdateSchema.statics.getUpdatesForRange = function(employeeId, startDate, endDate) {
  return this.find({
    employee: employeeId,
    date: { $gte: startDate, $lte: endDate },
  }).sort({ date: -1 });
};

// Static method to get team updates (for managers)
workUpdateSchema.statics.getTeamUpdates = async function(managerId, date) {
  const Employee = mongoose.model('Employee');
  const teamMembers = await Employee.find({
    reportingManager: managerId,
    isActive: true,
  }).select('_id');
  
  const teamIds = teamMembers.map(m => m._id);
  
  return this.find({
    employee: { $in: teamIds },
    date,
  }).populate('employee', 'firstName lastName employeeId');
};

const WorkUpdate = mongoose.model('WorkUpdate', workUpdateSchema);

module.exports = WorkUpdate;
