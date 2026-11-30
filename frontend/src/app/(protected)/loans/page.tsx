"use client";

import { useEffect, useState } from "react";
import api from "@/lib/api";
import { parseApiError } from "@/lib/errors";
import type { Loan, Paginated } from "@/types";
import Alert from "@/components/Alert";
import EmptyState from "@/components/EmptyState";
import LoanCard from "@/components/LoanCard";
import Spinner from "@/components/Spinner";

export default function MyLoansPage() {
  const [loans, setLoans] = useState<Loan[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const PAGE_SIZE = 12;

  useEffect(() => {
    async function loadLoans() {
      setLoading(true);
      try {
        const { data } = await api.get<Paginated<Loan>>("/loans/", {
          params: { page, page_size: PAGE_SIZE },
        });
        setLoans(data.results);
        setTotal(data.count);
      } catch (err) {
        setError(parseApiError(err).message);
      } finally {
        setLoading(false);
      }
    }
    loadLoans();
  }, [page]);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  if (loading && loans.length === 0) return <Spinner />;

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">My Loans</h1>
      {error && <Alert type="error">{error}</Alert>}
      {!error && loans.length === 0 && (
        <EmptyState
          title="You have no loans yet"
          message="Once you apply, your applications and their status will be listed here."
          actionHref="/loans/apply"
          actionLabel="Apply for a loan"
        />
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {loans.map((loan) => (
          <LoanCard key={loan.id} loan={loan} />
        ))}
      </div>
      {pageCount > 1 && (
        <div className="mt-6 flex items-center justify-between text-sm">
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
