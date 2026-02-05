import axios from 'axios';
import { clearNetworkErrorFlag } from '../utils/toastManager';

const api = axios.create({
  baseURL: '/api',
  timeout: 30000, // 30 second timeout
  headers: {
    'Content-Type': 'application/json',
  },
});

// Track if we've shown the connection error
let connectionErrorShown = false;

// Request interceptor - add auth token
api.interceptors.request.use(
  (config) => {
    // Get token from localStorage (persisted by zustand)
    try {
      const authStorage = localStorage.getItem('auth-storage');
      if (authStorage) {
        const { state } = JSON.parse(authStorage);
        if (state?.token) {
          config.headers.Authorization = `Bearer ${state.token}`;
        }
      }
    } catch (e) {
      console.warn('Failed to get auth token:', e);
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor - handle errors globally
api.interceptors.response.use(
  (response) => {
    // Connection successful - clear network error flag
    if (connectionErrorShown) {
      connectionErrorShown = false;
      clearNetworkErrorFlag();
    }
    return response;
  },
  async (error) => {
    const originalRequest = error.config;

    // Handle network errors - don't propagate toast, just log
    if (!error.response) {
      console.warn('Network error:', error.message);
      // Return a clean error that won't trigger toasts everywhere
      const networkError = new Error('Server connection failed');
      networkError.isNetworkError = true;
      networkError.silent = true; // Flag to suppress toast in components
      return Promise.reject(networkError);
    }

    // If 401 and not already retrying, try to refresh token
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        // Dynamic import to avoid circular dependency
        const { useAuthStore } = await import('../stores/authStore');
        const store = useAuthStore.getState();
        
        // If no refresh token, logout
        if (!store.refreshToken) {
          store.logout();
          return Promise.reject(error);
        }
        
        const accessToken = await store.refreshAccessToken();
        
        if (accessToken) {
          originalRequest.headers['Authorization'] = `Bearer ${accessToken}`;
          return api(originalRequest);
        }
      } catch (refreshError) {
        // Refresh failed, logout
        const { useAuthStore } = await import('../stores/authStore');
        useAuthStore.getState().logout();
        return Promise.reject(refreshError);
      }
    }

    // Handle 403 Forbidden
    if (error.response?.status === 403) {
      console.error('Permission denied:', error.response.data);
    }

    // Handle 500 Internal Server Error
    if (error.response?.status >= 500) {
      console.error('Server error:', error.response.data);
    }

    return Promise.reject(error);
  }
);

export default api;

// API endpoints
export const authApi = {
  login: (data) => api.post('/auth/login', data),
  logout: (data) => api.post('/auth/logout', data),
  refreshToken: (data) => api.post('/auth/refresh-token', data),
  changePassword: (data) => api.put('/auth/change-password', data),
};

export const employeeApi = {
  getAll: (params) => api.get('/employees', { params }),
  getById: (id) => api.get(`/employees/${id}`),
  create: (data) => api.post('/employees', data),
  update: (id, data) => api.put(`/employees/${id}`, data),
  delete: (id) => api.delete(`/employees/${id}`),
  updateSalary: (id, data) => api.put(`/employees/${id}/salary`, data),
  linkDiscord: (id, data) => api.post(`/employees/${id}/link-discord`, data),
  deactivate: (id, data) => api.post(`/employees/${id}/deactivate`, data),
};

export const attendanceApi = {
  getAll: (params) => api.get('/attendance/all', { params }),
  getByEmployee: (employeeId, params) => api.get(`/attendance/employee/${employeeId}`, { params }),
  getDailySummary: (date) => api.get('/attendance/summary', { params: { date } }),
  markManual: (data) => api.post('/attendance/mark', data),
  getTeamAttendance: (date) => api.get('/attendance/team', { params: { date } }),
  getNotSignedIn: () => api.get('/attendance/not-signed-in'),
};

export const leaveApi = {
  getAll: (params) => api.get('/leave/all', { params }),
  getPending: () => api.get('/leave/pending'),
  getById: (id) => api.get(`/leave/${id}`),
  create: (data) => api.post('/leave/apply', data),
  approve: (id, data) => api.post(`/leave/${id}/approve`, data),
  reject: (id, data) => api.post(`/leave/${id}/reject`, data),
  cancel: (id) => api.post(`/leave/${id}/cancel`),
  getBalance: (employeeId) => api.get(`/leave/balance/${employeeId}`),
  getCalendar: (params) => api.get('/leave/team/calendar', { params }),
  getTypes: () => api.get('/leave/types'),
};

export const payrollApi = {
  getAll: (params) => api.get('/payroll', { params }),
  generate: (data) => api.post('/payroll/generate', data),
  approve: (id) => api.post(`/payroll/${id}/approve`),
  markPaid: (id) => api.post(`/payroll/${id}/mark-paid`),
  getPayslip: (employeeId, params) => api.get(`/payroll/payslip/${employeeId}`, { params }),
  downloadPayslip: (employeeId, params) => api.get(`/payroll/payslip/${employeeId}/download`, { 
    params,
    responseType: 'blob',
  }),
  getBankFile: (payrollId) => api.get(`/payroll/${payrollId}/bank-file`, { 
    responseType: 'blob',
  }),
};

export const departmentApi = {
  getAll: (params) => api.get('/departments', { params }),
  getById: (id) => api.get(`/departments/${id}`),
  create: (data) => api.post('/departments', data),
  update: (id, data) => api.put(`/departments/${id}`, data),
  delete: (id) => api.delete(`/departments/${id}`),
  setHead: (id, data) => api.put(`/departments/${id}/head`, data),
  getDesignations: () => api.get('/departments/designations/all'),
};

export const holidayApi = {
  getAll: (params) => api.get('/holidays', { params }),
  create: (data) => api.post('/holidays', data),
  update: (id, data) => api.put(`/holidays/${id}`, data),
  delete: (id) => api.delete(`/holidays/${id}`),
  bulkCreate: (data) => api.post('/holidays/bulk', data),
};

export const settingsApi = {
  getAll: () => api.get('/settings'),
  get: (key) => api.get(`/settings/${key}`),
  set: (key, data) => api.put(`/settings/${key}`, data),
  bulkUpdate: (data) => api.put('/settings', data),
};

export const reportApi = {
  getAttendanceReport: (params) => api.get('/reports/attendance', { params }),
  getLeaveReport: (params) => api.get('/reports/leave', { params }),
  getPayrollReport: (params) => api.get('/reports/payroll', { params }),
  downloadReport: (type, params) => api.get(`/reports/${type}/download`, {
    params,
    responseType: 'blob',
  }),
};

export const dashboardApi = {
  getHRDashboard: () => api.get('/dashboard/hr'),
  getManagerDashboard: () => api.get('/dashboard/manager'),
  getEmployeeDashboard: () => api.get('/dashboard/employee'),
};

export const discordApi = {
  getMembers: () => api.get('/discord/members'),
  getAllMembers: () => api.get('/discord/members/all'),
  getGuild: () => api.get('/discord/guild'),
};
