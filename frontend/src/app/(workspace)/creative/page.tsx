import { CreativeBoard } from "@/marketing/creative";
import { MarketingAccess } from "@/marketing/module-access";

export const metadata = { title: "Creative" };

export default function Page() {
  return <MarketingAccess module="creative"><CreativeBoard /></MarketingAccess>;
}
