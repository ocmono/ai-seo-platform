import { Integrations } from "@/admin/integrations/integrations";

export const metadata = { title: "Integrations" };

// Prefetch validation has no session, and the workspace layout redirects to sign-in.
export const instant = false;

export default function Page() {
  return <Integrations />;
}
