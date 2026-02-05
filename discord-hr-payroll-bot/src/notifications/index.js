/**
 * Notification System - Main Manager
 * Handles all scheduled notifications and alerts
 */

const cron = require('node-cron');
const logger = require('../shared/utils/logger');
const { SignInReminder } = require('./handlers/signInReminder');
const { SignOutReminder } = require('./handlers/signOutReminder');
const { WorkUpdateReminder } = require('./handlers/workUpdateReminder');
const { LeaveNotifier } = require('./handlers/leaveNotifier');
const { BirthdayWisher } = require('./handlers/birthdayWisher');
const { AnniversaryWisher } = require('./handlers/anniversaryWisher');
const { PayslipNotifier } = require('./handlers/payslipNotifier');
const { DailySummary } = require('./handlers/dailySummary');
const { SettingsService } = require('../shared/services');

class NotificationManager {
  constructor(client) {
    this.client = client;
    this.handlers = {};
    this.jobs = [];
    this.isInitialized = false;
  }

  async initialize() {
    if (this.isInitialized) {
      logger.warn('NotificationManager already initialized');
      return;
    }

    logger.info('Initializing Notification Manager...');

    // Initialize handlers
    this.handlers = {
      signInReminder: new SignInReminder(this.client),
      signOutReminder: new SignOutReminder(this.client),
      workUpdateReminder: new WorkUpdateReminder(this.client),
      leaveNotifier: new LeaveNotifier(this.client),
      birthdayWisher: new BirthdayWisher(this.client),
      anniversaryWisher: new AnniversaryWisher(this.client),
      payslipNotifier: new PayslipNotifier(this.client),
      dailySummary: new DailySummary(this.client),
    };

    // Schedule all jobs (don't let this crash the app)
    try {
      await this.scheduleJobs();
    } catch (error) {
      logger.error('Failed to schedule notification jobs:', error.message);
      logger.warn('Notification system will run without scheduled jobs');
    }

    this.isInitialized = true;
    logger.info('Notification Manager initialized successfully');
  }

  async scheduleJobs() {
    // Clear existing jobs
    this.jobs.forEach(job => job.stop());
    this.jobs = [];

    // Get work hours from settings with proper defaults
    let workStartTime = await SettingsService.getValue('work_start_time', '09:00');
    let workEndTime = await SettingsService.getValue('work_end_time', '18:00');
    
    // Validate time format and use defaults if invalid
    const timeRegex = /^([01]?[0-9]|2[0-3]):([0-5][0-9])$/;
    if (!timeRegex.test(workStartTime)) {
      logger.warn(`Invalid work_start_time "${workStartTime}", using default 09:00`);
      workStartTime = '09:00';
    }
    if (!timeRegex.test(workEndTime)) {
      logger.warn(`Invalid work_end_time "${workEndTime}", using default 18:00`);
      workEndTime = '18:00';
    }
    
    const [startHour, startMin] = workStartTime.split(':').map(Number);
    const [endHour, endMin] = workEndTime.split(':').map(Number);
    
    // Validate parsed values
    if (isNaN(startHour) || isNaN(startMin) || startHour < 0 || startHour > 23 || startMin < 0 || startMin > 59) {
      logger.error('Invalid start time values, skipping notification scheduling');
      return;
    }
    if (isNaN(endHour) || isNaN(endMin) || endHour < 0 || endHour > 23 || endMin < 0 || endMin > 59) {
      logger.error('Invalid end time values, skipping notification scheduling');
      return;
    }

    // 1. Sign-in Reminder - At work start time (Mon-Sat)
    const signInJob = cron.schedule(`${startMin} ${startHour} * * 1-6`, async () => {
      logger.info('Running sign-in reminder job');
      await this.handlers.signInReminder.execute();
    }, { timezone: 'Asia/Kolkata' });
    this.jobs.push(signInJob);

    // 2. Sign-in Follow-up - 30 mins after work start (for those who haven't signed in)
    const followupMin = (startMin + 30) % 60;
    let followupHour = startHour + Math.floor((startMin + 30) / 60);
    if (followupHour > 23) followupHour = 0; // Wrap past midnight
    const signInFollowupJob = cron.schedule(`${followupMin} ${followupHour} * * 1-6`, async () => {
      logger.info('Running sign-in follow-up job');
      await this.handlers.signInReminder.executeFollowup();
    }, { timezone: 'Asia/Kolkata' });
    this.jobs.push(signInFollowupJob);

    // 3. Sign-out Reminder - 15 mins before work end (Mon-Sat)
    const signOutReminderMin = (endMin - 15 + 60) % 60;
    let signOutReminderHour = endHour - (endMin < 15 ? 1 : 0);
    if (signOutReminderHour < 0) signOutReminderHour = 23; // Wrap to previous day
    const signOutJob = cron.schedule(`${signOutReminderMin} ${signOutReminderHour} * * 1-6`, async () => {
      logger.info('Running sign-out reminder job');
      await this.handlers.signOutReminder.execute();
    }, { timezone: 'Asia/Kolkata' });
    this.jobs.push(signOutJob);

    // 4. Work Update Reminder - 1 hour before work end (Mon-Sat)
    let updateReminderHour = endHour - 1;
    if (updateReminderHour < 0) updateReminderHour = 23; // Wrap to previous day
    const workUpdateJob = cron.schedule(`0 ${updateReminderHour} * * 1-6`, async () => {
      logger.info('Running work update reminder job');
      await this.handlers.workUpdateReminder.execute();
    }, { timezone: 'Asia/Kolkata' });
    this.jobs.push(workUpdateJob);

    // 5. Birthday/Anniversary Wishes - 9:30 AM daily
    const birthdayJob = cron.schedule('30 9 * * *', async () => {
      logger.info('Running birthday/anniversary wisher job');
      await this.handlers.birthdayWisher.execute();
      await this.handlers.anniversaryWisher.execute();
    }, { timezone: 'Asia/Kolkata' });
    this.jobs.push(birthdayJob);

    // 6. Daily HR Summary - At work end time (Mon-Sat)
    const dailySummaryJob = cron.schedule(`${endMin} ${endHour} * * 1-6`, async () => {
      logger.info('Running daily summary job');
      await this.handlers.dailySummary.execute();
    }, { timezone: 'Asia/Kolkata' });
    this.jobs.push(dailySummaryJob);

    // 7. Leave Expiry/Reminder Check - Every hour during work hours
    const leaveCheckJob = cron.schedule('0 * * * *', async () => {
      logger.info('Running leave notification job');
      await this.handlers.leaveNotifier.execute();
    }, { timezone: 'Asia/Kolkata' });
    this.jobs.push(leaveCheckJob);

    logger.info(`Scheduled ${this.jobs.length} notification jobs`);
  }

  async refreshSchedule() {
    logger.info('Refreshing notification schedule...');
    await this.scheduleJobs();
  }

  async triggerManual(handlerName) {
    if (!this.handlers[handlerName]) {
      throw new Error(`Unknown handler: ${handlerName}`);
    }
    logger.info(`Manually triggering: ${handlerName}`);
    return await this.handlers[handlerName].execute();
  }

  getStatus() {
    return {
      isInitialized: this.isInitialized,
      jobCount: this.jobs.length,
      handlers: Object.keys(this.handlers),
    };
  }

  shutdown() {
    logger.info('Shutting down Notification Manager...');
    this.jobs.forEach(job => job.stop());
    this.jobs = [];
    this.isInitialized = false;
  }
}

module.exports = { NotificationManager };
