/**
 * Discord Bot Entry Point
 * Main bot initialization and event handling
 */

const { Client, GatewayIntentBits, Collection, Events, REST, Routes } = require('discord.js');
const fs = require('fs');
const path = require('path');
const config = require('../config');
const logger = require('../shared/utils/logger');
const database = require('../shared/database/connection');
const { seedAll } = require('../shared/database/seeder');
const discordNotify = require('../shared/utils/discordNotify');

class DiscordBot {
  constructor() {
    this.client = new Client({
      intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.DirectMessages,
        GatewayIntentBits.MessageContent,
      ],
    });

    this.client.commands = new Collection();
    this.client.cooldowns = new Collection();
  }

  /**
   * Load all commands from the commands directory
   */
  async loadCommands() {
    const commandsPath = path.join(__dirname, 'commands');
    
    if (!fs.existsSync(commandsPath)) {
      logger.warn('Commands directory not found');
      return;
    }

    const commandFolders = fs.readdirSync(commandsPath);

    for (const folder of commandFolders) {
      const folderPath = path.join(commandsPath, folder);
      
      if (!fs.statSync(folderPath).isDirectory()) continue;
      
      const commandFiles = fs.readdirSync(folderPath).filter(file => file.endsWith('.js'));

      for (const file of commandFiles) {
        const filePath = path.join(folderPath, file);
        const command = require(filePath);

        if ('data' in command && 'execute' in command) {
          this.client.commands.set(command.data.name, command);
          logger.debug(`Loaded command: ${command.data.name}`);
        } else {
          logger.warn(`Command at ${filePath} is missing required "data" or "execute" property`);
        }
      }
    }

    logger.info(`Loaded ${this.client.commands.size} commands`);
  }

  /**
   * Load all event handlers
   */
  async loadEvents() {
    const eventsPath = path.join(__dirname, 'events');
    
    if (!fs.existsSync(eventsPath)) {
      logger.warn('Events directory not found');
      return;
    }

    const eventFiles = fs.readdirSync(eventsPath).filter(file => file.endsWith('.js'));

    for (const file of eventFiles) {
      const filePath = path.join(eventsPath, file);
      const event = require(filePath);

      if (event.once) {
        this.client.once(event.name, (...args) => event.execute(...args));
      } else {
        this.client.on(event.name, (...args) => event.execute(...args));
      }

      logger.debug(`Loaded event: ${event.name}`);
    }

    logger.info(`Loaded ${eventFiles.length} events`);
  }

  /**
   * Register slash commands with Discord
   */
  async registerCommands() {
    const commands = [];
    
    this.client.commands.forEach(command => {
      commands.push(command.data.toJSON());
    });

    if (commands.length === 0) {
      logger.warn('No commands to register');
      return;
    }

    const rest = new REST().setToken(config.discord.token);

    try {
      logger.info(`Registering ${commands.length} slash commands...`);

      // Try guild-specific first, fallback to global
      let registered = false;
      if (config.discord.guildId) {
        try {
          await rest.put(
            Routes.applicationGuildCommands(config.discord.clientId, config.discord.guildId),
            { body: commands }
          );
          logger.info(`Successfully registered commands to guild: ${config.discord.guildId}`);
          registered = true;
        } catch (guildError) {
          if (guildError.code === 50001) {
            logger.warn('Guild command registration failed (Missing Access), using global commands instead');
          } else {
            throw guildError;
          }
        }
      }
      
      // Use global commands if guild registration failed or no guild ID
      if (!registered) {
        await rest.put(
          Routes.applicationCommands(config.discord.clientId),
          { body: commands }
        );
        logger.info('Successfully registered global commands (may take up to 1 hour to appear)');
      }
    } catch (error) {
      logger.error('Error registering commands:', error);
    }
  }

  /**
   * Setup default event handlers
   */
  setupDefaultEvents() {
    // Handle interaction (slash commands)
    this.client.on(Events.InteractionCreate, async (interaction) => {
      if (!interaction.isChatInputCommand()) return;

      const command = this.client.commands.get(interaction.commandName);

      if (!command) {
        logger.warn(`Unknown command: ${interaction.commandName}`);
        return;
      }

      // Cooldown handling
      const { cooldowns } = this.client;
      if (!cooldowns.has(command.data.name)) {
        cooldowns.set(command.data.name, new Collection());
      }

      const now = Date.now();
      const timestamps = cooldowns.get(command.data.name);
      const defaultCooldown = 3;
      const cooldownAmount = (command.cooldown ?? defaultCooldown) * 1000;

      if (timestamps.has(interaction.user.id)) {
        const expirationTime = timestamps.get(interaction.user.id) + cooldownAmount;

        if (now < expirationTime) {
          const expiredTimestamp = Math.round(expirationTime / 1000);
          return interaction.reply({
            content: `Please wait, you are on a cooldown. You can use \`/${command.data.name}\` again <t:${expiredTimestamp}:R>.`,
            ephemeral: true,
          });
        }
      }

      timestamps.set(interaction.user.id, now);
      setTimeout(() => timestamps.delete(interaction.user.id), cooldownAmount);

      // Execute command
      try {
        await command.execute(interaction);
      } catch (error) {
        logger.error(`Error executing command ${interaction.commandName}:`, error);

        const errorMessage = {
          content: '❌ There was an error executing this command. Please try again later.',
          ephemeral: true,
        };

        if (interaction.replied || interaction.deferred) {
          await interaction.followUp(errorMessage);
        } else {
          await interaction.reply(errorMessage);
        }
      }
    });

    // Handle ready event
    this.client.once(Events.ClientReady, (client) => {
      logger.info(`Discord bot ready! Logged in as ${client.user.tag}`);
      logger.info(`Serving ${client.guilds.cache.size} guilds`);
      
      // Set the client for Discord notifications (used by API routes)
      discordNotify.setClient(client);
    });

    // Handle errors
    this.client.on(Events.Error, (error) => {
      logger.error('Discord client error:', error);
    });

    this.client.on(Events.Warn, (warning) => {
      logger.warn('Discord client warning:', warning);
    });
  }

  /**
   * Start the bot
   */
  async start() {
    try {
      // Connect to database
      logger.info('Connecting to database...');
      await database.connect();
      
      // Seed default data
      await seedAll();

      // Load commands and events
      await this.loadCommands();
      await this.loadEvents();

      // Setup default event handlers
      this.setupDefaultEvents();

      // Register slash commands
      await this.registerCommands();

      // Login to Discord
      logger.info('Logging in to Discord...');
      await this.client.login(config.discord.token);

    } catch (error) {
      logger.error('Failed to start bot:', error);
      process.exit(1);
    }
  }
}

// Create and export bot instance
const bot = new DiscordBot();

// Handle process termination
process.on('SIGINT', async () => {
  logger.info('Received SIGINT, shutting down...');
  await database.disconnect();
  bot.client.destroy();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  logger.info('Received SIGTERM, shutting down...');
  await database.disconnect();
  bot.client.destroy();
  process.exit(0);
});

module.exports = bot;

// Start the bot if this is the main module
if (require.main === module) {
  bot.start();
}
