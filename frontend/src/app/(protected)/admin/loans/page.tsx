"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import api from "@/lib/api";
import { parseApiError } from "@/lib/errors";
import { formatDate, formatMoney } from "@/lib/format";
import type { Loan, Paginated } from "@/types";
import Alert from "@/components/Alert";
import { useAuth } from "@/components/AuthProvider";
import EmptyState from "@/components/EmptyState";
import Spinner from "@/components/Spinner";
import StatusBadge from "@/components/StatusBadge";

const TABS = [
  { value: "PENDING", label: "Pending" },
  { value: "APPROVED", label: "Approved" },
  { value: "ACTIVE", label: "Active" },
  { value: "COMPLETED", label: "Completed" },
  { value: "REJECTED", label: "Rejected" },
  { value: "WITHDRAWN", label: "Withdrawn" },
  { value: "", label: "All" },
];
const PAGE_SIZE = 15;

type Progress = {
  paid_installments: number;
  total_installments: number;
  outstanding_principal: string;
  next_due_date: string | null;
  overdue_installments: number;
};
type AdminLoan = Loan & { progress?: Progress };
type AdminPage = Paginated<AdminLoan> & {
  status_counts: Record<string, number>;
};

export default function AdminLoansPage() {
  const { user } = useAuth();
  const [status, setStatus] = useState("PENDING");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AdminPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [rejectingId, setRejectingId] = useState<number | null>(null);
  const [reason, setReason] = useState("");

  const load = useCallback(async () => {
    try {
      const { data } = await api.get<AdminPage>("/admin/loans/", {
        params: {
          status: status || undefined,
          search: search.trim() || undefined,
          page,
          page_size: PAGE_SIZE,
        },
      });
      setData(data);
      setError("");
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [status, search, page]);

  useEffect(() => {
    if (user?.is_staff) load();
  }, [user, load]);

  async function decide(loan: AdminLoan, action: "approve" | "reject") {
    if (action === "reject" && !reason.trim()) {
      setMessage({ type: "error", text: "Give a reason for the rejection." });
      return;
    }
    setBusyId(loan.id);
    setMessage(null);
    try {
      await api.post(
        `/loans/${loan.id}/${action}/`,
        action === "reject" ? { reason: reason.trim() } : {},
      );
      setMessage({
        type: "success",
        text: `Loan #${loan.id} was ${action === "approve" ? "approved" : "rejected"}.`,
      });
      setRejectingId(null);
      setReason("");
    } catch (err) {
      setMessage({ type: "error", text: parseApiError(err).message });
    } finally {
      setBusyId(null);
      await load();
    }
  }

  if (!user?.is_staff)
    return <Alert type="error">This page is for administrators.</Alert>;

  const pageCount = data ? Math.max(1, Math.ceil(data.count / PAGE_SIZE)) : 1;

  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold">Loan Review</h1>
      <p className="mb-4 text-sm text-slate-500">
        {data
          ? `${data.status_counts.PENDING ?? 0} application(s) waiting for a decision.`
          : " "}
      </p>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        {TABS.map((tab) => (
          <button
            key={tab.label}
            onClick={() => {
              setStatus(tab.value);
              setPage(1);
              setLoading(true);
            }}
            className={`rounded-full px-3 py-1 text-sm font-medium ${status === tab.value ? "bg-blue-600 text-white" : "bg-white text-slate-700 border border-slate-300 hover:bg-slate-100"}`}
          >
            {tab.label}
            {tab.value && data
              ? ` (${data.status_counts[tab.value] ?? 0})`
              : ""}
          </button>
        ))}
        <input
          aria-label="Search by username"
          placeholder="Search username"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="ml-auto rounded-md border border-slate-300 px-3 py-1 text-sm"
        />
      </div>

      {message && (
        <div className="mb-3">
          <Alert type={message.type}>{message.text}</Alert>
        </div>
      )}
      {error && <Alert type="error">{error}</Alert>}
      {loading && !data ? <Spinner /> : null}

      {data && data.results.length === 0 && (
        <EmptyState
          title="Nothing here"
          message="No loans match this filter."
        />
      )}

      {data && data.results.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2">Loan</th>
                <th className="px-3 py-2">Customer</th>
                <th className="px-3 py-2 text-right">Amount</th>
                <th className="px-3 py-2 text-right">Rate / Term</th>
                <th className="px-3 py-2 text-right">EMI</th>
                <th className="px-3 py-2 text-right">Income</th>
                <th className="px-3 py-2">Applied</th>
                <th className="px-3 py-2">Status</th>
                {status === "ACTIVE" && (
                  <>
                    <th className="px-3 py-2 text-right">Paid</th>
                    <th className="px-3 py-2 text-right">Outstanding</th>
                    <th className="px-3 py-2">Next due</th>
                  </>
                )}
                <th className="px-3 py-2">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.results.map((loan) => (
                <tr key={loan.id} className="align-top">
                  <td className="px-3 py-2">
                    <Link
                      href={`/loans/${loan.id}`}
                      className="font-medium text-blue-700 hover:underline"
                    >
                      #{loan.id} {loan.loan_type_display}
                    </Link>
                  </td>
                  <td className="px-3 py-2">{loan.username}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    {formatMoney(loan.amount)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    {loan.annual_interest_rate}% / {loan.duration_months}m
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    {formatMoney(loan.monthly_emi)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    {loan.monthly_income ? (
                      formatMoney(loan.monthly_income)
                    ) : (
                      <span className="text-slate-400">&mdash;</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">
                    {formatDate(loan.created_at)}
                  </td>
                  <td className="px-3 py-2">
                    <StatusBadge
                      status={loan.status}
                      label={loan.status_display}
                    />
                  </td>
                  {status === "ACTIVE" && (
                    <>
                      <td className="whitespace-nowrap px-3 py-2 text-right">
                        {loan.progress
                          ? `${loan.progress.paid_installments}/${loan.progress.total_installments}`
                          : "—"}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right">
                        {loan.progress
                          ? formatMoney(loan.progress.outstanding_principal)
                          : "—"}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">
                        {loan.progress?.next_due_date
                          ? formatDate(loan.progress.next_due_date)
                          : "—"}
                        {(loan.progress?.overdue_installments ?? 0) > 0 && (
                          <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">
                            {loan.progress?.overdue_installments} overdue
                          </span>
                        )}
                      </td>
                    </>
                  )}
                  <td className="px-3 py-2">
                    {loan.status === "PENDING" ? (
                      rejectingId === loan.id ? (
                        <div className="space-y-1">
                          <input
                            autoFocus
                            placeholder="Reason (shown to customer)"
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            className="w-48 rounded-md border border-slate-300 px-2 py-1 text-xs"
                          />
                          <div className="flex gap-1">
                            <button
                              disabled={busyId === loan.id}
                              onClick={() => decide(loan, "reject")}
                              className="rounded-md bg-red-600 px-2 py-1 text-xs font-semibold text-white disabled:opacity-60"
                            >
                              Confirm reject
                            </button>
                            <button
                              onClick={() => {
                                setRejectingId(null);
                                setReason("");
                              }}
                              className="rounded-md border border-slate-300 px-2 py-1 text-xs"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex gap-1">
                          <button
                            disabled={busyId === loan.id}
                            onClick={() => decide(loan, "approve")}
                            className="rounded-md bg-green-600 px-2 py-1 text-xs font-semibold text-white disabled:opacity-60"
                          >
                            Approve
                          </button>
                          <button
                            disabled={busyId === loan.id}
                            onClick={() => {
                              setRejectingId(loan.id);
                              setReason("");
                            }}
                            className="rounded-md border border-red-300 px-2 py-1 text-xs font-semibold text-red-700"
                          >
                            Reject
                          </button>
                        </div>
                      )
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

      {pageCount > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm">
          <button
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
            className="rounded-md border border-slate-300 px-3 py-1 disabled:opacity-50"
          >
            Previous
          </button>
          <span className="text-slate-500">
            Page {page} of {pageCount}
          </span>
          <button
            disabled={page >= pageCount}
            onClick={() => setPage(page + 1)}
            className="rounded-md border border-slate-300 px-3 py-1 disabled:opacity-50"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
