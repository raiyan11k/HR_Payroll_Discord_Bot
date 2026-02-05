/**
 * Date/Time Utilities
 * Helper functions for date manipulation
 */

const moment = require('moment');

/**
 * Get start of day
 * @param {Date} date 
 * @returns {Date}
 */
const startOfDay = (date = new Date()) => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
};

/**
 * Get end of day
 * @param {Date} date 
 * @returns {Date}
 */
const endOfDay = (date = new Date()) => {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
};

/**
 * Get start of month
 * @param {number} month - 1-12
 * @param {number} year 
 * @returns {Date}
 */
const startOfMonth = (month, year) => {
  return new Date(year, month - 1, 1, 0, 0, 0, 0);
};

/**
 * Get end of month
 * @param {number} month - 1-12
 * @param {number} year 
 * @returns {Date}
 */
const endOfMonth = (month, year) => {
  return new Date(year, month, 0, 23, 59, 59, 999);
};

/**
 * Get number of working days in a month
 * @param {number} month 
 * @param {number} year 
 * @param {number[]} workingDays - Array of working day numbers (0=Sun, 6=Sat)
 * @returns {number}
 */
const getWorkingDaysInMonth = (month, year, workingDays = [1, 2, 3, 4, 5]) => {
  let count = 0;
  const daysInMonth = new Date(year, month, 0).getDate();
  
  for (let day = 1; day <= daysInMonth; day++) {
    const date = new Date(year, month - 1, day);
    if (workingDays.includes(date.getDay())) {
      count++;
    }
  }
  
  return count;
};

/**
 * Calculate business days between two dates
 * @param {Date} startDate 
 * @param {Date} endDate 
 * @param {number[]} workingDays 
 * @returns {number}
 */
const getBusinessDaysBetween = (startDate, endDate, workingDays = [1, 2, 3, 4, 5]) => {
  let count = 0;
  const current = new Date(startDate);
  
  while (current <= endDate) {
    if (workingDays.includes(current.getDay())) {
      count++;
    }
    current.setDate(current.getDate() + 1);
  }
  
  return count;
};

/**
 * Check if date is weekend
 * @param {Date} date 
 * @param {number[]} workingDays 
 * @returns {boolean}
 */
const isWeekend = (date, workingDays = [1, 2, 3, 4, 5]) => {
  return !workingDays.includes(date.getDay());
};

/**
 * Format date for display
 * @param {Date} date 
 * @param {string} format 
 * @returns {string}
 */
const formatDate = (date, format = 'DD MMM YYYY') => {
  return moment(date).format(format);
};

/**
 * Format time for display
 * @param {Date} date 
 * @param {string} format 
 * @returns {string}
 */
const formatTime = (date, format = 'hh:mm A') => {
  return moment(date).format(format);
};

/**
 * Format datetime for display
 * @param {Date} date 
 * @param {string} format 
 * @returns {string}
 */
const formatDateTime = (date, format = 'DD MMM YYYY hh:mm A') => {
  return moment(date).format(format);
};

/**
 * Parse time string to today's date
 * @param {string} timeStr - Format: "HH:mm"
 * @returns {Date}
 */
const parseTimeToDate = (timeStr) => {
  const [hours, minutes] = timeStr.split(':').map(Number);
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date;
};

/**
 * Calculate minutes difference between two dates
 * @param {Date} start 
 * @param {Date} end 
 * @returns {number}
 */
const getMinutesDiff = (start, end) => {
  return Math.floor((end - start) / (1000 * 60));
};

/**
 * Format minutes to hours and minutes string
 * @param {number} minutes 
 * @returns {string}
 */
const formatMinutesToHours = (minutes) => {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
};

/**
 * Get month name
 * @param {number} month - 1-12
 * @returns {string}
 */
const getMonthName = (month) => {
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  return months[month - 1];
};

/**
 * Get short month name
 * @param {number} month - 1-12
 * @returns {string}
 */
const getShortMonthName = (month) => {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return months[month - 1];
};

module.exports = {
  startOfDay,
  endOfDay,
  startOfMonth,
  endOfMonth,
  getWorkingDaysInMonth,
  getBusinessDaysBetween,
  isWeekend,
  formatDate,
  formatTime,
  formatDateTime,
  parseTimeToDate,
  getMinutesDiff,
  formatMinutesToHours,
  getMonthName,
  getShortMonthName,
};
