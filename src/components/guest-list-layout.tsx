import type { ReactNode } from "react";
import { DesignedListGifts, DesignedListHero, DesignedListPage } from "@/components/designed-list";
import { PublicRegistryHero } from "@/components/public-registry-hero";
import { WishListHero, type WishListHeroProps } from "@/components/wish-list-hero";
import type { ListDesign } from "@/lib/list-design";
import { listHeader, type HeaderChoice } from "@/lib/list-headers";

export interface GuestListLayoutProps extends Omit<WishListHeroProps, "header"> {
  /** The design its managers picked (readListDesign), or null. */
  look: ListDesign | null;
  /** The header they picked (headerChoice), or null. */
  header: HeaderChoice | null | undefined;
  isBaby: boolean;
  /** The list's icon (listIcon in src/lib/list-look.ts). */
  icon?: string | null;
  /** The honorees' names, for the initials on a baby registry with nothing picked. */
  names?: string | null;
  /** For that registry's "Shared by", and the Follow button under it. */
  owner?: { name: string; path: string } | null;
  followButton?: ReactNode;
  /** The gifts, with any notices above them. */
  children: ReactNode;
}

/**
 * A list's guest page under the site's top bar: its top, and its gifts. With
 * a design, the page is drawn in it. Without one, the top is the band in the
 * header its managers picked, or, on a baby registry where nobody picked
 * anything, the illustrated one. The share page (src/app/r/[slug]/page.tsx),
 * the demo and the designer's preview all use it.
 */
export function GuestListLayout({
  look,
  header,
  isBaby,
  icon,
  names = null,
  owner = null,
  followButton,
  children,
  ...hero
}: GuestListLayoutProps) {
  if (look) {
    return (
      <DesignedListPage look={look} photoUrl={hero.photoUrl}>
        <DesignedListHero {...hero} look={look} icon={icon ?? "gift"} />
        <DesignedListGifts look={look} photoUrl={hero.photoUrl}>
          {children}
        </DesignedListGifts>
      </DesignedListPage>
    );
  }
  return (
    <>
      {isBaby && !header ? (
        <PublicRegistryHero
          title={hero.title}
          photoUrl={hero.photoUrl}
          names={names}
          eventDate={hero.eventDate ?? null}
          description={hero.description}
          fulfilledItems={hero.fulfilledItems}
          totalItems={hero.totalItems}
          owner={owner}
          followButton={followButton}
        />
      ) : (
        <WishListHero {...hero} header={listHeader(header)} />
      )}
      <main className="container mx-auto px-4 py-8">{children}</main>
    </>
  );
}
