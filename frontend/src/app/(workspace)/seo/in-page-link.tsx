"use client";

import type { MouseEvent, ReactNode } from "react";

function scrollToTarget(target: string) {
  const node = document.getElementById(target);
  if (!node) return false;
  node.scrollIntoView({ behavior: "smooth", block: "start" });
  const url = new URL(window.location.href);
  url.hash = target;
  history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  return true;
}

export function InPageLink({
  target,
  className,
  children,
}: {
  target: string;
  className?: string;
  children: ReactNode;
}) {
  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    if (!scrollToTarget(target)) return;
    event.preventDefault();
  }

  return (
    <a className={className} href={`#${target}`} onClick={onClick}>
      {children}
    </a>
  );
}
