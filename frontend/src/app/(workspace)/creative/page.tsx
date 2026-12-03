import { CreativeBoard } from "@/marketing/creative";
import { MarketingAccess } from "@/marketing/module-access";

export const metadata = { title: "Creative" };

// Prefetch validation has no session, and the workspace layout redirects to sign-in.
export const instant = false;

export default function Page() {
  return <MarketingAccess module="creative"><CreativeBoard /></MarketingAccess>;
}
