"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { completeAccountStep } from "@/app/account-actions";
import { authenticate } from "@/app/sign-in/actions";
import { PasswordField } from "./password-field";
import "./sign-in.css";

export function SignIn({ invite, reset, recover, policies, localReset = false, skipVerification = false }: {
  invite?: string; reset?: boolean; recover?: boolean; policies?: { terms: string; privacy: string; version: string } | null; skipVerification?: boolean;
  localReset?: boolean;
}) {
  const [register, setRegister] = useState(false);
  const [recovering, setRecovering] = useState(Boolean(recover));
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [passwordLength, setPasswordLength] = useState(0);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setMessage("");
    try {
      const form = new FormData(event.currentTarget);
      if (recovering) {
        const result = await completeAccountStep(form);
        if (result.error) setError(result.error);
        else if ("message" in result && typeof result.message === "string") setMessage(result.message);
        return;
      }
      const result = await authenticate(form);
      if (result.error) setError(result.error);
      else window.location.replace(result.next ?? "/onboarding");
    } catch {
      setError("Unable to reach the app. Try again.");
    } finally {
      setPending(false);
    }
  }

  return <main className="auth-page">
    <section className="panel auth-card" aria-labelledby="auth-heading">
      <div className="auth-brand"><span className="brand-mark" aria-hidden="true">✦</span><strong>Orbit Marketing</strong></div>
      {register && <p className="auth-progress">Step 1 of {skipVerification && !invite ? 2 : 3} · Account</p>}
      <h1 id="auth-heading">{register ? "Create an account" : "Sign in"}</h1>
      <p>{recovering ? "Enter your email address to request a reset link."
        : register ? "Create your account to get started." : "Sign in to your marketing workspace."}</p>
      {invite && <p>Use the email address that received the invitation.</p>}
      {reset && !register && !recovering && <p role="status">Password updated. Sign in with your new password.</p>}
      <form className="auth-form" method="post" onSubmit={submit}>
        <input type="hidden" name="mode" value={recovering ? "forgot" : register ? "register" : "sign-in"} />
        {invite && <input type="hidden" name="invite" value={invite} />}
        {register && <label>Full name<input name="name" autoComplete="name" placeholder="Your full name" maxLength={120} required /></label>}
        <label>Email address<input name="email" type="email" autoComplete="email" placeholder="you@company.com" maxLength={254} required /></label>
        {!recovering && <PasswordField id="auth-password" key={String(register)} name="password" label="Password"
          autoComplete={register ? "new-password" : "current-password"} minLength={register ? 12 : undefined} maxLength={128}
          onChange={register ? (event) => setPasswordLength(event.target.value.length) : undefined}
          aria-describedby={register ? "password-hint" : undefined} required>
          {register && <small id="password-hint" className="auth-hint" aria-live="polite">{passwordLength === 0
            ? "Use at least 12 characters."
            : passwordLength < 12 ? `${12 - passwordLength} more characters needed.` : "Length requirement met. A longer, unique passphrase is stronger."}</small>}
          {!register && (localReset ? <Link href="/reset-password">Forgot password?</Link>
            : <button className="text-button" type="button" disabled={pending}
              onClick={() => { setError(""); setRecovering(true); }}>Forgot password?</button>)}
        </PasswordField>}
        {register && policies && <div className="organization-check">
          <input id="auth-policies" type="checkbox" name="policies" value={policies.version} required />
          <label htmlFor="auth-policies"><span>I agree to the <a href={policies.terms} target="_blank" rel="noreferrer">Terms of Service</a>
            {" and "}<a href={policies.privacy} target="_blank" rel="noreferrer">Privacy Policy</a>.</span></label>
        </div>}
        {error && <p className="error" role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}
        <button className="button" disabled={pending}>{pending ? "Please wait…" : recovering ? "Send reset link" : register ? "Create account" : "Sign in"}</button>
      </form>
      <div className="auth-footer">{register && "Already have an account? "}<button className="text-button" type="button" disabled={pending} onClick={() => {
        setError(""); setMessage(""); setPasswordLength(0);
        if (recovering) setRecovering(false);
        else setRegister(!register);
      }}>
        {recovering ? "Back to sign in" : register ? "Sign in" : "Create an account"}
      </button></div>
    </section>
  </main>;
}
