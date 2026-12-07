"use client";

import { useActionState } from "react";
import Link from "next/link";
import type { ProjectAuditSchedule } from "@api/modules/integrations/audit-schedules";
import { saveAuditSchedule } from "@/app/(workspace)/dashboard/audit-schedule-actions";

const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const formatter = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });

export function WeeklyAuditSchedule({ workspace, project, schedule, canSchedule }: {
  workspace: string; project: string; schedule: ProjectAuditSchedule | null; canSchedule: boolean;
}) {
  const [result, submit, pending] = useActionState(saveAuditSchedule, { error: "" });
  const report = (id: string) => `/seo?project=${project}&days=0&audit=${id}#audit-${id}`;
  return <section className="project-weekly-audit">
    <h3>Weekly Lighthouse audit</h3>
    <p>{schedule?.enabled ? <>Next run <time dateTime={schedule.nextRun}>{formatter.format(new Date(schedule.nextRun))} UTC</time></>
      : schedule ? "Schedule paused." : "No weekly audit scheduled."}</p>
    {schedule?.lastRun && <p>Latest scheduled run · <Link href={report(schedule.lastRun.id)}>{schedule.lastRun.status}</Link>
      {schedule.lastRun.error && <> · {schedule.lastRun.error}</>}</p>}
    {schedule?.lastSuccess && <p>Last successful run · <Link href={report(schedule.lastSuccess.id)}>{schedule.lastSuccess.score ?? "—"}/100</Link>
      {schedule.lastSuccess.finishedAt && <> · {formatter.format(new Date(schedule.lastSuccess.finishedAt))} UTC</>}</p>}
    {canSchedule && <form action={submit} className="project-weekly-fields" key={schedule?.nextRun ?? "new"}>
      <input name="workspace" type="hidden" value={workspace} />
      <input name="project" type="hidden" value={project} />
      <label>Device<select name="strategy" defaultValue={schedule?.strategy ?? "desktop"}><option value="desktop">Desktop</option><option value="mobile">Mobile</option></select></label>
      <label>Day<select name="weekday" defaultValue={schedule?.weekday ?? 1}>{weekdays.map((day, index) => <option key={day} value={index}>{day}</option>)}</select></label>
      <label>Time (UTC)<input name="time" type="time" defaultValue={schedule?.time ?? "04:00"} required /></label>
      <button className="button" name="operation" value="save" disabled={pending}>{schedule && !schedule.enabled ? "Resume schedule" : "Save schedule"}</button>
      {schedule?.enabled === 1 && <button className="button secondary" name="operation" value="pause" disabled={pending} formNoValidate>Pause</button>}
    </form>}
    {result.error && <p className="error" role="alert">{result.error}</p>}
    {result.message && <p role="status">{result.message}</p>}
  </section>;
}
