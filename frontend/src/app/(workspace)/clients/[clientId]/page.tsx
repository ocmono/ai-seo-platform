import { Suspense } from "react";
import { ClientDetail } from "@/clients/clients";

export default function Page({ params }: PageProps<"/clients/[clientId]">) {
  return <Suspense fallback={<p role="status">Loading client…</p>}>
    {params.then(({ clientId }) => <ClientDetail id={clientId} />)}
  </Suspense>;
}
