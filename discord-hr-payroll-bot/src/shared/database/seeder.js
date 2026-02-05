/**
 * Database Seeder
 * Seeds initial data like default settings, roles, etc.
 */

const { SystemSettings, Department, Designation } = require('../models');
const logger = require('../utils/logger');

const defaultSettings = [
  // Company Settings
  { key: 'company_name', value: 'Your Company', category: 'company', dataType: 'string', description: 'Company name' },
  { key: 'company_logo', value: '', category: 'company', dataType: 'string', description: 'Company logo URL' },
  { key: 'company_address', value: '', category: 'company', dataType: 'string', description: 'Company address' },
  { key: 'company_timezone', value: 'Asia/Kolkata', category: 'company', dataType: 'string', description: 'Company timezone' },
  { key: 'financial_year_start', value: 4, category: 'company', dataType: 'number', description: 'Financial year start month (1-12)' },

  // Attendance Settings
  { key: 'work_start_time', value: '09:00', category: 'attendance', dataType: 'string', description: 'Default work start time' },
  { key: 'work_end_time', value: '18:00', category: 'attendance', dataType: 'string', description: 'Default work end time' },
  { key: 'working_days', value: [1, 2, 3, 4, 5], category: 'attendance', dataType: 'array', description: 'Working days (0=Sun, 6=Sat)' },
  { key: 'late_grace_minutes', value: 15, category: 'attendance', dataType: 'number', description: 'Grace period for late arrival (minutes)' },
  { key: 'early_leave_grace_minutes', value: 15, category: 'attendance', dataType: 'number', description: 'Grace period for early departure (minutes)' },
  { key: 'min_hours_full_day', value: 8, category: 'attendance', dataType: 'number', description: 'Minimum hours for full day' },
  { key: 'min_hours_half_day', value: 4, category: 'attendance', dataType: 'number', description: 'Minimum hours for half day' },

  // Leave Settings
  { key: 'casual_leave_quota', value: 12, category: 'leave', dataType: 'number', description: 'Annual casual leave quota' },
  { key: 'sick_leave_quota', value: 12, category: 'leave', dataType: 'number', description: 'Annual sick leave quota' },
  { key: 'earned_leave_quota', value: 15, category: 'leave', dataType: 'number', description: 'Annual earned leave quota' },
  { key: 'leave_carry_forward_max', value: 30, category: 'leave', dataType: 'number', description: 'Maximum leave carry forward' },
  { key: 'advance_leave_notice_days', value: 7, category: 'leave', dataType: 'number', description: 'Advance notice required for planned leave' },

  // Payroll Settings
  { key: 'pf_percentage', value: 12, category: 'payroll', dataType: 'number', description: 'PF deduction percentage' },
  { key: 'esi_percentage', value: 0.75, category: 'payroll', dataType: 'number', description: 'ESI deduction percentage' },
  { key: 'esi_threshold', value: 21000, category: 'payroll', dataType: 'number', description: 'ESI applicable if gross <= this amount' },
  { key: 'professional_tax', value: 200, category: 'payroll', dataType: 'number', description: 'Professional tax amount' },
  { key: 'payroll_process_day', value: 28, category: 'payroll', dataType: 'number', description: 'Day of month to process payroll' },
  { key: 'salary_credit_day', value: 1, category: 'payroll', dataType: 'number', description: 'Day of month salary is credited' },

  // Discord Settings
  { key: 'discord_hr_channel', value: '', category: 'discord', dataType: 'string', description: 'HR announcements channel ID' },
  { key: 'discord_attendance_channel', value: '', category: 'discord', dataType: 'string', description: 'Attendance log channel ID' },
  { key: 'discord_leave_channel', value: '', category: 'discord', dataType: 'string', description: 'Leave requests channel ID' },
  { key: 'discord_updates_channel', value: '', category: 'discord', dataType: 'string', description: 'Work updates channel ID' },
  { key: 'discord_super_admin_role', value: '', category: 'discord', dataType: 'string', description: 'Super Admin Discord role ID' },
  { key: 'discord_hr_admin_role', value: '', category: 'discord', dataType: 'string', description: 'HR Admin Discord role ID' },
  { key: 'discord_manager_role', value: '', category: 'discord', dataType: 'string', description: 'Manager Discord role ID' },
  { key: 'discord_employee_role', value: '', category: 'discord', dataType: 'string', description: 'Employee Discord role ID' },

  // Notification Settings
  { key: 'notify_attendance_reminder', value: true, category: 'notifications', dataType: 'boolean', description: 'Send attendance reminders' },
  { key: 'notify_leave_status', value: true, category: 'notifications', dataType: 'boolean', description: 'Notify on leave status change' },
  { key: 'notify_payslip_available', value: true, category: 'notifications', dataType: 'boolean', description: 'Notify when payslip is available' },
  { key: 'notify_birthday', value: true, category: 'notifications', dataType: 'boolean', description: 'Send birthday wishes' },
  { key: 'notify_work_anniversary', value: true, category: 'notifications', dataType: 'boolean', description: 'Send work anniversary wishes' },
];

