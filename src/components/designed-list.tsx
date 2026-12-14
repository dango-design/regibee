import type { CSSProperties, ReactNode } from "react";
import { Calendar } from "lucide-react";
import { bodyFontStyle, titleFontStyle } from "@/app/invitation-fonts";
import { ListSummaryCard, longDate, type WishListHeroProps } from "@/components/wish-list-hero";
import { PageBackdrop } from "@/components/page-backdrop";
import { SceneStage } from "@/components/invitation-scene";
import { RegistryAvatar } from "@/components/registry-avatar";
import { eventPatternStyle } from "@/lib/event-band-style";
import { accentColors, markOn, themeColors } from "@/lib/event-colors";
import { eventBackdrop, hasSectionSurface, invitationScene, photoPlacement } from "@/lib/event-design";
import { eventIconComponent } from "@/lib/event-icons";
import { scenePicture, type SceneShape } from "@/lib/event-scenes";
import { HOST_FILL, HOST_INK, hostColorVars } from "@/lib/host-colors";
import { SCENE_INK, SCENE_WASH, bandFrameLines, bandShapeClass, sceneGround, sceneInkVars } from "@/lib/invitation-style";
import { giftsOnSheet, giftsOpacity, headerColorOf, listAccent, listCoverIcon, listTopScene, type ListDesign } from "@/lib/list-design";
import { HEADER_BAND, HEADER_INK, listHeaderVars } from "@/lib/list-header-style";
import { HEADER_PATTERNS } from "@/lib/list-headers";
import { cx } from "@/lib/utils/cx";

// A registry's or wishlist's guest page with a design its managers picked
// (src/lib/list-design.ts): DesignedListPage around it all, DesignedListHero
// at the top and DesignedListGifts around the items. A list with no design
// uses WishListHero or PublicRegistryHero instead. The owner's page has its
// own top (OwnerListTop), which draws the design with DesignedBand.

// The accent: every teal button, link and highlight on the page takes it,
// through the variables Tailwind's brand classes read (src/styles/theme.css).
// Dialogs open outside the page, so they keep Regibee's own colors.
const ACCENT = [
  "[--list-accent:var(--accent-light)] dark:[--list-accent:var(--accent-dark)]",
  "[--list-on-accent:var(--on-accent-light)] dark:[--list-on-accent:var(--on-accent-dark)]",
  // A step further from the page than the accent, so words in it read on its own pale tints too.
  "[--list-accent-ink:color-mix(in_srgb,var(--accent-ink-light)_80%,black)] dark:[--list-accent-ink:color-mix(in_srgb,var(--accent-dark)_75%,white)]",
  "[--background-color-brand-solid:var(--list-accent)] [--background-color-brand-solid\\_hover:color-mix(in_srgb,var(--list-accent)_86%,black)]",
  "[--ring-color-brand-solid:var(--list-accent)] [--text-color-primary\\_on-brand:var(--list-on-accent)]",
  "[--text-color-brand-secondary:var(--list-accent-ink)] [--text-color-brand-secondary\\_hover:var(--list-accent-ink)] [--text-color-brand-tertiary:var(--list-accent-ink)]",
  "[--background-color-brand-primary:color-mix(in_srgb,var(--list-accent)_12%,var(--color-bg-primary))] [--background-color-brand-secondary:color-mix(in_srgb,var(--list-accent)_16%,var(--color-bg-primary))]",
  "[&_[data-slot=progress-indicator]]:bg-(--list-accent)",
].join(" ");

function accentVars(accent: string): CSSProperties {
  const { solid, onSolid, ink, darkInk } = accentColors(accent);
  return {
    "--accent-light": solid,
    "--on-accent-light": onSolid,
    "--accent-ink-light": ink,
    // A dark accent would disappear on the dark page, so it's lightened there.
    "--accent-dark": darkInk,
    "--on-accent-dark": markOn(darkInk),
  } as CSSProperties;
}

/** Around everything on the page but the site's top bar: the background, and the accent. */
export function DesignedListPage({
  look,
  photoUrl,
  sceneShape,
  children,
}: {
  look: ListDesign;
  photoUrl: string | null | undefined;
  /** Which of a scene's pictures to draw. Left out, the window's shape picks. */
  sceneShape?: SceneShape;
  children: ReactNode;
}) {
  const { design, color } = look;
  const accent = listAccent(look);
  const topScene = listTopScene(design, photoUrl);
  return (
    <PageBackdrop
      photo={photoPlacement(design, photoUrl) === "behind" ? photoUrl : null}
      scene={topScene ? null : invitationScene(design, photoUrl)}
      backdrop={topScene ? sceneGround(topScene) : eventBackdrop({ ...design, accent: accent ?? "" }, color, "other", photoUrl)}
      shape={sceneShape}
      className="min-h-[calc(100svh-4rem)]"
    >
      {/* Clips the soft shade behind the title, which is wider than a phone. */}
      <div className={cx("overflow-x-clip", accent && ACCENT)} style={accent ? accentVars(accent) : undefined}>
        {children}
      </div>
    </PageBackdrop>
  );
}

