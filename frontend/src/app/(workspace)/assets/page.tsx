import { Assets } from "@/documents/assets";

export const metadata = { title: "Assets" };

// Prefetch validation has no session, and the workspace layout redirects to sign-in.
export const instant = false;

export default function Page() {
  return <Assets />;
}
