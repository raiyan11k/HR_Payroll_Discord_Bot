import { useState, useEffect } from 'react';
import {
  CalendarIcon,
  MagnifyingGlassIcon,
  CheckIcon,
  XMarkIcon,
  ClockIcon,
  UserGroupIcon,
  ExclamationTriangleIcon,
} from '@heroicons/react/24/outline';
import { attendanceApi, employeeApi } from '../../services/api';
import { handleApiError, showSuccess } from '../../utils/toastManager';
import { format, startOfMonth, endOfMonth, eachDayOfInterval } from 'date-fns';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';

export default function Attendance() {
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState('daily'); // daily, late, absent
  const [lateArrivals, setLateArrivals] = useState([]);
  const [absentEmployees, setAbsentEmployees] = useState([]);
  const [nameFilter, setNameFilter] = useState('');
  const [markingPresent, setMarkingPresent] = useState(null);

  useEffect(() => {
    loadSummary();
  }, [selectedDate]);

  useEffect(() => {
    if (view === 'late') {
      loadLateArrivals();
    } else if (view === 'absent') {
      loadAbsentEmployees();
    }
  }, [view, selectedDate]);

  const loadSummary = async () => {
    setLoading(true);
    try {
      const response = await attendanceApi.getDailySummary(format(selectedDate, 'yyyy-MM-dd'));
      const data = response.data?.data || response.data;
      setSummary(data);
    } catch (error) {
      console.error('Attendance error:', error);
      if (!error.silent && !error.isNetworkError) {
        handleApiError(error, 'Failed to load attendance summary');
      }
    } finally {
      setLoading(false);
    }
  };

  const loadLateArrivals = async () => {
    try {
      // Get late arrivals from the summary records
      if (summary?.records) {
        const late = summary.records.filter(r => r.isLateArrival);
        setLateArrivals(late);
      } else {
        setLateArrivals([]);
      }
    } catch (error) {
      console.error('Late arrivals error:', error);
    }
  };

  const loadAbsentEmployees = async () => {
    try {
      const response = await attendanceApi.getNotSignedIn();
      const data = response.data?.data || response.data;
      setAbsentEmployees(data.employees || []);
    } catch (error) {
      console.error('Absent employees error:', error);
      if (!error.silent && !error.isNetworkError) {
        handleApiError(error, 'Failed to load absent employees');
      }
    }
  };

  const handleMarkPresent = async (employeeId, employeeName) => {
    setMarkingPresent(employeeId);
    try {
      await attendanceApi.markManual({
        employeeId,
        date: format(selectedDate, 'yyyy-MM-dd'),
        status: 'present',
        reason: `Manually marked present by admin`,
      });
      showSuccess(`${employeeName} marked as present`);
      // Refresh data
      await loadSummary();
      await loadAbsentEmployees();
    } catch (error) {
      console.error('Mark present error:', error);
      handleApiError(error, 'Failed to mark employee as present');
    } finally {
      setMarkingPresent(null);
    }
  };

  const filteredLateArrivals = lateArrivals.filter(record =>
    !nameFilter || 
    record.employee?.fullName?.toLowerCase().includes(nameFilter.toLowerCase()) ||
    record.employee?.employeeId?.toLowerCase().includes(nameFilter.toLowerCase())
  );

  const filteredAbsentEmployees = absentEmployees.filter(emp =>
    !nameFilter ||
    `${emp.firstName} ${emp.lastName}`.toLowerCase().includes(nameFilter.toLowerCase()) ||
    emp.employeeId?.toLowerCase().includes(nameFilter.toLowerCase())
  );

  const statCards = summary ? [
    { name: 'Total Employees', value: summary.totalEmployees || 0, color: 'bg-blue-500' },
    { name: 'Present', value: summary.present || 0, color: 'bg-green-500' },
    { name: 'WFH', value: summary.wfh || 0, color: 'bg-indigo-500' },
    { name: 'On Leave', value: summary.onLeave || 0, color: 'bg-yellow-500' },
    { name: 'Absent', value: summary.absent || 0, color: 'bg-red-500' },
    { name: 'Late Arrivals', value: summary.late || 0, color: 'bg-orange-500' },
  ] : [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Attendance</h1>
          <p className="text-gray-600">Track and manage employee attendance</p>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex rounded-lg border border-gray-300 overflow-hidden">
            <button
              onClick={() => setView('daily')}
              className={`px-4 py-2 text-sm ${
                view === 'daily' ? 'bg-primary-600 text-white' : 'bg-white text-gray-600'
              }`}
            >
              Daily View
            </button>
            <button
              onClick={() => setView('late')}
              className={`px-4 py-2 text-sm ${
                view === 'late' ? 'bg-orange-600 text-white' : 'bg-white text-gray-600'
              }`}
            >
              Late Arrivals
            </button>
            <button
              onClick={() => setView('absent')}
              className={`px-4 py-2 text-sm ${
                view === 'absent' ? 'bg-red-600 text-white' : 'bg-white text-gray-600'
              }`}
            >
              Absent
            </button>
          </div>
        </div>
      </div>

      {/* Date Picker */}
      <div className="card">
        <div className="flex items-center gap-4">
          <CalendarIcon className="w-5 h-5 text-gray-400" />
          <DatePicker
            selected={selectedDate}
            onChange={(date) => setSelectedDate(date)}
            dateFormat="MMMM d, yyyy"
            className="input max-w-xs"
            maxDate={new Date()}
          />
          <button
            onClick={() => setSelectedDate(new Date())}
            className="btn-secondary"
          >
            Today
          </button>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {loading ? (
          Array(6).fill(0).map((_, i) => (
            <div key={i} className="card animate-pulse">
              <div className="h-4 bg-gray-200 rounded w-20 mb-2"></div>
              <div className="h-8 bg-gray-200 rounded w-12"></div>
            </div>
          ))
        ) : (
          statCards.map((stat) => (
            <div key={stat.name} className="stat-card">
              <p className="text-sm text-gray-500">{stat.name}</p>
              <div className="flex items-center gap-2 mt-1">
                <div className={`w-3 h-3 rounded-full ${stat.color}`}></div>
                <span className="text-2xl font-bold text-gray-900">{stat.value}</span>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Filter for Late/Absent views */}
      {(view === 'late' || view === 'absent') && (
        <div className="card">
          <div className="flex items-center gap-4">
            <MagnifyingGlassIcon className="w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Filter by name or ID..."
              value={nameFilter}
              onChange={(e) => setNameFilter(e.target.value)}
              className="input flex-1 max-w-md"
            />
            {nameFilter && (
              <button
                onClick={() => setNameFilter('')}
                className="text-gray-400 hover:text-gray-600"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Late Arrivals Section */}
      {view === 'late' && (
        <div className="card overflow-hidden p-0">
          <div className="px-6 py-4 border-b bg-orange-50">
            <div className="flex items-center gap-3">
              <ClockIcon className="w-6 h-6 text-orange-600" />
              <div>
                <h3 className="font-semibold text-gray-900">
                  Late Arrivals - {format(selectedDate, 'MMMM d, yyyy')}
                </h3>
                <p className="text-sm text-gray-500">{filteredLateArrivals.length} employees arrived late</p>
              </div>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="table-header">Employee</th>
                  <th className="table-header">Sign In Time</th>
                  <th className="table-header">Expected Time</th>
                  <th className="table-header">Late By</th>
                  <th className="table-header">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {filteredLateArrivals.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-12 text-gray-500">
                      {nameFilter ? 'No matching late arrivals found' : 'No late arrivals for this date 🎉'}
                    </td>
                  </tr>
                ) : (
                  filteredLateArrivals.map((record) => (
                    <tr key={record._id} className="hover:bg-orange-50">
                      <td className="table-cell">
                        <div>
                          <p className="font-medium text-gray-900">{record.employee?.fullName}</p>
                          <p className="text-xs text-gray-500">{record.employee?.employeeId}</p>
                        </div>
                      </td>
                      <td className="table-cell">
                        <span className="text-red-600 font-medium">
                          {record.signInTime ? format(new Date(record.signInTime), 'hh:mm a') : '-'}
                        </span>
                      </td>
                      <td className="table-cell text-gray-500">09:00 AM</td>
                      <td className="table-cell">
                        <span className="badge-warning">
                          {record.lateMinutes || Math.round((new Date(record.signInTime).getHours() * 60 + new Date(record.signInTime).getMinutes()) - (9 * 60))} mins
                        </span>
                      </td>
                      <td className="table-cell text-gray-500 max-w-xs truncate">
                        {record.remarks || record.signInNote || '-'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Absent Employees Section */}
      {view === 'absent' && (
        <div className="card overflow-hidden p-0">
          <div className="px-6 py-4 border-b bg-red-50">
            <div className="flex items-center gap-3">
              <ExclamationTriangleIcon className="w-6 h-6 text-red-600" />
              <div>
                <h3 className="font-semibold text-gray-900">
                  Absent Employees - {format(selectedDate, 'MMMM d, yyyy')}
                </h3>
                <p className="text-sm text-gray-500">{filteredAbsentEmployees.length} employees haven't signed in</p>
              </div>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="table-header">Employee</th>
                  <th className="table-header">Department</th>
                  <th className="table-header">Status</th>
                  <th className="table-header">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {filteredAbsentEmployees.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="text-center py-12 text-gray-500">
                      {nameFilter ? 'No matching absent employees found' : 'All employees have signed in 🎉'}
                    </td>
                  </tr>
                ) : (
                  filteredAbsentEmployees.map((emp) => (
                    <tr key={emp._id} className="hover:bg-red-50">
                      <td className="table-cell">
                        <div>
                          <p className="font-medium text-gray-900">{emp.firstName} {emp.lastName}</p>
                          <p className="text-xs text-gray-500">{emp.employeeId}</p>
                        </div>
                      </td>
                      <td className="table-cell text-gray-500">
                        {emp.department?.name || '-'}
                      </td>
                      <td className="table-cell">
                        <span className="badge-danger">Not Signed In</span>
                      </td>
                      <td className="table-cell">
                        <button
                          onClick={() => handleMarkPresent(emp._id, `${emp.firstName} ${emp.lastName}`)}
                          disabled={markingPresent === emp._id}
                          className="btn-primary text-sm py-1 px-3 disabled:opacity-50"
                        >
                          {markingPresent === emp._id ? (
                            <span className="flex items-center gap-2">
                              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                              Marking...
                            </span>
                          ) : (
                            <span className="flex items-center gap-2">
                              <CheckIcon className="w-4 h-4" />
                              Mark Present
                            </span>
                          )}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Attendance Details Table (Daily View) */}
      {view === 'daily' && (
      <div className="card overflow-hidden p-0">
        <div className="px-6 py-4 border-b bg-gray-50">
          <h3 className="font-semibold text-gray-900">
            Attendance Records - {format(selectedDate, 'MMMM d, yyyy')}
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="table-header">Employee</th>
                <th className="table-header">Status</th>
                <th className="table-header">Sign In</th>
                <th className="table-header">Sign Out</th>
                <th className="table-header">Hours Worked</th>
                <th className="table-header">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {loading ? (
                <tr>
                  <td colSpan={6} className="text-center py-12">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600 mx-auto"></div>
                  </td>
                </tr>
              ) : !summary?.records?.length ? (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-gray-500">
                    No attendance records for this date
                  </td>
                </tr>
              ) : (
                summary.records.map((record) => (
                  <tr key={record._id} className="hover:bg-gray-50">
                    <td className="table-cell">
                      <div>
                        <p className="font-medium text-gray-900">{record.employee?.fullName}</p>
                        <p className="text-xs text-gray-500">{record.employee?.employeeId}</p>
                      </div>
                    </td>
                    <td className="table-cell">
                      <span className={`badge-${
                        record.status === 'present' ? 'success' :
                        record.status === 'absent' ? 'danger' :
                        record.status === 'work_from_home' ? 'info' :
                        record.status === 'on_leave' ? 'warning' : 'gray'
                      }`}>
                        {record.status?.replace('_', ' ').toUpperCase()}
                      </span>
                    </td>
                    <td className="table-cell text-gray-500">
                      {record.signInTime ? (
                        <div>
                          <span>{format(new Date(record.signInTime), 'hh:mm a')}</span>
                          {record.isLateArrival && (
                            <span className="ml-2 text-xs text-red-500">Late</span>
                          )}
                        </div>
                      ) : '-'}
                    </td>
                    <td className="table-cell text-gray-500">
                      {record.signOutTime ? (
                        <div>
                          <span>{format(new Date(record.signOutTime), 'hh:mm a')}</span>
                          {record.isEarlyDeparture && (
                            <span className="ml-2 text-xs text-orange-500">Early</span>
                          )}
                        </div>
                      ) : '-'}
                    </td>
                    <td className="table-cell text-gray-500">
                      {record.totalWorkMinutes ? (
                        <span>{(record.totalWorkMinutes / 60).toFixed(1)} hours</span>
                      ) : '-'}
                    </td>
                    <td className="table-cell text-gray-500 max-w-xs truncate">
                      {record.remarks || '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}
    </div>
  );
}
