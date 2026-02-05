/**
 * JWT Authentication Middleware
 * Handles token verification and user authentication
 */

const jwt = require('jsonwebtoken');
const config = require('../../config');
const { Employee } = require('../../shared/models');
const { ROLES, hasPermission } = require('../../shared/constants/roles');
const logger = require('../../shared/utils/logger');

/**
 * Generate JWT tokens
 * @param {object} payload - Token payload
 * @returns {object} - { accessToken, refreshToken }
 */
const generateTokens = (payload) => {
  const accessToken = jwt.sign(payload, config.jwt.secret, {
    expiresIn: config.jwt.expiresIn,
  });

  const refreshToken = jwt.sign(payload, config.jwt.refreshSecret, {
    expiresIn: config.jwt.refreshExpiresIn,
  });

  return { accessToken, refreshToken };
};

/**
 * Verify JWT token
 * @param {string} token 
 * @returns {object|null}
 */
const verifyToken = (token) => {
  try {
    return jwt.verify(token, config.jwt.secret);
  } catch (error) {
    return null;
  }
};

/**
 * Verify refresh token
 * @param {string} token 
 * @returns {object|null}
 */
const verifyRefreshToken = (token) => {
  try {
    return jwt.verify(token, config.jwt.refreshSecret);
  } catch (error) {
    return null;
  }
};

/**
 * Authentication middleware
 * Verifies JWT token and attaches user to request
 */
const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        error: 'Access denied. No token provided.',
      });
    }

    const token = authHeader.split(' ')[1];
    const decoded = verifyToken(token);

    if (!decoded) {
      return res.status(401).json({
        success: false,
        error: 'Invalid or expired token.',
      });
    }

    // Get fresh user data
    const employee = await Employee.findById(decoded.id)
      .select('-bankDetails.accountNumber')
      .populate('department', 'name code')
      .populate('designation', 'title level');

    if (!employee) {
      return res.status(401).json({
        success: false,
        error: 'User not found.',
      });
    }

    if (!employee.isActive) {
      return res.status(401).json({
        success: false,
        error: 'Account is deactivated.',
      });
    }

    // Attach user and permissions to request
    req.user = employee;
    req.userId = employee._id;
    req.userRole = employee.role;

    // Attach audit info
    req.auditInfo = {
      performedBy: employee._id,
      performedByName: employee.fullName,
      performedByRole: employee.role,
      source: 'api',
      ipAddress: req.ip,
      userAgent: req.get('User-Agent'),
    };

    next();
  } catch (error) {
    logger.error('Authentication error:', error);
    return res.status(500).json({
      success: false,
      error: 'Authentication failed.',
    });
  }
};

/**
 * Authorization middleware factory
 * Checks if user has required permission
 * @param {string} permission - Required permission
 * @returns {Function} Express middleware
 */
const authorize = (permission) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required.',
      });
    }

    if (!hasPermission(req.userRole, permission)) {
      return res.status(403).json({
        success: false,
        error: 'Insufficient permissions.',
      });
    }

    next();
  };
};

/**
 * Role-based authorization middleware
 * Checks if user has one of the required roles
 * @param  {...string} roles - Allowed roles
 * @returns {Function} Express middleware
 */
const requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required.',
      });
    }

    if (!roles.includes(req.userRole)) {
      return res.status(403).json({
        success: false,
        error: 'Access denied for your role.',
      });
    }

    next();
  };
};

/**
 * Self or Admin authorization
 * Allows access if user is accessing their own data or is admin
 * @param {Function} getResourceOwnerId - Function to extract owner ID from request
 * @returns {Function} Express middleware
 */
const selfOrAdmin = (getResourceOwnerId) => {
  return async (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required.',
      });
    }

    // Admins always have access
    if ([ROLES.SUPER_ADMIN, ROLES.HR_ADMIN].includes(req.userRole)) {
      return next();
    }

    // Check if accessing own resource
    const ownerId = await getResourceOwnerId(req);
    if (req.userId.toString() === ownerId?.toString()) {
      return next();
    }

    return res.status(403).json({
      success: false,
      error: 'You can only access your own data.',
    });
  };
};

/**
 * Manager or above authorization
 * Allows managers to access their team members' data
 */
const managerOrAbove = async (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required.',
    });
  }

  // Admins always have access
  if ([ROLES.SUPER_ADMIN, ROLES.HR_ADMIN, ROLES.MANAGER].includes(req.userRole)) {
    return next();
  }

  return res.status(403).json({
    success: false,
    error: 'Manager role or higher required.',
  });
};

module.exports = {
  generateTokens,
  verifyToken,
  verifyRefreshToken,
  authenticate,
  authorize,
  requireRole,
  selfOrAdmin,
  managerOrAbove,
};
