import type { ReactNode } from "react";

type SavedCrawlReport = { id: string; report: string | null; finished_at: string | null };

const countFormat = new Intl.NumberFormat("en");
const colors = ["#06b78f", "#20a9ed", "#ff8d42", "#ef5261"];
const budgetLabels = [
  "Temporary redirects", "Permanent redirects", "Duplicate content", "Pages canonical to other page",
  "Large page size", "Slow HTML pages", "Blocked from crawling", "4xx errors", "5xx errors", "Redirect chains and loops",
];

function readMetrics(report: string) {
  const values = new Map<string, number>();
  for (const rawLine of report.split(/\r?\n/)) {
    const line = rawLine.replace(/[*`]/g, "").trim();
    const match = /^\|\s*([^|]+?)\s*\|\s*([\d,]+)(?:\s*\/\s*100|%)?\s*\|/.exec(line)
      ?? /^(?:#{1,6}\s+|[-+]\s+)?([^:]+?):\s*([\d,]+)(?:\s*\/\s*100|%|\s+pages|\s+URLs)?\.?\s*$/i.exec(line)
      ?? /^(?:[-+]\s+)?(Sitemap):\s*([\d,]+)\s+URLs\b/i.exec(line);
    if (!match || !/^\d+(?:,\d{3})*$/.test(match[2])) continue;
    const value = Number(match[2].replaceAll(",", ""));
    if (!Number.isSafeInteger(value)) continue;
    const label = match[1].trim().toLowerCase();
    if (!values.has(label)) values.set(label, value);
  }
  return (...labels: string[]) => labels.map((label) => values.get(label.toLowerCase())).find((value) => value !== undefined);
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return <section className="seo-crawl-card"><h4>{title}</h4>{children}</section>;
}

function EmptyMetric() {
  return <p className="seo-crawl-empty">This metric was not recorded in the saved report.</p>;
}

function Donut({ rows, totalLabel }: { rows: { label: string; value: number; color: string }[]; totalLabel: string }) {
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  let start = 0;
  const stops = rows.map(({ value, color }) => {
    const end = start + value * 100 / total;
    const stop = `${color} ${start}% ${end}%`;
    start = end;
    return stop;
  });
  return <div className="seo-crawl-split">
    <div className="seo-crawl-donut" style={{ background: total ? `conic-gradient(${stops.join(",")})` : undefined }}>
      <div><strong>{countFormat.format(total)}</strong><small>{totalLabel}</small></div>
    </div>
    <ul className="seo-crawl-legend">{rows.map(({ label, value, color }) => <li key={label}>
      <i style={{ backgroundColor: color }} aria-hidden="true" /><span>{label}</span><strong>{countFormat.format(value)}</strong>
    </li>)}</ul>
  </div>;
}

function Bars({ rows, color }: { rows: { label: string; value: number }[]; color: string }) {
  const max = Math.max(1, ...rows.map(({ value }) => value));
  return <ul className="seo-crawl-bars">{rows.map(({ label, value }) => <li key={label}>
    <span>{label}</span><strong>{countFormat.format(value)}</strong>
    <span className="seo-crawl-track" aria-hidden="true"><i style={{ width: `${value / max * 100}%`, backgroundColor: color }} /></span>
  </li>)}</ul>;
}

function recordedRows(labels: readonly string[], metric: ReturnType<typeof readMetrics>) {
  return labels.flatMap((label) => {
    const value = metric(label);
    return value === undefined ? [] : [{ label, value }];
  });
}

export function CrawlabilityReport({ report, history }: { report: string; history: SavedCrawlReport[] }) {
  const metric = readMetrics(report);
  const score = metric("crawlability score", "crawlability");
  const indexable = metric("indexable pages");
  const nonIndexable = metric("non-indexable pages", "nonindexable pages");
  const budget = recordedRows(budgetLabels, metric);
  const depths = recordedRows(["1 click", "2 clicks", "3 clicks", "4+ clicks"], metric);
  const links = recordedRows(["0 links", "1 link", "2–5 links", "6–15 links", "16–50 links", "51–150 links", "151–500 links", "500+ links"],
    (...labels) => metric(...labels.flatMap((label) => [`incoming internal links ${label}`, label.replace("–", "-")])));
  const crawled = metric("pages crawled", "crawled pages");
  const sitemap = metric("pages in sitemap", "sitemap urls", "urls in sitemap", "sitemap");
  const samples = history.slice().reverse().flatMap((run) => {
    const value = readMetrics(run.report ?? "")("pages crawled", "crawled pages");
    return value === undefined || !run.finished_at ? [] : [{ id: run.id, value, date: run.finished_at.slice(0, 10) }];
  });
  const validScore = score !== undefined && score <= 100;
  const indexability = recordedRows(["Indexable pages", "Non-indexable pages"],
    (label) => label === "Indexable pages" ? indexable : nonIndexable);
  if (!validScore && !indexability.length && !budget.length && !depths.length && !links.length
    && crawled === undefined && sitemap === undefined && !samples.length) return null;

  const chartMax = Math.max(1, ...samples.map(({ value }) => value));
  const points = samples.map((sample, index) => ({
    ...sample, x: 12 + index * 296 / Math.max(1, samples.length - 1), y: 90 - sample.value / chartMax * 72,
  }));

  return <details className="seo-report-reader">
    <summary>Crawlability metrics</summary>
    <section className="seo-crawl-dashboard seo-report-crawlability" aria-label="Crawlability metrics">
    <header><h3>Crawlability</h3>{validScore && <span>Score {score}/100</span>}</header>
    <div className="seo-crawl-grid">
      <Card title="Site indexability">{indexable !== undefined && nonIndexable !== undefined
        ? <Donut totalLabel="pages" rows={[
          { label: "Non-indexable pages", value: nonIndexable, color: colors[2] },
          { label: "Indexable pages", value: indexable, color: colors[0] },
        ]} /> : indexability.length ? <Bars rows={indexability} color={colors[0]} /> : <EmptyMetric />}</Card>
      <Card title="Crawl budget waste">{budget.length ? <Bars rows={budget} color={colors[2]} /> : <EmptyMetric />}</Card>
      <Card title="Pages crawled">{points.length > 1 ? <>
        <svg className="seo-crawl-trend" viewBox="0 0 320 104" role="img"
          aria-label={points.map(({ value, date }) => `${date}: ${value} pages`).join(", ")}>
          {[18, 54, 90].map((y) => <line key={y} x1="12" y1={y} x2="308" y2={y} />)}
          <polyline points={points.map(({ x, y }) => `${x},${y}`).join(" ")} />
          {points.map(({ id, x, y, value, date }) => <circle key={id} cx={x} cy={y} r="3"><title>{date} · {value} pages</title></circle>)}
        </svg>
        <div className="seo-crawl-dates"><small>{points[0].date}</small><small>{points.at(-1)?.date}</small></div>
      </> : crawled !== undefined ? <p><strong>{countFormat.format(crawled)}</strong> pages in this run</p>
        : points[0] ? <p><strong>{countFormat.format(points[0].value)}</strong> pages · {points[0].date}</p> : <EmptyMetric />}</Card>
      <Card title="Incoming internal links">{links.length ? <Bars rows={links} color={colors[1]} /> : <EmptyMetric />}</Card>
      <Card title="Page crawl depth">{depths.length === 4 ? <Donut totalLabel="pages" rows={depths.map((row, index) => ({ ...row, color: colors[index] }))} />
        : depths.length ? <Bars rows={depths} color={colors[0]} /> : <EmptyMetric />}</Card>
      <Card title="Sitemap vs. crawled pages">{sitemap !== undefined || crawled !== undefined ? <Bars
        rows={[...(sitemap === undefined ? [] : [{ label: "Pages in sitemap", value: sitemap }]),
          ...(crawled === undefined ? [] : [{ label: "Crawled pages", value: crawled }])]} color={colors[1]} /> : <EmptyMetric />}</Card>
    </div>
    </section>
  </details>;
}
