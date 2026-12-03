import { Clients } from "@/clients/clients";

export const metadata = { title: "Clients" };

// Prefetch validation has no session, and the workspace layout redirects to sign-in.
export const instant = false;

export default function Page() {
  return <Clients />;
}
