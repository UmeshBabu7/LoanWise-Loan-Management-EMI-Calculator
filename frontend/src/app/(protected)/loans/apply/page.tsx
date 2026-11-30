"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import api from "@/lib/api";
import { parseApiError } from "@/lib/errors";
import { FormErrors, validateIncome, validateLoanForm } from "@/lib/validation";
import type { InterestRateSlab, Loan } from "@/types";
import Alert from "@/components/Alert";
import FormField, { buttonClass, inputClass } from "@/components/FormField";

const LOAN_TYPES = [
  { value: "PERSONAL", label: "Personal" },
  { value: "EDUCATION", label: "Education" },
  { value: "HOME", label: "Home" },
];

const DURATIONS = [6, 12, 24, 36, 48, 60, 120, 180, 240, 360];

const emptyForm = {
  loanType: "PERSONAL",
  amount: "",
  months: "12",
  income: "",
};

export default function ApplyForLoanPage() {
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState<FormErrors>({});
  const [serverError, setServerError] = useState("");
  const [createdLoan, setCreatedLoan] = useState<Loan | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [rates, setRates] = useState<InterestRateSlab[]>([]);

  useEffect(() => {
    api
      .get<InterestRateSlab[]>("/rates/")
      .then(({ data }) => setRates(data))
      .catch(() => setRates([]));
  }, []);

  // Display only: the server looks the rate up again when the form is submitted.
  const monthsNumber = Number(form.months);
  const currentRate = rates.find(
    (slab) =>
      slab.loan_type === form.loanType &&
      monthsNumber >= slab.min_months &&
      monthsNumber <= slab.max_months,
  );

  function update(field: keyof typeof form, value: string) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setServerError("");
    setCreatedLoan(null);

    const newErrors = validateLoanForm(
      { amount: form.amount, months: form.months },
      { requireRate: false },
    );
    const incomeError = validateIncome(form.income);
    if (incomeError) newErrors.income = incomeError;
    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) return;

    setSubmitting(true);
    try {
      const { data } = await api.post<Loan>("/loans/", {
        loan_type: form.loanType,
        amount: form.amount,
        duration_months: Number(form.months),
        monthly_income: form.income.trim(),
      });
      setCreatedLoan(data);
      setForm(emptyForm);
    } catch (error) {
      const parsed = parseApiError(error);
      setErrors({
        amount: parsed.fields.amount,
        months: parsed.fields.duration_months,
        income: parsed.fields.monthly_income,
      });
      setServerError(parsed.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-6 text-2xl font-bold">Apply for a Loan</h1>

      {createdLoan && (
        <div className="mb-4">
          <Alert type="success">
            Your application was submitted and is now <strong>Pending</strong>{" "}
            admin review.{" "}
            <Link
              href={`/loans/${createdLoan.id}`}
              className="font-medium underline"
            >
              View loan #{createdLoan.id}
            </Link>
          </Alert>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        noValidate
        className="space-y-4 rounded-lg border border-slate-200 bg-white p-6"
      >
        {serverError && <Alert type="error">{serverError}</Alert>}

        <FormField label="Loan type" htmlFor="loanType">
          <select
            id="loanType"
            className={inputClass}
            value={form.loanType}
            onChange={(e) => update("loanType", e.target.value)}
          >
            {LOAN_TYPES.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
        </FormField>

        <FormField
          label="Loan amount (Rs.)"
          htmlFor="amount"
          error={errors.amount}
        >
          <input
            id="amount"
            inputMode="decimal"
            className={inputClass}
            value={form.amount}
            placeholder="e.g. 500000"
            onChange={(e) => update("amount", e.target.value)}
          />
        </FormField>

        <FormField label="Duration" htmlFor="months" error={errors.months}>
          <select
            id="months"
            className={inputClass}
            value={form.months}
            onChange={(e) => update("months", e.target.value)}
          >
            {DURATIONS.map((months) => (
              <option key={months} value={months}>
                {months} months
              </option>
            ))}
          </select>
        </FormField>

        <FormField
          label="Monthly income (Rs.)"
          htmlFor="income"
          error={errors.income}
          hint="Used to check that the EMI is affordable. Your total EMIs must stay within half of this."
        >
          <input
            id="income"
            inputMode="decimal"
            className={inputClass}
            value={form.income}
            placeholder="e.g. 80000"
            onChange={(e) => update("income", e.target.value)}
          />
        </FormField>

        <div className="rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-700">
          Interest rate:{" "}
          <strong>
            {currentRate
              ? `${currentRate.annual_interest_rate}% per year`
              : "not available for this selection"}
          </strong>
          <p className="mt-0.5 text-xs text-slate-500">
            The lender sets the rate from the loan type and duration. It cannot
            be changed here.
          </p>
        </div>

        <button type="submit" disabled={submitting} className={buttonClass}>
          {submitting ? "Submitting..." : "Submit application"}
        </button>
      </form>
    </div>
  );
}
