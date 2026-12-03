import { PageHeading } from "@/components/records";
import type { ReactNode } from "react";

export function Reports({ children }: { children?: ReactNode }) {
  return <>
    <PageHeading title="Reports" description="Review saved full SEO reports and Lighthouse audits." />
    {children}
  </>;
}
