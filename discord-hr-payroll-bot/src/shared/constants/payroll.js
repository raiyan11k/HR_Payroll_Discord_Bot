/**
 * Payroll Constants
 * Based on SRS Section 3.6
 */

const SALARY_COMPONENTS = {
  // Earnings
  BASIC_SALARY: 'basic_salary',
  HRA: 'hra',
  CONVEYANCE: 'conveyance',
  MEDICAL: 'medical',
  SPECIAL_ALLOWANCE: 'special_allowance',
  BONUS: 'bonus',
  OVERTIME: 'overtime',
  INCENTIVE: 'incentive',
  
  // Deductions
  PF: 'pf',
  ESI: 'esi',
  PROFESSIONAL_TAX: 'professional_tax',
  TDS: 'tds',
  LOAN_REPAYMENT: 'loan_repayment',
  OTHER_DEDUCTIONS: 'other_deductions',
};

const COMPONENT_TYPE = {
  EARNING: 'earning',
  DEDUCTION: 'deduction',
};

const SALARY_COMPONENT_CONFIG = {
  [SALARY_COMPONENTS.BASIC_SALARY]: {
    name: 'Basic Salary',
    type: COMPONENT_TYPE.EARNING,
    isMandatory: true,
    isPercentage: false,
    taxable: true,
  },
  [SALARY_COMPONENTS.HRA]: {
    name: 'House Rent Allowance',
    type: COMPONENT_TYPE.EARNING,
    isMandatory: false,
    isPercentage: true,
    percentageOf: SALARY_COMPONENTS.BASIC_SALARY,
    defaultPercentage: 40,
    taxable: true, // Partially exempt
  },
  [SALARY_COMPONENTS.CONVEYANCE]: {
    name: 'Conveyance Allowance',
    type: COMPONENT_TYPE.EARNING,
    isMandatory: false,
    isPercentage: false,
    taxable: false,
    maxExemption: 1600,
  },
  [SALARY_COMPONENTS.MEDICAL]: {
    name: 'Medical Allowance',
    type: COMPONENT_TYPE.EARNING,
    isMandatory: false,
    isPercentage: false,
    taxable: false,
    maxExemption: 15000,
  },
  [SALARY_COMPONENTS.SPECIAL_ALLOWANCE]: {
    name: 'Special Allowance',
    type: COMPONENT_TYPE.EARNING,
    isMandatory: false,
    isPercentage: false,
    taxable: true,
  },
  [SALARY_COMPONENTS.BONUS]: {
    name: 'Bonus',
    type: COMPONENT_TYPE.EARNING,
    isMandatory: false,
    isPercentage: false,
    taxable: true,
  },
  [SALARY_COMPONENTS.OVERTIME]: {
    name: 'Overtime Pay',
    type: COMPONENT_TYPE.EARNING,
    isMandatory: false,
    isPercentage: false,
    taxable: true,
  },
  [SALARY_COMPONENTS.PF]: {
    name: 'Provident Fund',
    type: COMPONENT_TYPE.DEDUCTION,
    isMandatory: true,
    isPercentage: true,
    percentageOf: SALARY_COMPONENTS.BASIC_SALARY,
    defaultPercentage: 12,
    employerContribution: 12,
  },
  [SALARY_COMPONENTS.ESI]: {
    name: 'Employee State Insurance',
    type: COMPONENT_TYPE.DEDUCTION,
    isMandatory: false,
    isPercentage: true,
    percentageOf: 'gross',
    defaultPercentage: 0.75,
    employerContribution: 3.25,
    maxGrossSalary: 21000, // ESI applicable only if gross <= 21000
  },
  [SALARY_COMPONENTS.PROFESSIONAL_TAX]: {
    name: 'Professional Tax',
    type: COMPONENT_TYPE.DEDUCTION,
    isMandatory: false,
    isPercentage: false,
    maxAmount: 200, // Varies by state
  },
  [SALARY_COMPONENTS.TDS]: {
    name: 'Tax Deducted at Source',
    type: COMPONENT_TYPE.DEDUCTION,
    isMandatory: false,
    isPercentage: true,
    calculated: true, // Calculated based on tax slab
  },
  [SALARY_COMPONENTS.LOAN_REPAYMENT]: {
    name: 'Loan Repayment',
    type: COMPONENT_TYPE.DEDUCTION,
    isMandatory: false,
    isPercentage: false,
  },
  [SALARY_COMPONENTS.OTHER_DEDUCTIONS]: {
    name: 'Other Deductions',
    type: COMPONENT_TYPE.DEDUCTION,
    isMandatory: false,
    isPercentage: false,
  },
};

const PAYROLL_STATUS = {
  DRAFT: 'draft',
  PROCESSING: 'processing',
  PROCESSED: 'processed',
  APPROVED: 'approved',
  PAID: 'paid',
  CANCELLED: 'cancelled',
};

const PAYSLIP_STATUS = {
  GENERATED: 'generated',
  SENT: 'sent',
  VIEWED: 'viewed',
};

module.exports = {
  SALARY_COMPONENTS,
  COMPONENT_TYPE,
  SALARY_COMPONENT_CONFIG,
  PAYROLL_STATUS,
  PAYSLIP_STATUS,
};
