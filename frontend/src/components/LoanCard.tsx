import Link from "next/link";
import { formatDate, formatMoney } from "@/lib/format";
import type { Loan } from "@/types";
import StatusBadge from "./StatusBadge";

export default function LoanCard({ loan }: { loan: Loan }) {
  return (
    <Link
      href={`/loans/${loan.id}`}
      className="block rounded-lg border border-slate-200 bg-white p-4 transition hover:border-blue-400 hover:shadow-sm"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm text-slate-500">
            {loan.loan_type_display} loan #{loan.id}
          </p>
          <p className="text-lg font-semibold text-slate-900">
            {formatMoney(loan.amount)}
          </p>
        </div>
        <StatusBadge status={loan.status} label={loan.status_display} />
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
        <div>
          <dt className="text-xs text-slate-500">Monthly EMI</dt>
          <dd className="font-medium">{formatMoney(loan.monthly_emi)}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Duration</dt>
          <dd className="font-medium">{loan.duration_months} months</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Applied on</dt>
          <dd className="font-medium">{formatDate(loan.created_at)}</dd>
        </div>
      </dl>
    </Link>
  );
}
