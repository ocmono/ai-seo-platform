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
  const disabled = !action || pending || busy || !!unavailable;
  return <li className="project-checklist-job" data-busy={busy}>
    <form className="project-checklist-row" action={submit}>
      <label>
        <input type="checkbox" checked={selected} disabled={disabled}
          onChange={(event) => setSelected(event.target.checked)} />
        <Icon aria-hidden="true" /><span>{title}</span>
      </label>
      <Badge value={run?.status ?? "To do"} />
      {canRun && (
        <button type="submit" className="button secondary" aria-label={`Run: ${title}`} disabled={disabled || !selected}>
          {pending ? "Submitting…" : busy ? run.status : "Run"}
        </button>
      )}
    </form>
    {unavailable && <p>{unavailable}</p>}
    {(result.error || run?.error) && <p className="error" role="alert">{result.error || run?.error}</p>}
    {result.message && !run && <p role="status">{result.message}</p>}
    {run?.status === "Completed" && <div>
      {run.sourceAuditId ? <details><summary>{run.recommendations?.length ?? 0} recommendations</summary>
        {run.recommendations?.map((item, index) => <p key={index}><strong>{item.title}</strong> · {item.description}</p>)}
      </details> : <details><summary>Lighthouse SEO {run.score ?? "—"}/100 · {run.findings?.length ?? 0} findings</summary>
        {run.findings?.map((finding) => <p key={finding.id}>{finding.title}</p>)}
      </details>}
    </div>}
  </li>;
}

export function ProjectChecklist({ project, workspace, audits, canRun, today, scheduled }: {
  project: Project;
  workspace: string;
  audits: ProjectAudit[];
  canRun: boolean;
  today: string;
  scheduled: Task[];
}) {
  const pageSpeedRuns = audits.filter((run) => !run.sourceAuditId);
  const completed = pageSpeedRuns.find(({ status }) => status === "Completed");
  const analysis = audits.find((run) => completed && run.sourceAuditId === completed.id);

  return <>
    <AuditRefresh pending={audits.some(({ status }) => status === "Queued" || status === "Running")} />
    <DailyProjectChecklist projectId={project.id} today={today} scheduled={scheduled} audits={audits}
      actions={<Link href={`/seo?project=${project.id}#audit-history-title`}>Audit history →</Link>}>
      {([{ title: "Desktop SEO audit", strategy: "desktop", Icon: Monitor }, { title: "Mobile SEO audit", strategy: "mobile", Icon: Smartphone }]).map(({ title, strategy, Icon }) => {
        const runs = pageSpeedRuns.filter((run) => run.strategy === strategy);
        const audit = runs.find(({ status }) => status === "Queued" || status === "Running") ?? runs[0];
        return <ChecklistStep key={strategy} title={title} Icon={Icon} run={audit} canRun={canRun} unavailable={!project.url ? "Add a website URL in project details." : undefined}
        action={canRun ? (form) => {
          form.set("workspace", workspace);
          form.set("project", project.id);
          form.set("strategy", strategy);
          return runSeoAudit(form);
        } : undefined} />;
      })}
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
