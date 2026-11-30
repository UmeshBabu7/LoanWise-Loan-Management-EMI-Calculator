"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import api from "@/lib/api";
import { parseApiError } from "@/lib/errors";
import { formatMoney } from "@/lib/format";
import type { DashboardStats } from "@/types";
import Alert from "@/components/Alert";
import EmptyState from "@/components/EmptyState";
import LoanCard from "@/components/LoanCard";
import Spinner from "@/components/Spinner";

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadStats() {
      try {
        const { data } = await api.get<DashboardStats>("/dashboard/");
        setStats(data);
      } catch (err) {
        setError(parseApiError(err).message);
      } finally {
        setLoading(false);
      }
    }
    loadStats();
  }, []);

  if (loading) return <Spinner />;
  if (error) return <Alert type="error">{error}</Alert>;
  if (!stats) return null;

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">Dashboard</h1>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-500">Total Loan Applications</p>
          <p className="mt-1 text-3xl font-bold">{stats.total_applications}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-500">Outstanding Loan Amount</p>
          <p className="mt-1 text-3xl font-bold">
            {formatMoney(stats.outstanding_amount)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Principal still owed on Approved and Active loans.
          </p>
        </div>
        <div
          className={`rounded-lg border p-5 ${stats.overdue_installments > 0 ? "border-red-200 bg-red-50" : "border-slate-200 bg-white"}`}
        >
          <p className="text-sm text-slate-500">Overdue Installments</p>
          <p className="mt-1 text-3xl font-bold">
            {stats.overdue_installments}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {stats.overdue_installments > 0
              ? `${formatMoney(stats.overdue_amount)} overdue, including late fees.`
              : "You are up to date."}
          </p>
        </div>
      </div>

      <div className="mb-3 mt-8 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Recent Loan Applications</h2>
        {stats.recent_loans.length > 0 && (
          <Link
            href="/loans"
            className="text-sm font-medium text-blue-700 hover:underline"
          >
            View all
          </Link>
        )}
      </div>

      {stats.recent_loans.length === 0 ? (
        <EmptyState
          title="No loan applications yet"
          message="Apply for your first loan to see it here."
          actionHref="/loans/apply"
          actionLabel="Apply for a loan"
        />
      ) : (
        <div className="grid gap-3">
          {stats.recent_loans.map((loan) => (
            <LoanCard key={loan.id} loan={loan} />
          ))}
        </div>
      )}
    </div>
  );
}
