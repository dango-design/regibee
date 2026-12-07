import { NextResponse, after } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { track } from "@/lib/analytics-server";
import { sendWelcomeEmail } from "@/lib/email";
import { EMAIL_CHANGED_PATH } from "@/lib/account-email";

// A sign-up email's link is used within seconds of confirming the address.
// Anything older is a sign-in that came through here for another reason.
const JUST_CONFIRMED_MS = 10 * 60 * 1000;

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const type = searchParams.get("type");
  const next = searchParams.get("next") || "/dashboard";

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

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // Password recovery flows should always go to the reset page
      if (type === "recovery" || next === "/reset-password") {
        return NextResponse.redirect(`${origin}/reset-password`);
      }
      const confirmedAt = data.user?.email_confirmed_at ? Date.parse(data.user.email_confirmed_at) : NaN;
      if (data.user && Date.now() - confirmedAt < JUST_CONFIRMED_MS) {
        track("account_confirmed", { userId: data.user.id }, {});
        // Once per account: sendWelcomeEmail claims it before sending.
        const userId = data.user.id;
        after(() => sendWelcomeEmail(userId));
      }
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  // If code exchange fails, redirect to login with error
  return NextResponse.redirect(`${origin}/login`);
}
