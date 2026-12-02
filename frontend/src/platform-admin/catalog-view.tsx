"use client";

import { useState } from "react";
import { Activity, BarChart3, Boxes, CalendarDays, ClipboardCheck, FileText, Folder, Gauge, Image, LayoutGrid, List, Mail, Megaphone, Plug, Search, Share2, Users, type LucideIcon } from "lucide-react";
import { Badge, Table } from "@/components/records";

const moduleGroups: Record<string, [string, LucideIcon]> = {
  clients: ["Workspace", Users], projects: ["Workspace", Folder], tasks: ["Workspace", ClipboardCheck],
  calendar: ["Workspace", CalendarDays], users: ["Workspace", Users], documents: ["Workspace", FileText],
  reports: ["Operations", BarChart3], integrations: ["Operations", Plug], usage: ["Operations", Activity],
  monitoring: ["Operations", Activity], seo: ["Marketing", Search], content: ["Marketing", FileText],
  creative: ["Marketing", Image], ads: ["Marketing", Megaphone], social: ["Marketing", Share2],
  reputation: ["Marketing", Users], email: ["Marketing", Mail], publishing: ["Marketing", FileText],
};

const engineIcons: Record<string, LucideIcon> = {
  pagespeed: Gauge, "claude-seo": Search, "claude-blog": FileText, "banana-claude": Image,
  unlighthouse: Gauge, changedetection: Activity, serpbear: BarChart3, "claude-ads": Megaphone,
};

export function CatalogView({ rows, cards, filter, modules }: {
  rows: { id: string; name: string; status: string; description: string }[];
  cards: boolean; filter: boolean; modules: boolean;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [grid, setGrid] = useState(cards);
  const [category, setCategory] = useState("");
  const visible = rows.filter((row) => row.name.toLowerCase().includes(query.trim().toLowerCase())
    && (!status || row.status === status) && (!category || moduleGroups[row.id]?.[0] === category));
  return <>
    {filter && <div className="console-toolbar">
      <label className="console-search"><Search aria-hidden="true" /><input aria-label={modules ? "Search modules" : "Search catalog"} placeholder={modules ? "Search modules…" : "Search catalog…"} value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      {modules && <select aria-label="Filter by category" value={category} onChange={(event) => setCategory(event.target.value)}>
        <option value="">All categories</option>{["Workspace", "Operations", "Marketing"].map((group) => <option key={group}>{group}</option>)}
      </select>}
      <select aria-label="Filter by status" value={status} onChange={(event) => setStatus(event.target.value)}>
        <option value="">All statuses</option>{[...new Set(rows.map((row) => row.status))].map((value) => <option key={value}>{value}</option>)}
      </select>
      <div className="button-group"><button className={grid ? "button" : "button secondary"} aria-label="Card view" aria-pressed={grid} onClick={() => setGrid(true)}><LayoutGrid size={16} /></button>
        <button className={grid ? "button secondary" : "button"} aria-label="Table view" aria-pressed={!grid} onClick={() => setGrid(false)}><List size={16} /></button></div>
    </div>}
    {visible.length === 0 ? <div className="empty">No matching entries.</div> : grid ? <div className={modules ? "console-cards console-module-cards" : "console-cards console-engine-cards"}>
      {visible.map((row) => {
        const Icon = (modules ? moduleGroups[row.id]?.[1] : engineIcons[row.id]) ?? Boxes;
        return <article className={`console-catalog-card is-${row.status.toLowerCase()}`} key={row.id}>
        <span className="console-icon" aria-hidden="true"><Icon size={18} /></span>
        <div className="console-catalog-copy"><strong>{row.name}</strong>{row.description && <p>{row.description}</p>}<Badge value={row.status} /></div>
      </article>;
      })}
    </div> : <Table columns={["Name", "Status", "Capability"]}>{visible.map((row) => <tr key={row.id}>
      <td><strong>{row.name}</strong></td><td><Badge value={row.status} /></td><td>{row.description || "—"}</td>
    </tr>)}</Table>}
  </>;
}
