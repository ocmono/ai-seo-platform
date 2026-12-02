import type { ReactNode } from "react";

export function ConsoleMetrics({ items }: { items: { label: string; value: ReactNode; icon: ReactNode }[] }) {
  return <div className="console-metrics">
    {items.map(({ label, value, icon }) => <section className="panel console-metric" key={label}>
      <span className="console-icon" aria-hidden="true">{icon}</span>
      <div><p>{label}</p><strong>{value}</strong></div>
    </section>)}
  </div>;
}
