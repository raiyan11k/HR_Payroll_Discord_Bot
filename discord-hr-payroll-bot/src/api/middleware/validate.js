/**
 * Request Validation Middleware
 * Uses Joi for request validation
 */

const Joi = require('joi');
const { Types } = require('mongoose');

/**
 * Validate request middleware factory
 * @param {Joi.Schema} schema - Joi validation schema
 * @param {string} property - Request property to validate ('body', 'query', 'params')
 * @returns {Function} Express middleware
 */
const validate = (schema, property = 'body') => {
  return (req, res, next) => {
    const { error, value } = schema.validate(req[property], {
      abortEarly: false,
      stripUnknown: true,
    });

    if (error) {
      const errors = error.details.map((detail) => ({
        field: detail.path.join('.'),
        message: detail.message,
      }));

      return res.status(400).json({
        success: false,
        error: 'Validation failed',
        details: errors,
      });
    }

    // Replace with validated and sanitized values
    req[property] = value;
    next();
  };
};

// Custom Joi validators
const customJoi = Joi.extend((joi) => ({
  type: 'objectId',
  base: joi.string(),
  messages: {
    'objectId.invalid': '{{#label}} must be a valid MongoDB ObjectId',
  },
  validate(value, helpers) {
    if (!Types.ObjectId.isValid(value)) {
      return { value, errors: helpers.error('objectId.invalid') };
    }
    return { value };
  },
}));

