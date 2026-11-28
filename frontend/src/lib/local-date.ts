"use client";

import { useSyncExternalStore } from "react";
import { dateKey } from "@contracts/workspace";

const subscribeToDate = () => () => {};

export function useLocalDate() {
  return useSyncExternalStore(subscribeToDate, () => dateKey(new Date()), () => "");
}