/** The cover in its color and pattern: a header's own look for a header's color, or an invitation's. */
function coverPaint({ color, pattern }: ListDesign) {
  const header = headerColorOf(color);
  if (header) {
    return {
      className: HEADER_BAND,
      style: listHeaderVars({ color: header, pattern: HEADER_PATTERNS.find((p) => p.id === pattern) ?? HEADER_PATTERNS[0] }),
      ink: HEADER_INK,
      pattern: null,
    };
  }
  const tile = eventPatternStyle(pattern);
  return {
    className: HOST_FILL,
    style: hostColorVars(themeColors(color)),
    ink: HOST_INK,
    pattern: tile && <div aria-hidden="true" className="absolute inset-0 opacity-70 dark:opacity-10" style={tile} />,
  };
}

/** The photo filling a cover, dark enough for white words on it. */
export function CoverPhoto({ src }: { src: string }) {
  return (
    <div aria-hidden="true" className="absolute inset-0">
      {/* eslint-disable-next-line @next/next/no-img-element -- uploaded pictures of any size, from Supabase Storage */}
      <img src={src} alt="" className="size-full object-cover" />
      <div className="absolute inset-0 bg-black/45 dark:bg-black/55" />
    </div>
  );
}

export interface DesignedWords {
  /** On the element around the words. */
  box: string;
  style?: CSSProperties;
  label: string;
  title: string;
  secondary: string;
}

export const ON_PHOTO: DesignedWords = {
  box: "[text-shadow:0_1px_14px_rgb(0_0_0/0.55)]",
  label: "text-white",
  title: "text-white",
  secondary: "text-white",
};

/**
 * A band across the page in a list's design, for the top of its managers'
 * page: the scene or the photo if there is one, or the cover's color and
 * pattern. `words` says how to draw what's on it.
 */
export function DesignedBand({
  look,
  photoUrl,
  className,
  children,
}: {
  look: ListDesign;
  photoUrl: string | null | undefined;
  className?: string;
  children: (words: DesignedWords) => ReactNode;
}) {
  const placement = photoPlacement(look.design, photoUrl);
  if (placement === "top" || placement === "behind") {
    return (
      <section className={cx("relative isolate overflow-hidden bg-gray-900", className)}>
        <CoverPhoto src={photoUrl!} />
        {children(ON_PHOTO)}
      </section>
    );
  }
  const scene = invitationScene(look.design, photoUrl);
  if (scene && look.design.cover === "none") {
    return (
      <section className={cx("relative isolate overflow-hidden", className)}>
        {/* eslint-disable-next-line @next/next/no-img-element -- already the right size and format */}
        <img
          src={scenePicture(scene.id, "wide")}
          alt=""
          // The top of each picture is its calm part, made for words.
          className="absolute inset-0 -z-10 size-full object-cover object-top dark:brightness-[0.58] dark:saturate-90"
        />
        {children({ box: SCENE_INK, style: sceneInkVars(scene), label: "", title: "", secondary: "" })}
      </section>
    );
  }
  const paint = coverPaint(look);
  return (
    <section className={cx("relative isolate", paint.className, className)} style={paint.style}>
      {paint.pattern}
      {children({ box: "", label: paint.ink, title: "text-primary", secondary: "text-secondary" })}
    </section>
  );
}

/** The site's content width, with its sides. */
const CONTAINER = "container mx-auto px-4";

/**
 * The top of a designed list: its name, its date and who shared it on the
 * cover, or straight on the scene, the photo or the background. Under it, the
 * same summary card as every list's (ListSummaryCard).
 */
