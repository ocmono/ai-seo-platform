"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export function AuditRefresh({ pending }: { pending: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!pending) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) router.refresh();
    }, 4000);
    return () => window.clearInterval(timer);
  }, [pending, router]);
  return null;
}
