import { useState, useEffect } from 'react';
import { XMarkIcon, MagnifyingGlassIcon, UserCircleIcon } from '@heroicons/react/24/outline';
import { employeeApi, departmentApi, discordApi } from '../../services/api';
import { showSuccess, showError, handleApiError } from '../../utils/toastManager';

const initialFormData = {
  discordId: '',
  discordUsername: '',
  discordAvatar: '',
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
  joinDate: new Date().toISOString().split('T')[0],
  salary: {
    basic: '',
    hra: '',
    da: '',
    otherAllowances: ''
  }
};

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

export default function AddEmployeeModal({ isOpen, onClose, onSuccess }) {
  const [step, setStep] = useState(1); // 1: Select Discord, 2: Fill Details
  const [formData, setFormData] = useState(initialFormData);
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [discordMembers, setDiscordMembers] = useState([]);
  const [filteredMembers, setFilteredMembers] = useState([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [fetchingData, setFetchingData] = useState(true);
  const [tempPassword, setTempPassword] = useState(null);
  const [errors, setErrors] = useState({});
  const [guildInfo, setGuildInfo] = useState(null);

  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setFormData(initialFormData);
      setTempPassword(null);
      setErrors({});
      setMemberSearch('');
      fetchInitialData();
    }
  }, [isOpen]);

  useEffect(() => {
    // Filter members based on search
    if (memberSearch) {
      const search = memberSearch.toLowerCase();
      setFilteredMembers(
        discordMembers.filter(m => 
          m.displayName.toLowerCase().includes(search) ||
          m.username.toLowerCase().includes(search)
        )
      );
    } else {
      setFilteredMembers(discordMembers);
    }
  }, [memberSearch, discordMembers]);

  const fetchInitialData = async () => {
    setFetchingData(true);
    try {
      const [deptResponse, desigResponse, membersResponse] = await Promise.all([
        departmentApi.getAll(),
        departmentApi.getDesignations(),
        discordApi.getMembers()
      ]);

      // Handle nested data structure from API
      const depts = deptResponse.data?.data?.departments || deptResponse.data?.departments || [];
      const desigs = desigResponse.data?.data?.designations || desigResponse.data?.designations || [];
      const membersData = membersResponse.data?.data || membersResponse.data || {};
      
      setDepartments(Array.isArray(depts) ? depts : []);
      setDesignations(Array.isArray(desigs) ? desigs : []);
      setDiscordMembers(membersData.members || []);
      setFilteredMembers(membersData.members || []);
      setGuildInfo({ name: membersData.guildName, id: membersData.guildId });
    } catch (error) {
      console.error('Error fetching data:', error);
      if (!error.silent && !error.isNetworkError) {
        handleApiError(error, 'Failed to load data');
      }
    } finally {
      setFetchingData(false);
    }
  };

  const selectDiscordMember = (member) => {
    // Split display name for first/last name suggestion
    const nameParts = member.displayName.split(' ');
    const firstName = nameParts[0] || '';
    const lastName = nameParts.slice(1).join(' ') || '';

    setFormData(prev => ({
      ...prev,
      discordId: member.discordId,
      discordUsername: member.username,
      discordAvatar: member.avatar,
      firstName,
      lastName,
    }));
    setStep(2);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    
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
        [name]: value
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
        discordId: formData.discordId || undefined,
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
        salaryStructure: {
          basic: parseFloat(formData.salary.basic) || 0,
          hra: parseFloat(formData.salary.hra) || 0,
          da: parseFloat(formData.salary.da) || 0,
          otherAllowances: parseFloat(formData.salary.otherAllowances) || 0
        }
      };

      const response = await employeeApi.create(payload);
      const data = response.data?.data || response.data;

      if (data?.employee) {
        showSuccess('Employee created successfully!');
        setTempPassword(data.tempPassword);
        onSuccess?.();
      } else {
        showError(response.data?.message || 'Failed to create employee');
      }
    } catch (error) {
      console.error('Error creating employee:', error);
      if (!error.silent && !error.isNetworkError) {
        handleApiError(error, 'Failed to create employee');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setFormData(initialFormData);
    setTempPassword(null);
    setErrors({});
    setStep(1);
    onClose();
  };

  const skipDiscordSelection = () => {
    setFormData(prev => ({
      ...prev,
      discordId: '',
      discordUsername: '',
      discordAvatar: '',
    }));
    setStep(2);
  };

  if (!isOpen) return null;

  // Show temporary password screen after successful creation
  if (tempPassword) {
    return (
      <div className="fixed inset-0 z-50 overflow-y-auto">
        <div className="flex min-h-screen items-center justify-center px-4 pt-4 pb-20 text-center sm:block sm:p-0">
          <div className="fixed inset-0 bg-gray-500 bg-opacity-75 transition-opacity" onClick={handleClose} />

          <span className="hidden sm:inline-block sm:h-screen sm:align-middle">&#8203;</span>

          <div className="relative inline-block transform overflow-hidden rounded-lg bg-white text-left align-bottom shadow-xl transition-all sm:my-8 sm:w-full sm:max-w-md sm:align-middle">
            <div className="bg-white px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
              <div className="text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-green-100">
                  <svg className="h-6 w-6 text-green-600" fill="none" viewBox="0 0 24 24" strokeWidth="1.5" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                  </svg>
                </div>
                <h3 className="mt-4 text-lg font-medium leading-6 text-gray-900">
                  Employee Created Successfully!
                </h3>
                <div className="mt-4">
                  <p className="text-sm text-gray-500 mb-2">
                    Please save the temporary password. It will only be shown once.
                  </p>
                  <div className="bg-gray-100 rounded-lg p-4 mt-3">
                    <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Temporary Password</p>
                    <p className="text-lg font-mono font-semibold text-gray-900 select-all">
                      {tempPassword}
                    </p>
                  </div>
                  <p className="mt-3 text-xs text-amber-600">
                    ⚠️ The employee should change this password on first login.
                  </p>
                </div>
              </div>
            </div>
            <div className="bg-gray-50 px-4 py-3 sm:flex sm:flex-row-reverse sm:px-6">
              <button
                type="button"
                className="btn-primary w-full sm:w-auto"
                onClick={handleClose}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex min-h-screen items-center justify-center px-4 pt-4 pb-20 text-center sm:block sm:p-0">
        {/* Background overlay */}
        <div className="fixed inset-0 bg-gray-500 bg-opacity-75 transition-opacity" onClick={handleClose} />

        <span className="hidden sm:inline-block sm:h-screen sm:align-middle">&#8203;</span>

        {/* Modal panel */}
        <div className="relative inline-block transform overflow-hidden rounded-lg bg-white text-left align-bottom shadow-xl transition-all sm:my-8 sm:w-full sm:max-w-2xl sm:align-middle">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
            <div>
              <h3 className="text-lg font-semibold text-gray-900">Add New Employee</h3>
              <p className="text-sm text-gray-500">
                {step === 1 ? 'Step 1: Select Discord Member' : 'Step 2: Employee Details'}
              </p>
            </div>
            <button
              type="button"
              className="rounded-md text-gray-400 hover:text-gray-500 focus:outline-none focus:ring-2 focus:ring-primary-500"
              onClick={handleClose}
            >
              <XMarkIcon className="h-6 w-6" />
            </button>
          </div>

          {fetchingData ? (
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
              <span className="ml-2 text-gray-500">Loading...</span>
            </div>
          ) : step === 1 ? (
            /* Step 1: Discord Member Selection */
            <div className="px-6 py-4">
              <div className="mb-4">
                <p className="text-sm text-gray-600 mb-3">
                  Select a Discord member from <strong>{guildInfo?.name || 'your server'}</strong> to add as an employee.
                  Only members not yet linked to an employee are shown.
                </p>
                
                {/* Search */}
                <div className="relative">
                  <MagnifyingGlassIcon className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Search members..."
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    className="input pl-10"
                  />
                </div>
              </div>

              {/* Members List */}
              <div className="max-h-80 overflow-y-auto border rounded-lg">
                {filteredMembers.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    {discordMembers.length === 0 
                      ? 'No unlinked Discord members found'
                      : 'No members match your search'
                    }
                  </div>
                ) : (
                  <div className="divide-y">
                    {filteredMembers.map((member) => (
                      <button
                        key={member.discordId}
                        onClick={() => selectDiscordMember(member)}
                        className="w-full flex items-center gap-3 p-3 hover:bg-gray-50 transition-colors text-left"
                      >
                        {member.avatar ? (
                          <img 
                            src={member.avatar} 
                            alt={member.displayName}
                            className="w-10 h-10 rounded-full"
                          />
                        ) : (
                          <UserCircleIcon className="w-10 h-10 text-gray-300" />
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-gray-900 truncate">
                            {member.displayName}
                          </p>
                          <p className="text-sm text-gray-500 truncate">
                            @{member.username}
                          </p>
                        </div>
                        {member.roles.length > 0 && (
                          <div className="flex flex-wrap gap-1 max-w-[150px]">
                            {member.roles.slice(0, 2).map((role) => (
                              <span 
                                key={role.id}
                                className="px-2 py-0.5 text-xs rounded-full"
                                style={{ 
                                  backgroundColor: `${role.color}20`,
                                  color: role.color === '#000000' ? '#666' : role.color
                                }}
                              >
                                {role.name}
                              </span>
                            ))}
                            {member.roles.length > 2 && (
                              <span className="text-xs text-gray-400">
                                +{member.roles.length - 2}
                              </span>
                            )}
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between mt-4 pt-4 border-t">
                <button
                  type="button"
                  className="text-sm text-gray-500 hover:text-gray-700"
                  onClick={skipDiscordSelection}
                >
                  Skip - Add without Discord
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={handleClose}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            /* Step 2: Employee Details Form */
            <form onSubmit={handleSubmit}>
              <div className="max-h-[calc(100vh-200px)] overflow-y-auto px-6 py-4">
                <div className="space-y-6">
                  {/* Selected Discord Member Preview */}
                  {formData.discordId && (
                    <div className="flex items-center gap-3 p-3 bg-indigo-50 rounded-lg border border-indigo-200">
                      {formData.discordAvatar ? (
                        <img 
                          src={formData.discordAvatar} 
                          alt={formData.discordUsername}
                          className="w-12 h-12 rounded-full"
                        />
                      ) : (
                        <UserCircleIcon className="w-12 h-12 text-indigo-300" />
                      )}
                      <div className="flex-1">
                        <p className="font-medium text-indigo-900">
                          Linked to Discord: @{formData.discordUsername}
                        </p>
                        <p className="text-sm text-indigo-600">
                          ID: {formData.discordId}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="text-sm text-indigo-600 hover:text-indigo-800"
                      >
                        Change
                      </button>
                    </div>
                  )}

                  {/* Personal Information */}
                  <div>
                    <h4 className="text-sm font-medium text-gray-900 mb-4">Personal Information</h4>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="firstName" className="label">
                          First Name <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          id="firstName"
                          name="firstName"
                          value={formData.firstName}
                          onChange={handleChange}
                          className={`input ${errors.firstName ? 'border-red-500 focus:ring-red-500' : ''}`}
                          placeholder="Enter first name"
                        />
                        {errors.firstName && <p className="mt-1 text-xs text-red-500">{errors.firstName}</p>}
                      </div>

                      <div>
                        <label htmlFor="lastName" className="label">
                          Last Name <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          id="lastName"
                          name="lastName"
                          value={formData.lastName}
                          onChange={handleChange}
                          className={`input ${errors.lastName ? 'border-red-500 focus:ring-red-500' : ''}`}
                          placeholder="Enter last name"
                        />
                        {errors.lastName && <p className="mt-1 text-xs text-red-500">{errors.lastName}</p>}
                      </div>

                      <div>
                        <label htmlFor="email" className="label">
                          Email <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="email"
                          id="email"
                          name="email"
                          value={formData.email}
                          onChange={handleChange}
                          className={`input ${errors.email ? 'border-red-500 focus:ring-red-500' : ''}`}
                          placeholder="employee@company.com"
                        />
                        {errors.email && <p className="mt-1 text-xs text-red-500">{errors.email}</p>}
                      </div>

                      <div>
                        <label htmlFor="phone" className="label">
                          Phone <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="tel"
                          id="phone"
                          name="phone"
                          value={formData.phone}
                          onChange={handleChange}
                          className={`input ${errors.phone ? 'border-red-500 focus:ring-red-500' : ''}`}
                          placeholder="+91 9876543210"
                        />
                        {errors.phone && <p className="mt-1 text-xs text-red-500">{errors.phone}</p>}
                      </div>

                      <div>
                        <label htmlFor="dateOfBirth" className="label">
                          Date of Birth <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="date"
                          id="dateOfBirth"
                          name="dateOfBirth"
                          value={formData.dateOfBirth}
                          onChange={handleChange}
                          className={`input ${errors.dateOfBirth ? 'border-red-500 focus:ring-red-500' : ''}`}
                        />
                        {errors.dateOfBirth && <p className="mt-1 text-xs text-red-500">{errors.dateOfBirth}</p>}
                      </div>

                      <div>
                        <label htmlFor="gender" className="label">
                          Gender <span className="text-red-500">*</span>
                        </label>
                        <select
                          id="gender"
                          name="gender"
                          value={formData.gender}
                          onChange={handleChange}
                          className={`input ${errors.gender ? 'border-red-500 focus:ring-red-500' : ''}`}
                        >
                          <option value="">Select gender</option>
                          {genderOptions.map(option => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                        {errors.gender && <p className="mt-1 text-xs text-red-500">{errors.gender}</p>}
                      </div>
                    </div>
                  </div>

                  {/* Employment Information */}
                  <div>
                    <h4 className="text-sm font-medium text-gray-900 mb-4">Employment Information</h4>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="departmentId" className="label">
                          Department <span className="text-red-500">*</span>
                        </label>
                        <select
                          id="departmentId"
                          name="departmentId"
                          value={formData.departmentId}
                          onChange={handleChange}
                          className={`input ${errors.departmentId ? 'border-red-500 focus:ring-red-500' : ''}`}
                        >
                          <option value="">Select department</option>
                          {departments.map(dept => (
                            <option key={dept._id} value={dept._id}>
                              {dept.name}
                            </option>
                          ))}
                        </select>
                        {errors.departmentId && <p className="mt-1 text-xs text-red-500">{errors.departmentId}</p>}
                      </div>

                      <div>
                        <label htmlFor="designationId" className="label">
                          Designation <span className="text-red-500">*</span>
                        </label>
                        <select
                          id="designationId"
                          name="designationId"
                          value={formData.designationId}
                          onChange={handleChange}
                          className={`input ${errors.designationId ? 'border-red-500 focus:ring-red-500' : ''}`}
                        >
                          <option value="">Select designation</option>
                          {designations.map(desig => (
                            <option key={desig._id} value={desig._id}>
                              {desig.title}
                            </option>
                          ))}
                        </select>
                        {errors.designationId && <p className="mt-1 text-xs text-red-500">{errors.designationId}</p>}
                      </div>

                      <div>
                        <label htmlFor="role" className="label">
                          Role <span className="text-red-500">*</span>
                        </label>
                        <select
                          id="role"
                          name="role"
                          value={formData.role}
                          onChange={handleChange}
                          className={`input ${errors.role ? 'border-red-500 focus:ring-red-500' : ''}`}
                        >
                          <option value="">Select role</option>
                          {roleOptions.map(option => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                        {errors.role && <p className="mt-1 text-xs text-red-500">{errors.role}</p>}
                      </div>

                      <div>
                        <label htmlFor="employmentType" className="label">
                          Employment Type <span className="text-red-500">*</span>
                        </label>
                        <select
                          id="employmentType"
                          name="employmentType"
                          value={formData.employmentType}
                          onChange={handleChange}
                          className={`input ${errors.employmentType ? 'border-red-500 focus:ring-red-500' : ''}`}
                        >
                          <option value="">Select employment type</option>
                          {employmentTypeOptions.map(option => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                        {errors.employmentType && <p className="mt-1 text-xs text-red-500">{errors.employmentType}</p>}
                      </div>

                      <div>
                        <label htmlFor="joinDate" className="label">
                          Join Date <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="date"
                          id="joinDate"
                          name="joinDate"
                          value={formData.joinDate}
                          onChange={handleChange}
                          className={`input ${errors.joinDate ? 'border-red-500 focus:ring-red-500' : ''}`}
                        />
                        {errors.joinDate && <p className="mt-1 text-xs text-red-500">{errors.joinDate}</p>}
                      </div>
                    </div>
                  </div>

                  {/* Salary Information */}
                  <div>
                    <h4 className="text-sm font-medium text-gray-900 mb-4">Salary Information (Optional)</h4>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="salary.basic" className="label">
                          Basic Salary
                        </label>
                        <input
                          type="number"
                          id="salary.basic"
                          name="salary.basic"
                          value={formData.salary.basic}
                          onChange={handleChange}
                          className="input"
                          placeholder="0.00"
                          min="0"
                          step="0.01"
                        />
                      </div>

                      <div>
                        <label htmlFor="salary.hra" className="label">
                          HRA
                        </label>
                        <input
                          type="number"
                          id="salary.hra"
                          name="salary.hra"
                          value={formData.salary.hra}
                          onChange={handleChange}
                          className="input"
                          placeholder="0.00"
                          min="0"
                          step="0.01"
                        />
                      </div>

                      <div>
                        <label htmlFor="salary.da" className="label">
                          DA
                        </label>
                        <input
                          type="number"
                          id="salary.da"
                          name="salary.da"
                          value={formData.salary.da}
                          onChange={handleChange}
                          className="input"
                          placeholder="0.00"
                          min="0"
                          step="0.01"
                        />
                      </div>

                      <div>
                        <label htmlFor="salary.otherAllowances" className="label">
                          Other Allowances
                        </label>
                        <input
                          type="number"
                          id="salary.otherAllowances"
                          name="salary.otherAllowances"
                          value={formData.salary.otherAllowances}
                          onChange={handleChange}
                          className="input"
                          placeholder="0.00"
                          min="0"
                          step="0.01"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between border-t border-gray-200 bg-gray-50 px-6 py-4">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setStep(1)}
                  disabled={loading}
                >
                  ← Back
                </button>
                <div className="flex gap-3">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={handleClose}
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
                      <>
                        <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                        Creating...
                      </>
                    ) : (
                      'Add Employee'
                    )}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
