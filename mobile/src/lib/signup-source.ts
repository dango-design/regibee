// Where an account made on this phone counts as having come from: the kind of
// page that last sent someone to the sign-in or sign-up screen. The words, and
// why it's never more than one word, are in @shared/signup-source.
//
// Kept in memory only, so it's forgotten when the app closes.

import type { SignupSource } from "@shared/signup-source";

let source: SignupSource = "direct";

export function currentSignupSource(): SignupSource {
  return source;
}

export function setSignupSource(next: SignupSource) {
  source = next;
}
