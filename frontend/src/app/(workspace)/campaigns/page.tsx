import { CampaignBoard } from "@/marketing/campaigns";
import { MarketingAccess } from "@/marketing/module-access";

export const metadata = { title: "Campaigns" };

// Prefetch validation has no session, and the workspace layout redirects to sign-in.
export const instant = false;

export default function Page() {
  return <MarketingAccess module="campaigns"><CampaignBoard /></MarketingAccess>;
}
