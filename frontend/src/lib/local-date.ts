"use client";

import { useSyncExternalStore } from "react";
import { dateKey } from "@contracts/workspace";

function subscribeToDate(check: () => void) {
  const timer = window.setInterval(check, 30_000);
  window.addEventListener("focus", check);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener("focus", check);
  };
}

export function useLocalDate(timezone?: string | null) {
  return useSyncExternalStore(subscribeToDate, () => dateKey(new Date(), timezone), () => "");
}
