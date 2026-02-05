import { useState, useEffect } from 'react';
import { PlusIcon, PencilIcon, TrashIcon, CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import { holidayApi } from '../../services/api';
import { handleApiError, showSuccess } from '../../utils/toastManager';
import { format } from 'date-fns';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';

export default function Holidays() {
  const [holidays, setHolidays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [showModal, setShowModal] = useState(false);
  const [editingHoliday, setEditingHoliday] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    date: new Date(),
    type: 'public',
    description: '',
  });

  useEffect(() => {
    loadHolidays();
  }, [selectedYear]);

  const loadHolidays = async () => {
    setLoading(true);
    try {
      const response = await holidayApi.getAll({ year: selectedYear });
      const data = response.data?.data?.holidays || response.data?.holidays || response.data?.data || [];
      setHolidays(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Holiday load error:', error);
      if (!error.silent && !error.isNetworkError) {
        handleApiError(error, 'Failed to load holidays');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const data = {
        ...formData,
        date: format(formData.date, 'yyyy-MM-dd'),
      };
      
      if (editingHoliday) {
        await holidayApi.update(editingHoliday._id, data);
        showSuccess('Holiday updated');
      } else {
        await holidayApi.create(data);
        showSuccess('Holiday created');
      }
      setShowModal(false);
      setEditingHoliday(null);
      setFormData({ name: '', date: new Date(), type: 'public', description: '' });
      loadHolidays();
    } catch (error) {
      handleApiError(error, 'Operation failed');
    }
  };

  const handleEdit = (holiday) => {
    setEditingHoliday(holiday);
    setFormData({
      name: holiday.name,
      date: new Date(holiday.date),
      type: holiday.type,
      description: holiday.description || '',
    });
    setShowModal(true);
  };

  const handleDelete = async (holiday) => {
    if (!confirm(`Are you sure you want to delete ${holiday.name}?`)) return;
    try {
      await holidayApi.delete(holiday._id);
      showSuccess('Holiday deleted');
      loadHolidays();
    } catch (error) {
      handleApiError(error, 'Failed to delete holiday');
    }
  };

  const holidayTypes = [
    { value: 'public', label: 'Public Holiday' },
    { value: 'company', label: 'Company Holiday' },
    { value: 'optional', label: 'Optional Holiday' },
    { value: 'restricted', label: 'Restricted Holiday' },
  ];

  const getTypeBadge = (type) => {
    const badges = {
      public: 'badge-success',
      company: 'badge-info',
      optional: 'badge-warning',
      restricted: 'badge-gray',
    };
    return badges[type] || 'badge-gray';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Holidays</h1>
          <p className="text-gray-600">Manage company holidays and observances</p>
        </div>
        <div className="flex items-center gap-3">
          {/* Year Selector */}
          <div className="flex items-center gap-2 bg-white border rounded-lg px-3 py-2">
            <button
              onClick={() => setSelectedYear(selectedYear - 1)}
              className="p-1 hover:bg-gray-100 rounded"
            >
              <ChevronLeftIcon className="w-4 h-4" />
            </button>
            <span className="font-semibold text-gray-900 min-w-[60px] text-center">
              {selectedYear}
            </span>
            <button
              onClick={() => setSelectedYear(selectedYear + 1)}
              className="p-1 hover:bg-gray-100 rounded"
            >
              <ChevronRightIcon className="w-4 h-4" />
            </button>
          </div>
          <button
            onClick={() => {
              setEditingHoliday(null);
              setFormData({ name: '', date: new Date(), type: 'public', description: '' });
              setShowModal(true);
            }}
            className="btn-primary"
          >
            <PlusIcon className="w-5 h-5 mr-2" />
            Add Holiday
          </button>
        </div>
      </div>

      {/* Holiday List */}
      <div className="card overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="table-header">Date</th>
                <th className="table-header">Holiday Name</th>
                <th className="table-header">Type</th>
                <th className="table-header">Description</th>
                <th className="table-header text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {loading ? (
                <tr>
                  <td colSpan={5} className="text-center py-12">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600 mx-auto"></div>
                  </td>
                </tr>
              ) : holidays.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-12 text-gray-500">
                    No holidays found
                  </td>
                </tr>
              ) : (
                holidays.map((holiday) => (
                  <tr key={holiday._id} className="hover:bg-gray-50">
                    <td className="table-cell">
                      <div className="flex items-center gap-2">
                        <CalendarIcon className="w-5 h-5 text-gray-400" />
                        <div>
                          <p className="font-medium text-gray-900">
                            {format(new Date(holiday.date), 'MMM dd, yyyy')}
                          </p>
                          <p className="text-xs text-gray-500">
                            {format(new Date(holiday.date), 'EEEE')}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="table-cell font-medium text-gray-900">
                      {holiday.name}
                    </td>
                    <td className="table-cell">
                      <span className={getTypeBadge(holiday.type)}>
                        {holiday.type?.toUpperCase()}
                      </span>
                    </td>
                    <td className="table-cell text-gray-500 max-w-xs truncate">
                      {holiday.description || '-'}
                    </td>
                    <td className="table-cell text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleEdit(holiday)}
                          className="p-2 text-gray-400 hover:text-gray-600"
                        >
                          <PencilIcon className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(holiday)}
                          className="p-2 text-gray-400 hover:text-red-600"
                        >
                          <TrashIcon className="w-4 h-4" />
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

      {/* Add/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black bg-opacity-50">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              {editingHoliday ? 'Edit Holiday' : 'Add Holiday'}
            </h3>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="label">Holiday Name</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="input"
                  required
                />
              </div>
              <div>
                <label className="label">Date</label>
                <DatePicker
                  selected={formData.date}
                  onChange={(date) => setFormData({ ...formData, date })}
                  dateFormat="MMMM d, yyyy"
                  className="input w-full"
                />
              </div>
              <div>
                <label className="label">Type</label>
                <select
                  value={formData.type}
                  onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                  className="input"
                >
                  {holidayTypes.map((type) => (
                    <option key={type.value} value={type.value}>
                      {type.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Description</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="input"
                  rows={2}
                />
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  {editingHoliday ? 'Update' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
