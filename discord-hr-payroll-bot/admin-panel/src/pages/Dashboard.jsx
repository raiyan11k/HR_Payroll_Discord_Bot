import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  UsersIcon,
  ClockIcon,
  CalendarDaysIcon,
  BanknotesIcon,
  ArrowTrendingUpIcon,
  ArrowTrendingDownIcon,
} from '@heroicons/react/24/outline';
import { dashboardApi } from '../services/api';
import { useAuthStore } from '../stores/authStore';
import { handleApiError } from '../utils/toastManager';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
  PointElement,
  LineElement,
} from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
  PointElement,
  LineElement
);

export default function Dashboard() {
  const { user } = useAuthStore();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDashboard();
  }, []);

  const loadDashboard = async () => {
    try {
      const response = await dashboardApi.getHRDashboard();
      setData(response.data.data || response.data);
    } catch (error) {
      console.error('Dashboard error:', error);
      // Only show toast if not a network error (silently fail for connection issues)
      if (!error.silent && !error.isNetworkError) {
        handleApiError(error, 'Failed to load dashboard');
      }
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  // Mock data for charts if no data
  const employees = data?.employees || { total: 0, active: 0, inactive: 0, newThisMonth: 0 };
  const attendance = data?.attendance || { present: 0, absent: 0, onLeave: 0, late: 0 };
  const leaves = data?.leaves || { pending: 0 };

  const attendanceData = {
    labels: ['Present', 'On Leave', 'Absent', 'Late'],
    datasets: [
      {
        data: [
          attendance.present || 0,
          attendance.onLeave || 0,
          attendance.absent || 0,
          attendance.late || 0,
        ],
        backgroundColor: [
          'rgba(16, 185, 129, 0.8)',
          'rgba(245, 158, 11, 0.8)',
          'rgba(239, 68, 68, 0.8)',
          'rgba(59, 130, 246, 0.8)',
        ],
        borderWidth: 0,
      },
    ],
  };

  const weeklyData = {
    labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    datasets: [
      {
        label: 'Present',
        data: [85, 88, 82, 90, 87, 40],
        backgroundColor: 'rgba(16, 185, 129, 0.8)',
      },
      {
        label: 'Absent',
        data: [5, 4, 8, 3, 5, 2],
        backgroundColor: 'rgba(239, 68, 68, 0.8)',
      },
    ],
  };

  const statCards = [
    {
      name: 'Total Employees',
      value: employees.active || 0,
      icon: UsersIcon,
      color: 'bg-blue-500',
      change: `${employees.newThisMonth || 0} new this month`,
      changeType: 'positive',
      link: '/employees',
    },
    {
      name: 'Present Today',
      value: attendance.present || 0,
      icon: ClockIcon,
      color: 'bg-green-500',
      change: employees.active > 0 ? `${Math.round((attendance.present / employees.active) * 100)}%` : '0%',
      changeType: 'positive',
      link: '/attendance',
    },
    {
      name: 'On Leave',
      value: attendance.onLeave || 0,
      icon: CalendarDaysIcon,
      color: 'bg-yellow-500',
      change: `${leaves.pending || 0} pending`,
      changeType: 'neutral',
      link: '/leaves',
    },
    {
      name: 'Late Arrivals',
      value: attendance.late || 0,
      icon: ArrowTrendingDownIcon,
      color: 'bg-red-500',
      change: 'Today',
      changeType: attendance.late > 0 ? 'negative' : 'positive',
      link: '/attendance',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-600">Overview of HR metrics and activities</p>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((stat) => (
          <Link
            key={stat.name}
            to={stat.link}
            className="stat-card group"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm font-medium text-gray-500">{stat.name}</p>
                <p className="mt-2 text-3xl font-bold text-gray-900">{stat.value}</p>
              </div>
              <div className={`${stat.color} p-3 rounded-lg`}>
                <stat.icon className="w-6 h-6 text-white" />
              </div>
            </div>
            <div className="mt-4 flex items-center">
              {stat.changeType === 'positive' ? (
                <ArrowTrendingUpIcon className="w-4 h-4 text-green-500" />
              ) : stat.changeType === 'negative' ? (
                <ArrowTrendingDownIcon className="w-4 h-4 text-red-500" />
              ) : null}
              <span
                className={`ml-1 text-sm ${
                  stat.changeType === 'positive'
                    ? 'text-green-600'
                    : stat.changeType === 'negative'
                    ? 'text-red-600'
                    : 'text-gray-500'
                }`}
              >
                {stat.change}
              </span>
            </div>
          </Link>
        ))}
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Today's Attendance */}
        <div className="card">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Today's Attendance</h3>
          <div className="h-64">
            <Doughnut
              data={attendanceData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                  legend: {
                    position: 'right',
                  },
                },
              }}
            />
          </div>
        </div>

        {/* Weekly Attendance */}
        <div className="card">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Weekly Attendance</h3>
          <div className="h-64">
            <Bar
              data={weeklyData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                  legend: {
                    position: 'top',
                  },
                },
                scales: {
                  x: {
                    stacked: true,
                  },
                  y: {
                    stacked: true,
                    beginAtZero: true,
                  },
                },
              }}
            />
          </div>
        </div>
      </div>

      {/* Quick actions and recent activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Quick Actions */}
        <div className="card">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Quick Actions</h3>
          <div className="space-y-3">
            <Link
              to="/employees"
              className="flex items-center gap-3 p-3 rounded-lg bg-gray-50 hover:bg-gray-100 transition-colors"
            >
              <div className="p-2 bg-blue-100 rounded-lg">
                <UsersIcon className="w-5 h-5 text-blue-600" />
              </div>
              <span className="font-medium text-gray-700">Add New Employee</span>
            </Link>
            <Link
              to="/leaves"
              className="flex items-center gap-3 p-3 rounded-lg bg-gray-50 hover:bg-gray-100 transition-colors"
            >
              <div className="p-2 bg-yellow-100 rounded-lg">
                <CalendarDaysIcon className="w-5 h-5 text-yellow-600" />
              </div>
              <span className="font-medium text-gray-700">Review Leave Requests</span>
            </Link>
            <Link
              to="/payroll"
              className="flex items-center gap-3 p-3 rounded-lg bg-gray-50 hover:bg-gray-100 transition-colors"
            >
              <div className="p-2 bg-green-100 rounded-lg">
                <BanknotesIcon className="w-5 h-5 text-green-600" />
              </div>
              <span className="font-medium text-gray-700">Process Payroll</span>
            </Link>
          </div>
        </div>

        {/* Pending Leave Requests */}
        <div className="card lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900">Pending Leave Requests</h3>
            <Link to="/leaves" className="text-sm text-primary-600 hover:text-primary-700">
              View all
            </Link>
          </div>
          <div className="space-y-3">
            {data?.recentLeaves?.slice(0, 4).map((leave, index) => (
              <div
                key={index}
                className="flex items-center justify-between p-3 rounded-lg bg-gray-50"
              >
                <div>
                  <p className="font-medium text-gray-900">{leave.employee?.fullName || 'Employee'}</p>
                  <p className="text-sm text-gray-500">
                    {leave.leaveType?.replace('_', ' ')} • {leave.numberOfDays} days
                  </p>
                </div>
                <span className="badge-warning">Pending</span>
              </div>
            )) || (
              <p className="text-gray-500 text-center py-4">No pending requests</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
