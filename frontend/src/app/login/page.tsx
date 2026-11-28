"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import api from "@/lib/api";
import { parseApiError } from "@/lib/errors";
import { useAuth } from "@/components/AuthProvider";
import Alert from "@/components/Alert";
import FormField, { buttonClass, inputClass } from "@/components/FormField";

export default function LoginPage() {
  const router = useRouter();
  const { refreshUser } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{
    username?: string;
    password?: string;
  }>({});
  const [serverError, setServerError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setServerError("");

    const newErrors: typeof errors = {};
    if (!username.trim()) newErrors.username = "Enter your username.";
    if (!password) newErrors.password = "Enter your password.";
    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) return;

    setSubmitting(true);
    try {
      await api.post("/auth/login/", { username: username.trim(), password });
      await refreshUser();
      router.push("/dashboard");
    } catch (error) {
      setServerError(parseApiError(error).message);
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <h1 className="mb-6 text-2xl font-bold">Login</h1>
      <form
        onSubmit={handleSubmit}
        noValidate
        className="space-y-4 rounded-lg border border-slate-200 bg-white p-6"
      >
        {serverError && <Alert type="error">{serverError}</Alert>}

        <FormField label="Username" htmlFor="username" error={errors.username}>
          <input
            id="username"
            className={inputClass}
            value={username}
            autoComplete="username"
            onChange={(e) => setUsername(e.target.value)}
          />
        </FormField>

        <FormField label="Password" htmlFor="password" error={errors.password}>
          <input
            id="password"
            type="password"
            className={inputClass}
            value={password}
            autoComplete="current-password"
            onChange={(e) => setPassword(e.target.value)}
          />
        </FormField>

        <button
          type="submit"
          disabled={submitting}
          className={`${buttonClass} w-full`}
        >
          {submitting ? "Logging in..." : "Login"}
        </button>
      </form>
      <p className="mt-4 text-center text-sm text-slate-600">
        New here?{" "}
        <Link
          href="/register"
          className="font-medium text-blue-700 hover:underline"
        >
          Create an account
        </Link>
      </p>
    </div>
  );
}
