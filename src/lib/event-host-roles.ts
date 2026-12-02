// What each host of an event may do. The website's server actions, its pages
// and the phone app all follow these rules. No imports, so the phone app can
// share it through @shared/*.
//
// An event has one owner, the account in events.owner_id. Co-hosts are on
// event_hosts, each with a role:
// - "edit": everything the owner can do, except cancel, un-cancel or delete
//   the event, remove other co-hosts, change their roles or hand the event
//   to someone else.
// - "view": sees the event's page, its guest list with answers, messages and
//   comments, and can leave. Changes nothing, invites nobody and messages
//   nobody.

/** A co-host's role, as event_hosts.role and event_host_invites.role store it. */
export type CoHostRole = "edit" | "view";

/** The viewer's part in an event: its owner, or a co-host with a role. */
export type EventHostRole = "owner" | CoHostRole;

export const CO_HOST_ROLES: { value: CoHostRole; label: string }[] = [
  { value: "edit", label: "Can edit" },
  { value: "view", label: "Can view" },
];

/** Anything stored or sent that isn't "view" reads as "edit", as every co-host was before roles. */
export function readCoHostRole(value: unknown): CoHostRole {
  return value === "view" ? "view" : "edit";
}

export function isCoHostRole(value: unknown): value is CoHostRole {
  return value === "edit" || value === "view";
}

export function coHostRoleLabel(role: CoHostRole): string {
  return role === "view" ? "Can view" : "Can edit";
}

/** The viewer's role on an event page. Older servers send none, and their co-hosts could all edit. */
export function pageRole(data: { role?: EventHostRole; isOwner: boolean }): EventHostRole {
  return data.role ?? (data.isOwner ? "owner" : "edit");
}

/** Whether this host can change the event, its guests, messages, comments, sheet or exchange. */
export function canEditEvent(role: EventHostRole | null | undefined): boolean {
  return role === "owner" || role === "edit";
}

/** Only the owner cancels, deletes, removes or changes other co-hosts, and hands the event off. */
export function isEventOwner(role: EventHostRole | null | undefined): boolean {
  return role === "owner";
}

/** What a server action says to a co-host who can only view. */
export const VIEW_ONLY_ERROR = "You can view this event but not change it. Ask the host to let you edit.";

/**
 * Whether the viewer can change another host's role, remove them or hand
 * them the event. Only the owner can, and never their own row. A co-host can
 * still leave on their own (canLeave).
 */
export function canManageHost(viewer: EventHostRole | null | undefined, host: { isOwner: boolean; isViewer: boolean }): boolean {
  return viewer === "owner" && !host.isOwner && !host.isViewer;
}

/** A co-host of either role can leave. The owner can't: they hand the event off or delete it. */
export function canLeave(viewer: EventHostRole | null | undefined): boolean {
  return viewer === "edit" || viewer === "view";
}

/** Who the owner can hand the event to: a co-host, never a pending invitation. */
export function canHandOffTo(viewer: EventHostRole | null | undefined, host: { isOwner: boolean; isViewer: boolean }): boolean {
  return canManageHost(viewer, host);
}

/**
 * What the owner reads before handing the event to a co-host, on the website
 * and in the phone app.
 */
export function handOffWarning(name: string): string {
  return `Only the owner can cancel or delete the event and manage co-hosts. You'll stay on as a co-host who can edit. We'll email ${name}.`;
}
