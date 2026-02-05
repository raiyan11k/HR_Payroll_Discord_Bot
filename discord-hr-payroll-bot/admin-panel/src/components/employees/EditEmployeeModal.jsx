import { useState, useEffect } from 'react';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { employeeApi, departmentApi } from '../../services/api';
import { showSuccess, showError, handleApiError } from '../../utils/toastManager';

const genderOptions = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' }
];

const roleOptions = [
  { value: 'super_admin', label: 'Super Admin' },
  { value: 'hr_admin', label: 'HR Admin' },
  { value: 'manager', label: 'Manager' },
  { value: 'employee', label: 'Employee' }
];

const employmentTypeOptions = [
  { value: 'full_time', label: 'Full Time' },
  { value: 'part_time', label: 'Part Time' },
  { value: 'contract', label: 'Contract' },
  { value: 'intern', label: 'Intern' }
];

export default function EditEmployeeModal({ isOpen, onClose, onSuccess, employee }) {
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    dateOfBirth: '',
    gender: '',
    departmentId: '',
    designationId: '',
    role: 'employee',
    employmentType: 'full_time',
    joinDate: '',
    isActive: true,
    salary: {
      basic: '',
      hra: '',
      da: '',
      otherAllowances: ''
    }
  });
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [fetchingData, setFetchingData] = useState(true);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (isOpen && employee) {
      fetchInitialData();
      populateFormData();
    }
  }, [isOpen, employee]);

  const fetchInitialData = async () => {
    setFetchingData(true);
    try {
      const [deptResponse, desigResponse] = await Promise.all([
        departmentApi.getAll(),
        departmentApi.getDesignations(),
      ]);

      // Handle nested data structure from API
      const depts = deptResponse.data?.data?.departments || deptResponse.data?.departments || [];
      const desigs = desigResponse.data?.data?.designations || desigResponse.data?.designations || [];
      
      setDepartments(Array.isArray(depts) ? depts : []);
      setDesignations(Array.isArray(desigs) ? desigs : []);
    } catch (error) {
      console.error('Error fetching data:', error);
      if (!error.silent && !error.isNetworkError) {
        handleApiError(error, 'Failed to load departments and designations');
      }
    } finally {
      setFetchingData(false);
    }
  };

  const populateFormData = () => {
    if (!employee) return;

    setFormData({
      firstName: employee.firstName || '',
      lastName: employee.lastName || '',
      email: employee.email || '',
      phone: employee.phone || '',
      dateOfBirth: employee.dateOfBirth ? new Date(employee.dateOfBirth).toISOString().split('T')[0] : '',
      gender: employee.gender || '',
      departmentId: employee.department?._id || employee.department || '',
      designationId: employee.designation?._id || employee.designation || '',
      role: employee.role || 'employee',
      employmentType: employee.employmentType || 'full_time',
      joinDate: employee.joinDate ? new Date(employee.joinDate).toISOString().split('T')[0] : '',
      isActive: employee.isActive !== false,
      salary: {
        basic: employee.salary?.basic || employee.salaryStructure?.basic || '',
        hra: employee.salary?.hra || employee.salaryStructure?.hra || '',
        da: employee.salary?.da || employee.salaryStructure?.da || '',
        otherAllowances: employee.salary?.otherAllowances || employee.salaryStructure?.otherAllowances || ''
      }
    });
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    
    if (name.startsWith('salary.')) {
      const salaryField = name.split('.')[1];
      setFormData(prev => ({
        ...prev,
        salary: {
          ...prev.salary,
          [salaryField]: value
        }
      }));
    } else {
      setFormData(prev => ({
        ...prev,
        [name]: type === 'checkbox' ? checked : value
      }));
    }

    // Clear error when field is modified
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: null }));
    }
  };

  const validateForm = () => {
    const newErrors = {};

    if (!formData.firstName.trim()) newErrors.firstName = 'First name is required';
    if (!formData.lastName.trim()) newErrors.lastName = 'Last name is required';
    if (!formData.email.trim()) {
      newErrors.email = 'Email is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = 'Invalid email format';
    }
    if (!formData.phone.trim()) newErrors.phone = 'Phone is required';
    if (!formData.dateOfBirth) newErrors.dateOfBirth = 'Date of birth is required';
    if (!formData.gender) newErrors.gender = 'Gender is required';
    if (!formData.departmentId) newErrors.departmentId = 'Department is required';
    if (!formData.designationId) newErrors.designationId = 'Designation is required';
    if (!formData.role) newErrors.role = 'Role is required';
    if (!formData.employmentType) newErrors.employmentType = 'Employment type is required';
    if (!formData.joinDate) newErrors.joinDate = 'Join date is required';

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!validateForm()) {
      showError('Please fill in all required fields');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        firstName: formData.firstName,
        lastName: formData.lastName,
        email: formData.email,
        phone: formData.phone,
        dateOfBirth: formData.dateOfBirth,
        gender: formData.gender,
        department: formData.departmentId,
        designation: formData.designationId,
        role: formData.role,
        employmentType: formData.employmentType,
        joinDate: formData.joinDate,
        isActive: formData.isActive,
        salaryStructure: {
          basic: parseFloat(formData.salary.basic) || 0,
          hra: parseFloat(formData.salary.hra) || 0,
          da: parseFloat(formData.salary.da) || 0,
          otherAllowances: parseFloat(formData.salary.otherAllowances) || 0
        }
      };

      const response = await employeeApi.update(employee._id, payload);
      const data = response.data?.data || response.data;

      if (data?.employee || response.data?.success) {
        showSuccess('Employee updated successfully!');
        onSuccess?.();
        onClose();
      } else {
        showError(response.data?.message || 'Failed to update employee');
      }
    } catch (error) {
      console.error('Error updating employee:', error);
      if (!error.silent && !error.isNetworkError) {
        handleApiError(error, 'Failed to update employee');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setErrors({});
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex min-h-screen items-center justify-center px-4 pt-4 pb-20 text-center sm:block sm:p-0">
        <div className="fixed inset-0 bg-gray-500 bg-opacity-75 transition-opacity" onClick={handleClose} />

        <span className="hidden sm:inline-block sm:h-screen sm:align-middle">&#8203;</span>

        <div className="relative inline-block transform overflow-hidden rounded-lg bg-white text-left align-bottom shadow-xl transition-all sm:my-8 sm:w-full sm:max-w-3xl sm:align-middle">
          <div className="bg-white">
            {/* Header */}
            <div className="flex items-center justify-between border-b px-6 py-4">
              <div>
                <h3 className="text-lg font-semibold text-gray-900">Edit Employee</h3>
                <p className="text-sm text-gray-500">
                  {employee?.firstName} {employee?.lastName} ({employee?.employeeId})
                </p>
              </div>
              <button onClick={handleClose} className="text-gray-400 hover:text-gray-600">
                <XMarkIcon className="h-6 w-6" />
              </button>
            </div>

            {/* Form */}
            {fetchingData ? (
              <div className="flex items-center justify-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="p-6 max-h-[70vh] overflow-y-auto">
                {/* Discord Info (readonly) */}
                {employee?.discordId && (
                  <div className="mb-6 bg-indigo-50 rounded-lg p-4">
                    <p className="text-sm font-medium text-indigo-800">Discord Linked</p>
                    <p className="text-sm text-indigo-600">@{employee.discordUsername || employee.discordId}</p>
                  </div>
                )}

                {/* Personal Information */}
                <div className="mb-6">
                  <h4 className="text-sm font-semibold text-gray-700 uppercase tracking-wider mb-4">
                    Personal Information
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="label">First Name *</label>
                      <input
                        type="text"
                        name="firstName"
                        value={formData.firstName}
                        onChange={handleChange}
                        className={`input ${errors.firstName ? 'border-red-500' : ''}`}
                        placeholder="First name"
                      />
                      {errors.firstName && <p className="text-red-500 text-xs mt-1">{errors.firstName}</p>}
                    </div>
                    <div>
                      <label className="label">Last Name *</label>
                      <input
                        type="text"
                        name="lastName"
                        value={formData.lastName}
                        onChange={handleChange}
                        className={`input ${errors.lastName ? 'border-red-500' : ''}`}
                        placeholder="Last name"
                      />
                      {errors.lastName && <p className="text-red-500 text-xs mt-1">{errors.lastName}</p>}
                    </div>
                    <div>
                      <label className="label">Email *</label>
                      <input
                        type="email"
                        name="email"
                        value={formData.email}
                        onChange={handleChange}
                        className={`input ${errors.email ? 'border-red-500' : ''}`}
                        placeholder="email@example.com"
                      />
                      {errors.email && <p className="text-red-500 text-xs mt-1">{errors.email}</p>}
                    </div>
                    <div>
                      <label className="label">Phone *</label>
                      <input
                        type="tel"
                        name="phone"
                        value={formData.phone}
                        onChange={handleChange}
                        className={`input ${errors.phone ? 'border-red-500' : ''}`}
                        placeholder="+91 XXXXX XXXXX"
                      />
                      {errors.phone && <p className="text-red-500 text-xs mt-1">{errors.phone}</p>}
                    </div>
                    <div>
                      <label className="label">Date of Birth *</label>
                      <input
                        type="date"
                        name="dateOfBirth"
                        value={formData.dateOfBirth}
                        onChange={handleChange}
                        className={`input ${errors.dateOfBirth ? 'border-red-500' : ''}`}
                      />
                      {errors.dateOfBirth && <p className="text-red-500 text-xs mt-1">{errors.dateOfBirth}</p>}
                    </div>
                    <div>
                      <label className="label">Gender *</label>
                      <select
                        name="gender"
                        value={formData.gender}
                        onChange={handleChange}
                        className={`input ${errors.gender ? 'border-red-500' : ''}`}
                      >
                        <option value="">Select gender</option>
                        {genderOptions.map(opt => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                      {errors.gender && <p className="text-red-500 text-xs mt-1">{errors.gender}</p>}
                    </div>
                  </div>
                </div>

                {/* Employment Information */}
                <div className="mb-6">
                  <h4 className="text-sm font-semibold text-gray-700 uppercase tracking-wider mb-4">
                    Employment Information
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="label">Department *</label>
                      <select
                        name="departmentId"
                        value={formData.departmentId}
                        onChange={handleChange}
                        className={`input ${errors.departmentId ? 'border-red-500' : ''}`}
                      >
                        <option value="">Select department</option>
                        {departments.map(dept => (
                          <option key={dept._id} value={dept._id}>{dept.name}</option>
                        ))}
                      </select>
                      {errors.departmentId && <p className="text-red-500 text-xs mt-1">{errors.departmentId}</p>}
                    </div>
                    <div>
                      <label className="label">Designation *</label>
                      <select
                        name="designationId"
                        value={formData.designationId}
                        onChange={handleChange}
                        className={`input ${errors.designationId ? 'border-red-500' : ''}`}
                      >
                        <option value="">Select designation</option>
                        {designations.map(desig => (
                          <option key={desig._id} value={desig._id}>{desig.title}</option>
                        ))}
                      </select>
                      {errors.designationId && <p className="text-red-500 text-xs mt-1">{errors.designationId}</p>}
                    </div>
                    <div>
                      <label className="label">Role *</label>
                      <select
                        name="role"
                        value={formData.role}
                        onChange={handleChange}
                        className={`input ${errors.role ? 'border-red-500' : ''}`}
                      >
                        <option value="">Select role</option>
                        {roleOptions.map(opt => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                      {errors.role && <p className="text-red-500 text-xs mt-1">{errors.role}</p>}
                    </div>
                    <div>
                      <label className="label">Employment Type *</label>
                      <select
                        name="employmentType"
                        value={formData.employmentType}
                        onChange={handleChange}
                        className={`input ${errors.employmentType ? 'border-red-500' : ''}`}
                      >
                        <option value="">Select employment type</option>
                        {employmentTypeOptions.map(opt => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                      {errors.employmentType && <p className="text-red-500 text-xs mt-1">{errors.employmentType}</p>}
                    </div>
                    <div>
                      <label className="label">Join Date *</label>
                      <input
                        type="date"
                        name="joinDate"
                        value={formData.joinDate}
                        onChange={handleChange}
                        className={`input ${errors.joinDate ? 'border-red-500' : ''}`}
                      />
                      {errors.joinDate && <p className="text-red-500 text-xs mt-1">{errors.joinDate}</p>}
                    </div>
                    <div>
                      <label className="label">Status</label>
                      <div className="flex items-center mt-2">
                        <input
                          type="checkbox"
                          name="isActive"
                          checked={formData.isActive}
                          onChange={handleChange}
                          className="h-4 w-4 text-primary-600 focus:ring-primary-500 border-gray-300 rounded"
                        />
                        <span className="ml-2 text-sm text-gray-700">Active Employee</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Salary Information */}
                <div className="mb-6">
                  <h4 className="text-sm font-semibold text-gray-700 uppercase tracking-wider mb-4">
                    Salary Structure (Monthly)
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="label">Basic Salary</label>
                      <input
                        type="number"
                        name="salary.basic"
                        value={formData.salary.basic}
                        onChange={handleChange}
                        className="input"
                        placeholder="0"
                        min="0"
                      />
                    </div>
                    <div>
                      <label className="label">HRA</label>
                      <input
                        type="number"
                        name="salary.hra"
                        value={formData.salary.hra}
                        onChange={handleChange}
                        className="input"
                        placeholder="0"
                        min="0"
                      />
                    </div>
                    <div>
                      <label className="label">DA</label>
                      <input
                        type="number"
                        name="salary.da"
                        value={formData.salary.da}
                        onChange={handleChange}
                        className="input"
                        placeholder="0"
                        min="0"
                      />
                    </div>
                    <div>
                      <label className="label">Other Allowances</label>
                      <input
                        type="number"
                        name="salary.otherAllowances"
                        value={formData.salary.otherAllowances}
                        onChange={handleChange}
                        className="input"
                        placeholder="0"
                        min="0"
                      />
                    </div>
                  </div>
                  <div className="mt-4 bg-gray-50 rounded-lg p-4">
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-gray-600">Total Monthly CTC:</span>
                      <span className="text-lg font-semibold text-gray-900">
                        ₹{(
                          (parseFloat(formData.salary.basic) || 0) +
                          (parseFloat(formData.salary.hra) || 0) +
                          (parseFloat(formData.salary.da) || 0) +
                          (parseFloat(formData.salary.otherAllowances) || 0)
                        ).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Form Actions */}
                <div className="flex justify-end gap-3 pt-4 border-t">
                  <button
                    type="button"
                    onClick={handleClose}
                    className="btn-secondary"
                    disabled={loading}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn-primary"
                    disabled={loading}
                  >
                    {loading ? (
                      <span className="flex items-center">
                        <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                        Saving...
                      </span>
                    ) : (
                      'Save Changes'
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
