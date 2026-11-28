"use client";

import { useState, type FormEvent } from "react";
import { saveClientRegion, saveOrganizationRegion } from "@/app/(workspace)/regional-actions";
import type { RegionalPreferences } from "@contracts/regional";
import { RegionalFields } from "./regional-preferences";

export function RegionalSettingsForm({ region, organizationId, clientId }: {
  region: RegionalPreferences; organizationId: string; clientId?: string;
}) {
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ error: string; message?: string }>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    form.set("organization", organizationId);
    if (clientId) form.set("client", clientId);
    setPending(true);
    setFeedback(undefined);
    try {
      setFeedback(await (clientId ? saveClientRegion(form) : saveOrganizationRegion(form)));
    } catch {
      setFeedback({ error: "Unable to reach the app. Try again." });
    } finally {
      setPending(false);
    }
  }

  return <form className="stack-form engine-form" method="post" onSubmit={submit}>
    <RegionalFields initial={region} required={!clientId} key={JSON.stringify(region)} />
    {clientId && <p>Clear a field to inherit its organization setting.</p>}
    <div><button className="button" disabled={pending}>{pending ? "Saving…" : "Save regional preferences"}</button></div>
    {feedback?.error && <p className="error" role="alert">{feedback.error}</p>}
    {feedback?.message && <p role="status">{feedback.message}</p>}
  </form>;
}

export function RegionSummary({ region }: { region: RegionalPreferences }) {
  const country = region.country ? new Intl.DisplayNames(["en"], { type: "region" }).of(region.country) : null;
  const values = [country, region.currency, region.timezone?.split("/").at(-1)?.replaceAll("_", " ")].filter(Boolean);
  return <p>{values.length ? values.join(" · ") : "Regional preferences are unset."}</p>;
}
