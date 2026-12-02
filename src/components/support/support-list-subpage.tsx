// The frame around a list's Settings and Checklist pages on the support pages
// (/support/lists/[registryId]/settings and /checklist): a way back to the
// list's support page, then the managers' own page, read only. See "Support
// view" in CLAUDE.md.

import { SupportPage } from "./support-parts";

export function SupportListSubpage({
  registryId,
  title,
  children,
}: {
  registryId: string;
  /** The list's title, for the link back. */
  title: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <SupportPage wide back={{ href: `/support/lists/${registryId}`, label: title }}>
        <h2 className="text-lg font-semibold text-primary">What the owner sees</h2>
      </SupportPage>
      {children}
    </>
  );
}
