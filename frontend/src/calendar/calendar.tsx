"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import {
  CalendarDays, CalendarPlus, CalendarRange, ChartNoAxesCombined, ChevronLeft, ChevronRight,
  ClipboardCheck, Clock, FileText, Flag, Image, List, ListTodo, Megaphone, Plus, SlidersHorizontal,
  Users, Zap,
} from "lucide-react";
import { displayDate, taskCategories, type Task, type TaskCategory } from "@contracts/workspace";
import { Badge, Empty, RecordForm, Table } from "@/components/records";
import { useWorkspace } from "@/lib/organization-context";
import { useLocalDate } from "@/lib/local-date";
import "./calendar.css";

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const categories = {
  Task: ClipboardCheck, Content: FileText, SEO: ChartNoAxesCombined, Creative: Image,
  Campaign: Megaphone, Meeting: Users, Deadline: Flag,
};
const views = { Month: CalendarDays, Week: CalendarRange, Day: List, Agenda: ListTodo };
type View = keyof typeof views;
type CalendarItem = { task: Task; date: string; kind: "deadline" | "publish" };
const formatMonth = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" });
const date = (key: string) => new Date(key + "T12:00:00Z");
const keyOf = (value: Date) => value.toISOString().slice(0, 10);

function offsetDays(key: string, offset: number) {
  const value = date(key);
  value.setUTCDate(value.getUTCDate() + offset);
  return keyOf(value);
}

function shiftMonth(key: string, offset: number) {
  const value = date(key.slice(0, 7) + "-01");
  value.setUTCMonth(value.getUTCMonth() + offset);
  return keyOf(value);
}

function weekStart(key: string) {
  return offsetDays(key, -((date(key).getUTCDay() + 6) % 7));
}

function monthDays(key: string) {
  const start = weekStart(key.slice(0, 7) + "-01");
  return Array.from({ length: 42 }, (_, index) => offsetDays(start, index));
}

export function Calendar() {
  const { organization, clients } = useWorkspace();
  const requestedClient = useSearchParams().get("client");
  const initialClient = clients.find(({ id }) => id === requestedClient)?.id ?? "";
  const today = useLocalDate(organization.region.timezone);
  return today ? <CalendarWorkspace key={initialClient} today={today} initialClient={initialClient} /> : <h1>Calendar</h1>;
}

