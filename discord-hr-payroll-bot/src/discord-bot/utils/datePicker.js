/**
 * Interactive Date Picker Utility for Discord
 * Provides reusable date selection components for all commands
 */

const { ActionRowBuilder, StringSelectMenuBuilder, EmbedBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

// Store pending date selections
const pendingDateSelections = new Map();

// Helper functions
function getMonthOptions(startFromMonth = null, allowPast = false) {
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  
  const currentMonth = new Date().getMonth();
  const currentYear = new Date().getFullYear();
  const options = [];
  
  if (allowPast) {
    // Allow past months (up to 12 months back)
    for (let i = -11; i <= 12; i++) {
      let monthIndex = currentMonth + i;
      let year = currentYear;
      
      while (monthIndex < 0) {
        monthIndex += 12;
        year--;
      }
      while (monthIndex > 11) {
        monthIndex -= 12;
        year++;
      }
      
      if (startFromMonth !== null && i > 0) {
        // For end date selection, only show from start month onwards
        continue;
      }
      
      options.push({
        label: `${months[monthIndex]} ${year}`,
        value: `${monthIndex}-${year}`,
        emoji: '📅',
      });
      
      if (options.length >= 25) break;
    }
  } else {
    // Only future months (default behavior)
    for (let i = 0; i < 12; i++) {
      const monthIndex = (currentMonth + i) % 12;
      const yearOffset = currentMonth + i >= 12 ? 1 : 0;
      const year = currentYear + yearOffset;
      
      options.push({
        label: `${months[monthIndex]} ${year}`,
        value: `${monthIndex}-${year}`,
        emoji: '📅',
      });
    }
  }
  
  return options.slice(0, 25);
}

function getDayOptions(month, year, startDay = 1, allowPast = false) {
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = new Date();
  const currentDay = today.getDate();
  const currentMonth = today.getMonth();
  const currentYear = today.getFullYear();
  
  const options = [];
  
  for (let day = startDay; day <= daysInMonth; day++) {
    // Skip past days in current month if not allowing past
    if (!allowPast && year === currentYear && month === currentMonth && day < currentDay) continue;
    
    const date = new Date(year, month, day);
    const dayName = date.toLocaleDateString('en-US', { weekday: 'short' });
    const isWeekend = date.getDay() === 0 || date.getDay() === 6;
    const isToday = year === currentYear && month === currentMonth && day === currentDay;
    
    options.push({
      label: `${day} - ${dayName}${isWeekend ? ' (Weekend)' : ''}${isToday ? ' (Today)' : ''}`,
      value: day.toString(),
      emoji: isToday ? '📍' : (isWeekend ? '🔴' : '🟢'),
    });
    
    if (options.length >= 25) break;
  }
  
  return options;
}

function getMonthName(monthIndex) {
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  return months[monthIndex];
}

function formatSelectedDate(date) {
  const day = date.getDate().toString().padStart(2, '0');
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  const year = date.getFullYear();
  return `${day}-${month}-${year}`;
}

/**
 * Creates a date picker session and returns the initial embed with month selector
 * @param {Object} options - Configuration options
 * @param {string} options.commandName - Name of the command initiating date picker
 * @param {string} options.userId - Discord user ID
 * @param {string} options.title - Title for the embed
 * @param {string} options.description - Description for the selection
 * @param {boolean} options.allowPast - Whether to allow past dates (default: true)
 * @param {Object} options.metadata - Additional data to store with the session
 * @returns {Object} - { embed, components, sessionKey }
 */
function createDatePicker(options) {
  const {
    commandName,
    userId,
    title = '📅 Select Date',
    description = 'Select a month',
    allowPast = true,
    metadata = {},
  } = options;
  
  const sessionKey = `datepicker:${commandName}:${userId}:${Date.now()}`;
  
  // Store session data
  pendingDateSelections.set(sessionKey, {
    userId,
    commandName,
    step: 'month',
    selectedMonth: null,
    selectedYear: null,
    selectedDay: null,
    allowPast,
    metadata,
    createdAt: Date.now(),
  });
  
  // Clean up old sessions (older than 10 minutes)
  cleanupOldSessions();
  
  const monthOptions = getMonthOptions(null, allowPast);
  const monthRow = new ActionRowBuilder()
    .addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(`datepicker_month:${sessionKey}`)
        .setPlaceholder('📅 Select month')
        .addOptions(monthOptions)
    );
  
  const embed = new EmbedBuilder()
    .setColor(0x0099FF)
    .setTitle(title)
    .setDescription(description)
    .setFooter({ text: 'This selection will expire in 10 minutes' })
    .setTimestamp();
  
  return { embed, components: [monthRow], sessionKey };
}

