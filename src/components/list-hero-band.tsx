import type { ReactNode } from "react";
import { titleFontStyle } from "@/app/invitation-fonts";
import { HEADER_BAND, HEADER_INK, listHeaderVars } from "@/lib/list-header-style";
import type { ListHeader } from "@/lib/list-headers";
import { cx } from "@/lib/utils/cx";

// The band at the top of a list's page, for its guests (WishListHero) and its
// managers (OwnerListTop): the owner's color and
// pattern, or their photo across the whole band with the words in white on it.

/** Whether the list's photo fills the band. */
export function hasCoverPhoto(header: ListHeader | null | undefined, photoUrl: string | null | undefined): photoUrl is string {
  return Boolean(photoUrl) && header?.photo === "cover";
}

/** The colors of the words on the band: the usual ones, or white on a photo. */
export function heroWords(cover: boolean) {
  return cover
    ? { label: "text-white", title: "text-white", secondary: "text-white" }
    : { label: HEADER_INK, title: "text-primary", secondary: "text-secondary" };
}

export function ListHeroBand({
  header,
  photoUrl,
  className,
  children,
}: {
  header: ListHeader;
  photoUrl?: string | null;
  className?: string;
  children: ReactNode;
}) {
  const cover = hasCoverPhoto(header, photoUrl);
  return (
    <section
      className={cx("relative", cover ? "isolate overflow-hidden bg-gray-900" : HEADER_BAND, className)}
      style={cover ? undefined : listHeaderVars(header)}
    >
      {cover && (
        <div aria-hidden="true" className="absolute inset-0 -z-10">
          {/* eslint-disable-next-line @next/next/no-img-element -- uploaded pictures of any size, from Supabase Storage */}
          <img src={photoUrl} alt="" className="size-full object-cover" />
          {/* Keeps the white words readable on a bright or busy photo. */}
          <div className="absolute inset-0 bg-black/45 dark:bg-black/55" />
        </div>
      )}
      {children}
    </section>
  );
}

/** The list's name, in the font its owner picked. */
export function ListHeroTitle({
  header,
  cover,
  ink,
  children,
}: {
  header: Pick<ListHeader, "font">;
  cover: boolean;
  /** The words' color on a design (DesignedBand), in place of the band's own. */
  ink?: string;
  children: ReactNode;
}) {
  const font = titleFontStyle(header.font);
  return (
    <h1
      className={cx(
        "max-w-full text-3xl font-bold break-words sm:text-4xl lg:text-5xl",
        !font && "tracking-tight",
        ink ?? heroWords(cover).title,
        cover && "[text-shadow:0_1px_12px_rgb(0_0_0/0.5)]",
      )}
      style={font}
    >
      {children}
    </h1>
  );
}
