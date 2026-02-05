/**
 * API Server Setup
 * Express server for admin panel and API endpoints
 */

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const config = require('../config');
const logger = require('../shared/utils/logger');

// Import routes
const authRoutes = require('./routes/auth');
const employeeRoutes = require('./routes/employees');
const attendanceRoutes = require('./routes/attendance');
const leaveRoutes = require('./routes/leave');
const payrollRoutes = require('./routes/payroll');
const departmentRoutes = require('./routes/departments');
const holidayRoutes = require('./routes/holidays');
const settingsRoutes = require('./routes/settings');
const reportsRoutes = require('./routes/reports');
const dashboardRoutes = require('./routes/dashboard');
const discordRoutes = require('./routes/discord');

// Import middleware
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');

class APIServer {
  constructor() {
    this.app = express();
    this.server = null;
    this.setupMiddleware();
    this.setupRoutes();
    this.setupErrorHandlers();
  }

  setupMiddleware() {
    // Security headers
    this.app.use(helmet({
      contentSecurityPolicy: false, // Allow React admin panel
    }));

    // CORS configuration
    this.app.use(cors({
      origin: config.cors.origins,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    }));

    // Rate limiting - more generous for development
    const limiter = rateLimit({
      windowMs: 1 * 60 * 1000, // 1 minute window
      max: 200, // 200 requests per minute per IP (generous for dev)
      message: { error: 'Too many requests, please try again later' },
      standardHeaders: true,
      legacyHeaders: false,
      skip: (req) => {
        // Skip rate limiting in development for localhost
        if (process.env.NODE_ENV === 'development') {
          return true;
        }
        return false;
      },
    });
    this.app.use('/api/', limiter);

    // Stricter rate limit for auth endpoints
    const authLimiter = rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 10,
      message: { error: 'Too many login attempts, please try again later' },
    });
    this.app.use('/api/auth/login', authLimiter);

    // Body parsing
    this.app.use(express.json({ limit: '10mb' }));
    this.app.use(express.urlencoded({ extended: true, limit: '10mb' }));

    // Request logging
    this.app.use(morgan('combined', {
      stream: {
        write: (message) => logger.http(message.trim()),
      },
    }));

    // Trust proxy (for rate limiting behind reverse proxy)
    this.app.set('trust proxy', 1);
  }

  setupRoutes() {
    // Health check
    this.app.get('/health', (req, res) => {
      res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
      });
    });

    // API version info
    this.app.get('/api', (req, res) => {
      res.json({
        name: 'HR Payroll Bot API',
        version: '1.0.0',
        documentation: '/api/docs',
      });
    });

    // Mount routes
    this.app.use('/api/auth', authRoutes);
    this.app.use('/api/employees', employeeRoutes);
    this.app.use('/api/attendance', attendanceRoutes);
    this.app.use('/api/leave', leaveRoutes);
    this.app.use('/api/payroll', payrollRoutes);
    this.app.use('/api/departments', departmentRoutes);
    this.app.use('/api/holidays', holidayRoutes);
    this.app.use('/api/settings', settingsRoutes);
    this.app.use('/api/reports', reportsRoutes);
    this.app.use('/api/dashboard', dashboardRoutes);
    this.app.use('/api/discord', discordRoutes);
  }

  setupErrorHandlers() {
    // 404 handler
    this.app.use(notFoundHandler);

    // Global error handler
    this.app.use(errorHandler);
  }

  async start() {
    return new Promise((resolve, reject) => {
      try {
        this.server = this.app.listen(config.api.port, () => {
          logger.info(`🚀 API Server running on port ${config.api.port}`);
          resolve(this.server);
        });

        this.server.on('error', (error) => {
          if (error.code === 'EADDRINUSE') {
            logger.error(`Port ${config.api.port} is already in use`);
          }
          reject(error);
        });
      } catch (error) {
        reject(error);
      }
    });
  }

  async stop() {
    if (this.server) {
      return new Promise((resolve) => {
        this.server.close(() => {
          logger.info('API Server stopped');
          resolve();
        });
      });
    }
  }

  getApp() {
    return this.app;
  }
}

module.exports = new APIServer();
