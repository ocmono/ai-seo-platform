import { Calendar } from "@/calendar/calendar";

export const metadata = { title: "Calendar" };

// Prefetch validation has no session, and the workspace layout redirects to sign-in.
export const instant = false;

export default function Page() {
  return <Calendar />;
}
