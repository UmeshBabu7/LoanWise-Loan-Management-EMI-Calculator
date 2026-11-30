

export const LIMITS = {
  minAmount: 1000,
  maxAmount: 100_000_000,
  minRate: 0,
  maxRate: 100,
  minMonths: 1,
  maxMonths: 360,
};

export interface LoanFormValues {
  amount: string;
  rate?: string; 
  months: string;
}

export type FormErrors = Partial<Record<"amount" | "rate" | "months" | "income", string>>;

export function validateLoanForm(
  { amount, rate = "", months }: LoanFormValues,
  { requireRate = true }: { requireRate?: boolean } = {},
): FormErrors {
  const errors: FormErrors = {};

  const amountNumber = Number(amount);
  if (amount.trim() === "" || Number.isNaN(amountNumber)) {
    errors.amount = "Enter the loan amount.";
  } else if (amountNumber < LIMITS.minAmount || amountNumber > LIMITS.maxAmount) {
    errors.amount = `Amount must be between ${LIMITS.minAmount.toLocaleString()} and ${LIMITS.maxAmount.toLocaleString()}.`;
  } else if (!/^\d+(\.\d{1,2})?$/.test(amount.trim())) {
    errors.amount = "Use at most 2 decimal places.";
  }

  if (requireRate) {
    const rateNumber = Number(rate);
    if (rate.trim() === "" || Number.isNaN(rateNumber)) {
      errors.rate = "Enter the annual interest rate (0 is allowed).";
    } else if (rateNumber < LIMITS.minRate || rateNumber > LIMITS.maxRate) {
      errors.rate = `Rate must be between ${LIMITS.minRate} and ${LIMITS.maxRate}.`;
    } else if (!/^\d+(\.\d{1,2})?$/.test(rate.trim())) {
      errors.rate = "Use at most 2 decimal places.";
    }
  }

  const monthsNumber = Number(months);
  if (months.trim() === "" || !Number.isInteger(monthsNumber)) {
    errors.months = "Enter the duration as a whole number of months.";
  } else if (monthsNumber < LIMITS.minMonths || monthsNumber > LIMITS.maxMonths) {
    errors.months = `Duration must be between ${LIMITS.minMonths} and ${LIMITS.maxMonths} months.`;
  }

  return errors;
}

export function validateIncome(income: string): string | undefined {
  const value = Number(income);
  if (income.trim() === "" || Number.isNaN(value)) return "Enter your monthly income.";
  if (value <= 0) return "Income must be more than 0.";
  if (!/^\d+(\.\d{1,2})?$/.test(income.trim())) return "Use at most 2 decimal places.";
  return undefined;
}
