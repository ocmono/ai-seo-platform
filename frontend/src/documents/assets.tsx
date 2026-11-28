"use client";

import { Empty, PageHeading } from "@/components/records";

export function Assets() {
  return <><PageHeading title="Assets" description="Find documents and media for client projects." />
    <section className="panel"><Empty><h2>No assets yet</h2><p>Project uploads will be available when file storage is connected.</p></Empty></section></>;
}
