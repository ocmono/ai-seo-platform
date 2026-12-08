"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Check, LoaderCircle, Monitor, Smartphone, Sparkles } from "lucide-react";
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

function ChecklistStep({ title, Icon, run, action, unavailable, canRun, projectId }: {
  title: string;
  Icon: typeof Monitor;
  run?: ProjectAudit;
  action?: (form: FormData) => Promise<EngineResult>;
  unavailable?: string;
  canRun: boolean;
  projectId: string;
}) {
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
      <button type="submit" className="project-check-tick" data-complete={completed && !pending} disabled={!canRun || disabled}
        aria-label={`${completed ? "Re-run" : "Run"}: ${title}`} title={completed ? "Re-run check" : "Run check"}>
        {busy || pending ? <LoaderCircle aria-hidden="true" /> : completed && <Check aria-hidden="true" />}
      </button>
      <Icon className="project-check-kind" aria-hidden="true" />
      <span className="project-checklist-copy"><strong>{title}</strong>
        {completed && <small>{run?.sourceAuditId
          ? <>{recommendations} recommendation{recommendations === 1 ? "" : "s"} · <Link href="#project-recommendations">View</Link></>
          : <><b className="project-check-score">{run?.score ?? "—"}/100</b> · {findings} finding{findings === 1 ? "" : "s"} · <Link href={`/seo?project=${projectId}&days=0&audit=${run?.id}#audit-${run?.id}`}>View report</Link></>}</small>}
        {!completed && !unavailable && <small>{Icon === Sparkles ? "Uses the latest completed audit findings" : "Checks the project website with Lighthouse"}</small>}
      </span>
      <Badge value={pending ? "Submitting…" : run?.status ?? "To do"} />
      {canRun && <button type="submit" className={`button project-check-run${completed || Icon !== Sparkles ? " secondary" : ""}`} disabled={disabled}>
        {pending ? "Submitting…" : busy ? run.status : completed ? "Re-run" : "Run"}
      </button>}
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
      actions={<Link href={`/seo?project=${project.id}#audit-history-title`}>Audit history</Link>}>
      {auditSteps.map(({ title, strategy, Icon, audit }) =>
        <ChecklistStep key={strategy} title={title} Icon={Icon} run={audit} projectId={project.id} canRun={canRun} unavailable={!project.url ? "Add a website URL in project details." : undefined}
        action={canRun ? (form) => {
          form.set("workspace", workspace);
          form.set("project", project.id);
          form.set("strategy", strategy);
          return runSeoAudit(form);
        } : undefined} />)}
      <ChecklistStep key={completed?.id ?? "awaiting-audit"} title="Generate SEO recommendations with Claude" Icon={Sparkles} run={analysis} projectId={project.id} canRun={canRun}
        unavailable={!completed ? "Complete a desktop or mobile SEO audit to unlock this step." : analysis?.status === "Completed" ? "Run a new audit to generate updated recommendations." : undefined}
        action={canRun && completed && analysis?.status !== "Completed" ? (form) => {
          form.set("workspace", workspace);
          form.set("audit", completed.id);
          return queueClaudeAnalysis(form);
        } : undefined} />
    </DailyProjectChecklist>
  </>;
}
