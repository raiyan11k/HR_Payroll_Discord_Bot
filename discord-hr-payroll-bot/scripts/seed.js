/**
 * Database Seed Script
 * ====================
 * 
 * Creates initial data for the HR Payroll system:
 * - Super Admin user
 * - Default departments
 * - Default designations
 * - Default settings
 * 
 * Usage: npm run seed
 */

require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/hr-payroll-bot';

// Define schemas inline to avoid CommonJS/ESM conflicts
const departmentSchema = new mongoose.Schema({
  name: { type: String, required: true },
  code: { type: String, required: true, unique: true },
  description: String,
  head: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee' },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

const designationSchema = new mongoose.Schema({
  title: { type: String, required: true },
  level: { type: Number, required: true },
  department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department' },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

const employeeSchema = new mongoose.Schema({
  employeeId: { type: String, required: true, unique: true },
  firstName: { type: String, required: true },
  lastName: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  phone: String,
  role: { type: String, enum: ['super_admin', 'hr_admin', 'manager', 'employee'], default: 'employee' },
  department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department' },
  designation: { type: mongoose.Schema.Types.ObjectId, ref: 'Designation' },
  reportingManager: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee' },
  joinDate: { type: Date, default: Date.now },
  dateOfBirth: Date,
  gender: { type: String, enum: ['male', 'female', 'other'] },
  employmentType: { type: String, enum: ['full_time', 'part_time', 'contract', 'intern'], default: 'full_time' },
  isActive: { type: Boolean, default: true },
  discordId: String,
  salary: {
    basic: Number,
    hra: Number,
    da: Number,
    otherAllowances: Number,
  },
  leaveBalance: {
    casual: { type: Number, default: 12 },
    sick: { type: Number, default: 12 },
    earned: { type: Number, default: 15 },
  },
}, { timestamps: true });

const settingsSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  value: mongoose.Schema.Types.Mixed,
  category: String,
  description: String,
}, { timestamps: true });

// Create models
const Department = mongoose.models.Department || mongoose.model('Department', departmentSchema);
const Designation = mongoose.models.Designation || mongoose.model('Designation', designationSchema);
const Employee = mongoose.models.Employee || mongoose.model('Employee', employeeSchema);
const Settings = mongoose.models.SystemSettings || mongoose.model('SystemSettings', settingsSchema);

const defaultDepartments = [
  { name: 'Human Resources', code: 'HR', description: 'Human Resources Department' },
  { name: 'Engineering', code: 'ENG', description: 'Software Engineering Department' },
  { name: 'Finance', code: 'FIN', description: 'Finance and Accounting Department' },
  { name: 'Operations', code: 'OPS', description: 'Operations Department' },
  { name: 'Marketing', code: 'MKT', description: 'Marketing Department' },
  { name: 'Sales', code: 'SALES', description: 'Sales Department' },
];

const defaultDesignations = [
  { title: 'CEO', level: 1, department: 'OPS' },
  { title: 'CTO', level: 1, department: 'ENG' },
  { title: 'CFO', level: 1, department: 'FIN' },
  { title: 'HR Manager', level: 2, department: 'HR' },
  { title: 'Engineering Manager', level: 2, department: 'ENG' },
  { title: 'Senior Software Engineer', level: 3, department: 'ENG' },
  { title: 'Software Engineer', level: 4, department: 'ENG' },
  { title: 'Junior Software Engineer', level: 5, department: 'ENG' },
  { title: 'HR Executive', level: 4, department: 'HR' },
  { title: 'Accountant', level: 4, department: 'FIN' },
];

const defaultSettings = [
  { key: 'work_start_time', value: '09:00', category: 'attendance', description: 'Daily work start time' },
  { key: 'work_end_time', value: '18:00', category: 'attendance', description: 'Daily work end time' },
  { key: 'late_grace_minutes', value: 15, category: 'attendance', description: 'Grace period for late arrival (minutes)' },
  { key: 'early_leave_grace_minutes', value: 15, category: 'attendance', description: 'Grace period for early departure (minutes)' },
  { key: 'half_day_hours', value: 4, category: 'attendance', description: 'Minimum hours for half day' },
  { key: 'full_day_hours', value: 8, category: 'attendance', description: 'Minimum hours for full day' },
  { key: 'pf_employer_percentage', value: 12, category: 'payroll', description: 'PF employer contribution percentage' },
  { key: 'pf_employee_percentage', value: 12, category: 'payroll', description: 'PF employee contribution percentage' },
  { key: 'esi_employer_percentage', value: 3.25, category: 'payroll', description: 'ESI employer contribution percentage' },
  { key: 'esi_employee_percentage', value: 0.75, category: 'payroll', description: 'ESI employee contribution percentage' },
  { key: 'professional_tax', value: 200, category: 'payroll', description: 'Professional tax amount' },
  { key: 'signin_reminder_enabled', value: true, category: 'notifications', description: 'Enable daily sign-in reminders' },
  { key: 'signout_reminder_enabled', value: true, category: 'notifications', description: 'Enable daily sign-out reminders' },
  { key: 'work_update_reminder_enabled', value: true, category: 'notifications', description: 'Enable work update reminders' },
  { key: 'birthday_wishes_enabled', value: true, category: 'notifications', description: 'Enable birthday wishes' },
];

async function seed() {
  console.log('='.repeat(50));
  console.log('🌱 Database Seeding');
  console.log('='.repeat(50));
  console.log();

  try {
    // Connect to MongoDB
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');
    console.log();

    // Seed Departments
    console.log('📁 Seeding departments...');
    const departmentMap = {};
    for (const dept of defaultDepartments) {
      const existing = await Department.findOne({ code: dept.code });
      if (!existing) {
        const created = await Department.create(dept);
        departmentMap[dept.code] = created._id;
        console.log(`   ✓ Created: ${dept.name}`);
      } else {
        departmentMap[dept.code] = existing._id;
        console.log(`   - Exists: ${dept.name}`);
      }
    }
    console.log();

    // Seed Designations
    console.log('🏷️  Seeding designations...');
    for (const desig of defaultDesignations) {
      const existing = await Designation.findOne({ title: desig.title });
      if (!existing) {
        await Designation.create({
          ...desig,
          department: departmentMap[desig.department],
        });
        console.log(`   ✓ Created: ${desig.title}`);
      } else {
        console.log(`   - Exists: ${desig.title}`);
      }
    }
    console.log();

    // Seed Settings
    console.log('⚙️  Seeding settings...');
    for (const setting of defaultSettings) {
      const existing = await Settings.findOne({ key: setting.key });
      if (!existing) {
        await Settings.create(setting);
        console.log(`   ✓ Created: ${setting.key}`);
      } else {
        console.log(`   - Exists: ${setting.key}`);
      }
    }
    console.log();

    // Create Super Admin
    console.log('👤 Creating super admin...');
    const adminExists = await Employee.findOne({ email: 'admin@company.com' });
    const hrDept = await Department.findOne({ code: 'HR' });
    const hrManager = await Designation.findOne({ title: 'HR Manager' });
    const hashedPassword = await bcrypt.hash('Admin@123', 12);
    
    if (!adminExists) {
      const admin = await Employee.create({
        employeeId: 'EMP001',
        firstName: 'System',
        lastName: 'Administrator',
        email: 'admin@company.com',
        password: hashedPassword,
        phone: '9999999999',
        role: 'super_admin',
        department: hrDept?._id,
        designation: hrManager?._id,
        joinDate: new Date(),
        dateOfBirth: new Date('1990-01-01'),
        gender: 'other',
        employmentType: 'full_time',
        isActive: true,
        salary: {
          basic: 100000,
          hra: 40000,
          da: 10000,
          otherAllowances: 10000,
        },
        leaveBalance: {
          casual: 12,
          sick: 12,
          earned: 15,
        },
      });

      console.log('   ✓ Created super admin:');
      console.log('      Email: admin@company.com');
      console.log('      Password: Admin@123');
      console.log('      ⚠️  Please change the password after first login!');
    } else {
      // Update existing admin with password if missing
      if (!adminExists.password) {
        adminExists.password = hashedPassword;
        await adminExists.save();
        console.log('   ✓ Updated super admin password');
      } else {
        console.log('   - Super admin already exists');
      }
    }
    console.log();

    console.log('='.repeat(50));
    console.log('✅ Database seeding completed!');
    console.log('='.repeat(50));

  } catch (error) {
    console.error('❌ Seeding failed:', error);
  } finally {
    await mongoose.disconnect();
    console.log('\n📤 Disconnected from MongoDB');
  }
}

seed();
