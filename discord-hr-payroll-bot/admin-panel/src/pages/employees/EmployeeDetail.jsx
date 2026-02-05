import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeftIcon,
  UserCircleIcon,
  PencilIcon,
  TrashIcon,
  BanknotesIcon,
  CalendarDaysIcon,
  ClockIcon,
} from '@heroicons/react/24/outline';
import { employeeApi, attendanceApi, leaveApi } from '../../services/api';
import { handleApiError } from '../../utils/toastManager';
import { format } from 'date-fns';
import EditEmployeeModal from '../../components/employees/EditEmployeeModal';
import DeleteEmployeeModal from '../../components/employees/DeleteEmployeeModal';

export default function EmployeeDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [employee, setEmployee] = useState(null);
  const [attendance, setAttendance] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  useEffect(() => {
    loadEmployee();
  }, [id]);

  const loadEmployee = async () => {
    setLoading(true);
    try {
      const [empRes, attRes, leaveRes] = await Promise.all([
        employeeApi.getById(id),
        // Use /attendance/all endpoint with employeeId filter instead
        attendanceApi.getAll({ employeeId: id, limit: 10 }).catch(() => ({ data: { data: { attendances: [] } } })),
        leaveApi.getAll({ employee: id, limit: 5 }).catch(() => ({ data: { data: [] } })),
      ]);
      
      // Handle nested data structure - API returns { success, data: { employee } }
      const empData = empRes.data?.data?.employee || empRes.data?.employee || empRes.data?.data || empRes.data;
      setEmployee(empData);
      
      // Handle attendance data - /attendance/all returns { data: { attendances } }
      const attData = attRes.data?.data?.attendances || attRes.data?.data?.records || attRes.data?.data || attRes.data || [];
      setAttendance(Array.isArray(attData) ? attData : []);
      
      // Handle leave data
      const leaveData = leaveRes.data?.data?.leaves || leaveRes.data?.data || leaveRes.data || [];
      setLeaves(Array.isArray(leaveData) ? leaveData : []);
    } catch (error) {
      console.error('Failed to load employee:', error);
      if (!error.silent && !error.isNetworkError) {
        handleApiError(error, 'Failed to load employee details');
      }
      navigate('/employees');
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

  if (!employee) {
    return null;
  }

  const tabs = [
    { id: 'overview', name: 'Overview' },
    { id: 'attendance', name: 'Attendance' },
    { id: 'leaves', name: 'Leaves' },
    { id: 'salary', name: 'Salary' },
  ];

  return (
    <div className="space-y-6">
      {/* Back button */}
      <Link
        to="/employees"
        className="inline-flex items-center text-gray-600 hover:text-gray-900"
      >
        <ArrowLeftIcon className="w-5 h-5 mr-2" />
        Back to Employees
      </Link>

      {/* Header */}
      <div className="card">
        <div className="flex flex-col sm:flex-row sm:items-center gap-6">
          <div className="flex-shrink-0">
            <UserCircleIcon className="w-24 h-24 text-gray-300" />
          </div>
          <div className="flex-1">
            <div className="flex items-start justify-between">
              <div>
                <h1 className="text-2xl font-bold text-gray-900">
                  {employee.firstName} {employee.lastName}
                </h1>
                <p className="text-gray-500">{employee.designation?.title || 'Employee'}</p>
                <p className="text-sm text-gray-400 mt-1">{employee.employeeId}</p>
              </div>
              <div className="flex gap-2">
                <button 
                  onClick={() => setShowEditModal(true)}
                  className="btn-secondary"
                >
                  <PencilIcon className="w-4 h-4 mr-2" />
                  Edit
                </button>
                <button 
                  onClick={() => setShowDeleteModal(true)}
                  className="btn-secondary text-red-600 hover:bg-red-50"
                >
                  <TrashIcon className="w-4 h-4 mr-2" />
                  Delete
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 mt-4">
              <span className={employee.isActive ? 'badge-success' : 'badge-danger'}>
                {employee.isActive ? 'Active' : 'Inactive'}
              </span>
              <span className="badge-info">
                {employee.role?.replace('_', ' ').toUpperCase()}
              </span>
              {employee.discordId && (
                <span className="badge bg-indigo-100 text-indigo-800">Discord Linked</span>
              )}
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="mt-6 border-t pt-4">
          <nav className="flex gap-4">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
                  activeTab === tab.id
                    ? 'bg-primary-50 text-primary-700'
                    : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
                }`}
              >
                {tab.name}
              </button>
            ))}
          </nav>
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Personal Information */}
          <div className="card">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Personal Information</h3>
            <dl className="space-y-4">
              <div className="flex justify-between">
                <dt className="text-gray-500">Email</dt>
                <dd className="text-gray-900">{employee.email}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">Phone</dt>
                <dd className="text-gray-900">{employee.phone || 'N/A'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">Date of Birth</dt>
                <dd className="text-gray-900">
                  {employee.dateOfBirth ? format(new Date(employee.dateOfBirth), 'MMM dd, yyyy') : 'N/A'}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">Gender</dt>
                <dd className="text-gray-900 capitalize">{employee.gender || 'N/A'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">Address</dt>
                <dd className="text-gray-900 text-right max-w-[60%]">
                  {employee.address?.city || 'N/A'}
                </dd>
              </div>
            </dl>
          </div>

          {/* Employment Information */}
          <div className="card">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Employment Information</h3>
            <dl className="space-y-4">
              <div className="flex justify-between">
                <dt className="text-gray-500">Department</dt>
                <dd className="text-gray-900">{employee.department?.name || 'N/A'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">Designation</dt>
                <dd className="text-gray-900">{employee.designation?.title || 'N/A'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">Reporting To</dt>
                <dd className="text-gray-900">
                  {employee.reportingManager?.fullName || 'N/A'}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">Join Date</dt>
                <dd className="text-gray-900">
                  {employee.joinDate ? format(new Date(employee.joinDate), 'MMM dd, yyyy') : 'N/A'}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">Employment Type</dt>
                <dd className="text-gray-900 capitalize">
                  {employee.employmentType?.replace('_', ' ') || 'Full Time'}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      )}

      {activeTab === 'attendance' && (
        <div className="card">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Recent Attendance</h3>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="table-header">Date</th>
                  <th className="table-header">Status</th>
                  <th className="table-header">Sign In</th>
                  <th className="table-header">Sign Out</th>
                  <th className="table-header">Hours</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {attendance.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-8 text-gray-500">
                      No attendance records found
                    </td>
                  </tr>
                ) : (
                  attendance.map((record) => (
                    <tr key={record._id}>
                      <td className="table-cell">
                        {format(new Date(record.date), 'MMM dd, yyyy')}
                      </td>
                      <td className="table-cell">
                        <span className={`badge-${
                          record.status === 'present' ? 'success' :
                          record.status === 'absent' ? 'danger' :
                          record.status === 'on_leave' ? 'warning' : 'info'
                        }`}>
                          {record.status?.replace('_', ' ').toUpperCase()}
                        </span>
                      </td>
                      <td className="table-cell text-gray-500">
                        {record.firstSignIn || record.signInTime ? format(new Date(record.firstSignIn || record.signInTime), 'hh:mm a') : '-'}
                      </td>
                      <td className="table-cell text-gray-500">
                        {record.lastSignOut || record.signOutTime ? format(new Date(record.lastSignOut || record.signOutTime), 'hh:mm a') : '-'}
                      </td>
                      <td className="table-cell text-gray-500">
                        {record.effectiveWorkMinutes || record.totalWorkMinutes ? ((record.effectiveWorkMinutes || record.totalWorkMinutes) / 60).toFixed(1) + 'h' : '-'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'leaves' && (
        <div className="card">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Leave Requests</h3>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="table-header">Type</th>
                  <th className="table-header">From</th>
                  <th className="table-header">To</th>
                  <th className="table-header">Days</th>
                  <th className="table-header">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {leaves.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-8 text-gray-500">
                      No leave requests found
                    </td>
                  </tr>
                ) : (
                  leaves.map((leave) => (
                    <tr key={leave._id}>
                      <td className="table-cell font-medium">
                        {leave.leaveType?.replace('_', ' ').toUpperCase()}
                      </td>
                      <td className="table-cell text-gray-500">
                        {format(new Date(leave.fromDate), 'MMM dd, yyyy')}
                      </td>
                      <td className="table-cell text-gray-500">
                        {format(new Date(leave.toDate), 'MMM dd, yyyy')}
                      </td>
                      <td className="table-cell text-gray-500">{leave.numberOfDays}</td>
                      <td className="table-cell">
                        <span className={`badge-${
                          leave.status === 'approved' ? 'success' :
                          leave.status === 'rejected' ? 'danger' :
                          leave.status === 'cancelled' ? 'gray' : 'warning'
                        }`}>
                          {leave.status?.toUpperCase()}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'salary' && (
        <div className="card">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Salary Information</h3>
          {employee.salary ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <dl className="space-y-4">
                <div className="flex justify-between">
                  <dt className="text-gray-500">Basic Salary</dt>
                  <dd className="text-gray-900 font-medium">
                    ₹{employee.salary.basic?.toLocaleString('en-IN')}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-gray-500">HRA</dt>
                  <dd className="text-gray-900">
                    ₹{employee.salary.hra?.toLocaleString('en-IN')}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-gray-500">DA</dt>
                  <dd className="text-gray-900">
                    ₹{employee.salary.da?.toLocaleString('en-IN')}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-gray-500">Other Allowances</dt>
                  <dd className="text-gray-900">
                    ₹{employee.salary.otherAllowances?.toLocaleString('en-IN')}
                  </dd>
                </div>
              </dl>
              <div className="bg-primary-50 rounded-lg p-6">
                <p className="text-sm text-primary-600 mb-2">Monthly CTC</p>
                <p className="text-3xl font-bold text-primary-700">
                  ₹{(
                    (employee.salary.basic || 0) +
                    (employee.salary.hra || 0) +
                    (employee.salary.da || 0) +
                    (employee.salary.otherAllowances || 0)
                  ).toLocaleString('en-IN')}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-gray-500">No salary information available</p>
          )}
        </div>
      )}

      {/* Edit Employee Modal */}
      <EditEmployeeModal
        isOpen={showEditModal}
        onClose={() => setShowEditModal(false)}
        onSuccess={() => {
          loadEmployee();
        }}
        employee={employee}
      />

      {/* Delete Employee Modal */}
      <DeleteEmployeeModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onSuccess={() => {
          navigate('/employees');
        }}
        employee={employee}
      />
    </div>
  );
}
