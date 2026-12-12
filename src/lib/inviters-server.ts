// Who sent an invite link, for the card the link opens
// (src/components/invite-card.tsx). Server-only: it reads with the
// service-role client, so call it only with the id of the person who sent the
// invite the visitor holds the link to.

import { supabaseAdmin } from "@/lib/supabase-admin";
import { headerChoice, profileHeader, type ListHeader } from "@/lib/list-headers";
import { profilePhotoUrl } from "@/lib/profile-photos";

export async function getInviter(
  accountId: string | null | undefined,
): Promise<{ name: string | null; photoUrl: string | null; header: ListHeader } | null> {
  if (!accountId) return null;
  const [{ data }, { data: saved }] = await Promise.all([
    supabaseAdmin.from("profiles").select("public_id, full_name, avatar_url").eq("id", accountId).maybeSingle(),
    // Apart, since it errors until 20261212054712_profile_header.sql has run.
    supabaseAdmin.from("profiles").select("profile_header").eq("id", accountId).maybeSingle(),
  ]);
  if (!data) return null;
  return {
    name: (data.full_name as string | null)?.trim() || null,
    photoUrl: profilePhotoUrl(data as { public_id: string; avatar_url: string | null }),
    header: profileHeader(headerChoice({ header: saved?.profile_header }), data.public_id as string),
  };
}
