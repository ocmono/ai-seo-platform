import type { EngineSettings } from "./engines";
import type { OrganizationSettings } from "./organization";
import type { RegionalPreferences } from "./regional";

export const taskStatuses = ["To do", "In progress", "In review", "Done"] as const;
export const taskCategories = ["Task", "Content", "SEO", "Creative", "Campaign", "Meeting", "Deadline"] as const;
export type TaskCategory = typeof taskCategories[number];
export const contentTypes = ["Blog article", "Landing page", "Social post"] as const;
export type ContentType = typeof contentTypes[number];
export const projectStatuses = ["Active", "On hold", "Completed"] as const;
export const clientStatuses = ["Active", "Inactive", "Onboarding", "Archived"] as const;
export const priorities = ["Low", "Medium", "High"] as const;
export const editableRoles = ["Editor", "Viewer"] as const;
export type Role = "Admin" | typeof editableRoles[number];
export type Member = { id: string; name: string; email: string; role: Role };
export type WorkspaceSummary = { id: string; name: string; role: Role; organizationType?: string | null; clientCount?: number };

export type Client = {
  id: string; name: string; website: string; status: typeof clientStatuses[number];
  industry?: string; accountManagerId?: string | null; services?: string[]; contactSearch?: string;
} & RegionalPreferences;
export type Project = { id: string; clientId: string; name: string; url: string; status: typeof projectStatuses[number] };
export type Task = {
  id: string; projectId: string; title: string; description: string; assignee: string; assigneeId: string;
  due: string; priority: typeof priorities[number]; status: typeof taskStatuses[number]; category: TaskCategory;
  contentType?: ContentType | null;
  plannedPublishDate?: string | null;
};
export type WorkspaceData = { clients: Client[]; projects: Project[]; tasks: Task[]; members: Member[]; engines: EngineSettings; organization: OrganizationSettings };

export function dateKey(date: Date, timezone?: string | null) {
  if (timezone) {
    const parts = new Intl.DateTimeFormat("en", {
      timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(date);
    const value = (type: "year" | "month" | "day") => parts.find((part) => part.type === type)!.value;
    return `${value("year")}-${value("month")}-${value("day")}`;
  }
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, "0")).join("-");
}

export function displayDate(value: string) {
  return value ? new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" })
    .format(new Date(value + "T12:00:00")) : "—";
}

