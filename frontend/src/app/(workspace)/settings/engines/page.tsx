import EnginesPage from "./engines-page";

// Prefetch validation has no session, and the workspace layout redirects to sign-in.
export const instant = false;

export default function Page() {
  return <EnginesPage />;
}
