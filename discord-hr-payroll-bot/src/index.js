/**
 * Main Application Entry Point
 * Initializes both Discord Bot and API server
 */

const config = require('./config');
const logger = require('./shared/utils/logger');
const database = require('./shared/database/connection');
const discordBot = require('./discord-bot');
const apiServer = require('./api');

async function startApplication() {
  try {
    logger.info('========================================');
    logger.info('   HR Payroll Discord Bot Starting...   ');
    logger.info('========================================');
    logger.info(`Environment: ${config.env}`);

    // Start API Server
    await apiServer.start();

    // Start Discord Bot
    await discordBot.start();

    logger.info('========================================');
    logger.info('   Application Started Successfully!   ');
    logger.info('========================================');

  } catch (error) {
    logger.error('Failed to start application:', error);
    process.exit(1);
  }
}

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception:', error);
  process.exit(1);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

// Start the application
startApplication();
