"use client";

import { Bell } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { listReviewNotifications, openReviewNotification } from "@/app/(workspace)/notification-actions";

const eventLabels = {
  review_requested: "Article ready for review",
  review_resubmitted: "Revised article ready for review",
  changes_requested: "Changes requested",
  approved: "Article approved",
};

type Inbox = Awaited<ReturnType<typeof listReviewNotifications>>;

export function ReviewNotifications({ workspace, open, toggle, close }: {
  workspace: string; open: boolean; toggle: () => void; close: () => void;
}) {
  const router = useRouter();
  const [inbox, setInbox] = useState<Inbox>();
  const [opening, setOpening] = useState<string>();
  const [openError, setOpenError] = useState("");
  const requestVersion = useRef(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const load = useCallback(async () => {
    const version = ++requestVersion.current;
    const result = await listReviewNotifications(workspace).catch(() => ({ error: "Could not load notifications." }));
    if (version === requestVersion.current) setInbox(result);
  }, [workspace]);

  useEffect(() => {
    void load();
    window.addEventListener("focus", load);
    return () => {
      window.removeEventListener("focus", load);
    };
  }, [load]);

  useEffect(() => {
    const dropdown = panel.current;
    const button = trigger.current;
    if (!open || !dropdown || !button) return;

    function positionPanel() {
      if (!dropdown || !button) return;
      dropdown.style.top = `${Math.max(8, button.getBoundingClientRect().bottom + 8)}px`;
    }

    positionPanel();
    dropdown.showPopover();
    window.addEventListener("resize", positionPanel);
    window.addEventListener("scroll", positionPanel, true);
    return () => {
      dropdown.hidePopover();
      window.removeEventListener("resize", positionPanel);
      window.removeEventListener("scroll", positionPanel, true);
    };
  }, [open]);

  const items = inbox && "items" in inbox ? inbox.items ?? [] : [];
  const unread = items.some((item) => item.unread);

  async function openItem(id: string) {
    setOpening(id);
    setOpenError("");
    const result = await openReviewNotification(workspace, id).catch(() => ({ error: "Could not open this notification." }));
    setOpening(undefined);
    if ("error" in result && result.error) {
      setOpenError(result.error);
      return;
    }
    if ("task" in result && result.task) {
      void load();
      close();
      router.push(`/content/article?workspace=${workspace}&task=${result.task}`);
    }
  }

  return <div>
    <button ref={trigger} className="header-icon notification-trigger" type="button" aria-label={unread ? "Notifications, unread items" : "Notifications"}
      aria-expanded={open} onClick={() => { if (!open) { setOpenError(""); void load(); } toggle(); }}>
      <Bell aria-hidden="true" />{unread && <span className="header-dot" aria-hidden="true" />}
    </button>
    <section ref={panel} popover="manual" className="notification-panel" aria-label="Notifications">
      <h2 className="notification-heading">Notifications</h2>
      {openError && <p className="notification-message" role="alert">{openError}</p>}
      {!inbox ? <p className="notification-message" role="status">Loading notifications…</p> : "error" in inbox && inbox.error
        ? <p className="notification-message" role="alert">{inbox.error}</p> : !items.length ? (
          <div className="notification-empty">
            <span className="notification-empty-icon" aria-hidden="true"><Bell /></span>
            <p>No review notifications yet</p>
          </div>
        ) : (
        <ul>{items.map((item) => <li key={item.id}>
          <button type="button" data-unread={item.unread} disabled={Boolean(opening)} onClick={() => void openItem(item.id)}>
            <strong>{eventLabels[item.event]}{item.unread && <span className="notification-unread">New</span>}</strong>
            <span>{item.title}</span>
            <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</time>
          </button>
        </li>)}</ul>
      )}
    </section>
  </div>;
}
