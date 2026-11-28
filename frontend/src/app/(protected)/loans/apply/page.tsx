"use client";

import { useState } from "react";
import Link from "next/link";
import api from "@/lib/api";
import { parseApiError } from "@/lib/errors";
import { FormErrors, validateLoanForm } from "@/lib/validation";
import type { Loan } from "@/types";
import Alert from "@/components/Alert";
import FormField, { buttonClass, inputClass } from "@/components/FormField";

const LOAN_TYPES = [
  { value: "PERSONAL", label: "Personal" },
  { value: "EDUCATION", label: "Education" },
  { value: "HOME", label: "Home" },
];

const DURATIONS = [6, 12, 24, 36, 48, 60, 120, 180, 240, 360];

const emptyForm = { loanType: "PERSONAL", amount: "", rate: "", months: "12" };

export default function ApplyForLoanPage() {
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState<FormErrors>({});
  const [serverError, setServerError] = useState("");
  const [createdLoan, setCreatedLoan] = useState<Loan | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function update(field: keyof typeof form, value: string) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setServerError("");
    setCreatedLoan(null);

    const newErrors = validateLoanForm(form);
    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) return;

    setSubmitting(true);
    try {
      const { data } = await api.post<Loan>("/loans/", {
        loan_type: form.loanType,
        amount: form.amount,
        annual_interest_rate: form.rate,
        duration_months: Number(form.months),
      });
      setCreatedLoan(data);
      setForm(emptyForm); // ready for another application
    } catch (error) {
      const parsed = parseApiError(error);
      setErrors({ amount: parsed.fields.amount, rate: parsed.fields.annual_interest_rate, months: parsed.fields.duration_months });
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
            Your application was submitted and is now <strong>Pending</strong> admin review.{" "}
            <Link href={`/loans/${createdLoan.id}`} className="font-medium underline">View loan #{createdLoan.id}</Link>
          </Alert>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4 rounded-lg border border-slate-200 bg-white p-6">
        {serverError && <Alert type="error">{serverError}</Alert>}

        <FormField label="Loan type" htmlFor="loanType">
          <select id="loanType" className={inputClass} value={form.loanType} onChange={(e) => update("loanType", e.target.value)}>
            {LOAN_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
          </select>
        </FormField>

        <FormField label="Loan amount (Rs.)" htmlFor="amount" error={errors.amount}>
          <input id="amount" inputMode="decimal" className={inputClass} value={form.amount} placeholder="e.g. 500000"
                 onChange={(e) => update("amount", e.target.value)} />
        </FormField>

        <FormField label="Annual interest rate (%)" htmlFor="rate" error={errors.rate}>
          <input id="rate" inputMode="decimal" className={inputClass} value={form.rate} placeholder="e.g. 12"
                 onChange={(e) => update("rate", e.target.value)} />
        </FormField>

        <FormField label="Duration" htmlFor="months" error={errors.months}>
          <select id="months" className={inputClass} value={form.months} onChange={(e) => update("months", e.target.value)}>
            {DURATIONS.map((months) => <option key={months} value={months}>{months} months</option>)}
          </select>
        </FormField>

        <button type="submit" disabled={submitting} className={buttonClass}>
          {submitting ? "Submitting..." : "Submit application"}
        </button>
      </form>
    </div>
  );
}
