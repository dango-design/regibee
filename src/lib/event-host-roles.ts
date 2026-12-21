// What each host of an event may do. The website's server actions, its pages
// and the phone app all follow these rules. No imports, so the phone app can
// share it through @shared/*.
//
// An event has one owner, the account in events.owner_id. Co-hosts are on
// event_hosts, each with a role. Each role can do what the one before it can:
// - "view": sees the event's page, its guest list with answers, messages and
//   comments, and can leave. Changes nothing, invites nobody and messages
//   nobody.
// - "plan": also changes anything on the Planning tab (src/lib/event-planning.ts):
//   to-dos, supplies, activities, the schedule, costs and the map. Can't put
//   the plan's place or scene on the invitation, which changes the event.
// - "add_guests": adds guests, and edits, invites, reminds and removes the
//   ones they added (event_guests.invited_by). Sees everyone else's guests as
//   a "view" co-host does.
// - "manage_guests": does that for every guest, answers requests to join, and
//   sends messages and comments. Can't change the event itself.
// - "edit": everything the owner can do, except cancel, un-cancel or delete
//   the event, remove other co-hosts, change their roles or hand the event
//   to someone else.

/** A co-host's role, as event_hosts.role and event_host_invites.role store it. */
export type CoHostRole = "view" | "plan" | "add_guests" | "manage_guests" | "edit";

/** The viewer's part in an event: its owner, or a co-host with a role. */
export type EventHostRole = "owner" | CoHostRole;

/** The roles, from the one that does the least. `hint` says what it does, where the host picks one. */
export const CO_HOST_ROLES: { value: CoHostRole; label: string; hint: string }[] = [
  { value: "view", label: "Can view", hint: "See the guests and RSVPs" },
  { value: "plan", label: "Can plan", hint: "Change the plan, not the guests" },
  { value: "add_guests", label: "Can add guests", hint: "Manage only guests they add" },
  { value: "manage_guests", label: "Can manage guests", hint: "Every guest, and messages" },
  { value: "edit", label: "Can edit", hint: "Every guest, and the event" },
];

const RANK: Record<EventHostRole, number> = { view: 0, plan: 1, add_guests: 2, manage_guests: 3, edit: 4, owner: 5 };

/**
 * A role as it's stored or sent. Nothing at all reads as "edit", as every
 * co-host was before roles. A role this code doesn't know reads as "view", so
 * a role added later never lets someone do more than it should.
 */
export function readCoHostRole(value: unknown): CoHostRole {
  if (value === null || value === undefined) return "edit";
  return isCoHostRole(value) ? value : "view";
}

export function isCoHostRole(value: unknown): value is CoHostRole {
  return CO_HOST_ROLES.some((role) => role.value === value);
}

export function coHostRoleLabel(role: CoHostRole): string {
  return CO_HOST_ROLES.find((r) => r.value === role)!.label;
}

/** The roles that can do less than this one. Accepting an invitation lifts a co-host from these, and never lowers one. */
export function weakerRoles(role: CoHostRole): CoHostRole[] {
  return CO_HOST_ROLES.map((r) => r.value).filter((r) => RANK[r] < RANK[role]);
}

/** The choices in a co-host's "…" menu: every role but the one they have, from the most to the least. */
export function roleChanges(current: CoHostRole, name: string): { role: CoHostRole; label: string; done: string }[] {
  const changes: { role: CoHostRole; label: string; done: string }[] = [
    { role: "edit", label: "Let them edit", done: `${name} can edit now` },
    { role: "manage_guests", label: "Let them manage guests", done: `${name} can manage guests now` },
    { role: "add_guests", label: "Let them add guests", done: `${name} can add guests now` },
    { role: "plan", label: "Let them plan", done: `${name} can plan now` },
    { role: "view", label: "Change to view only", done: `${name} can only view now` },
  ];
  return changes.filter((change) => change.role !== current);
}

/** The viewer's role on an event page. Older servers send none, and their co-hosts could all edit. */
export function pageRole(data: { role?: EventHostRole; isOwner: boolean }): EventHostRole {
  return data.role ?? (data.isOwner ? "owner" : "edit");
}

/** Whether this host can change the event itself: its details, design, settings, gifts, sign-ups, exchange and co-hosts. */
export function canEditEvent(role: EventHostRole | null | undefined): boolean {
  return atLeast(role, "edit");
}

/** Whether this host can change every guest, answer requests to join, and send messages and comments. */
export function canManageGuests(role: EventHostRole | null | undefined): boolean {
  return atLeast(role, "manage_guests");
}

