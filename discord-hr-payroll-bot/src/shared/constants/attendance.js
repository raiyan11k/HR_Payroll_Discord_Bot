/**
 * Attendance Constants
 * Based on SRS Section 3.3
 */

const ATTENDANCE_STATUS = {
  PRESENT: 'present',
  ABSENT: 'absent',
  HALF_DAY: 'half_day',
  ON_LEAVE: 'on_leave',
  HOLIDAY: 'holiday',
  WEEKEND: 'weekend',
  WORK_FROM_HOME: 'wfh',
};

const ATTENDANCE_STATUS_DISPLAY = {
  [ATTENDANCE_STATUS.PRESENT]: { label: 'Present', emoji: '✅', color: 0x00FF00 },
  [ATTENDANCE_STATUS.ABSENT]: { label: 'Absent', emoji: '❌', color: 0xFF0000 },
  [ATTENDANCE_STATUS.HALF_DAY]: { label: 'Half Day', emoji: '🌓', color: 0xFFA500 },
  [ATTENDANCE_STATUS.ON_LEAVE]: { label: 'On Leave', emoji: '🏖️', color: 0x0099FF },
  [ATTENDANCE_STATUS.HOLIDAY]: { label: 'Holiday', emoji: '🎉', color: 0x9900FF },
  [ATTENDANCE_STATUS.WEEKEND]: { label: 'Weekend', emoji: '📅', color: 0x808080 },
  [ATTENDANCE_STATUS.WORK_FROM_HOME]: { label: 'WFH', emoji: '🏠', color: 0x00FFFF },
};

const SIGN_TYPE = {
  SIGN_IN: 'sign_in',
  SIGN_OUT: 'sign_out',
  BREAK_START: 'break_start',
  BREAK_END: 'break_end',
};

// Default working hours configuration
const DEFAULT_WORK_CONFIG = {
  workStartTime: '09:00',
  workEndTime: '18:00',
  breakDurationMinutes: 60,
  minHoursForFullDay: 8,
  minHoursForHalfDay: 4,
  graceMinutesLateArrival: 15,
  graceMinutesEarlyDeparture: 15,
  workingDays: [1, 2, 3, 4, 5], // Monday to Friday (0 = Sunday)
  overtimeThresholdHours: 9,
};

module.exports = {
  ATTENDANCE_STATUS,
  ATTENDANCE_STATUS_DISPLAY,
  SIGN_TYPE,
  DEFAULT_WORK_CONFIG,
};
