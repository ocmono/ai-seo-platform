import { AiProviders } from "@/admin/integrations/integrations";

// Prefetch validation has no session, and the workspace layout redirects to sign-in.
export const instant = false;

export default function Page() {
  return <AiProviders />;
}
