/**
 * Discord Slash Commands Deployment Script
 * =========================================
 * 
 * This script registers all slash commands with Discord.
 * Run this when you add or modify commands.
 * 
 * Usage: npm run deploy-commands
 */

require('dotenv').config();
const { REST, Routes } = require('discord.js');
const fs = require('fs');
const path = require('path');

const {
  DISCORD_TOKEN,
  DISCORD_CLIENT_ID,
  DISCORD_GUILD_ID,
} = process.env;

if (!DISCORD_TOKEN || !DISCORD_CLIENT_ID || !DISCORD_GUILD_ID) {
  console.error('❌ Missing required environment variables:');
  console.error('   - DISCORD_TOKEN');
  console.error('   - DISCORD_CLIENT_ID');
  console.error('   - DISCORD_GUILD_ID');
  process.exit(1);
}

const commands = [];
const commandsPath = path.join(__dirname, 'commands');

/**
 * Recursively load command files from a directory
 */
async function loadCommands(dirPath, category = '') {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);

    if (entry.isDirectory()) {
      await loadCommands(fullPath, entry.name);
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      try {
        const command = require(fullPath);

        if (command.data && command.execute) {
          commands.push(command.data.toJSON());
          console.log(`✅ Loaded command: ${command.data.name} (${category || 'root'})`);
        } else {
          console.warn(`⚠️  Skipping ${entry.name}: Missing 'data' or 'execute'`);
        }
      } catch (error) {
        console.error(`❌ Error loading ${entry.name}:`, error.message);
      }
    }
  }
}

async function deployCommands() {
  console.log('='.repeat(50));
  console.log('🚀 Discord Command Deployment');
  console.log('='.repeat(50));
  console.log();

  // Load all commands
  await loadCommands(commandsPath);

  console.log();
  console.log(`📦 Found ${commands.length} commands to deploy`);
  console.log();

  // Create REST client
  const rest = new REST().setToken(DISCORD_TOKEN);

  try {
    console.log('⏳ Deploying commands to Discord...');

    // Try guild-specific first, fallback to global
    let data;
    try {
      // Deploy to specific guild (faster for development)
      data = await rest.put(
        Routes.applicationGuildCommands(DISCORD_CLIENT_ID, DISCORD_GUILD_ID),
        { body: commands }
      );
      console.log('✅ Deployed to guild successfully!');
    } catch (guildError) {
      if (guildError.code === 50001) {
        console.log('⚠️ Guild deployment failed, trying global deployment...');
        console.log('   (Global commands take up to 1 hour to appear)');
        data = await rest.put(
          Routes.applicationCommands(DISCORD_CLIENT_ID),
          { body: commands }
        );
        console.log('✅ Deployed globally!');
      } else {
        throw guildError;
      }
    }

    console.log();
    console.log('='.repeat(50));
    console.log(`✅ Successfully deployed ${data.length} commands!`);
    console.log('='.repeat(50));

    // List deployed commands
    console.log('\nDeployed commands:');
    data.forEach((cmd, index) => {
      console.log(`  ${index + 1}. /${cmd.name} - ${cmd.description || 'No description'}`);
    });

  } catch (error) {
    console.error('❌ Failed to deploy commands:', error);
    process.exit(1);
  }
}

// Run deployment
deployCommands();
