"use client";

import { useActionState, useEffect, useState } from "react";
import { ArrowLeftRight, ArrowRight, Building2, FolderClosed, Layers, Users, X } from "lucide-react";
import { changeWorkspaceScope, loadScopeChoices } from "@/app/(workspace)/scope-actions";
import type { WorkspaceSummary } from "@contracts/workspace";
import type { ScopeChoices, WorkspaceScope } from "@contracts/workspace-scope";
import "./workspace-switcher.css";

type SwitcherProps = {
  active: WorkspaceSummary; workspaces: WorkspaceSummary[]; scope: WorkspaceScope;
  choices: ScopeChoices; hasSavedScope: boolean;
};
const stages = ["Agency", "Client", "Project"] as const;

export function WorkspaceSwitcher(props: SwitcherProps) {
  const [mode, setMode] = useState<"guided" | "quick" | null>(props.hasSavedScope ? null : "guided");
  useEffect(() => {
    function open(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setMode((current) => current ?? "quick");
      }
    }
    window.addEventListener("keydown", open);
    return () => window.removeEventListener("keydown", open);
  }, []);
  return <>
    <button className="org-switcher" type="button" aria-haspopup="dialog"
      onClick={() => setMode("guided")}>
      <ArrowLeftRight aria-hidden="true" /><span>Switch workspace</span>
    </button>
    {mode && <WorkspaceDialog {...props} initialMode={mode} close={() => setMode(null)} />}
  </>;
}

