"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import api from "@/lib/api";
import { parseApiError } from "@/lib/errors";
import { useAuth } from "@/components/AuthProvider";
import Alert from "@/components/Alert";
import Spinner from "@/components/Spinner";

function VerifyEmail() {
  const token = useSearchParams().get("token");
  const { refreshUser } = useAuth();
  const [state, setState] = useState<"working" | "done" | "failed">("working");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) {
      setError("This link is missing its token.");
      setState("failed");
      return;
    }
    api
      .post("/auth/verify-email/", { token })
      .then(async () => {
        await refreshUser();
        setState("done");
      })
      .catch((err) => {
        setError(parseApiError(err).message);
        setState("failed");
      });
  }, [token, refreshUser]);

  if (state === "working") return <Spinner />;
  return (
    <div className="mx-auto max-w-md space-y-4">
      {state === "done" ? (
        <Alert type="success">
          Your email is verified. You can now apply for loans.
        </Alert>
      ) : (
        <Alert type="error">{error}</Alert>
      )}
      <Link
        href="/dashboard"
        className="text-sm font-medium text-blue-700 hover:underline"
      >
        Go to dashboard
      </Link>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <VerifyEmail />
    </Suspense>
  );
}
