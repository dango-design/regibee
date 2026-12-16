// A group gift's page, as this account or a signed-out visitor sees it: what
// the website's /group-gift/<token> page loads (loadGroupGiftPage in
// src/lib/group-gift-page.ts on the website), and its actions
// (src/lib/actions/group-gifts.ts). Chipping in, and changing or taking back
// a pledge, work signed out, with the pledge's token kept on the phone
// (src/lib/my-pledges.ts). The rest is the organizer's.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { GroupGiftPageData } from "@shared/group-gift-page-types";

import { act, loadPage } from "@/lib/api";
import { useSession } from "@/lib/auth";
import { readPledge, rememberPledge } from "@/lib/my-pledges";
import { publicListKeys, type EventLink } from "@/lib/public-list-data";

function useAccountId() {
  return useSession().session?.user.id ?? "";
}

/**
 * `linkPledge` is the pledge in a pledger's own link (?p=), from their email.
 * `link` is the invitation it was opened from. Null data means the link
 * opens no group gift.
 */
export function useGroupGift(token: string, linkPledge: string | null, link: EventLink | null) {
  const accountId = useAccountId();
  return useQuery({
    queryKey: ["group-gift", token, linkPledge ?? "", link?.token ?? "", accountId],
    queryFn: async () => {
      const pledge = linkPledge ?? (await readPledge(accountId, token));
      return (await loadPage<GroupGiftPageData>("groupGiftPage", token, pledge, link)) ?? null;
    },
  });
}

export type GroupGiftChange =
  | { kind: "pledge"; amount: number; name: string; email: string }
  | { kind: "change"; pledgeToken: string; amount: number }
  | { kind: "withdraw"; pledgeToken: string }
  | { kind: "paid"; pledgeId: string; paid: boolean }
  | { kind: "bought" }
  | { kind: "calloff" };

/**
 * Runs one of the page's actions, then reloads the group gift and the pages
 * that show it. `emailSkipped` says a pledge's confirmation email was over a
 * limit, so none is coming.
 */
export function useChangeGroupGift(token: string) {
  const accountId = useAccountId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (change: GroupGiftChange): Promise<{ emailSkipped?: boolean }> => {
      switch (change.kind) {
        case "pledge": {
          const { amount, name, email } = change;
          const pledgeToken = await readPledge(accountId, token);
          const saved = await act<{ pledgeToken: string; confirmationSkipped?: true }>("groupGifts.pledgeToGroupGift", {
            token,
            amount,
            name,
            email,
            pledgeToken,
          });
          await rememberPledge(accountId, token, saved.pledgeToken);
          return { emailSkipped: Boolean(saved.confirmationSkipped) };
        }
        case "change":
          await act("groupGifts.changePledge", token, change.pledgeToken, change.amount);
          return {};
        case "withdraw":
          await act("groupGifts.withdrawPledge", token, change.pledgeToken);
          await rememberPledge(accountId, token, null);
          return {};
        case "paid":
          await act("groupGifts.setPledgePaid", token, change.pledgeId, change.paid);
          return {};
        case "bought":
          await act("groupGifts.markGroupGiftBought", token);
          return {};
        case "calloff":
          await act("groupGifts.callOffGroupGift", token);
          return {};
      }
    },
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ["group-gift", token] }),
        client.invalidateQueries({ queryKey: publicListKeys.all }),
        // The invitation shows how much is pledged.
        client.invalidateQueries({ queryKey: ["events", "invitation"] }),
      ]),
  });
}
