// The line that asks people to agree to the terms of use, when they make an
// account or, signed out, before they post something other people read. It's
// like the website's (src/components/agree-to-terms.tsx there). Keep the words
// the same.

import * as WebBrowser from "expo-web-browser";

import { Text } from "@/components/ui";
import { useSession } from "@/lib/auth";
import { SITE_URL } from "@/lib/supabase";

/**
 * `by` is what the person does to agree: "creating an account" under sign-up's
 * form, "continuing" under Continue with Google and Apple, "commenting" under a
 * comment or a reply, and "sending this" under an RSVP, its answers, a
 * suggestion or asking for an address. The gift sheets and a group gift say
 * "continuing", since "sending this" could mean the money.
 *
 * It's centered. `align="left"` is for a form whose other notes start at the left.
 */
export function AgreeToTerms({
  by,
  align = "center",
}: {
  by: "creating an account" | "continuing" | "commenting" | "sending this";
  align?: "center" | "left";
}) {
  return (
    <Text variant="footnote" tone="secondary" style={{ textAlign: align }}>
      By {by}, you agree to our <PageLink path="/terms" label="terms of use" />. View our <PageLink path="/privacy" label="privacy policy" />.
    </Text>
  );
}

/** The same line on a guest's form. It shows only to someone signed out, and not in the demo. */
export function GuestAgreeToTerms({ by, align }: { by: "continuing" | "commenting" | "sending this"; align?: "center" | "left" }) {
  const { session, demo } = useSession();
  return session || demo ? null : <AgreeToTerms by={by} align={align} />;
}

function PageLink({ path, label }: { path: string; label: string }) {
  return (
    <Text variant="footnote" tone="tint" accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(`${SITE_URL}${path}`)}>
      {label}
    </Text>
  );
}
