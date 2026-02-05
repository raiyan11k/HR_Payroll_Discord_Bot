import { useState, useEffect } from 'react';
import {
  CheckIcon,
  XMarkIcon,
  EyeIcon,
  FunnelIcon,
} from '@heroicons/react/24/outline';
import { leaveApi } from '../../services/api';
import { handleApiError, showSuccess } from '../../utils/toastManager';
import { format } from 'date-fns';

export default function Leaves() {
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('pending');
  const [selectedLeave, setSelectedLeave] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0 });

  useEffect(() => {
    loadLeaves();
  }, [filter, pagination.page]);

  const loadLeaves = async () => {
    setLoading(true);
    try {
      const params = {
        page: pagination.page,
        limit: pagination.limit,
        status: filter !== 'all' ? filter : undefined,
      };
      const response = await leaveApi.getAll(params);
      // Handle nested response: { success, data: { leaves, pagination } }
      const result = response.data?.data || response.data;
      const leavesData = result?.leaves || result || [];
      setLeaves(Array.isArray(leavesData) ? leavesData : []);
      setPagination(prev => ({
        ...prev,
        total: result?.pagination?.total || 0,
      }));
    } catch (error) {
      console.error('Leave error:', error);
      if (!error.silent && !error.isNetworkError) {
        handleApiError(error, 'Failed to load leave requests');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (leave) => {
    try {
      await leaveApi.approve(leave.requestId || leave._id, { comments: '' });
      showSuccess('Leave approved successfully');
      loadLeaves();
    } catch (error) {
      handleApiError(error, 'Failed to approve leave');
    }
  };

  const handleReject = async (leave) => {
    const reason = prompt('Please provide a reason for rejection:');
    if (!reason) return;

    try {
      await leaveApi.reject(leave.requestId || leave._id, { reason });
      showSuccess('Leave rejected');
      loadLeaves();
    } catch (error) {
      handleApiError(error, 'Failed to reject leave');
    }
  };

  const filters = [
    { id: 'all', name: 'All' },
    { id: 'pending', name: 'Pending' },
    { id: 'approved', name: 'Approved' },
    { id: 'rejected', name: 'Rejected' },
    { id: 'cancelled', name: 'Cancelled' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Leave Management</h1>
        <p className="text-gray-600">Review and manage employee leave requests</p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        {filters.map((f) => (
          <button
            key={f.id}
            onClick={() => {
              setFilter(f.id);
              setPagination(prev => ({ ...prev, page: 1 }));
            }}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              filter === f.id
                ? 'bg-primary-600 text-white'
                : 'bg-white text-gray-600 hover:bg-gray-50 border'
            }`}
          >
            {f.name}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="card overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="table-header">Request ID</th>
                <th className="table-header">Employee</th>
                <th className="table-header">Type</th>
                <th className="table-header">Duration</th>
                <th className="table-header">Days</th>
                <th className="table-header">Status</th>
                <th className="table-header text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {loading ? (
                <tr>
                  <td colSpan={7} className="text-center py-12">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600 mx-auto"></div>
                  </td>
                </tr>
              ) : leaves.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-gray-500">
                    No leave requests found
                  </td>
                </tr>
              ) : (
                leaves.map((leave) => (
                  <tr key={leave._id} className="hover:bg-gray-50">
                    <td className="table-cell font-medium text-primary-600">
                      {leave.requestId}
                    </td>
                    <td className="table-cell">
                      <div>
                        <p className="font-medium text-gray-900">
                          {leave.employee?.firstName} {leave.employee?.lastName}
                        </p>
                        <p className="text-xs text-gray-500">{leave.employee?.employeeId}</p>
                      </div>
                    </td>
                    <td className="table-cell">
                      <span className="badge-info">
                        {leave.leaveType?.replace('_', ' ').toUpperCase()}
                      </span>
                    </td>
                    <td className="table-cell text-gray-500">
                      <div className="text-sm">
                        <p>{format(new Date(leave.fromDate), 'MMM dd, yyyy')}</p>
                        <p className="text-xs">to {format(new Date(leave.toDate), 'MMM dd, yyyy')}</p>
                      </div>
                    </td>
                    <td className="table-cell text-gray-900 font-medium">
                      {leave.numberOfDays}
                    </td>
                    <td className="table-cell">
                      <span className={`badge-${
                        leave.status === 'approved' ? 'success' :
                        leave.status === 'rejected' ? 'danger' :
                        leave.status === 'cancelled' ? 'gray' : 'warning'
                      }`}>
                        {leave.status?.toUpperCase()}
                      </span>
                    </td>
                    <td className="table-cell text-right">
                      <div className="flex items-center justify-end gap-2">
                        {leave.status === 'pending' && (
                          <>
                            <button
                              onClick={() => handleApprove(leave)}
                              className="p-2 text-green-600 hover:bg-green-50 rounded-lg"
                              title="Approve"
                            >
                              <CheckIcon className="w-5 h-5" />
                            </button>
                            <button
                              onClick={() => handleReject(leave)}
                              className="p-2 text-red-600 hover:bg-red-50 rounded-lg"
                              title="Reject"
                            >
                              <XMarkIcon className="w-5 h-5" />
                            </button>
                          </>
                        )}
                        <button
                          onClick={() => {
                            setSelectedLeave(leave);
                            setShowModal(true);
                          }}
                          className="p-2 text-gray-400 hover:text-gray-600"
                          title="View Details"
                        >
                          <EyeIcon className="w-5 h-5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detail Modal */}
      {showModal && selectedLeave && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black bg-opacity-50">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              Leave Request Details
            </h3>
            <dl className="space-y-3">
              <div className="flex justify-between">
                <dt className="text-gray-500">Request ID</dt>
                <dd className="text-gray-900 font-medium">{selectedLeave.requestId}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">Employee</dt>
                <dd className="text-gray-900">{selectedLeave.employee?.fullName}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">Type</dt>
                <dd className="text-gray-900">{selectedLeave.leaveType?.replace('_', ' ')}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">Duration</dt>
                <dd className="text-gray-900">
                  {format(new Date(selectedLeave.fromDate), 'MMM dd')} - {format(new Date(selectedLeave.toDate), 'MMM dd, yyyy')}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">Days</dt>
                <dd className="text-gray-900">{selectedLeave.numberOfDays}</dd>
              </div>
              <div>
                <dt className="text-gray-500 mb-1">Reason</dt>
                <dd className="text-gray-900 bg-gray-50 p-3 rounded-lg">{selectedLeave.reason}</dd>
              </div>
              {selectedLeave.rejectionReason && (
                <div>
                  <dt className="text-gray-500 mb-1">Rejection Reason</dt>
                  <dd className="text-red-600 bg-red-50 p-3 rounded-lg">{selectedLeave.rejectionReason}</dd>
                </div>
              )}
            </dl>
            <div className="mt-6 flex justify-end gap-3">
              <button
                onClick={() => setShowModal(false)}
                className="btn-secondary"
              >
                Close
              </button>
              {selectedLeave.status === 'pending' && (
                <>
                  <button
                    onClick={() => {
                      handleApprove(selectedLeave);
                      setShowModal(false);
                    }}
                    className="btn-success"
                  >
                    Approve
                  </button>
                  <button
                    onClick={() => {
                      handleReject(selectedLeave);
                      setShowModal(false);
                    }}
                    className="btn-danger"
                  >
                    Reject
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
