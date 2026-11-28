
export type LoanType = "PERSONAL" | "EDUCATION" | "HOME";
export type LoanStatus = "PENDING" | "APPROVED" | "ACTIVE" | "COMPLETED" | "REJECTED";
export type InstallmentStatus = "PENDING" | "PAID";

export interface User {
  id: number;
  username: string;
  email: string;
  is_staff: boolean;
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
  status: LoanStatus;
  status_display: string;
  created_at: string;
  approved_at: string | null;
}

export interface Repayment {
  amount_paid: string;
  payment_date: string;
}

export interface Installment {
  id: number;
  installment_number: number;
  due_date: string;
  principal_amount: string;
  interest_amount: string;
  emi_amount: string;
  remaining_balance: string;
  status: InstallmentStatus;
  repayment: Repayment | null; 
}

export interface EmiResult {
  monthly_emi: string;
  total_interest: string;
  total_payment: string;
}

export interface DashboardStats {
  total_applications: number;
  outstanding_amount: string;
  recent_loans: Loan[];
}