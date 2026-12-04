import type { RsvpStatus } from "./events";

/** The colors of a guest's RSVP chip on the host's pages, in light and dark mode. */
export const RSVP_STATUS_STYLES: Record<RsvpStatus, string> = {
  yes: "bg-mint-100 dark:bg-mint-500/15 text-mint-800 dark:text-mint-300",
  maybe: "bg-sunshine-100 dark:bg-sunshine-400/15 text-sunshine-900 dark:text-sunshine-200",
  no: "bg-secondary text-tertiary",
  pending: "bg-brand-primary text-brand-secondary",
  waitlist: "bg-sunshine-50 dark:bg-sunshine-400/10 text-sunshine-900 dark:text-sunshine-200 ring-1 ring-inset ring-sunshine-300 dark:ring-sunshine-400/30",
  // Requests show in JoinRequests, not on the list.
  requested: "bg-brand-primary text-brand-secondary",
  declined: "bg-secondary text-tertiary",
};