function WorkspaceDialog({ active, workspaces, scope, choices, hasSavedScope, close, initialMode }: SwitcherProps & {
  close: () => void; initialMode: "guided" | "quick";
}) {
  const [step, setStep] = useState(0);
  const [agency, setAgency] = useState(active.id);
  const [client, setClient] = useState(scope.clientId ?? "");
  const [project, setProject] = useState(scope.projectId ?? "");
  const [available, setAvailable] = useState({ agency: active.id, choices });
  const [search, setSearch] = useState("");
  const [quick, setQuick] = useState(initialMode === "quick");
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [result, submit, pending] = useActionState(async (_: { error: string }, form: FormData) => {
    const target = form.get("target");
    if (typeof target === "string") {
      const [clientId, projectId] = target.split(":");
      form.set("client", clientId);
      form.set("project", projectId ?? "");
    }
    switch (form.get("level")) {
      case "agency": form.delete("client"); form.delete("project"); break;
      case "client": form.delete("project"); break;
    }
    if (form.get("workspace") === active.id && (form.get("client") || null) === scope.clientId
      && (form.get("project") || null) === scope.projectId && hasSavedScope) {
      close();
      return { error: "" };
    }
    return changeWorkspaceScope(form);
  }, { error: "" });

  const currentChoices = available.agency === agency ? available.choices : { clients: [], projects: [] };
  const projects = currentChoices.projects.filter(({ clientId }) => clientId === client);
  const term = search.trim().toLowerCase();
  const matches = (value: string) => value.toLowerCase().includes(term);
  const quickRows = quick ? choices.clients.flatMap((entry) => [
    ...(matches(entry.name) ? [{ ...entry, clientId: entry.id, projectId: "", detail: "Client" }] : []),
    ...choices.projects.filter((item) => item.clientId === entry.id && matches(`${item.name} ${entry.name}`))
      .map((item) => ({ ...item, projectId: item.id, detail: entry.name })),
  ]) : [];
  const selected = step === 0 ? agency : step === 1 ? client : project;
  const Icon = step === 0 ? Building2 : step === 1 ? Users : FolderClosed;
  const rows = step === 0
    ? workspaces.map((workspace) => ({ id: workspace.id, name: workspace.name, detail: workspace.organizationType ?? "Organization",
      count: `${workspace.clientCount ?? 0} ${workspace.clientCount === 1 ? "client" : "clients"}` }))
    : step === 1 ? currentChoices.clients.map((entry) => {
      const count = currentChoices.projects.filter(({ clientId }) => clientId === entry.id).length;
      return { ...entry, detail: "", count: `${count} ${count === 1 ? "project" : "projects"}` };
    }) : projects.map((entry) => ({ ...entry, detail: "", count: "" }));

  function go(next: number) {
    setStep(next);
    setSearch("");
    setLoadError("");
  }

  async function advance() {
    if (step === 1) {
      if (!project && projects.length === 1) setProject(projects[0].id);
      go(2);
      return;
    }
    if (available.agency === agency) {
      if (!client && currentChoices.clients.length === 1) setClient(currentChoices.clients[0].id);
      go(1);
      return;
    }
    setLoading(true);
    setLoadError("");
    try {
      const form = new FormData();
      form.set("workspace", agency);
      const response = await loadScopeChoices(form);
      if (!response.choices) { setLoadError(response.error); return; }
      setAvailable({ agency, choices: response.choices });
      if (response.choices.clients.length === 1) setClient(response.choices.clients[0].id);
      go(1);
    } catch {
      setLoadError("Could not load workspaces. Try again.");
    } finally {
      setLoading(false);
    }
  }

  function choose(id: string) {
    if (step === 0 && id !== agency) { setAgency(id); setClient(""); setProject(""); }
    if (step === 1 && id !== client) { setClient(id); setProject(""); }
    if (step === 2) setProject(id);
  }

  return <dialog className="dialog workspace-switch-dialog" aria-labelledby="workspace-switch-title"
    ref={(element) => { if (element && !element.open) element.showModal(); }}
    onCancel={(event) => { event.preventDefault(); if (!pending) close(); }}>
    <header className="workspace-switch-header">
      <span><Layers size={21} aria-hidden="true" /></span><div><h2 id="workspace-switch-title">Select workspace</h2>
        <p>Choose where you want to work.</p></div>
      <button type="button" className="header-icon" aria-label="Close workspace switcher" disabled={pending} onClick={close}><X /></button>
    </header>
    {quick ? <div className="workspace-switch-body">
      <label className="sr-only" htmlFor="workspace-quick-search">Search clients and projects</label>
      <input id="workspace-quick-search" placeholder="Search clients and projects…" value={search} onChange={(event) => setSearch(event.target.value)} />
      <p className="workspace-switch-agency">{active.name}</p>
      <form action={submit} className="workspace-switch-list">
        <input type="hidden" name="workspace" value={active.id} />
        {quickRows.map((entry) => <button className="workspace-switch-option" key={`${entry.clientId}:${entry.projectId}`} disabled={pending}
          type="submit" name="target" value={`${entry.clientId}:${entry.projectId}`}>
          <FolderClosed size={18} aria-hidden="true" /><span><strong>{entry.name}</strong><small>{entry.detail}</small></span>
        </button>)}
        {!quickRows.length && <p>No matching clients or projects.</p>}
      </form>
      <button type="button" className="button secondary" disabled={pending} onClick={() => { setQuick(false); go(0); }}>Browse all workspaces</button>
    </div> : <form action={submit} className="workspace-switch-wizard">
      <input type="hidden" name="workspace" value={agency} /><input type="hidden" name="client" value={client} />
      <input type="hidden" name="project" value={project} />
      <div className="workspace-switch-progress">
        <div><span>Step {step + 1} of 3</span><span>{Math.round((step + 1) / 3 * 100)}% complete</span></div>
        <ol aria-label="Workspace selection progress">{stages.map((label, index) => <li key={label}
          data-complete={index <= step} aria-current={index === step ? "step" : undefined}><b>{index + 1}</b>{label}</li>)}</ol>
      </div>
      <section className="workspace-switch-body">
        <div><h3>Choose your {stages[step].toLowerCase()}</h3>
          <p>{["Select an organization you have access to.", "Choose a client or open the agency overview.", "Choose a project or open the client overview."][step]}</p></div>
        <label className="sr-only" htmlFor="workspace-guided-search">Search {stages[step].toLowerCase()}</label>
        <input id="workspace-guided-search" placeholder={["Search agencies…", "Search clients…", "Search projects…"][step]}
          value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => {
            if (event.key === "Enter") event.preventDefault();
          }} />
        <div className="workspace-switch-list" role="group" aria-label={`${stages[step]} choices`}>
          {rows.filter((row) => matches(row.name)).map((row) => <button className="workspace-switch-option" type="button"
            key={row.id} aria-pressed={row.id === selected} disabled={loading || pending} onClick={() => choose(row.id)}>
            <span className="workspace-switch-option-icon"><Icon size={19} aria-hidden="true" /></span>
            <span><strong>{row.name}</strong>{row.detail && <small>{row.detail}</small>}{row.count && <small>{row.count}</small>}</span>
            <span className="workspace-switch-choice" aria-hidden="true" />
          </button>)}
          {!rows.some((row) => matches(row.name)) && <p>{term ? "No matching results." : "No entries available at this level."}</p>}
        </div>
      </section>
      <footer className="workspace-switch-footer">
        <div>
          <button className="button secondary" type="button" disabled={pending || loading} onClick={() => step ? go(step - 1) : close()}>{step ? "Back" : "Cancel"}</button>
          {step < 2 ? <button className="button workspace-switch-primary" type="button" disabled={loading || pending || !selected} onClick={() => void advance()}>
            {loading ? "Loading…" : "Continue"}<ArrowRight size={16} aria-hidden="true" />
          </button> : <button className="button workspace-switch-primary" name="level" value="project" disabled={!project || pending}>
            {pending ? "Switching…" : "Open project"}<ArrowRight size={16} aria-hidden="true" />
          </button>}
        </div>
        <button type="submit" className="workspace-switch-skip" name="level" value={step === 2 ? "client" : "agency"} disabled={loading || pending}>
          Continue to {step === 2 ? "client" : "agency"} overview
        </button>
        {step === 0 && <button type="button" className="workspace-switch-skip" onClick={() => { setQuick(true); setSearch(""); }} disabled={loading || pending}>Quick switch</button>}
      </footer>
    </form>}
    {(loadError || result.error) && <p className="error" role="alert">{loadError || result.error}</p>}
  </dialog>;
}
