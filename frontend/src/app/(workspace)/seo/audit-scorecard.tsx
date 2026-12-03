import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

const priorities = ["Critical", "High", "Medium", "Low"] as const;
const finalReportHeading = /^(?:#{1,3}[ \t]+)?(?:\*\*)?(?:SEO audit:[^\r\n]*\bHealth Score\b|final (?:seo )?(?:audit )?report\b|(?:full |comprehensive )?seo audit report\b|executive summary\b).*$/im;

export function splitAuditReport(report: string) {
  const start = report.search(finalReportHeading);
  return { body: start > 0 ? report.slice(start) : report, notes: start > 0 ? report.slice(0, start).trim() : "" };
}

function cells(line: string) {
  const row = line.trim().replace(/^\|\s*|\s*\|$/g, "");
  return row.split(line.includes("\t") ? "\t" : "|").map((cell) => cell.trim().replaceAll("**", ""));
}

export function AuditScorecard({ report }: { report: string }) {
  const health = /\b(?:SEO )?Health Score\s*[:—–-]?\s*\**(\d{1,3})\s*\/\s*100\b/i.exec(report);
  const score = health && Number(health[1]) <= 100 ? Number(health[1]) : null;
  const lines = report.split(/\r?\n/);
  const table = lines.findIndex((line) => {
    const [area, value] = cells(line);
    return /^(area|category)$/i.test(area) && /^score(?:\s*\(.*\))?$/i.test(value ?? "");
  });
  const areas: { area: string; score: number; estimated: boolean }[] = [];
  if (table >= 0) {
    for (const line of lines.slice(table + 1)) {
      if (/^\s*\|?[ :|\-]+$/.test(line) && line.includes("-")) continue;
      const [area, rawScore] = cells(line);
      const value = /^(\d{1,3})\s*\*?(?:\s*\/\s*100)?$/.exec(rawScore ?? "");
      if (!area || /^total$/i.test(area) || !value || Number(value[1]) > 100) break;
      areas.push({ area, score: Number(value[1]), estimated: rawScore.includes("*") });
    }
  }
  const sections = Array.from(report.matchAll(/^(?:#{1,6}\s+)?\**(Critical|High|Medium|Low)(?:\s+(?:issues|findings|priority))?\**[ \t]*:?[ \t]*$|^(?:#{1,6}\s+)?(?:\*\*)?(Action plan|Notes)\b[^\r\n]*/gim));
  const issues = priorities.flatMap((priority) => {
    const index = sections.findIndex((section) => section[1]?.toLowerCase() === priority.toLowerCase());
    if (index < 0) return [];
    const section = sections[index];
    const body = report.slice(section.index + section[0].length, sections[index + 1]?.index).trim();
    return body ? [{ priority, body }] : [];
  });
  const actionIndex = lines.findIndex((line) => cells(line).some((cell) => /^action$/i.test(cell))
    && cells(line).some((cell) => /^unblocks$/i.test(cell)));
  const actions: string[][] = [];
  if (actionIndex >= 0) {
    for (const line of lines.slice(actionIndex + 1)) {
      if (/^\s*\|?[ :|\-]+$/.test(line) && line.includes("-")) continue;
      const row = cells(line);
      if (!/^\d+$/.test(row[0]) || row.length !== cells(lines[actionIndex]).length) break;
      actions.push(row);
    }
  }
  if (score === null && !areas.length && !issues.length && !actions.length) return null;

  return <section className="seo-crawl-dashboard" aria-label="SEO audit dashboard">
    <div className="seo-crawl-grid">
      {score !== null && <section className="seo-crawl-card">
        <h4>SEO health score</h4>
        <div className="seo-crawl-donut" style={{ background: `conic-gradient(#2979ef ${score}%, #e9eef6 0)` }}>
          <div><strong>{score}/100</strong><small>Full SEO audit</small></div>
        </div>
      </section>}
      {areas.length > 0 && <section className="seo-crawl-card">
        <h4>Score by audit area</h4>
        <ul className="seo-crawl-bars">{areas.map(({ area, score, estimated }) => <li key={area}>
          <span>{area}{estimated && " (estimate)"}</span><strong>{score}/100</strong>
          <span className="seo-crawl-track" aria-hidden="true"><i style={{ width: `${score}%`, backgroundColor: score < 50 ? "#e55b65" : score < 70 ? "#ef9646" : "#20ab8a" }} /></span>
        </li>)}</ul>
      </section>}
    </div>
    {issues.length > 0 && <section className="seo-crawl-card">
      <h4>Findings by priority</h4>
      <div className="seo-issue-groups">{issues.map(({ priority, body }) => <details key={priority} open={priority === "Critical"}>
        <summary data-priority={priority}>{priority}</summary>
        <div className="seo-full-report"><Markdown skipHtml remarkPlugins={[remarkGfm]}>{body}</Markdown></div>
      </details>)}</div>
    </section>}
    {actions.length > 0 && <section className="seo-crawl-card">
      <h4>Prioritized action plan</h4>
      <div className="table-wrap seo-action-plan"><table>
        <thead><tr>{cells(lines[actionIndex]).map((column, index) => <th key={index} scope="col">{column}</th>)}</tr></thead>
        <tbody>{actions.map((row) => <tr key={row[0]}>{row.map((cell, index) => <td key={index}>{cell}</td>)}</tr>)}</tbody>
      </table></div>
    </section>}
  </section>;
}
