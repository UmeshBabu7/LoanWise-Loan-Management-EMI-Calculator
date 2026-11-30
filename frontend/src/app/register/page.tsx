"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import api from "@/lib/api";
import { parseApiError } from "@/lib/errors";
import { useAuth } from "@/components/AuthProvider";
import Alert from "@/components/Alert";
import FormField, { buttonClass, inputClass } from "@/components/FormField";

type Errors = Partial<
  Record<"username" | "email" | "password" | "confirm", string>
>;

export default function RegisterPage() {
  const router = useRouter();
  const { refreshUser } = useAuth();
  const [form, setForm] = useState({
    username: "",
    email: "",
    password: "",
    confirm: "",
  });
  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function update(field: keyof typeof form, value: string) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setServerError("");

    const newErrors: Errors = {};
    if (!form.username.trim()) newErrors.username = "Choose a username.";
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim()))
      newErrors.email = "Enter a valid email address.";
    if (form.password.length < 8)
      newErrors.password = "Password must be at least 8 characters.";
    if (form.confirm !== form.password)
      newErrors.confirm = "Passwords do not match.";
    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) return;

    setSubmitting(true);
    try {
      await api.post("/auth/register/", {
        username: form.username.trim(),
        email: form.email.trim(),
        password: form.password,
      });
    } catch (error) {
      const parsed = parseApiError(error);
      setErrors({
        username: parsed.fields.username,
        email: parsed.fields.email,
        password: parsed.fields.password,
      });
      setServerError(parsed.message);
      setSubmitting(false);
      return;
    }

    try {
      await api.post("/auth/login/", {
        username: form.username.trim(),
        password: form.password,
      });
      await refreshUser();
      router.push("/dashboard");
    } catch {
      router.push("/login");
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <h1 className="mb-6 text-2xl font-bold">Create an account</h1>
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
            value={form.username}
            autoComplete="username"
            onChange={(e) => update("username", e.target.value)}
          />
        </FormField>

        <FormField
          label="Email"
          htmlFor="email"
          error={errors.email}
          hint="We send a verification link here. You need a verified email to apply for loans."
        >
          <input
            id="email"
            type="email"
            className={inputClass}
            value={form.email}
            autoComplete="email"
            onChange={(e) => update("email", e.target.value)}
          />
        </FormField>

        <FormField
          label="Password"
          htmlFor="password"
          error={errors.password}
          hint="At least 8 characters."
        >
          <input
            id="password"
            type="password"
            className={inputClass}
            value={form.password}
            autoComplete="new-password"
            onChange={(e) => update("password", e.target.value)}
          />
        </FormField>

        <FormField
          label="Confirm password"
          htmlFor="confirm"
          error={errors.confirm}
        >
          <input
            id="confirm"
            type="password"
            className={inputClass}
            value={form.confirm}
            autoComplete="new-password"
            onChange={(e) => update("confirm", e.target.value)}
          />
        </FormField>

        <button
          type="submit"
          disabled={submitting}
          className={`${buttonClass} w-full`}
        >
          {submitting ? "Creating account..." : "Register"}
        </button>
      </form>
      <p className="mt-4 text-center text-sm text-slate-600">
        Already registered?{" "}
        <Link
          href="/login"
          className="font-medium text-blue-700 hover:underline"
        >
          Login
        </Link>
      </p>
    </div>
  );
}
