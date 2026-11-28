"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { completeAccountStep } from "@/app/account-actions";
import { RegionalFields } from "@/components/regional-preferences";
import "./sign-in.css";

type Mode = "verify" | "resend" | "forgot" | "reset" | "invite" | "onboarding" | "select";
const titles: Record<Mode, string> = {
  verify: "Verify your email",
  resend: "Check your email",
  forgot: "Forgot password",
  reset: "Reset your password",
  invite: "Accept organization invitation",
  onboarding: "Set up your organization",
  select: "Select an organization",
};
const buttons: Record<Mode, string> = {
  verify: "Verify email",
  resend: "Resend verification email",
  forgot: "Send reset link",
  reset: "Save new password",
  invite: "Accept invitation",
  onboarding: "Create organization",
  select: "Continue to organization",
};

export function AccountStep({ mode, token = "", additional = false, notice, organizations = [], skipVerification = false }: {
  mode: Mode; token?: string; additional?: boolean; notice?: string; organizations?: { id: string; name: string }[]; skipVerification?: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ error?: string; message?: string }>({});

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    if (!form.has("mode")) form.set("mode", mode);
    setPending(true);
    setResult({});
    try {
      const outcome = await completeAccountStep(form);
      setResult(outcome);
      if (outcome.error) return;
      if (mode === "verify" || form.get("mode") === "dismiss") window.location.replace("/onboarding");
      if (mode === "reset") window.location.replace("/sign-in?reset=1");
      if (mode === "onboarding" || mode === "select" || mode === "invite") window.location.replace("/dashboard");
    } catch {
      setResult({ error: "Unable to reach the app. Try again." });
    } finally {
      setPending(false);
    }
  }

  return <main className="auth-page">
    <section className="panel auth-card" aria-labelledby="step-heading">
      <div className="auth-brand"><span className="brand-mark" aria-hidden="true">✦</span><strong>Orbit Marketing</strong></div>
      {(mode === "verify" || mode === "resend") && <p className="auth-progress">Step 2 of 3 · Email verification</p>}
      {mode === "onboarding" && !additional && <p className="auth-progress">Step {skipVerification ? "2 of 2" : "3 of 3"} · Organization</p>}
      {mode === "invite" && <p className="auth-progress">Step 3 of 3 · Organization</p>}
      <h1 id="step-heading">{titles[mode]}</h1>
      {notice && <p role="status">{notice}</p>}
      <form className="auth-form" method="post" onSubmit={submit}>
        {mode !== "onboarding" && token && <input type="hidden" name="token" value={token} />}
        {mode === "forgot" && <label>Email address<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>}
        {mode === "reset" && <>
          <label>New password<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
          <label>Confirm password<input name="confirm" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
        </>}
        {mode === "select" && <label>Organization<select name="workspace" defaultValue="" required>
          <option value="">Select an organization</option>
          {organizations.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select></label>}
        {mode === "onboarding" && <>
          <input type="hidden" name="request" value={token} />
          <input type="hidden" name="additional" value={String(additional)} />
          <label>Organization name<input name="name" autoComplete="organization" maxLength={120} required /></label>
          <label>Organization type<select name="type" defaultValue="" required>
            <option value="">Select an organization type</option>
            {["Marketing agency", "Business / Brand", "Freelancer", "Enterprise"].map((type) => <option key={type}>{type}</option>)}
          </select></label>
          <label>Website (optional)<input name="url" type="url" autoComplete="url" placeholder="https://example.com" /></label>
          <RegionalFields suggest />
          <p>You can adjust these preferences later in Organization settings.</p>
        </>}
        {result.error && <p className="error" role="alert">{result.error}</p>}
        {result.message && <p role="status">{result.message}</p>}
        <button className="button" disabled={pending}>{pending ? "Please wait…" : buttons[mode]}</button>
        {mode === "invite" && <button className="button secondary" name="mode" value="dismiss" disabled={pending}>Continue without this invitation</button>}
      </form>
      <div className="auth-footer"><Link href={mode === "reset" ? "/forgot-password" : mode === "onboarding" && additional ? "/dashboard" : "/sign-in"}>
        {mode === "reset" ? "Request another reset link" : mode === "onboarding" && additional ? "Back to dashboard" : "Back to sign in"}
      </Link></div>
    </section>
  </main>;
}
