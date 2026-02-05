/**
 * Authentication Routes
 * Login, logout, password management
 */

const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { Employee } = require('../../shared/models');
const { generateTokens, authenticate, verifyRefreshToken } = require('../middleware/auth');
const { validate, schemas } = require('../middleware/validate');
const { asyncHandler, errors } = require('../middleware/errorHandler');
const logger = require('../../shared/utils/logger');

/**
 * @route POST /api/auth/login
 * @desc Login with email and password
 * @access Public
 */
router.post('/login', validate(schemas.login), asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  // Find employee by email
  const employee = await Employee.findOne({ email: email.toLowerCase() })
    .select('+password')
    .populate('department', 'name')
    .populate('designation', 'title');

  if (!employee) {
    throw errors.Unauthorized('Invalid email or password');
  }

  if (!employee.isActive) {
    throw errors.Unauthorized('Your account is deactivated. Please contact HR.');
  }

  // Verify password
  const isValidPassword = await bcrypt.compare(password, employee.password);
  if (!isValidPassword) {
    throw errors.Unauthorized('Invalid email or password');
  }

  // Generate tokens
  const tokens = generateTokens({
    id: employee._id,
    email: employee.email,
    role: employee.role,
  });

  // Update last login
  employee.lastLoginAt = new Date();
  await employee.save();

  logger.info(`User logged in: ${employee.email}`);

  res.json({
    success: true,
    data: {
      user: {
        id: employee._id,
        employeeId: employee.employeeId,
        email: employee.email,
        firstName: employee.firstName,
        lastName: employee.lastName,
        fullName: employee.fullName,
        role: employee.role,
        department: employee.department,
        designation: employee.designation,
        avatar: employee.avatar,
      },
      tokens,
    },
  });
}));

/**
 * @route POST /api/auth/refresh
 * @desc Refresh access token
 * @access Public
 */
router.post('/refresh', asyncHandler(async (req, res) => {
  const { refreshToken } = req.body;

  if (!refreshToken) {
    throw errors.BadRequest('Refresh token is required');
  }

  const decoded = verifyRefreshToken(refreshToken);
  if (!decoded) {
    throw errors.Unauthorized('Invalid or expired refresh token');
  }

  // Get fresh user data
  const employee = await Employee.findById(decoded.id);
  if (!employee || !employee.isActive) {
    throw errors.Unauthorized('User not found or inactive');
  }

  // Generate new tokens
  const tokens = generateTokens({
    id: employee._id,
    email: employee.email,
    role: employee.role,
  });

  res.json({
    success: true,
    data: { tokens },
  });
}));

/**
 * @route POST /api/auth/logout
 * @desc Logout user
 * @access Private
 */
router.post('/logout', authenticate, asyncHandler(async (req, res) => {
  // In a production app, you might want to:
  // 1. Add token to blacklist
  // 2. Remove from session store
  // For now, client should just discard tokens

  logger.info(`User logged out: ${req.user.email}`);

  res.json({
    success: true,
    message: 'Logged out successfully',
  });
}));

/**
 * @route GET /api/auth/me
 * @desc Get current user profile
 * @access Private
 */
router.get('/me', authenticate, asyncHandler(async (req, res) => {
  const employee = await Employee.findById(req.userId)
    .select('-password -bankDetails.accountNumber')
    .populate('department', 'name code')
    .populate('designation', 'title level')
    .populate('reportingManager', 'firstName lastName employeeId email');

  res.json({
    success: true,
    data: { user: employee },
  });
}));

/**
 * @route PUT /api/auth/password
 * @desc Change password
 * @access Private
 */
router.put('/password', authenticate, validate(schemas.changePassword), asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  // Get user with password
  const employee = await Employee.findById(req.userId).select('+password');

  // Verify current password
  const isValidPassword = await bcrypt.compare(currentPassword, employee.password);
  if (!isValidPassword) {
    throw errors.BadRequest('Current password is incorrect');
  }

  // Hash new password
  const salt = await bcrypt.genSalt(10);
  employee.password = await bcrypt.hash(newPassword, salt);
  employee.passwordChangedAt = new Date();
  await employee.save();

  logger.info(`Password changed for user: ${employee.email}`);

  res.json({
    success: true,
    message: 'Password changed successfully',
  });
}));

/**
 * @route POST /api/auth/forgot-password
 * @desc Request password reset
 * @access Public
 */
router.post('/forgot-password', asyncHandler(async (req, res) => {
  const { email } = req.body;

  const employee = await Employee.findOne({ email: email.toLowerCase() });
  if (!employee) {
    // Don't reveal if email exists
    return res.json({
      success: true,
      message: 'If the email exists, a password reset link will be sent.',
    });
  }

  // In production:
  // 1. Generate reset token
  // 2. Save token to database with expiry
  // 3. Send email with reset link

  logger.info(`Password reset requested for: ${email}`);

  res.json({
    success: true,
    message: 'If the email exists, a password reset link will be sent.',
  });
}));

/**
 * @route POST /api/auth/setup-password
 * @desc First-time password setup (for new employees)
 * @access Public (with token)
 */
router.post('/setup-password', asyncHandler(async (req, res) => {
  const { token, password } = req.body;

  // Validate setup token (would be sent via email to new employee)
  // For now, this is a placeholder

  throw errors.NotFound('Password setup requires a valid setup link');
}));

module.exports = router;
