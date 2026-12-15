"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { answerFrom } from "@/lib/action-answer";
import { askForAddress } from "@/lib/actions/address-requests";

// Lets the gift dialogs on a list ask its owner for their address, and
// remembers on the page that the guest asked, so every item's dialog says so.
// The list's page turns it on when the list has no address. With no provider,
// as on the demo pages, the dialogs don't offer it.

interface AddressAsk {
  /** The email the guest gave, once they asked. */
  askedAs: string | null;
  ask: (guest: { name: string; email: string }) => Promise<{ error?: string }>;
}

const AddressAskContext = createContext<AddressAsk | null>(null);

export function AddressAskProvider({
  slug,
  action = askForAddress,
  children,
}: {
  /** The list's link, or null when a guest can't ask. */
  slug: string | null;
  /** Stories pass their own. */
  action?: typeof askForAddress;
  children: ReactNode;
}) {
  const [askedAs, setAskedAs] = useState<string | null>(null);
  const value = useMemo<AddressAsk | null>(
    () =>
      slug === null
        ? null
        : {
            askedAs,
            ask: async (guest) => {
              const result = await answerFrom(action({ slug, ...guest }));
              if (!result.error) setAskedAs(guest.email);
              return { error: result.error };
            },
          },
    [slug, askedAs, action],
  );
  return <AddressAskContext.Provider value={value}>{children}</AddressAskContext.Provider>;
}

/** Null when this list doesn't take requests for its owner's address. */
export function useAddressAsk(): AddressAsk | null {
  return useContext(AddressAskContext);
}
