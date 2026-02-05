import { useState, useEffect } from 'react';
import { Cog6ToothIcon, BellIcon, ClockIcon, HashtagIcon } from '@heroicons/react/24/outline';
import { settingsApi } from '../../services/api';
import { handleApiError, showSuccess } from '../../utils/toastManager';

export default function Settings() {
  const [settings, setSettings] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    setLoading(true);
    try {
      const response = await settingsApi.getAll();
      // Settings come grouped by category: { attendance: [...], company: [...] }
      const groupedSettings = response.data?.data?.settings || response.data?.data || response.data || {};
      const settingsObj = {};
      
      // Flatten grouped settings into a single object
      if (typeof groupedSettings === 'object' && !Array.isArray(groupedSettings)) {
        Object.values(groupedSettings).forEach(categorySettings => {
          if (Array.isArray(categorySettings)) {
            categorySettings.forEach(s => {
              settingsObj[s.key] = s.value;
            });
          }
        });
      } else if (Array.isArray(groupedSettings)) {
        groupedSettings.forEach(s => {
          settingsObj[s.key] = s.value;
        });
      }
      
      setSettings(settingsObj);
    } catch (error) {
      console.error('Settings error:', error);
      if (!error.silent && !error.isNetworkError) {
        handleApiError(error, 'Failed to load settings');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (key, value) => {
    setSaving(true);
    try {
      await settingsApi.set(key, { value });
      showSuccess('Setting saved');
      setSettings({ ...settings, [key]: value });
    } catch (error) {
      handleApiError(error, 'Failed to save setting');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
        <p className="text-gray-600">Configure system preferences and options</p>
      </div>

      {/* Work Hours Settings */}
      <div className="card">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2 bg-blue-100 rounded-lg">
            <ClockIcon className="w-6 h-6 text-blue-600" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Work Hours</h3>
            <p className="text-sm text-gray-500">Configure office working hours</p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="label">Work Start Time</label>
            <input
              type="time"
              value={settings.work_start_time || '09:00'}
              onChange={(e) => setSettings({ ...settings, work_start_time: e.target.value })}
              onBlur={(e) => handleSave('work_start_time', e.target.value)}
              className="input"
            />
          </div>
          <div>
            <label className="label">Work End Time</label>
            <input
              type="time"
              value={settings.work_end_time || '18:00'}
              onChange={(e) => setSettings({ ...settings, work_end_time: e.target.value })}
              onBlur={(e) => handleSave('work_end_time', e.target.value)}
              className="input"
            />
          </div>
          <div>
            <label className="label">Late Arrival Grace (minutes)</label>
            <input
              type="number"
              value={settings.late_grace_minutes || 15}
              onChange={(e) => setSettings({ ...settings, late_grace_minutes: parseInt(e.target.value) })}
              onBlur={(e) => handleSave('late_grace_minutes', parseInt(e.target.value))}
              className="input"
              min="0"
              max="60"
            />
          </div>
          <div>
            <label className="label">Early Leave Grace (minutes)</label>
            <input
              type="number"
              value={settings.early_leave_grace_minutes || 15}
              onChange={(e) => setSettings({ ...settings, early_leave_grace_minutes: parseInt(e.target.value) })}
              onBlur={(e) => handleSave('early_leave_grace_minutes', parseInt(e.target.value))}
              className="input"
              min="0"
              max="60"
            />
          </div>
        </div>

        {/* Late Counting Toggle */}
        <div className="mt-6 pt-6 border-t">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-gray-900">Enable Late Counting</p>
              <p className="text-sm text-gray-500">Track and count late arrivals in attendance reports and statistics</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={settings.late_counting_enabled !== false && settings.late_counting_enabled !== 'false'}
                onChange={(e) => {
                  const newValue = e.target.checked;
                  setSettings({ ...settings, late_counting_enabled: newValue });
                  handleSave('late_counting_enabled', newValue);
                }}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-600"></div>
            </label>
          </div>
        </div>
      </div>

      {/* Attendance Threshold Settings */}
      <div className="card">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2 bg-orange-100 rounded-lg">
            <ClockIcon className="w-6 h-6 text-orange-600" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Attendance Present Threshold</h3>
            <p className="text-sm text-gray-500">Configure automatic marking as absent after a certain time</p>
          </div>
        </div>
        <div className="space-y-6">
          <div className="flex items-center justify-between py-3 border-b">
            <div>
              <p className="font-medium text-gray-900">Enable Present Threshold</p>
              <p className="text-sm text-gray-500">Automatically mark employees as absent if not signed in by threshold time</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={settings.attendance_threshold_enabled === true || settings.attendance_threshold_enabled === 'true'}
                onChange={(e) => {
                  const newValue = e.target.checked;
                  setSettings({ ...settings, attendance_threshold_enabled: newValue });
                  handleSave('attendance_threshold_enabled', newValue);
                }}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-600"></div>
            </label>
          </div>
          {(settings.attendance_threshold_enabled === true || settings.attendance_threshold_enabled === 'true') && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="label">Threshold Time</label>
                <p className="text-xs text-gray-500 mb-2">Employees not signed in by this time will be marked absent</p>
                <input
                  type="time"
                  value={settings.attendance_threshold_time || '11:00'}
                  onChange={(e) => setSettings({ ...settings, attendance_threshold_time: e.target.value })}
                  onBlur={(e) => handleSave('attendance_threshold_time', e.target.value)}
                  className="input"
                />
              </div>
              <div>
                <label className="label">Auto-mark Action</label>
                <p className="text-xs text-gray-500 mb-2">What to do when threshold is reached</p>
                <select
                  value={settings.attendance_threshold_action || 'notify'}
                  onChange={(e) => handleSave('attendance_threshold_action', e.target.value)}
                  className="input"
                >
                  <option value="notify">Notify HR Only</option>
                  <option value="mark_absent">Mark as Absent</option>
                  <option value="mark_half_day">Mark as Half Day</option>
                </select>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Payroll Settings */}
      <div className="card">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2 bg-green-100 rounded-lg">
            <Cog6ToothIcon className="w-6 h-6 text-green-600" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Payroll Settings</h3>
            <p className="text-sm text-gray-500">Configure payroll calculation parameters</p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="label">PF Employer Contribution (%)</label>
            <input
              type="number"
              value={settings.pf_employer_percentage || 12}
              onChange={(e) => handleSave('pf_employer_percentage', parseFloat(e.target.value))}
              className="input"
              step="0.1"
            />
          </div>
          <div>
            <label className="label">PF Employee Contribution (%)</label>
            <input
              type="number"
              value={settings.pf_employee_percentage || 12}
              onChange={(e) => handleSave('pf_employee_percentage', parseFloat(e.target.value))}
              className="input"
              step="0.1"
            />
          </div>
          <div>
            <label className="label">ESI Employer Contribution (%)</label>
            <input
              type="number"
              value={settings.esi_employer_percentage || 3.25}
              onChange={(e) => handleSave('esi_employer_percentage', parseFloat(e.target.value))}
              className="input"
              step="0.01"
            />
          </div>
          <div>
            <label className="label">ESI Employee Contribution (%)</label>
            <input
              type="number"
              value={settings.esi_employee_percentage || 0.75}
              onChange={(e) => handleSave('esi_employee_percentage', parseFloat(e.target.value))}
              className="input"
              step="0.01"
            />
          </div>
          <div>
            <label className="label">Professional Tax (₹)</label>
            <input
              type="number"
              value={settings.professional_tax || 200}
              onChange={(e) => handleSave('professional_tax', parseInt(e.target.value))}
              className="input"
            />
          </div>
        </div>
      </div>

      {/* Notification Settings */}
      <div className="card">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2 bg-purple-100 rounded-lg">
            <BellIcon className="w-6 h-6 text-purple-600" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Notification Settings</h3>
            <p className="text-sm text-gray-500">Configure system notifications</p>
          </div>
        </div>
        <div className="space-y-4">
          <div className="flex items-center justify-between py-3 border-b">
            <div>
              <p className="font-medium text-gray-900">Sign-in Reminders</p>
              <p className="text-sm text-gray-500">Send daily sign-in reminders</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={settings.signin_reminder_enabled !== false}
                onChange={(e) => handleSave('signin_reminder_enabled', e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-600"></div>
            </label>
          </div>
          <div className="flex items-center justify-between py-3 border-b">
            <div>
              <p className="font-medium text-gray-900">Work Update Reminders</p>
              <p className="text-sm text-gray-500">Send daily work update reminders</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={settings.work_update_reminder_enabled !== false}
                onChange={(e) => handleSave('work_update_reminder_enabled', e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-600"></div>
            </label>
          </div>
          <div className="flex items-center justify-between py-3 border-b">
            <div>
              <p className="font-medium text-gray-900">Birthday Wishes</p>
              <p className="text-sm text-gray-500">Send automatic birthday wishes</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={settings.birthday_wishes_enabled !== false}
                onChange={(e) => handleSave('birthday_wishes_enabled', e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-600"></div>
            </label>
          </div>
        </div>
      </div>

      {/* Discord Channel Settings */}
      <div className="card">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2 bg-indigo-100 rounded-lg">
            <HashtagIcon className="w-6 h-6 text-indigo-600" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Discord Channels</h3>
            <p className="text-sm text-gray-500">Configure Discord channel IDs for notifications</p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="label">HR Notifications Channel ID</label>
            <input
              type="text"
              value={settings.discord_hr_channel || ''}
              onChange={(e) => handleSave('discord_hr_channel', e.target.value)}
              className="input font-mono"
              placeholder="Channel ID"
            />
          </div>
          <div>
            <label className="label">Attendance Channel ID</label>
            <input
              type="text"
              value={settings.discord_attendance_channel || ''}
              onChange={(e) => handleSave('discord_attendance_channel', e.target.value)}
              className="input font-mono"
              placeholder="Channel ID"
            />
          </div>
          <div>
            <label className="label">Leave Requests Channel ID</label>
            <input
              type="text"
              value={settings.discord_leave_channel || ''}
              onChange={(e) => handleSave('discord_leave_channel', e.target.value)}
              className="input font-mono"
              placeholder="Channel ID"
            />
          </div>
          <div>
            <label className="label">Work Updates Channel ID</label>
            <input
              type="text"
              value={settings.discord_updates_channel || ''}
              onChange={(e) => handleSave('discord_updates_channel', e.target.value)}
              className="input font-mono"
              placeholder="Channel ID"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
