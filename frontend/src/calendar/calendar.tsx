"use client";

import { useState } from "react";
import { dateKey } from "@contracts/workspace";
import { PageHeading } from "@/components/records";
import { TaskList } from "@/tasks/tasks";
import { useWorkspace } from "@/lib/organization-context";
import { useLocalDate } from "@/lib/local-date";

export function Calendar() {
  const today = useLocalDate();
  return <><PageHeading title="Calendar" description="Plan around project task deadlines." />
    {today && <MonthView today={today} />}</>;
}

function MonthView({ today }: { today: string }) {
  const { tasks } = useWorkspace();
  const [month, setMonth] = useState(() => new Date(today.slice(0, 7) + "-01T12:00:00"));
  const title = new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(month);
  const prefix = dateKey(month).slice(0, 7);
  const due = tasks.filter((item) => item.due.startsWith(prefix)).sort((a, b) => a.due.localeCompare(b.due));
  const offset = (month.getDay() + 6) % 7;
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const shift = (amount: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + amount, 1));

  return <section className="panel"><div className="panel-header"><h2>{title}</h2><div className="button-group">
      <button className="button secondary" onClick={() => shift(-1)} aria-label="Previous month">←</button>
      <button className="button secondary" onClick={() => shift(1)} aria-label="Next month">→</button>
    </div></div>
    <div className="calendar-grid" aria-hidden="true">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => <b key={day}>{day}</b>)}
      {Array.from({ length: offset + days }, (_, index) => {
        const day = index - offset + 1;
        const key = prefix + "-" + String(day).padStart(2, "0");
        const count = due.filter((item) => item.due === key).length;
        return <div key={index} data-today={key === today}>{day > 0 && <>{day}{count > 0 && <span>{count}</span>}</>}</div>;
      })}</div>
    <div className="panel-header"><h2>Due this month</h2></div><TaskList tasks={due} /></section>;
}
