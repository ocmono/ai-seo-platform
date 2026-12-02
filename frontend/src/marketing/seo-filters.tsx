"use client";

import { useRouter } from "next/navigation";
import { CalendarDays, ChevronDown, PanelsTopLeft } from "lucide-react";

export function SeoFilters({ projects, project, days }: {
  projects: { id: string; name: string; url: string }[]; project: string; days: number;
}) {
  const router = useRouter();
  function update(nextProject: string, nextDays: string) {
    const params = new URLSearchParams({ days: nextDays });
    if (nextProject) params.set("project", nextProject);
    router.replace(`/seo?${params}`, { scroll: false });
  }
  const selected = projects.find(({ id }) => id === project);
  const domain = selected?.url.replace(/^https?:\/\//i, "").split(/[/?#]/, 1)[0];
  return <div className="seo-filters">
    <div className="seo-filter seo-project-filter">
      <span className="seo-filter-project-icon"><PanelsTopLeft size={16} aria-hidden="true" /></span>
      <span className="seo-filter-copy" aria-hidden="true"><strong>{selected?.name ?? "All projects"}</strong>{domain && <small>{domain}</small>}</span>
      <ChevronDown size={15} aria-hidden="true" />
      <select aria-label="Project" value={project} onChange={(event) => update(event.target.value, String(days))}>
      <option value="">All projects</option>
      {projects.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
    </select></div>
    <div className="seo-filter seo-date-filter"><CalendarDays size={16} aria-hidden="true" />
      <strong aria-hidden="true">{days ? `Last ${days} days` : "All time"}</strong><ChevronDown size={15} aria-hidden="true" />
      <select aria-label="Date range" value={days} onChange={(event) => update(project, event.target.value)}>
      {[7, 30, 90].map((value) => <option key={value} value={value}>Last {value} days</option>)}
      <option value={0}>All time</option>
    </select></div>
  </div>;
}
