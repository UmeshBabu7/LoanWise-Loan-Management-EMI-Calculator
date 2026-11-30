"use client";

import { useState } from "react";
import api from "@/lib/api";
import { parseApiError } from "@/lib/errors";
import { useAuth } from "./AuthProvider";

export default function VerifyEmailBanner() {
  const { user } = useAuth();
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState("");

  if (!user || user.is_staff || user.email_verified) return null;

  async function resend() {
    setSending(true);
    setNote("");
    try {
      await api.post("/auth/resend-verification/");
      setNote("Verification email sent. Check your inbox.");
    } catch (error) {
      setNote(parseApiError(error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      role="status"
      className="mb-6 flex flex-wrap items-center gap-3 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
    >
      <span>
        Please verify your email address ({user.email || "none on file"}) to
        apply for loans.
      </span>
      <button
        onClick={resend}
        disabled={sending}
        className="font-semibold underline disabled:opacity-60"
      >
        {sending ? "Sending..." : "Resend email"}
      </button>
      {note && <span className="text-amber-800">{note}</span>}
    </div>
  );
}
