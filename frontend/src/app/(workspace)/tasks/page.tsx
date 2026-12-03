import { Tasks } from "@/tasks/tasks";

export const metadata = { title: "Tasks" };

// Prefetch validation has no session, and the workspace layout redirects to sign-in.
export const instant = false;

export default function Page() {
  return <Tasks />;
}
