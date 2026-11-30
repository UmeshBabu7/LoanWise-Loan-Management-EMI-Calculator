
export type LoanType = "PERSONAL" | "EDUCATION" | "HOME";
export type LoanStatus =
  | "PENDING"
  | "APPROVED"
  | "ACTIVE"
  | "COMPLETED"
  | "REJECTED"
  | "WITHDRAWN";
export type InstallmentStatus = "PENDING" | "PARTIAL" | "OVERDUE" | "PAID";

export interface User {
  id: number;
  username: string;
  email: string;
  is_staff: boolean;
  email_verified: boolean;
}

export interface Loan {
  id: number;
  loan_type: LoanType;
  loan_type_display: string;
  amount: string;
  annual_interest_rate: string;
  duration_months: number;
  monthly_emi: string;
  total_interest: string;
  total_payment: string;
  monthly_income: string | null;
  status: LoanStatus;
  status_display: string;
  created_at: string;
  approved_at: string | null;
  username: string;
  decided_by_username: string | null;
  decided_at: string | null;
  decision_reason: string;
}

export interface LoanStatusEntry {
  from_status: string;
  to_status: string;
  changed_by_username: string | null;
  reason: string;
  created_at: string;
}

export interface InterestRateSlab {
  loan_type: LoanType;
  min_months: number;
  max_months: number;
  annual_interest_rate: string;
}

export interface Repayment {
  installment_number: number;
  amount_paid: string;
  late_fee_portion: string;
  payment_date: string;
  payment_reference: string | null;
}

export interface Payment {
  reference: string;
  amount: string;
  gateway: string;
  gateway_reference: string;
  created_at: string;
  allocations: Repayment[];
}

export interface Installment {
  id: number;
  installment_number: number;
  due_date: string;
  principal_amount: string;
  interest_amount: string;
  emi_amount: string;
  remaining_balance: string;
  emi_paid: string;
  late_fee: string;
  late_fee_paid: string;
  amount_due: string;
  status: InstallmentStatus;
  status_display: string;
  repayments: Repayment[];
}

export interface EmiResult {
  monthly_emi: string;
  total_interest: string;
  total_payment: string;
}

export interface DashboardStats {
  total_applications: number;
  outstanding_amount: string;
  overdue_installments: number;
  overdue_amount: string;
  recent_loans: Loan[];
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}
