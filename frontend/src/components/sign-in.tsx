"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { authenticate } from "@/app/sign-in/actions";
import "./sign-in.css";

export function SignIn({ invite, reset, policies, skipVerification = false }: {
  invite?: string; reset?: boolean; policies?: { terms: string; privacy: string; version: string } | null; skipVerification?: boolean;
}) {
  const [register, setRegister] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [passwordLength, setPasswordLength] = useState(0);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      const result = await authenticate(new FormData(event.currentTarget));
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
      <p>{register ? "Create your account to get started." : "Sign in to your marketing workspace."}</p>
      {invite && <p>Use the email address that received the invitation.</p>}
      {reset && !register && <p role="status">Password updated. Sign in with your new password.</p>}
      <form className="auth-form" method="post" onSubmit={submit}>
        <input type="hidden" name="mode" value={register ? "register" : "sign-in"} />
        {invite && <input type="hidden" name="invite" value={invite} />}
        {register && <label>Full name<input name="name" autoComplete="name" placeholder="Your full name" maxLength={120} required /></label>}
        <label>Email address<input name="email" type="email" autoComplete="email" placeholder="you@company.com" maxLength={254} required /></label>
        <div className="auth-password">
          <label htmlFor="auth-password">Password</label>
          <div className="auth-password-control">
            <input id="auth-password" key={String(register)} name="password" type={showPassword ? "text" : "password"}
              autoComplete={register ? "new-password" : "current-password"} minLength={register ? 12 : undefined} maxLength={128}
              onChange={register ? (event) => setPasswordLength(event.target.value.length) : undefined}
              aria-describedby={register ? "password-hint" : undefined} required />
            <button className="auth-password-toggle" type="button" aria-controls="auth-password"
              aria-label={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword(!showPassword)}>
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" />
                <circle cx="12" cy="12" r="2.5" />
                {showPassword && <path d="m4 4 16 16" />}
              </svg>
            </button>
          </div>
          {register && <small id="password-hint" className="auth-hint" aria-live="polite">{passwordLength === 0
            ? "Use at least 12 characters."
            : passwordLength < 12 ? `${12 - passwordLength} more characters needed.` : "Length requirement met. A longer, unique passphrase is stronger."}</small>}
          {!register && <Link href="/forgot-password">Forgot password?</Link>}
        </div>
        {register && policies && <div className="organization-check">
          <input id="auth-policies" type="checkbox" name="policies" value={policies.version} required />
          <label htmlFor="auth-policies"><span>I agree to the <a href={policies.terms} target="_blank" rel="noreferrer">Terms of Service</a>
            {" and "}<a href={policies.privacy} target="_blank" rel="noreferrer">Privacy Policy</a>.</span></label>
        </div>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="button" disabled={pending}>{pending ? "Please wait…" : register ? "Create account" : "Sign in"}</button>
      </form>
      <div className="auth-footer">{register && "Already have an account? "}<button className="text-button" type="button" disabled={pending} onClick={() => { setError(""); setShowPassword(false); setPasswordLength(0); setRegister(!register); }}>
        {register ? "Sign in" : "Create an account"}
      </button></div>
    </section>
  </main>;
}
