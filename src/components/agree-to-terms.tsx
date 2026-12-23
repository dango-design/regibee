import Link from "next/link";

const linkClass = "text-brand-tertiary underline underline-offset-4 hover:text-brand-secondary";

/**
 * The line that asks people to agree to the terms of use, when they make an
 * account or, signed out, before they post something other people read. It goes
 * by the button that does it. `by` is what they do to agree: "creating an
 * account" under the sign-up form, "continuing" under Continue with Google and
 * Apple, "commenting" under a comment or a reply, and "sending this" by an RSVP
 * or a suggestion. Google Play's rules for what people post ask for this. The
 * phone app's line is mobile/src/components/agree-to-terms.tsx. Keep the words
 * the same.
 */
export function AgreeToTerms({ by }: { by: "creating an account" | "continuing" | "commenting" | "sending this" }) {
  return (
    <p className="text-center text-xs text-balance text-tertiary">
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
