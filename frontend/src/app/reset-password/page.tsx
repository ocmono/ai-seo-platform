import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AccountStep } from "@/components/account-step";

async function Reset({ searchParams }: PageProps<"/reset-password">) {
  const { token } = await searchParams;
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) redirect("/forgot-password");
  return <AccountStep mode="reset" token={token} notice="Use at least 12 characters." />;
}

export default function Page(props: PageProps<"/reset-password">) {
  return <Suspense fallback={<main role="status">Loading…</main>}><Reset {...props} /></Suspense>;
}
