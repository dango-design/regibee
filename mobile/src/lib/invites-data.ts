// The pages behind an emailed or shared link: what the website's /invite,
// /host-invite, /follow-invite, /list-request and /address-request pages load
// (src/lib/invite-pages.ts on the website), and the actions that answer them.
// They open signed out too, and ask to sign in. Answering needs an account.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type {
  AddressRequestPage,
  FollowInvitePage,
  HostInvitePage,
  ListRequestPage,
  ManagerInvitePage,
} from "@shared/invite-page-types";

import { act, ApiError, loadPage } from "@/lib/api";
import { useSession } from "@/lib/auth";
import { DEMO_NOT_SAVED } from "@/lib/demo";

interface InvitePages {
  managerInvite: ManagerInvitePage;
  hostInvite: HostInvitePage;
  followInvite: FollowInvitePage;
  listRequest: ListRequestPage;
  addressRequest: AddressRequestPage;
}

/** `token` is the last part of the link. Loaded each time the screen opens, since an invite can be used or taken back. */
export function useInvitePage<K extends keyof InvitePages>(loader: K, token: string) {
  const accountId = useSession().session?.user.id ?? "";
  return useQuery({
    queryKey: ["invite-page", loader, token, accountId],
    queryFn: async () => {
      const data = await loadPage<InvitePages[K]>(loader, token);
      if (!data) throw new ApiError("This link doesn't work.");
      return data;
    },
    staleTime: 0,
  });
}

/**
 * Answers an invite or a request. What it adds shows on Home and the tabs, so
 * they reload. The link's own page doesn't: it keeps its words until the
 * screen has moved on.
 */
export function useAnswerInvite() {
  const { demo } = useSession();
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: async ({ action, args }: { action: string; args: unknown[] }) => {
      if (demo) throw new ApiError(DEMO_NOT_SAVED);
      return act(action, ...args);
    },
    onSettled: () =>
      Promise.all(
        ["dashboard", "registry", "events", "following", "account", "profile-page"].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      ),
  });
  return {
    run: <T = unknown>(action: string, ...args: unknown[]) => mutation.mutateAsync({ action, args }) as Promise<T>,
    isPending: mutation.isPending,
  };
}
