import { ContentBoard } from "@/marketing/content";
import { MarketingAccess } from "@/marketing/module-access";

export const metadata = { title: "Marketing Content" };

// Prefetch validation has no session, and the workspace layout redirects to sign-in.
export const instant = false;

export default function Page() {
  return <MarketingAccess module="content"><ContentBoard /></MarketingAccess>;
}
