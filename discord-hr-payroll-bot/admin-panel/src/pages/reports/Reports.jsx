import { useState } from 'react';
import {
  DocumentArrowDownIcon,
  CalendarIcon,
  UsersIcon,
  BanknotesIcon,
} from '@heroicons/react/24/outline';
import { reportApi } from '../../services/api';
import { showSuccess, showError } from '../../utils/toastManager';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';

export default function Reports() {
  const [selectedReport, setSelectedReport] = useState('attendance');
  const [dateRange, setDateRange] = useState({
    startDate: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
    endDate: new Date(),
  });
  const [loading, setLoading] = useState(false);

  const reports = [
    {
      id: 'attendance',
      name: 'Attendance Report',
      description: 'Employee attendance summary with sign-in/out times',
      icon: CalendarIcon,
      color: 'bg-blue-500',
    },
    {
      id: 'leave',
      name: 'Leave Report',
      description: 'Leave requests and balance summary',
      icon: UsersIcon,
      color: 'bg-yellow-500',
    },
    {
      id: 'payroll',
      name: 'Payroll Report',
      description: 'Monthly payroll summary with deductions',
      icon: BanknotesIcon,
      color: 'bg-green-500',
    },
  ];

  const handleDownload = async () => {
    setLoading(true);
    try {
      const response = await reportApi.downloadReport(selectedReport, {
        startDate: dateRange.startDate.toISOString(),
        endDate: dateRange.endDate.toISOString(),
      });

      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${selectedReport}_report.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();

      showSuccess('Report downloaded successfully');
    } catch (error) {
      showError('Failed to download report');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Reports</h1>
        <p className="text-gray-600">Generate and download HR reports</p>
      </div>

      {/* Report Types */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {reports.map((report) => (
          <div
            key={report.id}
            onClick={() => setSelectedReport(report.id)}
            className={`card cursor-pointer transition-all ${
              selectedReport === report.id
                ? 'ring-2 ring-primary-500 shadow-md'
                : 'hover:shadow-md'
            }`}
          >
            <div className="flex items-start gap-4">
              <div className={`${report.color} p-3 rounded-lg`}>
                <report.icon className="w-6 h-6 text-white" />
              </div>
              <div>
                <h3 className="font-semibold text-gray-900">{report.name}</h3>
                <p className="text-sm text-gray-500 mt-1">{report.description}</p>
              </div>
            </div>
            {selectedReport === report.id && (
              <div className="mt-4 text-primary-600 text-sm font-medium">
                ✓ Selected
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Date Range */}
      <div className="card">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Report Parameters</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="label">Start Date</label>
            <DatePicker
              selected={dateRange.startDate}
              onChange={(date) => setDateRange({ ...dateRange, startDate: date })}
              dateFormat="MMMM d, yyyy"
              className="input w-full"
              maxDate={dateRange.endDate}
            />
          </div>
          <div>
            <label className="label">End Date</label>
            <DatePicker
              selected={dateRange.endDate}
              onChange={(date) => setDateRange({ ...dateRange, endDate: date })}
              dateFormat="MMMM d, yyyy"
              className="input w-full"
              minDate={dateRange.startDate}
              maxDate={new Date()}
            />
          </div>
        </div>
        <div className="mt-6 flex justify-end">
          <button
            onClick={handleDownload}
            disabled={loading}
            className="btn-primary"
          >
            {loading ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
                Generating...
              </>
            ) : (
              <>
                <DocumentArrowDownIcon className="w-5 h-5 mr-2" />
                Download Report
              </>
            )}
          </button>
        </div>
      </div>

      {/* Quick Stats */}
      <div className="card">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Report Preview</h3>
        <div className="bg-gray-50 rounded-lg p-8 text-center text-gray-500">
          <DocumentArrowDownIcon className="w-12 h-12 mx-auto mb-4 text-gray-300" />
          <p>Select a report type and date range, then click download to generate the report.</p>
          <p className="text-sm mt-2">Reports will be downloaded in Excel format.</p>
        </div>
      </div>
    </div>
  );
}
