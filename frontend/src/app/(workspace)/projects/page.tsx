import { Projects } from "@/clients/projects";

export const metadata = { title: "Projects" };

// Prefetch validation has no session, and the workspace layout redirects to sign-in.
export const instant = false;

export default function Page() {
  return <Projects />;
}
