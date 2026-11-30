import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { currentUser, skipLocalEmailVerification } from "@api/identity/authentication/session";
import { isPlatformAdmin } from "@api/platform/organizations/directory";

export const requirePlatformAdmin = cache(async () => {
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  if (!user.emailVerified && !skipLocalEmailVerification()) redirect("/verify-email");
  if (!await isPlatformAdmin(user.id)) notFound();
  return user;
});
