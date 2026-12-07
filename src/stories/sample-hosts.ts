// Hosts for the "Hosted by" stories (src/lib/shown-hosts.ts): Sandra made the
// event, Dana co-hosts it on Regibee, and Ben helps host in person with no
// part in the event online.

import type { EventFormHost } from "@/lib/events-page-types";
import type { HostedByPerson, ShownHost } from "@/lib/shown-hosts";

const SANDRA = "00000000-0000-4000-8000-000000000001";
const DANA = "00000000-0000-4000-8000-0000000000d1";

export const sampleFormHosts: EventFormHost[] = [
  { userId: SANDRA, name: "Sandra Okafor", isOwner: true, isYou: true, path: "/u/sandra-okafor-k7m2p9qx4t" },
  { userId: DANA, name: "Dana Reyes", isOwner: false, isYou: false, path: "/u/dana-reyes-h3j8w2rn5v" },
];

/** The line as Sandra set it up: Dana and Sandra link to their profiles, Ben is a name. */
export const sampleShownHosts: ShownHost[] = [
  { user_id: DANA, name: "Dana", link: true },
  { name: "Ben" },
  { user_id: SANDRA, name: "Sandra", link: true },
];

/** The same line as the invitation gets it. */
export const sampleHostedByPeople: HostedByPerson[] = [
  { name: "Dana", href: "/u/dana-reyes-h3j8w2rn5v" },
  { name: "Ben", href: null },
  { name: "Sandra", href: "/u/sandra-okafor-k7m2p9qx4t" },
];
