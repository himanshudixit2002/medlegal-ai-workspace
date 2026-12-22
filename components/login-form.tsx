"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Role } from "@/lib/types";
import { Notice } from "./notice";

const ROLES: { value: Role; label: string; description: string }[] = [
  { value: "staff", label: "Staff", description: "Adds cases, runs AI analysis, sends to the CRM" },
  { value: "reviewer", label: "Reviewer", description: "Edits and approves summaries" },
];

export function LoginForm() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const isSignup = mode === "signup";

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    setBusy(true);
    setMessage(null);

    try {
      const { auth } = createClient();
      const { data, error } = isSignup
        ? await auth.signUp({
            email,
            password,
            options: { data: { full_name: String(form.get("full_name")).trim(), role: form.get("role") } },
          })
        : await auth.signInWithPassword({ email, password });

      if (error) {
        setMessage({ tone: "error", text: error.message });
      } else if (!data.session) {
        setMode("login");
        setMessage({ tone: "success", text: "Check your email to confirm your account, then log in." });
      } else {
        router.replace("/cases");
        router.refresh();
        return; // Stay busy until the next page loads.
      }
    } catch {
      setMessage({ tone: "error", text: "Could not reach Supabase. Check the project URL and your connection." });
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <h1 className="text-xl font-bold">{isSignup ? "Create an account" : "Log in"}</h1>
      {message && <Notice tone={message.tone}>{message.text}</Notice>}

      {isSignup && (
        <div>
          <label htmlFor="full_name" className="label">
            Full name
          </label>
          <input id="full_name" name="full_name" required maxLength={120} autoComplete="name" className="field" />
        </div>
      )}
      <div>
        <label htmlFor="email" className="label">
          Email
        </label>
        <input id="email" name="email" type="email" required autoComplete="email" className="field" />
      </div>
      <div>
        <label htmlFor="password" className="label">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          minLength={isSignup ? 8 : undefined}
          autoComplete={isSignup ? "new-password" : "current-password"}
          className="field"
        />
        {isSignup && <p className="mt-1.5 text-xs text-muted">At least 8 characters</p>}
      </div>

      {isSignup && (
        <fieldset>
          <legend className="label">Role</legend>
          <div className="space-y-2">
            {ROLES.map(({ value, label, description }) => (
              <label
                key={value}
                className="flex cursor-pointer gap-3 rounded-md border border-line px-3 py-2.5 text-sm has-checked:border-petrol has-checked:bg-petrol/5"
              >
                <input
                  type="radio"
                  name="role"
                  value={value}
                  defaultChecked={value === "staff"}
                  className="mt-0.5 accent-petrol"
                />
                <span>
                  <span className="font-semibold">{label}</span>
                  <span className="block text-muted">{description}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <button type="submit" disabled={busy} className="btn btn-primary w-full">
        {busy ? "Please wait…" : isSignup ? "Create account" : "Log in"}
      </button>
      <p className="text-sm text-muted">
        {isSignup ? "Already have an account?" : "New here?"}{" "}
        <button
          type="button"
          className="link"
          onClick={() => {
            setMode(isSignup ? "login" : "signup");
            setMessage(null);
          }}
        >
          {isSignup ? "Log in" : "Create an account"}
        </button>
      </p>
    </form>
  );
}
