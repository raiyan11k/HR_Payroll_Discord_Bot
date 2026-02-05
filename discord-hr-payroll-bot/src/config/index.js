/**
 * Central Configuration Module
 * Loads and validates all environment variables
 */

require('dotenv').config();

const config = {
  // Environment
  env: process.env.NODE_ENV || 'development',
  isDev: process.env.NODE_ENV === 'development',
  isProd: process.env.NODE_ENV === 'production',

  // Discord Configuration
  discord: {
    token: process.env.DISCORD_TOKEN,
    clientId: process.env.DISCORD_CLIENT_ID,
    guildId: process.env.DISCORD_GUILD_ID,
  },

  // MongoDB Configuration
  mongodb: {
    uri: process.env.MONGODB_URI || 'mongodb://localhost:27017/hr_payroll_bot',
    options: {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    },
  },

  // JWT Configuration
  jwt: {
    secret: process.env.JWT_SECRET,
    refreshSecret: process.env.JWT_REFRESH_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || '15m',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },

  // API Configuration
  api: {
    port: parseInt(process.env.PORT || process.env.API_PORT, 10) || 3001,
    rateLimitWindowMs: 15 * 60 * 1000, // 15 minutes
    rateLimitMax: 100, // requests per window
  },

  // Encryption
  encryption: {
    key: process.env.ENCRYPTION_KEY,
  },

  // CORS Configuration
  cors: {
    origins: [
      'http://localhost:5173',
      'http://localhost:3000',
      process.env.ADMIN_PANEL_URL || 'http://localhost:5173',
    ].filter(Boolean),
  },

  // Company Settings
  company: {
    name: process.env.COMPANY_NAME || 'Company',
    timezone: process.env.COMPANY_TIMEZONE || 'Asia/Kolkata',
  },

  // Admin Panel
  adminPanel: {
    url: process.env.ADMIN_PANEL_URL || 'http://localhost:5173',
  },
};

/**
 * Validate required configuration
 */
const validateConfig = () => {
  const required = [
    ['discord.token', config.discord.token],
    ['discord.clientId', config.discord.clientId],
    ['jwt.secret', config.jwt.secret],
  ];

  const missing = required.filter(([, value]) => !value);

  if (missing.length > 0) {
    const missingKeys = missing.map(([key]) => key).join(', ');
    console.error(`Missing required configuration: ${missingKeys}`);
    console.error('Please check your .env file');
    process.exit(1);
  }
};

// Validate on import in production
if (config.isProd) {
  validateConfig();
}

module.exports = config;
