"use client";

import { useEffect, useState } from "react";
import api from "@/lib/api";
import { parseApiError } from "@/lib/errors";
import type { Loan } from "@/types";
import Alert from "@/components/Alert";
import EmptyState from "@/components/EmptyState";
import LoanCard from "@/components/LoanCard";
import Spinner from "@/components/Spinner";

export default function MyLoansPage() {
  const [loans, setLoans] = useState<Loan[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadLoans() {
      try {
        const { data } = await api.get<Loan[]>("/loans/");
        setLoans(data);
      } catch (err) {
        setError(parseApiError(err).message);
      } finally {
        setLoading(false);
      }
    }
    loadLoans();
  }, []);

  if (loading) return <Spinner />;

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
    </div>
  );
}
