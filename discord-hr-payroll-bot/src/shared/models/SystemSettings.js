/**
 * System Settings Model
 * For company-wide configuration
 */

const mongoose = require('mongoose');

const systemSettingsSchema = new mongoose.Schema({
  key: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  value: {
    type: mongoose.Schema.Types.Mixed,
    required: true,
  },
  category: {
    type: String,
    enum: ['company', 'attendance', 'leave', 'payroll', 'notifications', 'discord', 'security'],
    required: true,
  },
  description: String,
  dataType: {
    type: String,
    enum: ['string', 'number', 'boolean', 'object', 'array'],
    required: true,
  },
  isEditable: { type: Boolean, default: true },
  lastModifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee' },
}, { timestamps: true });

// Indexes
// Note: key index is auto-created by unique: true
systemSettingsSchema.index({ category: 1 });

// Static method to get setting value
systemSettingsSchema.statics.getValue = async function(key, defaultValue = null) {
  const setting = await this.findOne({ key: key.toLowerCase() });
  return setting ? setting.value : defaultValue;
};

// Static method to set setting value
systemSettingsSchema.statics.setValue = async function(key, value, userId = null) {
  return this.findOneAndUpdate(
    { key: key.toLowerCase() },
    { 
      value,
      lastModifiedBy: userId,
    },
    { new: true, upsert: false }
  );
};

// Static method to get all settings by category
systemSettingsSchema.statics.getByCategory = function(category) {
  return this.find({ category }).sort({ key: 1 });
};

const SystemSettings = mongoose.model('SystemSettings', systemSettingsSchema);

module.exports = SystemSettings;
