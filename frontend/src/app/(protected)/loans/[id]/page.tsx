"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import axios from "axios";
import api from "@/lib/api";
import { parseApiError } from "@/lib/errors";
import { formatDate, formatMoney } from "@/lib/format";
import type { Installment, Loan, LoanStatusEntry, Payment } from "@/types";
import Alert from "@/components/Alert";
import { useAuth } from "@/components/AuthProvider";
import EmptyState from "@/components/EmptyState";
import { buttonClass, inputClass } from "@/components/FormField";
import Spinner from "@/components/Spinner";
import StatusBadge from "@/components/StatusBadge";

function newKey(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

async function fetchLoanData(id: string) {
  const [loanResponse, scheduleResponse] = await Promise.all([
    api.get<Loan>(`/loans/${id}/`),
    api.get<Installment[]>(`/loans/${id}/installments/`),
  ]);
  return { loan: loanResponse.data, installments: scheduleResponse.data };
}

async function fetchHistory(id: string) {
  const { data } = await api.get<LoanStatusEntry[]>(`/loans/${id}/history/`);
  return data;
}

function describeLoadError(error: unknown): string {
  if (axios.isAxiosError(error) && error.response?.status === 404) {
    return "We could not find this loan.";
  }
  return parseApiError(error).message;
}

export default function LoanDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [loan, setLoan] = useState<Loan | null>(null);
  const [installments, setInstallments] = useState<Installment[]>([]);
  const [history, setHistory] = useState<LoanStatusEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [paying, setPaying] = useState(false);
  const [payAmount, setPayAmount] = useState("");

  const attempt = useRef<{ amount: string; key: string } | null>(null);
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    fetchLoanData(id)
      .then((data) => {
        setLoan(data.loan);
        setInstallments(data.installments);
      })
      .catch((error) => setLoadError(describeLoadError(error)))
      .finally(() => setLoading(false));
    fetchHistory(id)
      .then(setHistory)
      .catch(() => setHistory([]));
  }, [id]);

  async function reload() {
    try {
      const data = await fetchLoanData(id);
      setLoan(data.loan);
      setInstallments(data.installments);
      setHistory(await fetchHistory(id));
      setLoadError("");
    } catch (error) {
      setLoadError(describeLoadError(error));
    }
  }

  function keyFor(amount: string): string {
    if (!attempt.current || attempt.current.amount !== amount) {
      attempt.current = { amount, key: newKey() };
    }
    return attempt.current.key;
  }

  async function handlePay(event: React.FormEvent) {
    event.preventDefault();
    const amount = payAmount.trim();
    if (!/^\d+(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) {
      setMessage({
        type: "error",
        text: "Enter a valid amount (up to 2 decimals).",
      });
      return;
    }

    setPaying(true);
    setMessage(null);
    try {
      const { data } = await api.post<{ payment: Payment }>(
        `/loans/${id}/pay/`,
        { amount },
        { headers: { "Idempotency-Key": keyFor(amount) } },
      );
      attempt.current = null;
      setPayAmount("");
      setMessage({
        type: "success",
        text: `Payment of ${formatMoney(data.payment.amount)} received. Receipt ${data.payment.reference}.`,
      });
    } catch (error) {
      if (
        axios.isAxiosError(error) &&
        error.response &&
        error.response.status < 500
      ) {
        attempt.current = null;
      }
      setMessage({ type: "error", text: parseApiError(error).message });
    } finally {
      setPaying(false);
      await reload();
    }
  }

  async function handleWithdraw() {
    if (!window.confirm("Withdraw this application? This cannot be undone."))
      return;
    setMessage(null);
    try {
      await api.post(`/loans/${id}/withdraw/`);
      setMessage({ type: "success", text: "Your application was withdrawn." });
    } catch (error) {
      setMessage({ type: "error", text: parseApiError(error).message });
    } finally {
      await reload();
    }
  }

  async function handleSimulateOverdue() {
    setMessage(null);
    try {
      const { data } = await api.post<{ detail: string }>(
        `/loans/${id}/simulate-overdue/`,
      );
      setMessage({ type: "success", text: data.detail });
    } catch (error) {
      setMessage({ type: "error", text: parseApiError(error).message });
    } finally {
      await reload();
    }
  }

  if (loading) return <Spinner />;
  if (loadError || !loan) {
    return (
      <div className="space-y-4">
        <Alert type="error">{loadError || "Loan not found."}</Alert>
        <Link
          href="/loans"
          className="text-sm font-medium text-blue-700 hover:underline"
        >
          Back to My Loans
        </Link>
      </div>
    );
  }

  const isOwner = user?.username === loan.username;
  const canPay =
    isOwner && (loan.status === "APPROVED" || loan.status === "ACTIVE");
  const canWithdraw = isOwner && loan.status === "PENDING";
  const nextUnpaid = installments.find((item) => item.status !== "PAID");
  const totalDue = installments.reduce(
    (sum, item) => sum + Number(item.amount_due),
    0,
  );
  const paidCount = installments.filter(
    (item) => item.status === "PAID",
  ).length;

  return (
    <div>
      <Link href="/loans" className="text-sm text-blue-700 hover:underline">
        &larr; My Loans
      </Link>

      <div className="mb-6 mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">
          {loan.loan_type_display} Loan #{loan.id}
        </h1>
        <StatusBadge status={loan.status} label={loan.status_display} />
        {(loan.status === "APPROVED" || loan.status === "ACTIVE") && (
          <button
            onClick={handleSimulateOverdue}
            className="ml-auto rounded-md border border-amber-300 bg-amber-50 px-3 py-1 text-sm font-medium text-amber-800 hover:bg-amber-100"
          >
            Demo: simulate overdue
          </button>
        )}
        {canWithdraw && (
          <button
            onClick={handleWithdraw}
            className="ml-auto rounded-md border border-slate-300 px-3 py-1 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            Withdraw application
          </button>
        )}
      </div>

      <section className="rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="mb-4 text-lg font-semibold">Loan Information</h2>
        <dl className="grid gap-4 sm:grid-cols-3">
          <Info label="Loan Amount" value={formatMoney(loan.amount)} />
          <Info
            label="Interest Rate"
            value={`${loan.annual_interest_rate}% per year`}
          />
          <Info
            label="Loan Duration"
            value={`${loan.duration_months} months`}
          />
          <Info label="Monthly EMI" value={formatMoney(loan.monthly_emi)} />
          <Info
            label="Total Interest"
            value={formatMoney(loan.total_interest)}
          />
          <Info label="Total Payment" value={formatMoney(loan.total_payment)} />
          <Info label="Applied On" value={formatDate(loan.created_at)} />
          {loan.approved_at && (
            <Info label="Approved On" value={formatDate(loan.approved_at)} />
          )}
          {loan.decided_by_username && loan.decided_at && (
            <Info
              label={loan.status === "REJECTED" ? "Rejected By" : "Decided By"}
              value={`${loan.decided_by_username} on ${formatDate(loan.decided_at)}`}
            />
          )}
        </dl>
        {loan.decision_reason && (
          <p className="mt-4 rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-700">
            <span className="font-medium">
              {loan.status === "REJECTED" ? "Reason for rejection: " : "Note: "}
            </span>
            {loan.decision_reason}
          </p>
        )}
      </section>

      <section className="mt-8">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">EMI Installment Schedule</h2>
          {installments.length > 0 && (
            <p className="text-sm text-slate-500">
              {paidCount} of {installments.length} installments paid
            </p>
          )}
        </div>

        {message && (
          <div className="mb-3">
            <Alert type={message.type}>{message.text}</Alert>
          </div>
        )}

        {canPay && nextUnpaid && (
          <form
            onSubmit={handlePay}
            className="mb-4 rounded-lg border border-slate-200 bg-white p-4"
          >
            <h3 className="text-sm font-semibold">Make a payment</h3>
            <p className="mt-1 text-xs text-slate-500">
              Next installment due: {formatMoney(nextUnpaid.amount_due)} on{" "}
              {formatDate(nextUnpaid.due_date)}
              {nextUnpaid.status === "OVERDUE" &&
                " (overdue, includes a late fee)"}
              . Pay less for a partial payment, or more to pay upcoming
              installments in advance. Total still owed:{" "}
              {formatMoney(String(totalDue))}.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input
                aria-label="Payment amount"
                inputMode="decimal"
                className={`${inputClass} max-w-48`}
                value={payAmount}
                placeholder="Amount (Rs.)"
                onChange={(e) => setPayAmount(e.target.value)}
              />
              <button
                type="button"
                className="rounded-md border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                onClick={() => setPayAmount(nextUnpaid.amount_due)}
              >
                Next installment
              </button>
              <button type="submit" disabled={paying} className={buttonClass}>
                {paying ? "Paying..." : "Pay (simulated)"}
              </button>
            </div>
          </form>
        )}

        {installments.length === 0 ? (
          <EmptyState
            title="No installment schedule"
            message={
              loan.status === "REJECTED"
                ? "This application was rejected, so no schedule was created."
                : "The schedule is created automatically once an admin approves this loan."
            }
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">Due date</th>
                  <th className="px-3 py-2 text-right">Principal</th>
                  <th className="px-3 py-2 text-right">Interest</th>
                  <th className="px-3 py-2 text-right">EMI</th>
                  <th className="px-3 py-2 text-right">Late fee</th>
                  <th className="px-3 py-2 text-right">Paid</th>
                  <th className="px-3 py-2 text-right">Remaining balance</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Payments</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {installments.map((item) => (
                  <tr key={item.id}>
                    <td className="px-3 py-2 font-medium">
                      {item.installment_number}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2">
                      {formatDate(item.due_date)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {formatMoney(item.principal_amount)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {formatMoney(item.interest_amount)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {formatMoney(item.emi_amount)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {Number(item.late_fee) > 0 ? (
                        <span className="text-red-700">
                          {formatMoney(item.late_fee)}
                        </span>
                      ) : (
                        <span className="text-slate-400">&mdash;</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {formatMoney(
                        String(
                          Number(item.emi_paid) + Number(item.late_fee_paid),
                        ),
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {formatMoney(item.remaining_balance)}
                    </td>
                    <td className="px-3 py-2">
                      <StatusBadge
                        status={item.status}
                        label={item.status_display}
                      />
                    </td>
                    <td className="px-3 py-2">
                      {item.repayments.length > 0 ? (
                        item.repayments.map((repayment, index) => (
                          <div
                            key={index}
                            className="whitespace-nowrap text-xs text-slate-600"
                          >
                            {formatMoney(repayment.amount_paid)} on{" "}
                            {formatDate(repayment.payment_date)}
                            {repayment.payment_reference && (
                              <span className="text-slate-400">
                                {" "}
                                ({repayment.payment_reference})
                              </span>
                            )}
                          </div>
                        ))
                      ) : (
                        <span className="text-xs text-slate-400">&mdash;</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {canPay && nextUnpaid && (
          <p className="mt-2 text-xs text-slate-500">
            Payments go to the oldest unpaid installment first. They are
            simulated, so no real money moves.
          </p>
        )}
      </section>

      {history.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-lg font-semibold">History</h2>
          <ol className="space-y-2 rounded-lg border border-slate-200 bg-white p-4 text-sm">
            {history.map((entry, index) => (
              <li key={index} className="flex flex-wrap gap-x-2">
                <span className="text-slate-500">
                  {formatDate(entry.created_at)}
                </span>
                <span className="font-medium">
                  {entry.from_status
                    ? `${entry.from_status} → ${entry.to_status}`
                    : entry.to_status}
                </span>
                {entry.changed_by_username && (
                  <span className="text-slate-500">
                    by {entry.changed_by_username}
                  </span>
                )}
                {entry.reason && (
                  <span className="text-slate-700">&ndash; {entry.reason}</span>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-slate-500">
        {label}
      </dt>
      <dd className="mt-0.5 font-medium text-slate-900">{value}</dd>
    </div>
  );
}
