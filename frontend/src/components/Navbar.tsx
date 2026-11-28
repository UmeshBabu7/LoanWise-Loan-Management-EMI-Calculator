"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "./AuthProvider";

export default function Navbar() {
  const { user, loading, logout } = useAuth();
  const router = useRouter();

  async function handleLogout() {
    await logout();
    router.push("/login");
  }

  const linkClass = "text-sm font-medium text-slate-600 hover:text-blue-700";

  return (
    <header className="border-b border-slate-200 bg-white">
      <nav className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
        <Link href="/" className="text-lg font-bold text-blue-700">
          LoanWise
        </Link>

        <Link href="/emi-calculator" className={linkClass}>
          EMI Calculator
        </Link>

        {user && (
          <>
            <Link href="/dashboard" className={linkClass}>
              Dashboard
            </Link>
            <Link href="/loans" className={linkClass}>
              My Loans
            </Link>
            <Link href="/loans/apply" className={linkClass}>
              Apply for Loan
            </Link>
          </>
        )}

        <div className="ml-auto flex items-center gap-4">
          {loading ? null : user ? (
            <>
              <span className="text-sm text-slate-500">
                Hi, {user.username}
              </span>
              <button
                onClick={handleLogout}
                className="rounded-md border border-slate-300 px-3 py-1 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                Logout
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className={linkClass}>
                Login
              </Link>
              <Link
                href="/register"
                className="rounded-md bg-blue-600 px-3 py-1 text-sm font-medium text-white hover:bg-blue-700"
              >
                Register
              </Link>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
