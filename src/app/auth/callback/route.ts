import { isSuspendedError } from "@/lib/suspensions";
import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { noteNewAccount } from "@/lib/new-accounts";
import { EMAIL_CHANGED_PATH } from "@/lib/account-email";
import { safeAppPath } from "@/lib/in-app";
import { isNewAccount } from "@/lib/sign-in-providers";
import { supabaseAdmin } from "@/lib/supabase-admin";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const type = searchParams.get("type");
  // Only a path on this site. safeAppPath gives "/" for anything else, such
  // as "//other.site" or "@other.site", which would leave the site.
  const nextParam = searchParams.get("next");
  const next = nextParam ? safeAppPath(nextParam) : "/dashboard";

  // The link that confirms an account's new email address
  // (src/lib/account-email.ts). Supabase changed the address before it sent
  // the browser here, so there's nothing left to do but say so. The code
  // isn't exchanged: Supabase's client forgets the key for it as soon as a
  // signed-in account asks for the change (updateUser saves the session,
  // which clears it), so it never works, and the browser that asked is
  // signed in already. A link that ended or was cancelled comes with an
  // error instead.
  if (next === EMAIL_CHANGED_PATH) {
    const failed = Boolean(searchParams.get("error") || searchParams.get("error_code"));
    return NextResponse.redirect(`${origin}${EMAIL_CHANGED_PATH}${failed ? "?failed=1" : ""}`);
  }

  // A suspended account (src/lib/suspensions.ts): Supabase sends it back with
  // an error, or refuses the code. The sign-in page says why.
  const suspendedLogin = `${origin}/login?suspended=1`;
  if (isSuspendedError({ code: searchParams.get("error_code"), message: searchParams.get("error_description") })) {
    return NextResponse.redirect(suspendedLogin);
  }

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (isSuspendedError(error)) return NextResponse.redirect(suspendedLogin);
    if (!error) {
      // Password recovery flows should always go to the reset page
      if (type === "recovery" || next === "/reset-password") {
        return NextResponse.redirect(`${origin}/reset-password`);
      }
      if (data.user) noteNewAccount(data.user, "web", searchParams.get("from"));
      if (data.user && (await needsName(data.user))) {
        return NextResponse.redirect(`${origin}${NAME_STEP_PATH}?next=${encodeURIComponent(next)}`);
      }
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  // A password reset asked for in the phone app. Supabase puts the session
  // after a # instead of sending a code, so only the browser can read it. The
  // browser keeps that part through the redirect, and the reset page uses it.
  if (!code && !searchParams.get("error") && next === "/reset-password") {
    return NextResponse.redirect(`${origin}/reset-password`);
  }

  // If code exchange fails, redirect to login with error
  return NextResponse.redirect(`${origin}/login`);
}

const NAME_STEP_PATH = "/dashboard/name";

// A new account made with Google or Apple. Google always sends a name, and the
// handle_new_user trigger saves it on the profile. Apple sends one only to the
// phone app, and only the first time, so an account made with Apple on the
// website has none: it gets asked for one before it goes on.
async function needsName(user: { id: string; created_at?: string; app_metadata?: { provider?: string } }) {
  const provider = user.app_metadata?.provider;
  if (provider !== "google" && provider !== "apple") return false;
  if (!isNewAccount(user.created_at)) return false;
  const { data } = await supabaseAdmin.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  return !data?.full_name?.trim();
}
