// The frame around the owner's other pages on the support pages: a list's
// Settings and Checklist, an account's Settings and an event's edit page. It
// gives a way back to the support page they came from, then the owner's own
// page, read only. See "Support view" in CLAUDE.md.

import { SupportPage } from "./support-parts";

export function SupportSubpage({
  back,
  children,
}: {
  /** The support page this one belongs to, such as the list's. */
  back: { href: string; label: string };
  children: React.ReactNode;
}) {
  return (
    <>
      <SupportPage wide back={back}>
        <h2 className="text-lg font-semibold text-primary">What the owner sees</h2>
      </SupportPage>
      {children}
    </>
  );
}
