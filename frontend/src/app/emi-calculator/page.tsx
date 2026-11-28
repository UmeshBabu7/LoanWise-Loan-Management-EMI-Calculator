"use client";

import { useState } from "react";
import api from "@/lib/api";
import { parseApiError } from "@/lib/errors";
import { formatMoney } from "@/lib/format";
import { FormErrors, LIMITS, validateLoanForm } from "@/lib/validation";
import type { EmiResult } from "@/types";
import Alert from "@/components/Alert";
import FormField, { buttonClass, inputClass } from "@/components/FormField";

export default function EmiCalculatorPage() {
  const [values, setValues] = useState({ amount: "", rate: "", months: "" });
  const [errors, setErrors] = useState<FormErrors>({});
  const [serverError, setServerError] = useState("");
  const [result, setResult] = useState<EmiResult | null>(null);
  const [calculating, setCalculating] = useState(false);

  function update(field: keyof typeof values, value: string) {
    setValues((previous) => ({ ...previous, [field]: value }));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setServerError("");
    setResult(null);

    const newErrors = validateLoanForm(values);
    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) return;

    setCalculating(true);
    try {
      const { data } = await api.post<EmiResult>("/emi/calculate/", {
        amount: values.amount,
        annual_interest_rate: values.rate,
        duration_months: Number(values.months),
      });
      setResult(data);
    } catch (error) {
      const parsed = parseApiError(error);
      setErrors({
        amount: parsed.fields.amount,
        rate: parsed.fields.annual_interest_rate,
        months: parsed.fields.duration_months,
      });
      setServerError(parsed.message);
    } finally {
      setCalculating(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold">EMI Calculator</h1>
      <p className="mb-6 mt-1 text-sm text-slate-600">
        Works out your monthly instalment using the reducing balance method.
      </p>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="space-y-4 rounded-lg border border-slate-200 bg-white p-6"
      >
        {serverError && <Alert type="error">{serverError}</Alert>}

        <FormField
          label="Loan amount (Rs.)"
          htmlFor="amount"
          error={errors.amount}
          hint={`Between ${LIMITS.minAmount.toLocaleString()} and ${LIMITS.maxAmount.toLocaleString()}.`}
        >
          <input
            id="amount"
            inputMode="decimal"
            className={inputClass}
            value={values.amount}
            placeholder="e.g. 500000"
            onChange={(e) => update("amount", e.target.value)}
          />
        </FormField>

        <FormField
          label="Annual interest rate (%)"
          htmlFor="rate"
          error={errors.rate}
          hint="Enter 0 for an interest-free loan."
        >
          <input
            id="rate"
            inputMode="decimal"
            className={inputClass}
            value={values.rate}
            placeholder="e.g. 12"
            onChange={(e) => update("rate", e.target.value)}
          />
        </FormField>

        <FormField
          label="Duration (months)"
          htmlFor="months"
          error={errors.months}
          hint={`Between ${LIMITS.minMonths} and ${LIMITS.maxMonths} months.`}
        >
          <input
            id="months"
            inputMode="numeric"
            className={inputClass}
            value={values.months}
            placeholder="e.g. 24"
            onChange={(e) => update("months", e.target.value)}
          />
        </FormField>

        <button type="submit" disabled={calculating} className={buttonClass}>
          {calculating ? "Calculating..." : "Calculate EMI"}
        </button>
      </form>

      {result && (
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <ResultCard
            label="Monthly EMI"
            value={formatMoney(result.monthly_emi)}
            highlight
          />
          <ResultCard
            label="Total Interest"
            value={formatMoney(result.total_interest)}
          />
          <ResultCard
            label="Total Payment"
            value={formatMoney(result.total_payment)}
          />
        </div>
      )}
    </div>
  );
}

function ResultCard({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-lg border p-4 ${highlight ? "border-blue-200 bg-blue-50" : "border-slate-200 bg-white"}`}
    >
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
        {label}
      </p>
      <p className="mt-1 text-xl font-bold text-slate-900">{value}</p>
    </div>
  );
}
