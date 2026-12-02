import { ContentBoard } from "@/marketing/content";
import { MarketingAccess } from "@/marketing/module-access";

export const metadata = { title: "Marketing Content" };

export default function Page() {
  return <MarketingAccess module="content"><ContentBoard /></MarketingAccess>;
}
