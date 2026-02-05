/**
 * MongoDB Database Connection
 * Handles connection with proper error handling and retry logic
 */

const mongoose = require('mongoose');
const config = require('../../config');
const logger = require('../utils/logger');

class Database {
  constructor() {
    this.isConnected = false;
    this.retryCount = 0;
    this.maxRetries = 5;
    this.retryDelay = 5000; // 5 seconds
  }

  async connect() {
    if (this.isConnected) {
      logger.info('Database already connected');
      return;
    }

    try {
      mongoose.set('strictQuery', false);

      // Connection event handlers
      mongoose.connection.on('connected', () => {
        this.isConnected = true;
        this.retryCount = 0;
        logger.info('MongoDB connected successfully');
      });

      mongoose.connection.on('error', (err) => {
        logger.error('MongoDB connection error:', err);
        this.isConnected = false;
      });

      mongoose.connection.on('disconnected', () => {
        logger.warn('MongoDB disconnected');
        this.isConnected = false;
        this.handleDisconnect();
      });

      // Handle process termination
      process.on('SIGINT', async () => {
        await this.disconnect();
        process.exit(0);
      });

      // Connect to MongoDB
      await mongoose.connect(config.mongodb.uri, config.mongodb.options);
      
    } catch (error) {
      logger.error('Failed to connect to MongoDB:', error.message);
      await this.handleConnectionError();
    }
  }

  async handleConnectionError() {
    if (this.retryCount < this.maxRetries) {
      this.retryCount++;
      logger.info(`Retrying connection (${this.retryCount}/${this.maxRetries}) in ${this.retryDelay / 1000}s...`);
      
      await new Promise(resolve => setTimeout(resolve, this.retryDelay));
      await this.connect();
    } else {
      logger.error('Max connection retries reached. Exiting...');
      process.exit(1);
    }
  }

  handleDisconnect() {
    if (!config.isProd) return;
    
    logger.info('Attempting to reconnect to MongoDB...');
    setTimeout(() => this.connect(), this.retryDelay);
  }

  async disconnect() {
    if (!this.isConnected) return;
    
    try {
      await mongoose.connection.close();
      this.isConnected = false;
      logger.info('MongoDB connection closed');
    } catch (error) {
      logger.error('Error closing MongoDB connection:', error);
    }
  }

  getConnectionStatus() {
    return {
      isConnected: this.isConnected,
      readyState: mongoose.connection.readyState,
      host: mongoose.connection.host,
      name: mongoose.connection.name,
    };
  }
}

// Export singleton instance
module.exports = new Database();
