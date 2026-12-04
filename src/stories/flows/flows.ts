// Saved flows: the starting points the flow canvas offers. Each is a path
// through stories that link to each other with leadsTo (flow-edges.ts).
// "Copy flow" on the canvas gives a new one to paste here.

import type { SavedFlow } from "./flow-edges";

export const FLOWS: SavedFlow[] = [
  {
    id: "guest-buys-a-gift",
    title: "Guest buys a baby shower gift",
    who: "A guest with no account, invited by email",
    steps: [
      "email-templates--event-invitation",
      "pages-event-invitation-guest-view--choosing-going",
      "pages-event-invitation-guest-view--with-registries-and-gift-note",
      "pages-public-registry-gift-giver-view--default",
      "components-reserveitemdialog--reserve",
      "components-reserveitemdialog--buy",
      "components-reserveitemdialog--confirm",
      "email-templates--buyer-item-given",
    ],
  },
  {
    id: "guest-never-confirms",
    title: "Guest reserves and never comes back",
    who: "A guest who reserves a gift and leaves",
    steps: [
      "pages-public-registry-gift-giver-view--default",
      "components-reserveitemdialog--reserve",
      "components-reserveitemdialog--buy",
      "email-templates--buyer-item-reservation-reminder",
      "email-templates--buyer-item-reservation-ended",
    ],
  },
];
