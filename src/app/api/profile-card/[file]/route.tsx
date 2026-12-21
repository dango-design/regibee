import { isSuspended } from "@/lib/suspensions-server";
import { User } from "lucide-react";
import { headerChoice, patternTile, profileHeader } from "@/lib/list-headers";
import { displayName } from "@/lib/profile-link";
import { profilePhotoUrl } from "@/lib/profile-photos";
import { cardPhoto, cardResponse, iconDataUrl, LINK_CARD_HEIGHT } from "@/lib/share-card-server";
import { supabaseAdmin } from "@/lib/supabase-admin";

// The picture apps show when someone sends a profile's link: the band from
// the top of the profile, with the person's photo and name. It holds only
// what anyone with the link sees. profileCardUrl (src/lib/share-links-server.ts)
// makes the address, from the same random id the profile's link has.

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const publicId = (await params).file.replace(/\.png$/i, "");
  if (!/^[a-z0-9]{10}$/.test(publicId)) return new Response("Not found", { status: 404 });
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("id, public_id, full_name, avatar_url")
    .eq("public_id", publicId)
    .maybeSingle();
  if (!profile) return new Response("Not found", { status: 404 });
  // Guests have profile rows too, from their anonymous sessions. They have no
  // profile page, so they get no picture.
  const { data: account } = await supabaseAdmin.auth.admin.getUserById(profile.id);
  if (!account?.user || account.user.is_anonymous) return new Response("Not found", { status: 404 });
  if (await isSuspended(profile.id)) return new Response("Not found", { status: 404 });
  // Apart, since it errors until 20261212054712_profile_header.sql has run.
  const { data: saved } = await supabaseAdmin.from("profiles").select("profile_header").eq("id", profile.id).maybeSingle();

  const header = profileHeader(headerChoice({ header: saved?.profile_header }), publicId);
  const photo = await cardPhoto(profilePhotoUrl(profile));
  return cardResponse({
    fill: header.color.light.bg,
    tile: patternTile(header.pattern.id, header.color.light.pattern),
    tileOpacity: 1,
    iconSrc: iconDataUrl(User, header.color.light.ink),
    photo: photo ? { src: photo, place: "circle" } : null,
    title: displayName(profile),
    font: "modern",
    lines: [{ text: "Gift lists on Regibee", size: 36, gap: 18 }],
    height: LINK_CARD_HEIGHT,
    headers: { "Cache-Control": "public, max-age=86400" },
  });
}
