import { redirect } from "next/navigation";

// This route only redirects, so there is no instant shell to validate.
export const instant = false;

export default function Home() {
  redirect("/dashboard");
}
