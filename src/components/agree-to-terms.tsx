import Link from "next/link";

const linkClass = "text-brand-tertiary underline underline-offset-4 hover:text-brand-secondary";

/**
 * The line that asks people to agree to the terms of use, when they make an
 * account or, signed out, before they post something other people read. It goes
 * by the button that does it. `by` is what they do to agree: "creating an
 * account" under the sign-up form, "continuing" under Continue with Google and
 * Apple, "commenting" under a comment or a reply, "adding photos" by an event's album, and "sending this" by an RSVP,
 * its answers, a suggestion or asking for an address. The gift dialogs and a
 * group gift say "continuing", since "sending this" could mean the money.
 * Google Play's rules for what people post ask for this. The phone app's line
 * is mobile/src/components/agree-to-terms.tsx. Keep the words the same.
 *
 * It's centered, for a form with a full-width button. `align="start"` is for one
 * whose buttons start at the left.
 */
export function AgreeToTerms({
  by,
  align = "center",
}: {
  by: "creating an account" | "continuing" | "commenting" | "adding photos" | "sending this";
  align?: "center" | "start";
}) {
  return (
    <p className={`text-xs text-balance text-tertiary ${align === "center" ? "text-center" : "text-left"}`}>
      By {by}, you agree to our{" "}
      <Link href="/terms" target="_blank" className={linkClass}>
        terms of use
      </Link>
      . View our{" "}
      <Link href="/privacy" target="_blank" className={linkClass}>
        privacy policy
      </Link>
      .
    </p>
  );
}
