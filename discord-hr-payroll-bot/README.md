# HR Payroll Discord Bot 🤖

A comprehensive HR and Payroll management system built with Discord.js, featuring a web-based admin panel. This bot helps organizations manage employee attendance, leave requests, payroll processing, and daily work updates through Discord slash commands.

## ✨ Features

### Discord Bot Commands

#### Employee Commands
- `/signin` - Sign in for the day (office/WFH)
- `/signout` - Sign out for the day
- `/leave apply` - Apply for leave
- `/leave status` - Check leave application status
- `/leave balance` - View remaining leave balance
- `/work-update` - Submit daily work update
- `/attendance` - View attendance history
- `/payslip` - Download payslip

#### Admin/HR Commands
- `/employee lookup` - Look up employee details
- `/employee link` - Link employee to Discord
- `/hr-attendance summary` - View daily attendance summary
- `/hr-attendance mark` - Mark attendance manually
- `/hr-leave pending` - View pending leave requests
- `/hr-leave approve` - Approve leave request
- `/hr-payroll generate` - Generate monthly payroll
- `/hr-payroll approve` - Approve payroll
- `/announce` - Make announcements
- `/settings` - Configure bot settings
- `/report` - Generate reports

### Web Admin Panel
- 📊 Dashboard with real-time statistics
- 👥 Employee management
- 📅 Attendance tracking
- 📝 Leave management
- 💰 Payroll processing
- 🏢 Department management
- 🎉 Holiday calendar
- ⚙️ System settings
- 📈 Report generation

### Automated Notifications
- ⏰ Daily sign-in reminders
- 🔔 Sign-out reminders
- 📋 Work update reminders
- 🎂 Birthday wishes
- 🎊 Work anniversary celebrations
- 💵 Payslip notifications
- 📊 Daily HR summary

## 🛠️ Technology Stack

- **Backend**: Node.js, Express.js
- **Bot Framework**: Discord.js v14
- **Database**: MongoDB with Mongoose
- **Admin Panel**: React 18, Vite, TailwindCSS
- **State Management**: Zustand
- **Authentication**: JWT (Access + Refresh tokens)
- **Scheduling**: node-cron
- **Charts**: Chart.js with react-chartjs-2

## 📁 Project Structure

```
discord-hr-payroll-bot/
├── index.js                    # Main entry point
├── package.json
├── .env.example
├── src/
│   ├── api/                    # REST API
│   │   ├── index.js           # Express server setup
│   │   ├── middleware/        # Auth, validation, error handling
│   │   └── routes/            # API routes
│   ├── discord-bot/           # Discord bot
│   │   ├── index.js          # Bot initialization
│   │   ├── commands/         # Slash commands
│   │   └── events/           # Event handlers
│   ├── notifications/         # Scheduled notifications
│   │   ├── index.js          # Notification manager
│   │   └── handlers/         # Notification handlers
│   └── shared/               # Shared modules
│       ├── config/           # Configuration
│       ├── models/           # Mongoose models
│       ├── services/         # Business logic
│       └── utils/            # Utilities
└── admin-panel/              # React admin panel
    ├── src/
    │   ├── components/       # Reusable components
    │   ├── layouts/          # Page layouts
    │   ├── pages/            # Page components
    │   ├── services/         # API services
    │   └── stores/           # Zustand stores
    └── package.json
```

## 🚀 Getting Started

### Prerequisites

- Node.js 18+
- MongoDB 6+
- Discord Bot Token
- Discord Server with admin permissions

### Environment Setup

1. **Clone the repository**
```bash
git clone <repository-url>
cd discord-hr-payroll-bot
```

2. **Create environment file**
```bash
cp .env.example .env
```

3. **Configure environment variables**
```env
# Discord Configuration
DISCORD_TOKEN=your_bot_token
DISCORD_CLIENT_ID=your_client_id
DISCORD_GUILD_ID=your_guild_id

# MongoDB
MONGODB_URI=mongodb://localhost:27017/hr-payroll-bot

# API Server
PORT=3001
API_URL=http://localhost:3001

# JWT Secrets
JWT_SECRET=your_jwt_secret_key
JWT_REFRESH_SECRET=your_refresh_secret_key

# Environment
NODE_ENV=development
```

### Installation

1. **Install backend dependencies**
```bash
npm install
```

2. **Install admin panel dependencies**
```bash
cd admin-panel
npm install
cd ..
```

### Running the Application

**Development Mode**
```bash
# Start backend (bot + API)
npm run dev

# Start admin panel (separate terminal)
cd admin-panel
npm run dev
```

**Production Mode**
```bash
# Build admin panel
cd admin-panel
npm run build
cd ..

# Start application
npm start
```

### Register Discord Commands

```bash
npm run deploy-commands
```

## 📖 API Documentation

### Authentication
- `POST /api/auth/login` - Login with email/password
- `POST /api/auth/refresh` - Refresh access token
- `POST /api/auth/logout` - Logout

### Employees
- `GET /api/employees` - List all employees
- `GET /api/employees/:id` - Get employee by ID
- `POST /api/employees` - Create employee
- `PUT /api/employees/:id` - Update employee
- `DELETE /api/employees/:id` - Deactivate employee

### Attendance
- `GET /api/attendance` - List attendance records
- `POST /api/attendance/signin` - Sign in
- `POST /api/attendance/signout` - Sign out
- `GET /api/attendance/daily-summary` - Daily summary

### Leave
- `GET /api/leave` - List leave requests
- `POST /api/leave/apply` - Apply for leave
- `PUT /api/leave/:id/approve` - Approve leave
- `PUT /api/leave/:id/reject` - Reject leave
- `GET /api/leave/balance/:employeeId` - Get leave balance

### Payroll
- `GET /api/payroll` - List payroll records
- `POST /api/payroll/generate` - Generate payroll
- `PUT /api/payroll/:id/approve` - Approve payroll
- `PUT /api/payroll/:id/mark-paid` - Mark as paid

## 🔧 Configuration

### Leave Types Configuration
```javascript
// src/shared/config/constants.js
LEAVE_TYPES: {
  casual: { name: 'Casual Leave', annual: 12 },
  sick: { name: 'Sick Leave', annual: 12 },
  earned: { name: 'Earned Leave', annual: 15 },
  unpaid: { name: 'Unpaid Leave', annual: Infinity },
}
```

### Payroll Deductions
- PF (Provident Fund): 12% employee + 12% employer
- ESI: 0.75% employee + 3.25% employer
- Professional Tax: ₹200/month

## 🔒 Security Features

- JWT-based authentication with refresh tokens
- Role-based access control (Super Admin, HR Admin, Manager, Employee)
- Rate limiting on API endpoints
- Input validation with Joi
- Password hashing with bcrypt
- Secure HTTP headers with Helmet

## 📝 License

MIT License - see [LICENSE](LICENSE) for details

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Commit your changes
4. Push to the branch
5. Open a Pull Request

## 📞 Support

For support, create an issue in the repository or contact the maintainers.
