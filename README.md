- Discord HR Payroll Bot
An advanced, production-ready Discord bot designed to automate internal Human Resource (HR) operations, attendance logging, leave tracking, payroll management, and corporate announcements directly within your Discord server.


- Tester: @Server Members

- System Overview & Core Modules
The system manages a suite of 49 unique slash commands built into a strict role-based access hierarchy:

- Attendance & Status: Real-time clock-in (/signin) and clock-out (/signout) with custom notes. The system automatically computes daily work hours and flags late arrivals based on your custom grace periods.

- Leave Management Workflow: Supports automated leave balance verification and application via interactive date-pickers. Features a multi-step manager workflow for quick approvals or rejections directly within Discord channels.

- Daily Work Updates: Employees can log their daily project focus and progress transparently. Managers can monitor sub-team productivity timelines at a glance.

- Payroll & Payslips: HR Admins can generate batch payroll files, track organizational tax structures, and automatically securely DM individual confidential payslips to workers.

- Automated Corporate Announcements: Features structured engines to announce company holidays, celebrate birthdays, blast general updates, or cleanly onboard new hires.

- Detailed Command Reference & User Manual
For the complete list of all 49 slash commands, step-by-step usage workflows, permission setups, parameter definitions, and response examples, please refer to our official documentation:


Read the Full HR Payroll Bot User Manual Here - https://docs.google.com/spreadsheets/d/1pXkyeEvBgulAdBdqWsZ5rpYHVihZaYPo6GXAVjlMxSU/edit?gid=0#gid=0


Administrative Quick-Start
To set up the bot's core rules on your server, server owners can use the /settings module:

/settings work-hours: Configure baseline schedule structures (e.g., 09:00 to 18:00).
/settings grace-period: Set the allowed late/early buffer minutes.
/settings set-channel: Route operational alerts and HR logs to specific private staff channels.
/settings set-role: Map your server's custom Discord roles to the bot's internal permission layers.