/**
 * Handles the month selection and returns day selector
 * @param {string} sessionKey - The session key
 * @param {string} selectedValue - The selected month-year value (e.g., "0-2025")
 * @returns {Object} - { embed, components, session }
 */
function handleMonthSelection(sessionKey, selectedValue) {
  const session = pendingDateSelections.get(sessionKey);
  if (!session) return null;
  
  const [month, year] = selectedValue.split('-').map(Number);
  session.selectedMonth = month;
  session.selectedYear = year;
  session.step = 'day';
  
  const dayOptions = getDayOptions(month, year, 1, session.allowPast);
  
  if (dayOptions.length === 0) {
    // No valid days available (all in past)
    return {
      error: true,
      message: 'No valid dates available in this month. Please select a different month.',
    };
  }
  
  const dayRow = new ActionRowBuilder()
    .addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(`datepicker_day:${sessionKey}`)
        .setPlaceholder('📅 Select day')
        .addOptions(dayOptions)
    );
  
  const monthName = getMonthName(month);
  const embed = new EmbedBuilder()
    .setColor(0x0099FF)
    .setTitle('📅 Select Date')
    .setDescription(`Select a day in **${monthName} ${year}**`)
    .setTimestamp();
  
  return { embed, components: [dayRow], session };
}

/**
 * Handles the day selection and returns the final date
 * @param {string} sessionKey - The session key
 * @param {string} selectedDay - The selected day
 * @returns {Object} - { date, formattedDate, session }
 */
function handleDaySelection(sessionKey, selectedDay) {
  const session = pendingDateSelections.get(sessionKey);
  if (!session) return null;
  
  session.selectedDay = parseInt(selectedDay);
  session.step = 'complete';
  
  const date = new Date(session.selectedYear, session.selectedMonth, session.selectedDay);
  const formattedDate = formatSelectedDate(date);
  
  // Remove session after completion
  pendingDateSelections.delete(sessionKey);
  
  return {
    date,
    formattedDate,
    session: { ...session },
  };
}

/**
 * Get session data
 * @param {string} sessionKey - The session key
 * @returns {Object|null} - Session data or null
 */
function getSession(sessionKey) {
  return pendingDateSelections.get(sessionKey);
}

/**
 * Update session metadata
 * @param {string} sessionKey - The session key
 * @param {Object} metadata - Metadata to merge
 */
function updateSessionMetadata(sessionKey, metadata) {
  const session = pendingDateSelections.get(sessionKey);
  if (session) {
    session.metadata = { ...session.metadata, ...metadata };
  }
}

/**
 * Delete a session
 * @param {string} sessionKey - The session key
 */
function deleteSession(sessionKey) {
  pendingDateSelections.delete(sessionKey);
}

/**
 * Clean up sessions older than 10 minutes
 */
function cleanupOldSessions() {
  const now = Date.now();
  for (const [key, data] of pendingDateSelections.entries()) {
    if (now - data.createdAt > 10 * 60 * 1000) {
      pendingDateSelections.delete(key);
    }
  }
}

/**
 * Check if a customId is for a date picker
 * @param {string} customId - The interaction customId
 * @returns {boolean}
 */
function isDatePickerInteraction(customId) {
  return customId.startsWith('datepicker_month:') || customId.startsWith('datepicker_day:');
}

/**
 * Extract session key from customId
 * @param {string} customId - The interaction customId
 * @returns {string}
 */
function extractSessionKey(customId) {
  const parts = customId.split(':');
  parts.shift(); // Remove the action prefix
  return parts.join(':');
}

/**
 * Extract command name from session key
 * @param {string} sessionKey - The session key
 * @returns {string}
 */
function extractCommandName(sessionKey) {
  const parts = sessionKey.split(':');
  return parts[1]; // datepicker:COMMAND_NAME:userId:timestamp
}

module.exports = {
  createDatePicker,
  handleMonthSelection,
  handleDaySelection,
  getSession,
  updateSessionMetadata,
  deleteSession,
  isDatePickerInteraction,
  extractSessionKey,
  extractCommandName,
  pendingDateSelections,
  getMonthOptions,
  getDayOptions,
  getMonthName,
  formatSelectedDate,
};
