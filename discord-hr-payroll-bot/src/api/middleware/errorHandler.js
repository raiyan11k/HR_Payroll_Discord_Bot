/**
 * Error Handler Middleware
 * Global error handling for API
 */

const logger = require('../../shared/utils/logger');

/**
 * Custom API Error class
 */
class APIError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true;

    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Common error types
 */
const errors = {
  BadRequest: (message = 'Bad request') => new APIError(message, 400, 'BAD_REQUEST'),
  Unauthorized: (message = 'Unauthorized') => new APIError(message, 401, 'UNAUTHORIZED'),
  Forbidden: (message = 'Access forbidden') => new APIError(message, 403, 'FORBIDDEN'),
  NotFound: (message = 'Resource not found') => new APIError(message, 404, 'NOT_FOUND'),
  Conflict: (message = 'Resource conflict') => new APIError(message, 409, 'CONFLICT'),
  ValidationError: (message = 'Validation failed') => new APIError(message, 422, 'VALIDATION_ERROR'),
  TooManyRequests: (message = 'Too many requests') => new APIError(message, 429, 'TOO_MANY_REQUESTS'),
  InternalError: (message = 'Internal server error') => new APIError(message, 500, 'INTERNAL_ERROR'),
};

/**
 * 404 Not Found Handler
 */
const notFoundHandler = (req, res, next) => {
  const error = errors.NotFound(`Cannot ${req.method} ${req.originalUrl}`);
  next(error);
};

/**
 * Global Error Handler
 */
const errorHandler = (err, req, res, next) => {
  // Default error values
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error';
  let code = err.code || 'INTERNAL_ERROR';

  // Handle specific error types
  if (err.name === 'ValidationError') {
    // Mongoose validation error
    statusCode = 400;
    code = 'VALIDATION_ERROR';
    message = Object.values(err.errors)
      .map((e) => e.message)
      .join(', ');
  } else if (err.name === 'CastError') {
    // Mongoose cast error (invalid ObjectId)
    statusCode = 400;
    code = 'INVALID_ID';
    message = 'Invalid ID format';
  } else if (err.code === 11000) {
    // MongoDB duplicate key error
    statusCode = 409;
    code = 'DUPLICATE_ENTRY';
    const field = Object.keys(err.keyPattern)[0];
    message = `${field} already exists`;
  } else if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    code = 'INVALID_TOKEN';
    message = 'Invalid token';
  } else if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    code = 'TOKEN_EXPIRED';
    message = 'Token has expired';
  }

  // Log error
  if (statusCode >= 500) {
    logger.error('Server error:', {
      message: err.message,
      stack: err.stack,
      url: req.originalUrl,
      method: req.method,
      body: req.body,
      user: req.user?._id,
    });
  } else {
    logger.warn('Client error:', {
      message: err.message,
      url: req.originalUrl,
      method: req.method,
      statusCode,
    });
  }

  // Send error response
  res.status(statusCode).json({
    success: false,
    error: message,
    code,
    ...(process.env.NODE_ENV === 'development' && {
      stack: err.stack,
    }),
  });
};

/**
 * Async handler wrapper to catch errors
 * @param {Function} fn - Async route handler
 * @returns {Function} Express middleware
 */
const asyncHandler = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

module.exports = {
  APIError,
  errors,
  notFoundHandler,
  errorHandler,
  asyncHandler,
};