function CalendarWorkspace({ today, initialClient }: { today: string; initialClient: string }) {
  const { active, clients, projects, tasks } = useWorkspace();
  const [view, setView] = useState<View>("Month");
  const [selected, setSelected] = useState(today);
  const [clientId, setClientId] = useState(initialClient);
  const [projectId, setProjectId] = useState("");
  const [entries, setEntries] = useState<{ task?: Task; category?: TaskCategory; due?: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const query = searchParams.get("type");
  const category = taskCategories.find((name) => name === query) ?? "";
  const editable = active.role !== "Viewer";
  const canCreate = editable && projects.length > 0;
  const projectMap = new Map(projects.map((item) => [item.id, item]));
  const clientMap = new Map(clients.map((item) => [item.id, item.name]));
  const month = selected.slice(0, 7);
  const days = view === "Month" ? monthDays(selected) : Array.from({ length: 7 }, (_, i) => offsetDays(weekStart(selected), i));
  const selectedTasks = tasks.filter((task) =>
    (!projectId || task.projectId === projectId) &&
    (!clientId || projectMap.get(task.projectId)?.clientId === clientId));
  const scoped = selectedTasks.filter((task) => task.due)
    .sort((a, b) => a.due.localeCompare(b.due) || a.title.localeCompare(b.title));
  const filtered = scoped.filter((task) => !category || task.category === category);
  const monthTasks = filtered.filter((task) => task.due.startsWith(month));
  const counts = scoped.filter((task) => task.due.startsWith(month));
  const upcoming = filtered.filter((task) => task.due >= today && task.status !== "Done").slice(0, 5);
  const calendarItems: CalendarItem[] = filtered.map((task) => ({ task, date: task.due, kind: "deadline" }));
  if (!category || category === "Content") {
    for (const task of selectedTasks) {
      if (task.plannedPublishDate) calendarItems.push({ task, date: task.plannedPublishDate, kind: "publish" });
    }
  }
  calendarItems.sort((a, b) => a.date.localeCompare(b.date) || a.task.title.localeCompare(b.task.title));
  const itemsByDay = new Map<string, CalendarItem[]>();
  for (const item of calendarItems) {
    const day = itemsByDay.get(item.date) ?? [];
    day.push(item);
    itemsByDay.set(item.date, day);
  }

  const title = formatMonth.format(date(selected));
  const changeType = (type: string) => {
    const params = new URLSearchParams(searchParams);
    if (type) params.set("type", type);
    else params.delete("type");
    router.replace(params.size ? `/calendar?${params}` : "/calendar", { scroll: false });
  };
  const shift = (step: number) => setSelected(
    view === "Day" ? offsetDays(selected, step) : view === "Week" ? offsetDays(selected, step * 7) : shiftMonth(selected, step));
  const projectLabel = (task: Task) => {
    const project = projectMap.get(task.projectId);
    return project ? [clientMap.get(project.clientId), project.name].filter(Boolean).join(" / ") : "Project";
  };
  const openTask = (task: Task) => setEntries({ task });
  const articleLink = (task: Task) => `/content/article?workspace=${active.id}&task=${task.id}`;

  function taskLink(task: Task, className: string, children: React.ReactNode) {
    return editable ? <button className={className} type="button" onClick={() => openTask(task)}>{children}</button>
      : <Link className={className} href={`/projects/${task.projectId}`}>{children}</Link>;
  }

  function table(list: Task[]) {
    if (!list.length) return <Empty>No scheduled items in this view.</Empty>;
    return <Table columns={["Task", "Client / Project", "Due date", "Status"]}>{list.map((task) => {
      const Icon = categories[task.category];
      return <tr key={task.id}>
        <td><span className="cal-task-label"><span className="cal-type-icon" data-category={task.category}><Icon size={16} aria-hidden="true" /></span>
          {taskLink(task, "text-button", task.title)}</span></td>
        <td>{projectLabel(task)}</td><td><time dateTime={task.due}>{displayDate(task.due)}</time></td>
        <td><Badge value={task.status} /></td>
      </tr>;
    })}</Table>;
  }

  function calendarTable(items: CalendarItem[]) {
    if (!items.length) return <Empty>No calendar items in this view.</Empty>;
    return <Table columns={["Item", "Client / Project", "Date", "Type", "Status"]}>{items.map(({ task, date, kind }) =>
      <tr key={`${task.id}:${kind}`}>
        <td>{kind === "publish" ? <Link href={articleLink(task)}>{task.title.replace(/^SEO brief: /, "")}</Link> : taskLink(task, "text-button", task.title)}</td>
        <td>{projectLabel(task)}</td>
        <td><time dateTime={date}>{displayDate(date)}</time></td>
        <td>{kind === "publish" ? "Planned publication" : `${task.category} deadline`}</td>
        <td>{kind === "publish" ? "Planned" : <Badge value={task.status} />}</td>
      </tr>)}</Table>;
  }

  return <div className="calendar-layout">
    <div className="calendar-main">
      <div className="cal-heading">
        <span className="cal-heading-icon"><CalendarDays size={34} aria-hidden="true" /></span>
        <div><h1>Calendar</h1><p>Plan, schedule, and track your marketing and project tasks.</p></div>
        <div className="cal-views" aria-label="Calendar view">{(Object.keys(views) as View[]).map((item) => {
          const Icon = views[item];
          return <button type="button" key={item} aria-pressed={view === item} onClick={() => setView(item)}>
            <Icon size={16} aria-hidden="true" />{item}
          </button>;
        })}</div>
      </div>
      <section className="panel cal-panel" aria-label={`${view} calendar`}>
        <div className="cal-toolbar">
          <div className="cal-navigation">
            <button className="button secondary" aria-label={`Previous ${view === "Agenda" ? "month" : view.toLowerCase()}`} onClick={() => shift(-1)}><ChevronLeft size={17} /></button>
            <h2>{view === "Day" ? displayDate(selected) : title}</h2>
            <button className="button secondary" aria-label={`Next ${view === "Agenda" ? "month" : view.toLowerCase()}`} onClick={() => shift(1)}><ChevronRight size={17} /></button>
            <button className="button secondary" onClick={() => setSelected(today)}>Today</button>
          </div>
          <ul className="cal-legend" aria-label="Item types">{taskCategories.map((type) => <li key={type} data-category={type}><i />{type}</li>)}</ul>
        </div>
        {view === "Day" || view === "Agenda" ? calendarTable(view === "Day" ? (itemsByDay.get(selected) ?? []) : calendarItems.filter((item) => item.date.startsWith(month)))
          : <div className="cal-grid-scroll"><div className="cal-grid" data-view={view}>
            {weekdays.map((day) => <div className="cal-weekday" key={day}>{day}</div>)}
            {days.map((day) => {
              const dayItems = itemsByDay.get(day) ?? [];
              return <div className="cal-day" key={day} data-outside={!day.startsWith(month)} data-today={day === today} data-selected={day === selected}>
                <button className="cal-day-number" aria-label={`Show ${displayDate(day)}`} aria-current={day === today ? "date" : undefined}
                  onClick={() => { setSelected(day); setView("Day"); }}>{Number(day.slice(-2))}</button>
                {(view === "Month" ? dayItems.slice(0, 2) : dayItems).map(({ task, kind }) => {
                  const Icon = categories[task.category];
                  return <div key={`${task.id}:${kind}`} className="cal-slot" data-category={task.category}>
                    {kind === "publish" ? <Link className="cal-slot-button" href={articleLink(task)} title="Planned publication">
                      <FileText size={14} aria-hidden="true" /><span>Publish plan · {task.title.replace(/^SEO brief: /, "")}</span>
                    </Link> : taskLink(task, "cal-slot-button", <><Icon size={14} aria-hidden="true" /><span>{task.title}</span></>)}
                  </div>;
                })}
                {view === "Month" && dayItems.length > 2 && <button className="cal-more" onClick={() => { setSelected(day); setView("Day"); }}>+{dayItems.length - 2} more</button>}
              </div>;
            })}
          </div></div>}
      </section>
      <section className="panel cal-panel cal-due">
        <div className="cal-toolbar">
          <h2><Clock size={18} aria-hidden="true" /> Due this month</h2>
          <div className="cal-due-filters">
            <button type="button" aria-pressed={!category} onClick={() => changeType("")}>All {counts.length}</button>
            {taskCategories.filter((type) => type === category || counts.some((task) => task.category === type)).map((type) =>
              <button type="button" key={type} data-category={type} aria-pressed={category === type} onClick={() => changeType(type)}>
                {type} {counts.filter((task) => task.category === type).length}
              </button>)}
          </div>
        </div>
        {table(monthTasks)}
        <div className="cal-panel-footer"><Link href="/tasks">View all tasks →</Link></div>
      </section>
    </div>
    <aside className="cal-aside" aria-label="Calendar tools">
      {editable && <section className="panel cal-side-panel">
        <h2><Zap size={18} aria-hidden="true" /> Quick Actions</h2>
        {([[Plus, "Add Task", "Task"], [CalendarPlus, "Add Event", "Meeting"], [FileText, "Create Content Plan", "Content"]] as const).map(([Icon, label, type], index) =>
          <button key={type} type="button" className={index === 0 ? "button secondary cal-primary-action" : "button secondary"}
            disabled={!canCreate} onClick={() => setEntries({ category: type, due: selected })}>
            <Icon size={17} aria-hidden="true" />{label}
          </button>)}
        {!canCreate && <p><Link href="/projects">Create a project</Link> to schedule an item.</p>}
      </section>}
      <section className="panel cal-side-panel" aria-label="Mini calendar">
        <div className="cal-mini-title">
          <button aria-label="Previous mini calendar month" onClick={() => setSelected(shiftMonth(selected, -1))}><ChevronLeft size={16} /></button>
          <h2>{title}</h2>
          <button aria-label="Next mini calendar month" onClick={() => setSelected(shiftMonth(selected, 1))}><ChevronRight size={16} /></button>
        </div>
        <div className="cal-mini-grid">{weekdays.map((day) => <span key={day}>{day}</span>)}
          {monthDays(selected).map((day) => <button key={day} data-outside={!day.startsWith(month)} aria-pressed={day === selected}
            aria-label={displayDate(day)} onClick={() => setSelected(day)}>{Number(day.slice(-2))}</button>)}</div>
      </section>
      <section className="panel cal-side-panel cal-filters">
        <h2><SlidersHorizontal size={18} aria-hidden="true" /> Filters</h2>
        <label>Client<select value={clientId} onChange={(event) => { setClientId(event.target.value); setProjectId(""); }}>
          <option value="">All Clients</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
        </select></label>
        <label>Project<select value={projectId} onChange={(event) => setProjectId(event.target.value)}>
          <option value="">All Projects</option>{projects.filter((item) => !clientId || item.clientId === clientId).map((project) =>
            <option key={project.id} value={project.id}>{project.name}</option>)}
        </select></label>
        <label>Type<select value={category} onChange={(event) => changeType(event.target.value)}>
          <option value="">All Types</option>{taskCategories.map((type) => <option key={type}>{type}</option>)}
        </select></label>
      </section>
      <section className="panel cal-side-panel">
        <h2><Flag size={18} aria-hidden="true" /> Upcoming deadlines</h2>
        {upcoming.length ? <ul className="cal-upcoming">{upcoming.map((task) => {
          const Icon = categories[task.category];
          return <li key={task.id}>
            <span className="cal-type-icon" data-category={task.category}><Icon size={16} aria-hidden="true" /></span>
            <div>{taskLink(task, "text-button", task.title)}<small>{projectLabel(task)}</small></div>
            <time dateTime={task.due}>{displayDate(task.due)}</time>
          </li>;
        })}</ul> : <p>No upcoming deadlines.</p>}
      </section>
    </aside>
    {entries && <RecordForm kind="task" task={entries.task} category={entries.category} due={entries.due}
      projectId={!entries.task && projectId ? projectId : undefined} close={() => setEntries(undefined)} />}
  </div>;
}
