"use client";

import { useId, useState, type ComponentPropsWithoutRef, type ReactNode } from "react";

export function PasswordField({ id, label, children, ...input }: Omit<ComponentPropsWithoutRef<"input">, "type" | "children"> & {
  label: string; children?: ReactNode;
}) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [visible, setVisible] = useState(false);
  return <div className="auth-password">
    <label htmlFor={inputId}>{label}</label>
    <div className="auth-password-control">
      <input {...input} id={inputId} type={visible ? "text" : "password"} />
      <button className="auth-password-toggle" type="button" aria-controls={inputId}
        aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
        onClick={() => setVisible((current) => !current)}>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" />
          <circle cx="12" cy="12" r="2.5" />
          {visible && <path d="m4 4 16 16" />}
        </svg>
      </button>
    </div>
    {children}
  </div>;
}
