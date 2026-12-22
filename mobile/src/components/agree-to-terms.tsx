// The line that asks people to agree to the terms of use when they make an
// account, like the website's (src/components/agree-to-terms.tsx there). Keep
// the words the same.

import * as WebBrowser from "expo-web-browser";

import { Text } from "@/components/ui";
import { SITE_URL } from "@/lib/supabase";

/**
 * `by` is what the person does to agree: "creating an account" under sign-up's
 * form, and "continuing" under Continue with Google and Apple.
 */
export function AgreeToTerms({ by }: { by: "creating an account" | "continuing" }) {
  return (
    <Text variant="footnote" tone="secondary" style={{ textAlign: "center" }}>
      By {by}, you agree to our <PageLink path="/terms" label="terms of use" />. View our <PageLink path="/privacy" label="privacy policy" />.
    </Text>
  );
}

function PageLink({ path, label }: { path: string; label: string }) {
  return (
    <Text variant="footnote" tone="tint" accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(`${SITE_URL}${path}`)}>
      {label}
    </Text>
  );
}
