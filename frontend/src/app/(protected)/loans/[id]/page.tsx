"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import axios from "axios";
import api from "@/lib/api";
import { parseApiError } from "@/lib/errors";
import { formatDate, formatMoney } from "@/lib/format";
import type { Installment, Loan } from "@/types";
import Alert from "@/components/Alert";
import EmptyState from "@/components/EmptyState";
import Spinner from "@/components/Spinner";
import StatusBadge from "@/components/StatusBadge";

async function fetchLoanData(id: string) {
  const [loanResponse, scheduleResponse] = await Promise.all([
    api.get<Loan>(`/loans/${id}/`),
    api.get<Installment[]>(`/loans/${id}/installments/`),
  ]);
  return { loan: loanResponse.data, installments: scheduleResponse.data };
}

function describeLoadError(error: unknown): string {
  if (axios.isAxiosError(error) && error.response?.status === 404) {
    return "We could not find this loan.";
  }
  return parseApiError(error).message;
}

export default function LoanDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const [loan, setLoan] = useState<Loan | null>(null);
  const [installments, setInstallments] = useState<Installment[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [payingId, setPayingId] = useState<number | null>(null);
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
  }, [id]);

  async function reload() {
    try {
      const data = await fetchLoanData(id);
      setLoan(data.loan);
      setInstallments(data.installments);
      setLoadError("");
    } catch (error) {
      setLoadError(describeLoadError(error));
    }
  }

  async function handlePay(installment: Installment) {
    setPayingId(installment.id);
    setMessage(null);
    try {
      await api.post(`/installments/${installment.id}/pay/`, {
        amount: installment.emi_amount,
      });
      setMessage({
        type: "success",
        text: `Installment #${installment.installment_number} was paid successfully.`,
      });
    } catch (error) {
      setMessage({ type: "error", text: parseApiError(error).message });
    } finally {
      setPayingId(null);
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

  const canPay = loan.status === "APPROVED" || loan.status === "ACTIVE";
  const nextPending = installments.find((item) => item.status === "PENDING");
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
        </dl>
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
                  <th className="px-3 py-2 text-right">Remaining balance</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Payment</th>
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
                      {formatMoney(item.remaining_balance)}
                    </td>
                    <td className="px-3 py-2">
                      <StatusBadge
                        status={item.status}
                        label={item.status === "PAID" ? "Paid" : "Pending"}
                      />
                    </td>
                    <td className="whitespace-nowrap px-3 py-2">
                      {item.repayment ? (
                        <span className="text-xs text-slate-600">
                          {formatMoney(item.repayment.amount_paid)} on{" "}
                          {formatDate(item.repayment.payment_date)}
                        </span>
                      ) : canPay && item.id === nextPending?.id ? (
                        <button
                          onClick={() => handlePay(item)}
                          disabled={payingId !== null}
                          className="rounded-md bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {payingId === item.id
                            ? "Paying..."
                            : "Simulate Payment"}
                        </button>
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
        {canPay && nextPending && (
          <p className="mt-2 text-xs text-slate-500">
            Installments are paid in order. Payments here are simulated, so no
            real money moves.
          </p>
        )}
      </section>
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
