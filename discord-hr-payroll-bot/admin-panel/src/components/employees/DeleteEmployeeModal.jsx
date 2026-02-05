import { useState } from 'react';
import { ExclamationTriangleIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { employeeApi } from '../../services/api';
import { showSuccess, showError, handleApiError } from '../../utils/toastManager';

export default function DeleteEmployeeModal({ isOpen, onClose, onSuccess, employee }) {
  const [loading, setLoading] = useState(false);
  const [confirmText, setConfirmText] = useState('');

  const handleDelete = async () => {
    if (confirmText !== 'DELETE') {
      showError('Please type DELETE to confirm');
      return;
    }

    setLoading(true);
    try {
      await employeeApi.delete(employee._id);
      showSuccess('Employee deleted successfully');
      onSuccess?.();
      onClose();
    } catch (error) {
      console.error('Error deleting employee:', error);
      if (!error.silent && !error.isNetworkError) {
        handleApiError(error, 'Failed to delete employee');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDeactivate = async () => {
    setLoading(true);
    try {
      await employeeApi.deactivate(employee._id, { reason: 'Deactivated by admin' });
      showSuccess('Employee deactivated successfully');
      onSuccess?.();
      onClose();
    } catch (error) {
      console.error('Error deactivating employee:', error);
      if (!error.silent && !error.isNetworkError) {
        handleApiError(error, 'Failed to deactivate employee');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setConfirmText('');
    onClose();
  };

  if (!isOpen || !employee) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex min-h-screen items-center justify-center px-4 pt-4 pb-20 text-center sm:block sm:p-0">
        <div className="fixed inset-0 bg-gray-500 bg-opacity-75 transition-opacity" onClick={handleClose} />

        <span className="hidden sm:inline-block sm:h-screen sm:align-middle">&#8203;</span>

        <div className="relative inline-block transform overflow-hidden rounded-lg bg-white text-left align-bottom shadow-xl transition-all sm:my-8 sm:w-full sm:max-w-lg sm:align-middle">
          <div className="bg-white px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full bg-red-100">
                <ExclamationTriangleIcon className="h-6 w-6 text-red-600" />
              </div>
              <div className="flex-1">
                <div className="flex items-start justify-between">
                  <h3 className="text-lg font-semibold text-gray-900">Delete Employee</h3>
                  <button onClick={handleClose} className="text-gray-400 hover:text-gray-600">
                    <XMarkIcon className="h-5 w-5" />
                  </button>
                </div>
                <div className="mt-2">
                  <p className="text-sm text-gray-500">
                    Are you sure you want to delete <span className="font-semibold text-gray-900">{employee.firstName} {employee.lastName}</span>?
                  </p>
                  <p className="text-sm text-gray-500 mt-1">
                    Employee ID: <span className="font-mono text-gray-700">{employee.employeeId}</span>
                  </p>
                </div>

                <div className="mt-4 p-4 bg-amber-50 rounded-lg border border-amber-200">
                  <p className="text-sm text-amber-800">
                    <strong>Warning:</strong> This action cannot be undone. All associated data including attendance records, leave history, and payroll records will be permanently deleted.
                  </p>
                </div>

                <div className="mt-4">
                  <p className="text-sm text-gray-600 mb-2">
                    <strong>Recommended:</strong> Consider deactivating the employee instead of deleting to preserve historical records.
                  </p>
                  <button
                    onClick={handleDeactivate}
                    className="w-full btn-secondary text-amber-700 border-amber-300 hover:bg-amber-50"
                    disabled={loading || !employee.isActive}
                  >
                    {employee.isActive ? 'Deactivate Employee Instead' : 'Employee Already Inactive'}
                  </button>
                </div>

                <div className="mt-6 pt-4 border-t">
                  <p className="text-sm text-gray-600 mb-2">
                    To permanently delete, type <span className="font-mono font-bold text-red-600">DELETE</span> below:
                  </p>
                  <input
                    type="text"
                    value={confirmText}
                    onChange={(e) => setConfirmText(e.target.value)}
                    className="input border-gray-300 focus:border-red-500 focus:ring-red-500"
                    placeholder="Type DELETE to confirm"
                    disabled={loading}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="bg-gray-50 px-4 py-3 sm:flex sm:flex-row-reverse sm:px-6 gap-3">
            <button
              type="button"
              onClick={handleDelete}
              disabled={loading || confirmText !== 'DELETE'}
              className="inline-flex w-full justify-center rounded-md bg-red-600 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-red-500 disabled:opacity-50 disabled:cursor-not-allowed sm:w-auto"
            >
              {loading ? (
                <span className="flex items-center">
                  <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Deleting...
                </span>
              ) : (
                'Delete Permanently'
              )}
            </button>
            <button
              type="button"
              onClick={handleClose}
              disabled={loading}
              className="mt-3 inline-flex w-full justify-center rounded-md bg-white px-3 py-2 text-sm font-semibold text-gray-900 shadow-sm ring-1 ring-inset ring-gray-300 hover:bg-gray-50 sm:mt-0 sm:w-auto"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
