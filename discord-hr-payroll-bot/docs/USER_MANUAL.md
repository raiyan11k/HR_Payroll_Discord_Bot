# HR Payroll Discord Bot - Complete User Manual

## Table of Contents

1. [Introduction](#1-introduction)
2. [System Overview](#2-system-overview)
3. [Access Control & Roles](#3-access-control--roles)
4. [Getting Started](#4-getting-started)
5. [Employee Commands](#5-employee-commands)
6. [Manager Commands](#6-manager-commands)
7. [HR Commands](#7-hr-commands)
8. [Admin Commands](#8-admin-commands)
9. [Admin Panel (Web Interface)](#9-admin-panel-web-interface)
10. [Notifications & Reminders](#10-notifications--reminders)
11. [Troubleshooting](#11-troubleshooting)
12. [FAQ](#12-faq)

---

## 1. Introduction

### What is HR Payroll Discord Bot?

The HR Payroll Discord Bot is a comprehensive human resources management system designed for Discord servers. It enables organizations to manage:

- **Attendance Tracking** - Clock in/out, work hours tracking
- **Leave Management** - Apply for leaves, approvals, balance tracking
- **Payroll Processing** - Salary calculations, payslips, deductions
- **Work Updates** - Daily task logging and team progress tracking
- **Employee Management** - Profiles, departments, designations
- **Automated Notifications** - Reminders, birthdays, anniversaries

### Key Features

| Feature | Description |
|---------|-------------|
| 🕐 Attendance | Sign in/out with automatic work hours calculation |
| 📋 Leave Management | Apply, approve, reject leaves with balance tracking |
| 💰 Payroll | Automated salary calculation with allowances and deductions |
| 📝 Work Updates | Daily progress logging with team visibility |
| 🔔 Notifications | Automated reminders and celebrations |
| 📊 Reports | Comprehensive HR reports and analytics |
| 🖥️ Admin Panel | Web-based management interface |

---

## 2. System Overview

### Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Discord Server                            │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │  Employees  │  │  Managers   │  │  HR Staff / Admin   │  │
│  └──────┬──────┘  └──────┬──────┘  └──────────┬──────────┘  │
│         │                │                     │             │
│         └────────────────┼─────────────────────┘             │
│                          │                                   │
│                    ┌─────▼─────┐                             │
│                    │ Discord   │                             │
│                    │   Bot     │                             │
│                    └─────┬─────┘                             │
└──────────────────────────┼──────────────────────────────────┘
                           │
              ┌────────────┼────────────┐
              │            │            │
        ┌─────▼─────┐ ┌────▼────┐ ┌─────▼─────┐
        │  MongoDB  │ │   API   │ │   Admin   │
        │  Database │ │  Server │ │   Panel   │
        └───────────┘ └─────────┘ └───────────┘
```

### Components

1. **Discord Bot** - Handles all slash commands and interactions
2. **API Server** - RESTful API for admin panel (Port 3001)
3. **Admin Panel** - React-based web interface (Port 5173)
4. **MongoDB** - Database for all data storage
5. **Notification System** - Scheduled jobs for reminders

---

## 3. Access Control & Roles

### Role Hierarchy

```
┌─────────────────────────────────────────────────────────┐
│                    SUPER ADMIN                          │
│         Full system access + User management            │
├─────────────────────────────────────────────────────────┤
│                       ADMIN                             │
│      All HR functions + Settings + Reports              │
├─────────────────────────────────────────────────────────┤
│                         HR                              │
│   Employee management + Attendance + Leaves + Payroll   │
├─────────────────────────────────────────────────────────┤
│                      MANAGER                            │
│      Team oversight + Leave approvals + Team reports    │
├─────────────────────────────────────────────────────────┤
│                      EMPLOYEE                           │
│        Personal attendance + Leaves + Work updates      │
└─────────────────────────────────────────────────────────┘
```

### Role Permissions Matrix

| Permission | Employee | Manager | HR | Admin | Super Admin |
|------------|:--------:|:-------:|:--:|:-----:|:-----------:|
| Sign In/Out | ✅ | ✅ | ✅ | ✅ | ✅ |
| View Own Attendance | ✅ | ✅ | ✅ | ✅ | ✅ |
| View Own Profile | ✅ | ✅ | ✅ | ✅ | ✅ |
| Apply for Leave | ✅ | ✅ | ✅ | ✅ | ✅ |
| Submit Work Updates | ✅ | ✅ | ✅ | ✅ | ✅ |
| View Own Payslip | ✅ | ✅ | ✅ | ✅ | ✅ |
| View Team Updates | ❌ | ✅ | ✅ | ✅ | ✅ |
| Approve Team Leaves | ❌ | ✅ | ✅ | ✅ | ✅ |
| View Team Attendance | ❌ | ✅ | ✅ | ✅ | ✅ |
| Manage All Employees | ❌ | ❌ | ✅ | ✅ | ✅ |
| Process Payroll | ❌ | ❌ | ✅ | ✅ | ✅ |
| Manage Departments | ❌ | ❌ | ✅ | ✅ | ✅ |
| Manage Holidays | ❌ | ❌ | ✅ | ✅ | ✅ |
| Make Announcements | ❌ | ❌ | ✅ | ✅ | ✅ |
| Generate Reports | ❌ | ❌ | ✅ | ✅ | ✅ |
| System Settings | ❌ | ❌ | ❌ | ✅ | ✅ |
| Manage Admin Users | ❌ | ❌ | ❌ | ❌ | ✅ |
| Access Admin Panel | ❌ | ❌ | ✅ | ✅ | ✅ |

### Discord Role Setup

For the bot to recognize roles, create these Discord roles in your server:

| Discord Role Name | System Role | Color (Suggested) |
|-------------------|-------------|-------------------|
| `HR Admin` | Super Admin | 🔴 Red |
| `HR Manager` | Admin | 🟠 Orange |
| `HR Staff` | HR | 🟡 Yellow |
| `Team Lead` | Manager | 🟢 Green |
| `Employee` | Employee | 🔵 Blue |

> **Note**: Role names are case-insensitive. The bot checks for roles containing keywords like "admin", "hr", "manager", etc.

---

## 4. Getting Started

### For New Employees

#### Step 1: Get Registered
Contact your HR administrator to register you in the system. They will need:
- Your full name
- Email address
- Discord username/ID
- Department
- Designation
- Join date
- Salary details (confidential)

#### Step 2: Link Your Discord Account
Once registered, the HR will link your Discord account to your employee profile using your Discord ID.

#### Step 3: Verify Registration
Use the `/profile` command to verify your registration:
```
/profile
```

If registered correctly, you'll see your employee profile with all details.

### First-Time Setup Checklist

- [ ] Discord account linked to employee profile
- [ ] Correct department assigned
- [ ] Correct designation assigned
- [ ] Manager assigned (for leave approvals)
- [ ] Leave balances initialized
- [ ] Salary structure configured

---

## 5. Employee Commands

### 5.1 Attendance Commands

#### `/signin` - Clock In
Start your workday by signing in.

```
/signin
```

**Response:**
```
✅ Signed In Successfully!
━━━━━━━━━━━━━━━━━━━━━
👤 Employee: John Doe
🕐 Sign In Time: 09:00 AM
📅 Date: February 4, 2026
💼 Status: On Time
━━━━━━━━━━━━━━━━━━━━━
Have a productive day! 🚀
```

**Notes:**
- You can only sign in once per day
- Late sign-ins are automatically tracked
- Sign-in time is based on company timezone

#### `/signout` - Clock Out
End your workday by signing out.

```
/signout
```

**Options:**
- `notes` (optional) - Add notes about your day

**Example:**
```
/signout notes:Completed the API integration task
```

**Response:**
```
✅ Signed Out Successfully!
━━━━━━━━━━━━━━━━━━━━━
👤 Employee: John Doe
🕐 Sign Out Time: 06:00 PM
📅 Date: February 4, 2026
⏱️ Work Hours: 9h 0m
💼 Status: Full Day
━━━━━━━━━━━━━━━━━━━━━
Great work today! See you tomorrow! 👋
```

#### `/status` - Today's Status
Check your attendance status for today.

```
/status
```

**Response:**
```
📊 Today's Attendance Status
━━━━━━━━━━━━━━━━━━━━━
👤 Employee: John Doe
📅 Date: February 4, 2026
🕐 Sign In: 09:00 AM
🕐 Sign Out: Not yet
⏱️ Hours Worked: 5h 30m (ongoing)
💼 Status: Working
━━━━━━━━━━━━━━━━━━━━━
```

#### `/attendance` - View History
View your attendance history.

```
/attendance
```

**Options:**
- `month` - Month (1-12)
- `year` - Year

**Example:**
```
/attendance month:2 year:2026
```

**Response:**
```
📅 Attendance Report - February 2026
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📊 Summary:
• Working Days: 20
• Days Present: 18
• Days Absent: 1
• Leaves Taken: 1
• Late Arrivals: 2
• Total Hours: 162h

📋 Daily Breakdown:
┌────────┬─────────┬─────────┬────────┐
│  Date  │ Sign In │Sign Out │ Hours  │
├────────┼─────────┼─────────┼────────┤
│ Feb 01 │ 09:00   │ 18:00   │ 9h 0m  │
│ Feb 02 │ 09:15   │ 18:30   │ 9h 15m │
│ Feb 03 │  LEAVE  │  LEAVE  │   -    │
│ Feb 04 │ 09:00   │   -     │ 5h 30m │
└────────┴─────────┴─────────┴────────┘
```

---

### 5.2 Leave Commands

#### `/leave apply` - Apply for Leave
Submit a leave request.

```
/leave apply
```

**Options:**
- `type` - Leave type (annual, sick, casual, unpaid, maternity, paternity, bereavement, other)
- `start_date` - Start date (YYYY-MM-DD)
- `end_date` - End date (YYYY-MM-DD)
- `reason` - Reason for leave

**Example:**
```
/leave apply type:annual start_date:2026-02-10 end_date:2026-02-12 reason:Family vacation
```

**Response:**
```
📝 Leave Request Submitted
━━━━━━━━━━━━━━━━━━━━━
📋 Request ID: LR-2026-0234
👤 Employee: John Doe
📅 Type: Annual Leave
📆 Duration: Feb 10 - Feb 12, 2026 (3 days)
📝 Reason: Family vacation
⏳ Status: Pending Approval
👨‍💼 Approver: Jane Smith (Manager)
━━━━━━━━━━━━━━━━━━━━━
Your manager has been notified.
```

#### `/leave balance` - Check Leave Balance
View your remaining leave balance.

```
/leave balance
```

**Response:**
```
📊 Leave Balance - 2026
━━━━━━━━━━━━━━━━━━━━━
👤 Employee: John Doe

┌─────────────┬───────┬──────┬───────────┐
│ Leave Type  │ Total │ Used │ Available │
├─────────────┼───────┼──────┼───────────┤
│ Annual      │  20   │   5  │    15     │
│ Sick        │  10   │   2  │     8     │
│ Casual      │   5   │   1  │     4     │
│ Unpaid      │   ∞   │   0  │     ∞     │
└─────────────┴───────┴──────┴───────────┘

📅 Year: 2026
🔄 Next Reset: January 1, 2027
```

#### `/leave history` - View Leave History
View your leave request history.

```
/leave history
```

**Options:**
- `status` - Filter by status (pending, approved, rejected, cancelled)

**Response:**
```
📋 Leave History
━━━━━━━━━━━━━━━━━━━━━

1️⃣ LR-2026-0234
   📅 Feb 10-12, 2026 (3 days)
   📋 Annual Leave
   ⏳ Status: Pending
   
2️⃣ LR-2026-0198
   📅 Jan 15, 2026 (1 day)
   📋 Sick Leave
   ✅ Status: Approved
   
3️⃣ LR-2026-0156
   📅 Jan 5-6, 2026 (2 days)
   📋 Casual Leave
   ✅ Status: Approved
```

#### `/leave cancel` - Cancel Leave Request
Cancel a pending leave request.

```
/leave cancel request_id:LR-2026-0234
```

---

### 5.3 Work Updates

#### `/update` - Submit Daily Update
Log your daily work progress.

```
/update
```

A modal will open for you to enter:
- **Tasks Completed** - What you finished today
- **Tasks In Progress** - What you're working on
- **Blockers** (optional) - Any obstacles
- **Tomorrow's Plan** (optional) - What you'll do next

**Example Update:**
```
✅ Tasks Completed:
- Completed user authentication module
- Fixed 3 bugs in the payment gateway
- Code review for PR #234

🔄 In Progress:
- Working on dashboard analytics
- Database optimization

🚧 Blockers:
- Waiting for API documentation from vendor

📋 Tomorrow's Plan:
- Complete dashboard analytics
- Start unit testing
```

#### `/myupdates` - View Your Updates
View your submitted work updates.

```
/myupdates
```

**Options:**
- `days` - Number of days to show (default: 7)

---

### 5.4 Payroll Commands

#### `/payslip` - Get Payslip
Receive your payslip via DM (Direct Message).

```
/payslip
```

**Options:**
- `month` - Month (1-12)
- `year` - Year

**Example:**
```
/payslip month:1 year:2026
```

**Response (sent via DM):**
```
💰 Payslip - January 2026
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

👤 Employee: John Doe
🆔 Employee ID: EMP-2024-001
💼 Department: Engineering
📋 Designation: Senior Developer

💵 EARNINGS
├─ Basic Salary:     $5,000.00
├─ House Allowance:  $1,000.00
├─ Transport:          $300.00
├─ Medical:            $200.00
└─ Overtime:           $150.00
───────────────────────────────
   Gross Earnings:   $6,650.00

💸 DEDUCTIONS
├─ Tax:              $1,000.00
├─ Health Insurance:   $200.00
├─ Provident Fund:     $500.00
└─ Late Deduction:       $0.00
───────────────────────────────
   Total Deductions: $1,700.00

═══════════════════════════════
   NET SALARY:       $4,950.00
═══════════════════════════════

📅 Pay Period: Jan 1 - Jan 31, 2026
💳 Payment Date: Feb 5, 2026
🏦 Payment Method: Bank Transfer
```

---

### 5.5 General Commands

#### `/help` - Get Help
View all available commands.

```
/help
```

**Options:**
- `category` - Filter by category (attendance, leave, payroll, updates, general)

#### `/profile` - View Profile
View your employee profile.

```
/profile
```

**Response:**
```
👤 Employee Profile
━━━━━━━━━━━━━━━━━━━━━

📋 Basic Information
├─ Name: John Doe
├─ Employee ID: EMP-2024-001
├─ Email: john.doe@company.com
├─ Phone: +1-234-567-8900
└─ Discord: @johndoe

💼 Work Details
├─ Department: Engineering
├─ Designation: Senior Developer
├─ Manager: Jane Smith
├─ Join Date: Jan 15, 2024
└─ Employment Type: Full-time

📊 Statistics
├─ Days Present (This Month): 18
├─ Leaves Available: 27
└─ Work Updates (This Week): 5
```

---

## 6. Manager Commands

Managers have all employee commands plus additional team management features.

### 6.1 Team Updates

#### `/teamupdates` - View Team Updates
View work updates from your team members.

```
/teamupdates
```

**Options:**
- `employee` - Specific employee (optional)
- `days` - Number of days (default: 7)

**Response:**
```
📊 Team Updates - Last 7 Days
━━━━━━━━━━━━━━━━━━━━━━━━━━━━

👤 Alice Johnson - Feb 4, 2026
✅ Completed: UI redesign for homepage
🔄 In Progress: Mobile responsiveness
🚧 Blockers: None

👤 Bob Smith - Feb 4, 2026
✅ Completed: API endpoints for user module
🔄 In Progress: Testing and documentation
🚧 Blockers: Waiting for database access

👤 Carol Davis - Feb 4, 2026
✅ Completed: Bug fixes for release 2.1
🔄 In Progress: Performance optimization
🚧 Blockers: Need server access
```

### 6.2 Leave Approvals

Managers receive DM notifications when team members apply for leave. They can approve/reject via buttons or commands.

#### Approve via Button
When notified, click the ✅ **Approve** or ❌ **Reject** button.

#### Approve via Command
```
/leave approve request_id:LR-2026-0234
```

#### Reject via Command
```
/leave reject request_id:LR-2026-0234 reason:Project deadline conflicts
```

---

## 7. HR Commands

HR staff have access to comprehensive employee and organization management.

### 7.1 Employee Management

#### `/employee add` - Add New Employee
Register a new employee in the system.

```
/employee add
```

A modal will open to collect:
- Full Name
- Email
- Phone
- Department
- Designation
- Join Date
- Employment Type
- Salary Details

#### `/employee view` - View Employee Details
```
/employee view employee:@johndoe
```

#### `/employee edit` - Edit Employee
```
/employee edit employee:@johndoe
```

#### `/employee deactivate` - Deactivate Employee
```
/employee deactivate employee:@johndoe reason:Resigned
```

#### `/employee list` - List All Employees
```
/employee list
```

**Options:**
- `department` - Filter by department
- `status` - Filter by status (active, inactive)

---

### 7.2 Attendance Management

#### `/hr-attendance view` - View Employee Attendance
```
/hr-attendance view employee:@johndoe month:2 year:2026
```

#### `/hr-attendance correct` - Correct Attendance
Fix incorrect attendance records.

```
/hr-attendance correct employee:@johndoe date:2026-02-03 signin:09:00 signout:18:00 reason:System error
```

#### `/hr-attendance mark-absent` - Mark Absence
```
/hr-attendance mark-absent employee:@johndoe date:2026-02-03 type:unexcused
```

#### `/hr-attendance report` - Generate Report
```
/hr-attendance report month:2 year:2026
```

---

### 7.3 Leave Management

#### `/hr-leave view` - View All Leave Requests
```
/hr-leave view
```

**Options:**
- `status` - pending, approved, rejected
- `employee` - Specific employee
- `department` - Filter by department

#### `/hr-leave approve` - Approve Leave
```
/hr-leave approve request_id:LR-2026-0234
```

#### `/hr-leave reject` - Reject Leave
```
/hr-leave reject request_id:LR-2026-0234 reason:Insufficient leave balance
```

#### `/hr-leave adjust` - Adjust Leave Balance
```
/hr-leave adjust employee:@johndoe type:annual adjustment:5 reason:Carry forward from last year
```

---

### 7.4 Payroll Management

#### `/hr-payroll process` - Process Payroll
Process monthly payroll for all employees or a specific department.

```
/hr-payroll process month:2 year:2026
```

**Options:**
- `department` - Specific department
- `preview` - Preview without processing

#### `/hr-payroll view` - View Payroll Details
```
/hr-payroll view month:2 year:2026
```

#### `/hr-payroll adjust` - Salary Adjustment
```
/hr-payroll adjust employee:@johndoe type:bonus amount:500 reason:Performance bonus
```

**Adjustment Types:**
- `bonus` - Add bonus
- `deduction` - Add deduction
- `allowance` - Add allowance
- `overtime` - Add overtime pay

---

### 7.5 Reports

#### `/report generate` - Generate Reports
```
/report generate type:attendance month:2 year:2026
```

**Report Types:**
- `attendance` - Attendance summary
- `leave` - Leave utilization
- `payroll` - Payroll summary
- `employee` - Employee statistics
- `department` - Department-wise analysis

---

### 7.6 Announcements

#### `/announce` - Make Announcement
```
/announce
```

**Options:**
- `channel` - Target channel
- `type` - info, warning, celebration, urgent
- `mention` - @everyone, @here, specific role

A modal will open for the announcement content.

---

## 8. Admin Commands

Admins have full system access including configuration.

### 8.1 System Settings

#### `/settings view` - View Settings
```
/settings view
```

#### `/settings update` - Update Settings
```
/settings update setting:work_start_time value:09:00
```

**Available Settings:**

| Setting | Description | Default |
|---------|-------------|---------|
| `work_start_time` | Standard work start time | 09:00 |
| `work_end_time` | Standard work end time | 18:00 |
| `late_threshold_minutes` | Minutes after which sign-in is late | 15 |
| `half_day_hours` | Minimum hours for half day | 4 |
| `full_day_hours` | Minimum hours for full day | 8 |
| `overtime_threshold` | Hours after which overtime starts | 8 |
| `annual_leave_days` | Default annual leave days | 20 |
| `sick_leave_days` | Default sick leave days | 10 |
| `casual_leave_days` | Default casual leave days | 5 |
| `leave_carry_forward` | Allow leave carry forward | true |
| `max_carry_forward_days` | Maximum days to carry forward | 5 |
| `notification_channel` | Channel for HR notifications | #hr-notifications |
| `attendance_channel` | Channel for attendance logs | #attendance |
| `announcement_channel` | Channel for announcements | #announcements |

### 8.2 Department Management

#### `/settings departments add` - Add Department
```
/settings departments add name:Marketing code:MKT head:@johndoe
```

#### `/settings departments edit` - Edit Department
```
/settings departments edit department:Engineering head:@newhead
```

#### `/settings departments remove` - Remove Department
```
/settings departments remove department:OldDepartment
```

### 8.3 Holiday Management

#### `/settings holidays add` - Add Holiday
```
/settings holidays add name:Christmas date:2026-12-25 type:public
```

**Holiday Types:**
- `public` - Public holiday (all employees off)
- `optional` - Optional holiday
- `restricted` - Restricted holiday (specific departments)

#### `/settings holidays list` - List Holidays
```
/settings holidays list year:2026
```

#### `/settings holidays remove` - Remove Holiday
```
/settings holidays remove date:2026-12-25
```

---

## 9. Admin Panel (Web Interface)

The Admin Panel provides a graphical interface for HR and Admin users.

### 9.1 Accessing the Panel

**URL:** `http://localhost:5173` (development)

**Default Login:**
- Email: `admin@company.com`
- Password: `Admin@123`

> ⚠️ **Important:** Change the default password immediately after first login!

### 9.2 Dashboard

The dashboard provides an overview of:

- **Today's Statistics**
  - Employees present/absent
  - Pending leave requests
  - Pending work updates

- **Quick Actions**
  - Process payroll
  - Approve leaves
  - Add employee

- **Charts & Graphs**
  - Attendance trends
  - Leave utilization
  - Department distribution

### 9.3 Employees Module

**Features:**
- View all employees in a data table
- Add new employees
- Edit employee details
- View employee profiles
- Deactivate/Reactivate employees
- Export employee list to CSV/Excel

**Filters:**
- Department
- Status (Active/Inactive)
- Employment Type
- Search by name/email/ID

### 9.4 Attendance Module

**Features:**
- View daily attendance
- Monthly attendance calendar
- Correct attendance records
- Mark manual attendance
- Export attendance reports

**Reports:**
- Daily attendance summary
- Monthly attendance report
- Late arrivals report
- Absenteeism report

### 9.5 Leave Module

**Features:**
- View all leave requests
- Approve/Reject leaves
- Adjust leave balances
- Configure leave policies
- Leave calendar view

**Filters:**
- Status (Pending/Approved/Rejected)
- Leave Type
- Department
- Date Range

### 9.6 Payroll Module

**Features:**
- Process monthly payroll
- View payroll history
- Generate payslips
- Salary adjustments
- Tax calculations
- Export payroll data

**Actions:**
- Preview payroll before processing
- Bulk process by department
- Individual salary adjustments
- Download payslips (PDF)

### 9.7 Settings Module

**Sections:**

1. **General Settings**
   - Company name
   - Timezone
   - Work hours

2. **Leave Settings**
   - Leave types
   - Leave quotas
   - Carry forward rules

3. **Payroll Settings**
   - Pay schedule
   - Tax rates
   - Allowance types
   - Deduction types

4. **Notification Settings**
   - Email notifications
   - Discord channels
   - Reminder schedules

5. **Departments**
   - Add/Edit departments
   - Assign department heads

6. **Designations**
   - Add/Edit designations
   - Set designation levels

7. **Holidays**
   - Add/Edit holidays
   - Holiday calendar

### 9.8 Reports Module

**Available Reports:**

| Report | Description |
|--------|-------------|
| Attendance Summary | Monthly attendance statistics |
| Leave Utilization | Leave usage by type and department |
| Payroll Summary | Monthly payroll breakdown |
| Employee Directory | Complete employee listing |
| Department Analysis | Department-wise statistics |
| Late Arrivals | Employees with frequent late arrivals |
| Overtime Report | Overtime hours by employee |
| Annual Summary | Year-end comprehensive report |

**Export Options:**
- PDF
- Excel
- CSV

---

## 10. Notifications & Reminders

The bot sends automated notifications for various events.

### 10.1 Daily Notifications

| Time | Notification | Recipients |
|------|-------------|------------|
| 8:45 AM | Sign-in reminder | All employees |
| 5:45 PM | Sign-out reminder | Signed-in employees |
| 6:00 PM | Work update reminder | All employees |
| 9:00 AM | Birthday wishes | Birthday person + All |
| 9:00 AM | Anniversary wishes | Anniversary person + All |

### 10.2 Event-Based Notifications

| Event | Notification | Recipients |
|-------|-------------|------------|
| Leave Applied | Approval request | Manager |
| Leave Approved | Confirmation | Employee |
| Leave Rejected | Notification with reason | Employee |
| Payslip Generated | Payslip details | Employee (via DM) |
| New Employee | Welcome message | New employee + HR channel |
| Employee Deactivated | Notification | HR channel |

### 10.3 Notification Channels

Configure these channels in Settings:

```
#hr-notifications  - HR team updates
#attendance       - Daily attendance logs  
#announcements    - Company announcements
#birthdays        - Birthday celebrations
```

---

## 11. Troubleshooting

### Common Issues

#### "You are not registered"
**Problem:** Bot doesn't recognize your Discord account.
**Solution:** Contact HR to register your Discord ID in the system.

#### "Commands not showing"
**Problem:** Slash commands not appearing when typing `/`.
**Solution:** 
1. Wait up to 1 hour for global commands to propagate
2. Try refreshing Discord (Ctrl+R)
3. Check if bot has proper permissions

#### "Missing Permissions"
**Problem:** Bot cannot send messages or DMs.
**Solution:**
1. Ensure bot has required permissions in the channel
2. Enable DMs from server members in your Discord settings

#### "Already signed in"
**Problem:** Cannot sign in again.
**Solution:** You can only sign in once per day. Use `/status` to check current status.

#### "Leave request failed"
**Problem:** Cannot submit leave request.
**Solution:**
1. Check leave balance with `/leave balance`
2. Ensure dates are in correct format (YYYY-MM-DD)
3. Verify you have a manager assigned

### Getting Help

1. **Discord:** Use `/help` command
2. **Admin Panel:** Check the Help section
3. **HR Contact:** Reach out to your HR administrator

---

## 12. FAQ

### General

**Q: Can I use the bot from multiple servers?**
A: No, the bot is configured for a single server (guild).

**Q: Is my salary information visible to others?**
A: No, payslips are sent via DM only. Only HR/Admin can view salary data.

**Q: Can I edit my work update after submitting?**
A: Yes, you can submit a new update for the same day which will replace the previous one.

### Attendance

**Q: What if I forget to sign out?**
A: Contact HR to manually correct your attendance record.

**Q: Does the bot track location?**
A: No, the bot only tracks time. Location tracking is not supported.

**Q: What counts as "late"?**
A: Signing in after the configured grace period (default: 15 minutes after work start time).

### Leave

**Q: How long does leave approval take?**
A: Depends on your manager. They receive instant notification and can approve via Discord.

**Q: Can I cancel an approved leave?**
A: No, only pending leaves can be cancelled. Contact HR for approved leave cancellation.

**Q: Do unused leaves carry forward?**
A: Depends on company policy. Check with HR or settings.

### Payroll

**Q: When is payroll processed?**
A: Typically at month-end. HR will announce the exact date.

**Q: How do I report a payslip discrepancy?**
A: Contact HR immediately with the specific issue.

**Q: Can I access old payslips?**
A: Yes, use `/payslip month:X year:YYYY` to get any past payslip.

---

## Quick Reference Card

### Employee Commands
```
/signin              - Clock in
/signout             - Clock out
/status              - Today's status
/attendance          - View history
/leave apply         - Apply for leave
/leave balance       - Check balance
/leave history       - View requests
/leave cancel        - Cancel request
/update              - Submit work update
/myupdates           - View my updates
/payslip             - Get payslip (DM)
/profile             - View profile
/help                - Get help
```

### Manager Commands
```
/teamupdates         - View team updates
/leave approve       - Approve leave
/leave reject        - Reject leave
```

### HR Commands
```
/employee add        - Add employee
/employee view       - View employee
/employee edit       - Edit employee
/employee list       - List employees
/hr-attendance view  - View attendance
/hr-attendance correct - Fix attendance
/hr-leave view       - View all leaves
/hr-leave adjust     - Adjust balance
/hr-payroll process  - Process payroll
/hr-payroll view     - View payroll
/report generate     - Generate reports
/announce            - Make announcement
```

### Admin Commands
```
/settings view       - View settings
/settings update     - Update settings
/settings departments - Manage departments
/settings holidays   - Manage holidays
```

---

## Version History

| Version | Date | Changes |
|---------|------|---------|
| 1.0.0 | Feb 2026 | Initial release |

---

## Support

For technical support or feature requests:
- **Email:** support@yourcompany.com
- **Discord:** Contact #help-desk channel
- **Admin Panel:** Submit a support ticket

---

*HR Payroll Discord Bot - Making HR Management Simple* 🚀
