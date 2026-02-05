/**
 * Script to link a Discord user to an employee and set role
 * Run with: node scripts/link-discord-user.js <discordId> <email>
 */

require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb+srv://raiyan11k:ZCKTN4NTKFuxP5gO@cluster0.lqfw3uk.mongodb.net/hr_payroll_bot';

async function linkDiscordUser() {
  const discordId = process.argv[2];
  const email = process.argv[3] || 'admin@company.com';

  if (!discordId) {
    console.log('Usage: node scripts/link-discord-user.js <discordId> [email]');
    console.log('');
    console.log('Examples:');
    console.log('  node scripts/link-discord-user.js 123456789012345678');
    console.log('  node scripts/link-discord-user.js 123456789012345678 myemail@company.com');
    console.log('');
    console.log('To find your Discord ID:');
    console.log('1. Enable Developer Mode in Discord (Settings > Advanced > Developer Mode)');
    console.log('2. Right-click your name in the server member list');
    console.log('3. Click "Copy User ID"');
    process.exit(1);
  }

  try {
    await mongoose.connect(MONGODB_URI);
    console.log('Connected to MongoDB');

    const Employee = require('../src/shared/models/Employee');

    // Find the employee by email
    let employee = await Employee.findOne({ email });

    if (!employee) {
      console.log(`No employee found with email: ${email}`);
      console.log('Creating new super admin employee...');
      
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash('Admin@123', salt);

      employee = await Employee.create({
        firstName: 'Admin',
        lastName: 'User',
        email,
        phone: '+1234567890',
        dateOfBirth: new Date('1990-01-01'),
        gender: 'other',
        role: 'super_admin',
        employmentType: 'full_time',
        joinDate: new Date(),
        isActive: true,
        password: hashedPassword,
        discordId,
      });
      
      console.log('✅ Created new super admin employee');
    } else {
      // Update existing employee with Discord ID and super_admin role
      employee.discordId = discordId;
      employee.role = 'super_admin';
      await employee.save();
      console.log('✅ Updated employee with Discord ID and super_admin role');
    }

    console.log('');
    console.log('Employee Details:');
    console.log(`  Name: ${employee.firstName} ${employee.lastName}`);
    console.log(`  Email: ${employee.email}`);
    console.log(`  Employee ID: ${employee.employeeId}`);
    console.log(`  Role: ${employee.role}`);
    console.log(`  Discord ID: ${employee.discordId}`);
    console.log('');
    console.log('You can now:');
    console.log('1. Login to admin panel at http://localhost:3000');
    console.log(`   Email: ${email}`);
    console.log('   Password: Admin@123');
    console.log('2. Use Discord bot commands with full permissions');

  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
}

linkDiscordUser();
