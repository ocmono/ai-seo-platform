import { CampaignBoard } from "@/marketing/campaigns";
import { MarketingAccess } from "@/marketing/module-access";

export const metadata = { title: "Campaigns" };

export default function Page() {
  return <MarketingAccess module="campaigns"><CampaignBoard /></MarketingAccess>;
}