// Common validation schemas
const schemas = {
  // Pagination query
  pagination: Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(20),
    sort: Joi.string().optional(),
    order: Joi.string().valid('asc', 'desc').default('asc'),
  }),

  // Date range query
  dateRange: Joi.object({
    startDate: Joi.date().iso().required(),
    endDate: Joi.date().iso().min(Joi.ref('startDate')).required(),
  }),

  // Month/Year query
  monthYear: Joi.object({
    month: Joi.number().integer().min(1).max(12).required(),
    year: Joi.number().integer().min(2020).max(2100).required(),
  }),

  // ObjectId param
  objectIdParam: Joi.object({
    id: customJoi.objectId().required(),
  }),

  // Employee creation
  createEmployee: Joi.object({
    firstName: Joi.string().trim().min(2).max(50).required(),
    lastName: Joi.string().trim().min(2).max(50).required(),
    email: Joi.string().email().required(),
    phone: Joi.string().pattern(/^\+?[\d\s-]{10,15}$/).required(),
    department: customJoi.objectId().required(),
    designation: customJoi.objectId().required(),
    joinDate: Joi.date().iso().required(),
    role: Joi.string().valid('super_admin', 'hr_admin', 'manager', 'employee').default('employee'),
    reportingManager: customJoi.objectId().optional(),
    gender: Joi.string().valid('male', 'female', 'other').optional(),
    dateOfBirth: Joi.date().iso().optional(),
    address: Joi.object({
      street: Joi.string().max(200).optional(),
      city: Joi.string().max(100).optional(),
      state: Joi.string().max(100).optional(),
      pincode: Joi.string().max(10).optional(),
      country: Joi.string().max(100).default('India'),
    }).optional(),
    emergencyContact: Joi.object({
      name: Joi.string().max(100).optional(),
      relationship: Joi.string().max(50).optional(),
      phone: Joi.string().pattern(/^\+?[\d\s-]{10,15}$/).optional(),
    }).optional(),
  }),

  // Update employee
  updateEmployee: Joi.object({
    firstName: Joi.string().trim().min(2).max(50).optional(),
    lastName: Joi.string().trim().min(2).max(50).optional(),
    phone: Joi.string().pattern(/^\+?[\d\s-]{10,15}$/).optional(),
    department: customJoi.objectId().optional(),
    designation: customJoi.objectId().optional(),
    role: Joi.string().valid('super_admin', 'hr_admin', 'manager', 'employee').optional(),
    reportingManager: customJoi.objectId().allow(null).optional(),
    gender: Joi.string().valid('male', 'female', 'other').optional(),
    dateOfBirth: Joi.date().iso().optional(),
    address: Joi.object({
      street: Joi.string().max(200).optional(),
      city: Joi.string().max(100).optional(),
      state: Joi.string().max(100).optional(),
      pincode: Joi.string().max(10).optional(),
      country: Joi.string().max(100).optional(),
    }).optional(),
    emergencyContact: Joi.object({
      name: Joi.string().max(100).optional(),
      relationship: Joi.string().max(50).optional(),
      phone: Joi.string().pattern(/^\+?[\d\s-]{10,15}$/).optional(),
    }).optional(),
  }),

  // Bank details
  bankDetails: Joi.object({
    bankName: Joi.string().max(100).required(),
    accountNumber: Joi.string().pattern(/^\d{9,18}$/).required(),
    ifscCode: Joi.string().pattern(/^[A-Z]{4}0[A-Z0-9]{6}$/).required(),
    accountHolderName: Joi.string().max(100).required(),
    accountType: Joi.string().valid('savings', 'current').default('savings'),
    branchName: Joi.string().max(100).optional(),
  }),

  // Salary structure
  salaryStructure: Joi.object({
    baseSalary: Joi.number().positive().required(),
    hra: Joi.number().min(0).default(0),
    conveyance: Joi.number().min(0).default(0),
    medical: Joi.number().min(0).default(0),
    specialAllowance: Joi.number().min(0).default(0),
    bonus: Joi.number().min(0).default(0),
    pfDeduction: Joi.number().min(0).default(0),
    taxDeduction: Joi.number().min(0).default(0),
    otherDeductions: Joi.number().min(0).default(0),
    effectiveFrom: Joi.date().iso().default(new Date()),
  }),

  // Leave application
  applyLeave: Joi.object({
    leaveType: Joi.string().valid('casual_leave', 'sick_leave', 'earned_leave', 'maternity_leave', 'paternity_leave', 'bereavement_leave', 'unpaid_leave').required(),
    fromDate: Joi.date().iso().min('now').required(),
    toDate: Joi.date().iso().min(Joi.ref('fromDate')).required(),
    reason: Joi.string().min(10).max(500).required(),
    isHalfDay: Joi.boolean().default(false),
    halfDayType: Joi.string().valid('first_half', 'second_half').when('isHalfDay', {
      is: true,
      then: Joi.required(),
    }),
  }),

  // Leave approval/rejection
  leaveAction: Joi.object({
    comments: Joi.string().max(500).optional(),
    reason: Joi.string().max(500).when('action', {
      is: 'reject',
      then: Joi.required(),
    }),
  }),

  // Attendance mark
  markAttendance: Joi.object({
    employeeId: customJoi.objectId().required(),
    date: Joi.date().iso().required(),
    status: Joi.string().valid('present', 'absent', 'half_day', 'on_leave', 'work_from_home', 'holiday', 'weekend').required(),
    reason: Joi.string().max(200).optional(),
  }),

  // Work update
  createWorkUpdate: Joi.object({
    description: Joi.string().min(20).max(2000).required(),
    project: Joi.string().max(100).optional(),
    category: Joi.string().max(50).optional(),
    tasks: Joi.array().items(
      Joi.object({
        description: Joi.string().max(200).required(),
        hoursSpent: Joi.number().min(0).max(24).optional(),
        status: Joi.string().valid('completed', 'in_progress', 'blocked').default('completed'),
      })
    ).optional(),
    hoursWorked: Joi.number().min(0).max(24).optional(),
  }),

  // Department
  department: Joi.object({
    name: Joi.string().trim().min(2).max(100).required(),
    code: Joi.string().uppercase().alphanum().min(2).max(10).required(),
    description: Joi.string().max(500).optional(),
    parentDepartment: customJoi.objectId().allow(null).optional(),
    head: customJoi.objectId().allow(null).optional(),
    policies: Joi.object({
      workFromHomeAllowed: Joi.boolean().default(true),
      flexibleTimings: Joi.boolean().default(false),
      maxWfhPerMonth: Joi.number().min(0).default(8),
      autoApproveLeave: Joi.boolean().default(false),
    }).optional(),
  }),

  // Holiday
  holiday: Joi.object({
    date: Joi.date().iso().required(),
    name: Joi.string().trim().min(2).max(100).required(),
    type: Joi.string().valid('public', 'company', 'optional', 'restricted').default('public'),
    description: Joi.string().max(500).optional(),
    applicableDepartments: Joi.array().items(customJoi.objectId()).optional(),
    isCompanyWide: Joi.boolean().default(true),
  }),

  // Login
  login: Joi.object({
    email: Joi.string().email().required(),
    password: Joi.string().min(6).required(),
  }),

  // Change password
  changePassword: Joi.object({
    currentPassword: Joi.string().required(),
    newPassword: Joi.string().min(8)
      .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/)
      .required()
      .messages({
        'string.pattern.base': 'Password must contain at least one uppercase, lowercase, number and special character',
      }),
  }),
};

module.exports = {
  validate,
  schemas,
  customJoi,
};
