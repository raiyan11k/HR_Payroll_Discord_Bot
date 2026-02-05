import { useState, useEffect } from 'react';
import {
  BanknotesIcon,
  DocumentArrowDownIcon,
  CheckBadgeIcon,
  ClockIcon,
} from '@heroicons/react/24/outline';
import { payrollApi } from '../../services/api';
import { handleApiError, showSuccess, showError } from '../../utils/toastManager';
import { format } from 'date-fns';

export default function Payroll() {
  const [payrolls, setPayrolls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());

  useEffect(() => {
    loadPayrolls();
  }, []);

  const loadPayrolls = async () => {
    setLoading(true);
    try {
      const response = await payrollApi.getAll();
      const data = response.data?.data || response.data;
      setPayrolls(Array.isArray(data) ? data : data?.payrolls || []);
    } catch (error) {
      console.error('Payroll error:', error);
      if (!error.silent && !error.isNetworkError) {
        handleApiError(error, 'Failed to load payroll records');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      await payrollApi.generate({ month: selectedMonth, year: selectedYear });
      showSuccess('Payroll generated successfully');
      loadPayrolls();
    } catch (error) {
      handleApiError(error, 'Failed to generate payroll');
    } finally {
      setGenerating(false);
    }
  };

  const handleApprove = async (payrollId) => {
    try {
      await payrollApi.approve(payrollId);
      showSuccess('Payroll approved');
      loadPayrolls();
    } catch (error) {
      handleApiError(error, 'Failed to approve payroll');
    }
  };

  const handleMarkPaid = async (payrollId) => {
    try {
      await payrollApi.markPaid(payrollId);
      showSuccess('Payroll marked as paid');
      loadPayrolls();
    } catch (error) {
      handleApiError(error, 'Failed to mark payroll as paid');
    }
  };

  const handleDownloadBankFile = async (payrollId) => {
    try {
      const response = await payrollApi.getBankFile(payrollId);
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `payroll_bank_file.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      showError('Failed to download bank file');
    }
  };

  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const years = [2024, 2025, 2026];

  const getStatusBadge = (status) => {
    const badges = {
      draft: 'badge-gray',
      processing: 'badge-warning',
      processed: 'badge-info',
      approved: 'badge-success',
      paid: 'badge bg-green-600 text-white',
    };
    return badges[status] || 'badge-gray';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Payroll Management</h1>
          <p className="text-gray-600">Generate and manage monthly payroll</p>
        </div>
      </div>

      {/* Generate Payroll Card */}
      <div className="card">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Generate New Payroll</h3>
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label className="label">Month</label>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="input"
            >
              {months.map((month, index) => (
                <option key={month} value={index + 1}>
                  {month}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Year</label>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="input"
            >
              {years.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </div>
          <button
            onClick={handleGenerate}
            disabled={generating}
            className="btn-primary"
          >
            {generating ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
                Generating...
              </>
            ) : (
              <>
                <BanknotesIcon className="w-5 h-5 mr-2" />
                Generate Payroll
              </>
            )}
          </button>
        </div>
      </div>

      {/* Payroll History */}
      <div className="card overflow-hidden p-0">
        <div className="px-6 py-4 border-b bg-gray-50">
          <h3 className="font-semibold text-gray-900">Payroll History</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="table-header">Payroll ID</th>
                <th className="table-header">Period</th>
                <th className="table-header">Employees</th>
                <th className="table-header">Total Gross</th>
                <th className="table-header">Total Net</th>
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
              ) : payrolls.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-gray-500">
                    No payroll records found
                  </td>
                </tr>
              ) : (
                payrolls.map((payroll) => (
                  <tr key={payroll._id} className="hover:bg-gray-50">
                    <td className="table-cell font-medium text-primary-600">
                      {payroll.payrollId}
                    </td>
                    <td className="table-cell text-gray-900">
                      {months[payroll.month - 1]} {payroll.year}
                    </td>
                    <td className="table-cell text-gray-500">
                      {payroll.totalEmployees}
                    </td>
                    <td className="table-cell text-gray-900">
                      ₹{payroll.totalGrossAmount?.toLocaleString('en-IN')}
                    </td>
                    <td className="table-cell text-gray-900 font-medium">
                      ₹{payroll.totalNetAmount?.toLocaleString('en-IN')}
                    </td>
                    <td className="table-cell">
                      <span className={getStatusBadge(payroll.status)}>
                        {payroll.status?.toUpperCase()}
                      </span>
                    </td>
                    <td className="table-cell text-right">
                      <div className="flex items-center justify-end gap-2">
                        {payroll.status === 'processed' && (
                          <button
                            onClick={() => handleApprove(payroll._id)}
                            className="p-2 text-green-600 hover:bg-green-50 rounded-lg"
                            title="Approve"
                          >
                            <CheckBadgeIcon className="w-5 h-5" />
                          </button>
                        )}
                        {payroll.status === 'approved' && (
                          <button
                            onClick={() => handleMarkPaid(payroll._id)}
                            className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg"
                            title="Mark as Paid"
                          >
                            <BanknotesIcon className="w-5 h-5" />
                          </button>
                        )}
                        {['approved', 'paid'].includes(payroll.status) && (
                          <button
                            onClick={() => handleDownloadBankFile(payroll._id)}
                            className="p-2 text-gray-600 hover:bg-gray-50 rounded-lg"
                            title="Download Bank File"
                          >
                            <DocumentArrowDownIcon className="w-5 h-5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
