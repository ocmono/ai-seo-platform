"use client";

import { Children, isValidElement, useEffect, useState, type ReactNode } from "react";

export const seoTabs = ["overview", "findings", "action-plan", "tasks", "audits", "keywords"] as const;
export type SeoTab = (typeof seoTabs)[number];

const tabForHash: Record<string, SeoTab> = {
  overview: "overview",
  "seo-summary": "overview",
  findings: "findings",
  "overview-findings": "findings",
  "seo-findings": "findings",
  "full-seo-report": "findings",
  "action-plan": "action-plan",
  "overview-action-plan": "action-plan",
  tasks: "tasks",
  "overview-tasks": "tasks",
  audits: "audits",
  "overview-audits": "audits",
  "audit-history-heading": "audits",
  keywords: "keywords",
  "seo-organic": "keywords",
};

function tabFromLocation() {
  const id = window.location.hash.replace(/^#/, "");
  if (tabForHash[id]) return tabForHash[id];
  if (id.startsWith("audit-")) return "audits";
  return null;
}

export function SeoTabs({ labels, children }: { labels: { id: SeoTab; label: ReactNode }[]; children: ReactNode }) {
  const panels = Children.toArray(children).filter((child) => isValidElement(child));
  const [tab, setTab] = useState<SeoTab>("overview");

  useEffect(() => {
    const apply = () => {
      const next = tabFromLocation();
      if (next) setTab(next);
    };
    const onClick = (event: MouseEvent) => {
      const anchor = (event.target as Element | null)?.closest("a");
      const href = anchor?.getAttribute("href");
      if (!href?.includes("#")) return;
      queueMicrotask(apply);
      window.setTimeout(apply, 0);
    };
    apply();
    window.addEventListener("hashchange", apply);
    window.addEventListener("popstate", apply);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("hashchange", apply);
      window.removeEventListener("popstate", apply);
      document.removeEventListener("click", onClick);
    };
  }, []);

  useEffect(() => {
    const id = window.location.hash.replace(/^#/, "");
    if (!id) return;
    const target = seoTabs.includes(id as SeoTab)
      ? document.querySelector(".seo-overview-tabs")
      : document.getElementById(id);
    target?.scrollIntoView({ block: "start" });
  }, [tab]);

  function select(id: SeoTab) {
    setTab(id);
    const next = `#${id}`;
    if (window.location.hash !== next) history.pushState(null, "", next);
  }

  return <>
    <nav className="seo-overview-tabs" aria-label="SEO overview sections">
      {labels.map(({ id, label }) => <button type="button" key={id} className={tab === id ? "active" : undefined} aria-selected={tab === id} onClick={() => select(id)}>{label}</button>)}
    </nav>
    {panels.map((panel, index) => {
      const id = labels[index]?.id ?? String(index);
      return <div key={id} id={id} hidden={id !== tab}>{panel}</div>;
    })}
  </>;
}
