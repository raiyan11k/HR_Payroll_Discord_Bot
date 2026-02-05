/**
 * HR Payroll Discord Bot - Main Entry Point
 * ==========================================
 * 
 * This is the main entry file that initializes:
 * - MongoDB database connection
 * - Discord.js bot client
 * - Express API server
 * - Notification system (scheduled jobs)
 */

require('dotenv').config();
const mongoose = require('mongoose');
const bot = require('./src/discord-bot/index.js');
const apiServer = require('./src/api/index.js');
const { NotificationManager } = require('./src/notifications/index.js');
const logger = require('./src/shared/utils/logger.js');

// Environment variables
const {
  MONGODB_URI = 'mongodb://localhost:27017/hr-payroll-bot',
  PORT = 3001,
  NODE_ENV = 'development',
} = process.env;

// Global error handlers
process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception:', error);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

/**
 * Connect to MongoDB database
 */
async function connectDatabase() {
  try {
    await mongoose.connect(MONGODB_URI, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    });
    logger.info('✅ Connected to MongoDB');
    
    // Handle connection events
    mongoose.connection.on('error', (err) => {
      logger.error('MongoDB connection error:', err);
    });

    mongoose.connection.on('disconnected', () => {
      logger.warn('MongoDB disconnected');
    });

    mongoose.connection.on('reconnected', () => {
      logger.info('MongoDB reconnected');
    });
  } catch (error) {
    logger.error('❌ Failed to connect to MongoDB:', error);
    throw error;
  }
}

/**
 * Initialize the Discord bot
 */
async function startDiscordBot() {
  try {
    await bot.start();
    logger.info('✅ Discord bot initialized');
  } catch (error) {
    logger.error('❌ Failed to initialize Discord bot:', error);
    throw error;
  }
}

/**
 * Start the Express API server
 */
async function startApiServer() {
  try {
    await apiServer.start();
    logger.info(`✅ API server running on port ${PORT}`);
    return apiServer;
  } catch (error) {
    logger.error('❌ Failed to start API server:', error);
    throw error;
  }
}

/**
 * Initialize the notification system
 */
async function startNotificationSystem() {
  try {
    const notificationManager = new NotificationManager(bot.client);
    await notificationManager.initialize();
    logger.info('✅ Notification system initialized');
    return notificationManager;
  } catch (error) {
    logger.error('❌ Failed to initialize notification system:', error);
    throw error;
  }
}

/**
 * Main application startup
 */
async function main() {
  logger.info('='.repeat(50));
  logger.info('🚀 Starting HR Payroll Discord Bot');
  logger.info(`Environment: ${NODE_ENV}`);
  logger.info('='.repeat(50));

  try {
    // Step 1: Connect to database
    await connectDatabase();

    // Step 2: Start Discord bot
    await startDiscordBot();

    // Step 3: Start API server
    await startApiServer();

    // Step 4: Start notification system
    await startNotificationSystem();

    logger.info('='.repeat(50));
    logger.info('🎉 All systems operational!');
    logger.info('='.repeat(50));

  } catch (error) {
    logger.error('💥 Failed to start application:', error);
    process.exit(1);
  }
}

// Graceful shutdown
async function shutdown(signal) {
  logger.info(`\n${signal} received. Starting graceful shutdown...`);

  try {
    // Close Discord client
    if (bot.client) {
      bot.client.destroy();
      logger.info('Discord client disconnected');
    }

    // Close MongoDB connection
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.close();
      logger.info('MongoDB connection closed');
    }

    logger.info('Graceful shutdown completed');
    process.exit(0);
  } catch (error) {
    logger.error('Error during shutdown:', error);
    process.exit(1);
  }
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// Start the application
main();
