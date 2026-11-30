"use client";

/**
 * CRM tabs use the same history-based navigation as the profile hub: the tab
 * state lives in the URL, but the shell never remounts just because a sidebar
 * button was clicked twice.
 */
export const CRM_TAB_CHANGE_EVENT = "crm:tabchange";

export const CRM_TABS = [
  "dashboard",
  "leads",
  "contacts",
  "companies",
  "deals",
  "activities",
  "quotations",
  "support",
  "reports",
  "automation",
];

export function parseCrmTab(pathname?: string | null): string {
  const raw = String(pathname || "")
    .replace(/^\/crm\/?/, "")
    .split("/")
    .filter(Boolean)[0];
  return raw && CRM_TABS.includes(raw) ? raw : "dashboard";
}

export function pushCrmTab(tab: string) {
  if (typeof window === "undefined") return;
  const next = parseCrmTab(`/crm/${tab}`);
  const target = `/crm/${next}`;
  if (window.location.pathname !== target) {
    window.history.pushState(null, "", target);
  }
  window.dispatchEvent(new CustomEvent(CRM_TAB_CHANGE_EVENT, { detail: next }));
}