export function DesignedListHero({
  look,
  icon,
  title,
  kind = "Wishlist",
  eventDate,
  photoUrl,
  totalItems,
  ownerChip,
  ...summary
}: Omit<WishListHeroProps, "header"> & {
  look: ListDesign;
  /** The list's own icon (listIcon), for a card whose managers picked none. */
  icon: string;
}) {
  const { design, font } = look;
  const placement = photoPlacement(design, photoUrl);
  const topScene = listTopScene(design, photoUrl);
  const fontStyle = titleFontStyle(font);

  const lines = (words: DesignedWords, big: boolean) => (
    <>
      <p className={cx("text-xs font-semibold tracking-[0.08em] uppercase", words.label)}>
        {kind} · {totalItems} {totalItems === 1 ? "item" : "items"}
      </p>
      <h1
        className={cx(
          "max-w-full font-display leading-[1.12] font-bold text-balance break-words",
          big ? "text-4xl sm:text-5xl lg:text-6xl" : "text-3xl sm:text-4xl lg:text-5xl",
          !fontStyle && "tracking-tight",
          words.title,
        )}
        style={fontStyle}
      >
        {title}
      </h1>
      {eventDate && (
        <p className={cx("flex items-center gap-2", words.secondary)}>
          <Calendar className="size-4" aria-hidden="true" />
          {longDate(eventDate)}
        </p>
      )}
      {ownerChip && <div className="mt-1 max-w-full [text-shadow:none]">{ownerChip}</div>}
    </>
  );
  const photoCircle = placement === "frame" && <RegistryAvatar photoUrl={photoUrl} names={null} className="mb-1 size-20 sm:size-24" />;
  const centered = "relative mx-auto flex max-w-3xl flex-col items-center gap-3 text-center";
  const card = (className: string) => (
    <div className={cx(CONTAINER, "relative", className)}>
      <ListSummaryCard {...summary} totalItems={totalItems} noteStyle={bodyFontStyle(design.bodyFont)} />
    </div>
  );

  // The photo fills the page, or the photo's place is the page itself.
  if (placement === "behind") {
    return (
      <>
        <div className={cx(CONTAINER, "py-14 sm:py-16", ON_PHOTO.box)}>
          <div className={centered}>{lines(ON_PHOTO, true)}</div>
        </div>
        {card("")}
      </>
    );
  }
  // No card, on a scene: the picture stands on the summary card and the gifts.
  if (topScene) {
    return (
      <>
        <div className={cx("relative isolate min-h-[30vw] px-4 pt-10 pb-40 sm:pt-12", SCENE_INK)} style={sceneInkVars(topScene)}>
          <SceneStage scene={topScene} className="-bottom-12 -z-20" />
          <div className={centered}>
            <div aria-hidden="true" className={SCENE_WASH} />
            {photoCircle}
            {lines({ box: "", label: "", title: "", secondary: "" }, true)}
          </div>
        </div>
        {card("")}
      </>
    );
  }
  // No card: the words sit on the background.
  if (design.cover === "none" && placement !== "top") {
    return (
      <>
        <div className={cx(CONTAINER, "isolate py-12 text-primary")}>
          <div className={centered}>
            {photoCircle}
            {lines({ box: "", label: "text-tertiary", title: "", secondary: "text-secondary" }, true)}
          </div>
        </div>
        {card("")}
      </>
    );
  }

  const iconId = placement === null ? listCoverIcon(design, icon) : null;
  const Icon = iconId ? eventIconComponent(iconId) : null;
  const paint = coverPaint(look);
  const onCover = (
    <div className={centered}>
      {photoCircle}
      {Icon && placement !== "top" && (
        <span className="flex size-14 items-center justify-center rounded-full bg-primary shadow-xs">
          <Icon aria-hidden="true" className={cx("size-7", paint.ink)} />
        </span>
      )}
      {lines(placement === "top" ? ON_PHOTO : { box: "", label: paint.ink, title: "text-primary", secondary: "text-secondary" }, false)}
    </div>
  );
  const frame = bandFrameLines(design.frame, design.shape).map((line) => (
    <div key={line} aria-hidden="true" className={cx(line, placement === "top" ? "text-white" : paint.ink)} />
  ));

  // Across the whole page, with the card over its edge, as every list's header was.
  if (design.shape === "band") {
    return (
      <>
        <DesignedBand
          look={look}
          photoUrl={photoUrl}
          className={placement === "top" ? "px-4 pt-24 pb-24 sm:pt-32 sm:pb-32" : "px-4 pt-8 pb-20 sm:pt-10 sm:pb-24"}
        >
          {(words) => <div className={words.box}>{onCover}</div>}
        </DesignedBand>
        {card("-mt-14 sm:-mt-16")}
      </>
    );
  }

  const arch = design.shape === "arch";
  return (
    <>
      <div className={cx(CONTAINER, "pt-5 pb-5 sm:pt-8 sm:pb-6")}>
        <div
          className={cx(
            "relative isolate overflow-hidden px-6 py-10 sm:py-12",
            bandShapeClass(design.shape),
            // Across a wide page an arch comes out nearly flat, so it stays a card in the middle.
            arch && "mx-auto max-w-xl pt-16 sm:px-12 sm:pt-20",
            placement === "top" ? cx("bg-gray-900 sm:py-20", ON_PHOTO.box) : paint.className,
          )}
          style={placement === "top" ? undefined : paint.style}
        >
          {placement === "top" ? <CoverPhoto src={photoUrl!} /> : paint.pattern}
          {frame}
          {onCover}
        </div>
      </div>
      {card("")}
    </>
  );
}

const LINES: Record<string, string> = {
  light: "border border-white/80 dark:border-white/10",
  gray: "border border-secondary",
  shadow: "shadow-md",
};

/** Around a designed list's gifts: one sheet on a picture, or straight on the background. */
export function DesignedListGifts({
  look: { design },
  photoUrl,
  children,
}: {
  look: ListDesign;
  photoUrl: string | null | undefined;
  children: ReactNode;
}) {
  const sheet = giftsOnSheet(design, photoUrl);
  return (
    <main className={cx(CONTAINER, "pt-6 pb-10")}>
      {sheet ? (
        <div
          className={cx("rounded-[20px] bg-(--sheet) p-4 sm:p-6", LINES[design.sectionBorder])}
          style={{ "--sheet": `color-mix(in srgb, var(--color-bg-primary) ${giftsOpacity(design, photoUrl)}%, transparent)` } as CSSProperties}
        >
          {children}
        </div>
      ) : (
        <div className={hasSectionSurface(design, photoUrl) ? undefined : "pt-2"}>{children}</div>
      )}
    </main>
  );
}
