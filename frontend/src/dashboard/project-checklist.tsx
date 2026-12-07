"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Monitor, Smartphone, Sparkles } from "lucide-react";
import { runSeoAudit } from "@/app/(workspace)/settings/integrations/actions";
import { queueClaudeAnalysis } from "@/app/(workspace)/seo/actions";
import { AuditRefresh } from "@/marketing/audit-refresh";
import { Badge } from "@/components/records";
import type { EngineResult } from "@contracts/engines";
import type { Project, Task } from "@contracts/workspace";
import type { ProjectAudit } from "./project-dashboard";
import { DailyProjectChecklist } from "./daily-project-checklist";
import { WeeklyAuditSchedule } from "./weekly-audit-schedule";
import type { ProjectAuditSchedule } from "@api/modules/integrations/audit-schedules";

function ChecklistStep({ title, Icon, run, action, unavailable, canRun }: {
  title: string;
  Icon: typeof Monitor;
  run?: ProjectAudit;
  action?: (form: FormData) => Promise<EngineResult>;
  unavailable?: string;
  canRun: boolean;
}) {
  const [selected, setSelected] = useState(false);
  const [result, submit, pending] = useActionState(
    async (_: EngineResult, form: FormData): Promise<EngineResult> => action ? action(form) : { error: "" },
    { error: "" },
  );
  const busy = run?.status === "Queued" || run?.status === "Running";
  const completed = run?.status === "Completed";
  const disabled = !action || pending || busy || !!unavailable;
  const findings = run?.findings?.length ?? 0;
  const recommendations = run?.recommendations?.length ?? 0;
  return <li className="project-checklist-job" data-busy={busy} data-done={completed}>
    <form className="project-checklist-row" action={submit}>
      <label>
        <input type="checkbox" checked={completed || selected} disabled={disabled || completed}
          onChange={(event) => setSelected(event.target.checked)} />
        <Icon aria-hidden="true" />
      </label>
      <span className="project-checklist-copy"><strong>{title}</strong>
        {completed && <small>{run?.sourceAuditId
          ? <>{recommendations} recommendation{recommendations === 1 ? "" : "s"} · <Link href="#project-recommendations">View</Link></>
          : <>{run?.score ?? "—"}/100 · {findings} finding{findings === 1 ? "" : "s"} · <Link href="#project-lighthouse">View report</Link></>}</small>}
      </span>
      <Badge value={run?.status ?? "To do"} />
      {canRun && (
        <button type="submit" className={completed ? "button secondary" : "button"} aria-label={`Run: ${title}`} disabled={disabled || (!completed && !selected)}>
          {pending ? "Submitting…" : busy ? run.status : completed ? "Re-run" : "Run"}
        </button>
      )}
    </form>
    {unavailable && !completed && <p>{unavailable}</p>}
    {(result.error || run?.error) && <p className="error" role="alert">{result.error || run?.error}</p>}
    {result.message && !run && <p role="status">{result.message}</p>}
  </li>;
}

export function ProjectChecklist({ project, workspace, audits, canRun, today, scheduled, auditSchedule, canSchedule }: {
  project: Project;
  workspace: string;
  audits: ProjectAudit[];
  canRun: boolean;
  today: string;
  scheduled: Task[];
  auditSchedule: ProjectAuditSchedule | null;
  canSchedule: boolean;
}) {
  const pageSpeedRuns = audits.filter((run) => !run.sourceAuditId && run.model !== "seo-audit");
  const completed = pageSpeedRuns.find(({ status }) => status === "Completed");
  const analysis = audits.find((run) => completed && run.sourceAuditId === completed.id);
  const auditSteps = [{ title: "Desktop SEO audit", strategy: "desktop", Icon: Monitor }, { title: "Mobile SEO audit", strategy: "mobile", Icon: Smartphone }]
    .map((step) => {
      const runs = pageSpeedRuns.filter((run) => run.strategy === step.strategy);
      return { ...step, audit: runs.find(({ status }) => status === "Queued" || status === "Running") ?? runs[0] };
    });
  const auditsComplete = auditSteps.filter(({ audit }) => audit?.status === "Completed").length + Number(analysis?.status === "Completed");

  return <>
    <AuditRefresh pending={audits.some(({ status }) => status === "Queued" || status === "Running")} />
    <DailyProjectChecklist projectId={project.id} today={today} scheduled={scheduled} audits={audits} auditsComplete={auditsComplete}
      scheduledActions={<WeeklyAuditSchedule workspace={workspace} project={project.id} schedule={auditSchedule} canSchedule={canSchedule} />}
      actions={<Link href={`/seo?project=${project.id}#audit-history-title`}>Audit history →</Link>}>
      {auditSteps.map(({ title, strategy, Icon, audit }) =>
        <ChecklistStep key={strategy} title={title} Icon={Icon} run={audit} canRun={canRun} unavailable={!project.url ? "Add a website URL in project details." : undefined}
        action={canRun ? (form) => {
          form.set("workspace", workspace);
          form.set("project", project.id);
          form.set("strategy", strategy);
          return runSeoAudit(form);
        } : undefined} />)}
      <ChecklistStep key={completed?.id ?? "awaiting-audit"} title="Generate SEO recommendations with Claude" Icon={Sparkles} run={analysis} canRun={canRun}
        unavailable={!completed ? "Complete a desktop or mobile SEO audit to unlock this step." : analysis?.status === "Completed" ? "Run a new audit to generate updated recommendations." : undefined}
        action={canRun && completed && analysis?.status !== "Completed" ? (form) => {
          form.set("workspace", workspace);
          form.set("audit", completed.id);
          return queueClaudeAnalysis(form);
        } : undefined} />
    </DailyProjectChecklist>
  </>;
}