const defaultDepartments = [
  { name: 'Engineering', code: 'ENG', description: 'Software Engineering Team' },
  { name: 'Human Resources', code: 'HR', description: 'Human Resources Department' },
  { name: 'Finance', code: 'FIN', description: 'Finance & Accounts Department' },
  { name: 'Marketing', code: 'MKT', description: 'Marketing Department' },
  { name: 'Operations', code: 'OPS', description: 'Operations Department' },
];

const defaultDesignations = [
  { title: 'CEO', code: 'CEO', level: 1, defaultRole: 'super_admin' },
  { title: 'CTO', code: 'CTO', level: 2, defaultRole: 'super_admin' },
  { title: 'HR Manager', code: 'HRM', level: 3, defaultRole: 'hr_admin' },
  { title: 'Engineering Manager', code: 'EM', level: 3, defaultRole: 'manager' },
  { title: 'Team Lead', code: 'TL', level: 4, defaultRole: 'manager' },
  { title: 'Senior Software Engineer', code: 'SSE', level: 5, defaultRole: 'employee' },
  { title: 'Software Engineer', code: 'SE', level: 6, defaultRole: 'employee' },
  { title: 'Junior Software Engineer', code: 'JSE', level: 7, defaultRole: 'employee' },
  { title: 'HR Executive', code: 'HRE', level: 5, defaultRole: 'employee' },
  { title: 'Intern', code: 'INT', level: 10, defaultRole: 'employee' },
];

async function seedSettings() {
  for (const setting of defaultSettings) {
    const exists = await SystemSettings.findOne({ key: setting.key });
    if (!exists) {
      await SystemSettings.create(setting);
      logger.debug(`Created setting: ${setting.key}`);
    }
  }
  logger.info('System settings seeded');
}

async function seedDepartments() {
  for (const dept of defaultDepartments) {
    const exists = await Department.findOne({ code: dept.code });
    if (!exists) {
      await Department.create(dept);
      logger.debug(`Created department: ${dept.name}`);
    }
  }
  logger.info('Departments seeded');
}

async function seedDesignations() {
  for (const desig of defaultDesignations) {
    const exists = await Designation.findOne({ code: desig.code });
    if (!exists) {
      await Designation.create(desig);
      logger.debug(`Created designation: ${desig.title}`);
    }
  }
  logger.info('Designations seeded');
}

async function seedAll() {
  try {
    logger.info('Starting database seeding...');
    await seedSettings();
    await seedDepartments();
    await seedDesignations();
    logger.info('Database seeding completed');
  } catch (error) {
    logger.error('Error seeding database:', error);
    throw error;
  }
}

module.exports = {
  seedAll,
  seedSettings,
  seedDepartments,
  seedDesignations,
};