/** Whether this host can change the Planning tab. */
export function canPlan(role: EventHostRole | null | undefined): boolean {
  return atLeast(role, "plan");
}

/** Whether this host can add guests, and change at least the ones they added. */
export function canAddGuests(role: EventHostRole | null | undefined): boolean {
  return atLeast(role, "add_guests");
}

function atLeast(role: EventHostRole | null | undefined, least: CoHostRole): boolean {
  return Boolean(role) && (RANK[role as EventHostRole] ?? -1) >= RANK[least];
}

/** Only the owner cancels, deletes, removes or changes other co-hosts, and hands the event off. */
export function isEventOwner(role: EventHostRole | null | undefined): boolean {
  return role === "owner";
}

/**
 * The guests this host can change, by id. Someone who can manage guests can
 * change them all. Someone who can only add guests can change the ones they
 * added. A family goes together, since anyone in it answers for all of it: a
 * family with one guest somebody else added isn't theirs to change. A guest
 * nobody is recorded for (added before that was kept, or who RSVPed from the
 * event's link) is only for hosts who manage every guest.
 */
export function changeableGuestIds(
  role: EventHostRole | null | undefined,
  userId: string,
  guests: readonly { id: string; household_id?: string | null; invited_by?: string | null }[],
): Set<string> {
  if (canManageGuests(role)) return new Set(guests.map((g) => g.id));
  if (!canAddGuests(role)) return new Set();
  const shared = new Set(guests.filter((g) => g.household_id && g.invited_by !== userId).map((g) => g.household_id));
  return new Set(guests.filter((g) => g.invited_by === userId && !shared.has(g.household_id ?? null)).map((g) => g.id));
}

/**
 * Whether this host can change a guest on the event's page. The server marks
 * each guest (`can_change`, from changeableGuestIds). Older servers don't, and
 * their co-hosts could change every guest or none.
 */
export function canChangeGuest(role: EventHostRole | null | undefined, guest: { can_change?: boolean }): boolean {
  return canManageGuests(role) || (canAddGuests(role) && guest.can_change === true);
}

/** What a server action says to a co-host who can only view. */
export const VIEW_ONLY_ERROR = "You can view this event but not change it. Ask the host to let you edit.";
/** To a co-host who can only add guests, about a guest someone else added. */
export const NOT_YOUR_GUEST_ERROR = "You can only change guests you added.";

/** What a server action says to a co-host whose role can't do it. */
export function roleError(role: EventHostRole): string {
  if (role === "plan") return "You can change the plan but not the guests or the event. Ask the host to let you do more.";
  if (role === "add_guests") return "You can only add guests and change the ones you added. Ask the host to let you do more.";
  if (role === "manage_guests") return "You can manage the guests but not change the event. Ask the host to let you edit.";
  return VIEW_ONLY_ERROR;
}

/** What the top of the event's page tells a co-host who can't do everything, or null. */
export function roleNotice(role: EventHostRole): string | null {
  switch (role) {
    case "view":
      return "You can see this event but not change it. Ask the owner if you need to edit.";
    case "plan":
      return "You can change the plan, but not the guests or the event. Ask the owner if you need to do more.";
    case "add_guests":
      return "You can add guests and change the ones you added. Ask the owner if you need to do more.";
    case "manage_guests":
      return "You can manage the guests but not change the event. Ask the owner if you need to edit.";
    default:
      return null;
  }
}

/** What an invitation's page says the co-host will be able to do, or null for one who can edit. */
export function roleInviteNote(role: CoHostRole): string | null {
  switch (role) {
    case "view":
      return "You'll see the guest list and RSVPs, but won't be able to change the event.";
    case "plan":
      return "You'll be able to change the plan, and see the guest list and RSVPs.";
    case "add_guests":
      return "You'll be able to add guests and manage the ones you add.";
    case "manage_guests":
      return "You'll be able to manage the guests, but not change the event.";
    default:
      return null;
  }
}

/**
 * Whether the viewer can change another host's role, remove them or hand
 * them the event. Only the owner can, and never their own row. A co-host can
 * still leave on their own (canLeave).
 */
export function canManageHost(viewer: EventHostRole | null | undefined, host: { isOwner: boolean; isViewer: boolean }): boolean {
  return viewer === "owner" && !host.isOwner && !host.isViewer;
}

/** A co-host of any role can leave. The owner can't: they hand the event off or delete it. */
export function canLeave(viewer: EventHostRole | null | undefined): boolean {
  return isCoHostRole(viewer);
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
