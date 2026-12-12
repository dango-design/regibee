import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import type { LucideIcon } from "lucide-react";
import { patternTileSvg, type PatternTile } from "@/lib/list-headers";

// Draws the pictures for an event, a list or a profile: a band in its color
// and pattern, with its name. Emails show the event's (src/lib/event-sends.ts),
// and apps like iMessage and Slack show them all when someone sends a link.
// The routes are src/app/api/event-card, list-card and profile-card.
//
// The renderer can't read the site's .woff2 fonts, so it uses .ttf copies in
// src/assets/fonts/card (README there). next.config.ts includes them in each
// route's function.

export const CARD_WIDTH = 1200;
/** The height apps expect for a link's picture. Emails use a taller one. */
export const LINK_CARD_HEIGHT = 630;
export const INK = "rgb(35 27 24)"; // gray-900, the name
const SECONDARY = "rgb(77 68 64)"; // gray-700, the lines under it

const FONT_DIR = join(process.cwd(), "src/assets/fonts/card");
const TITLE_FONTS = ["modern", "classic", "script", "playful", "typewriter", "elegant", "poster", "handwritten"];

type Font = { name: string; data: Buffer; weight: 400 | 700; style: "normal" };
let fonts: Promise<Font[]> | null = null;

/** Every font, latin and latin-ext, read once per server. */
export function loadFonts(): Promise<Font[]> {
  fonts ??= Promise.all(
    [...TITLE_FONTS, "body"].flatMap((name) =>
      ["latin", "latin-ext"].map(async (subset) => ({
        name,
        data: await readFile(join(FONT_DIR, `${name}-${subset}.ttf`)),
        weight: (name === "body" ? 400 : 700) as 400 | 700,
        style: "normal" as const,
      })),
    ),
  );
  return fonts;
}

/**
 * A Lucide icon as an SVG picture in `color`. The renderer only expands plain
 * function components, and Lucide's icons are forwardRef components, so this
 * reads the icon's shapes (its iconNode) and writes the SVG itself. Null if
 * a Lucide update changes where they're kept: the picture then has no icon.
 */
export function iconDataUrl(icon: LucideIcon, color: string): string | null {
  const element = (icon as unknown as { render?: (props: object, ref: null) => { props?: { iconNode?: unknown } } }).render?.({}, null);
  const nodes = element?.props?.iconNode;
  if (!Array.isArray(nodes)) return null;
  const escape = (value: unknown) => String(value).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const shapes = nodes
    .filter((node): node is [string, Record<string, unknown>] => Array.isArray(node) && typeof node[0] === "string")
    .map(([tag, attrs]) => {
      const attributes = Object.entries(attrs)
        .filter(([name]) => name !== "key")
        .map(([name, value]) => `${name}="${escape(value)}"`)
        .join(" ");
      return `<${tag} ${attributes}/>`;
    })
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${escape(color)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${shapes}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

/** A smaller name for a longer title, so it fits in three lines. */
export function titleSize(title: string, font: string): number {
  const base = font === "poster" ? 110 : font === "script" || font === "handwritten" ? 96 : 84;
  if (title.length > 60) return Math.round(base * 0.55);
  if (title.length > 36) return Math.round(base * 0.72);
  if (title.length > 22) return Math.round(base * 0.86);
  return base;
}

/** The biggest photo to put in a picture. Uploads are shrunk well below this. */
const MAX_PHOTO_BYTES = 4 * 1024 * 1024;

/**
 * An uploaded photo, ready to draw, or null when it can't be: the renderer
 * reads only JPEG and PNG. Only photos in our own storage, so a saved address
 * can't make the server fetch from anywhere else.
 */
export async function cardPhoto(url: string | null | undefined): Promise<string | null> {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url || !base || !url.startsWith(`${base}/storage/v1/object/public/`)) return null;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(4000), redirect: "error" });
    const type = response.headers.get("content-type")?.split(";")[0] ?? "";
    if (!response.ok || (type !== "image/jpeg" && type !== "image/png")) return null;
    if (Number(response.headers.get("content-length") ?? 0) > MAX_PHOTO_BYTES) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    return bytes.length > MAX_PHOTO_BYTES ? null : `data:${type};base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}

export interface CardDesign {
  /** The band's color. */
  fill: string;
  /** The pattern, already in its color, and how solid it is. */
  tile: PatternTile | null;
  tileOpacity: number;
  /** In a white circle above the name. A round photo takes its place. */
  iconSrc?: string | null;
  /** A photo: in a circle above the name, or filling the right side. */
  photo?: { src: string; place: "circle" | "side" } | null;
  title: string;
  /** A title font id (src/lib/event-design.ts). */
  font: string;
  /** Smaller lines under the name. */
  lines: { text: string; size: number; gap: number }[];
  height: number;
  headers: Record<string, string>;
}

export async function cardResponse(design: CardDesign): Promise<ImageResponse> {
  const { tile, photo } = design;
  const side = photo?.place === "side" ? photo.src : null;
  const circle = photo?.place === "circle" ? photo.src : null;
  // Tiles are drawn at twice their size, since the picture shows at about half its width.
  const pattern = tile
    ? {
        backgroundImage: `url("data:image/svg+xml;base64,${Buffer.from(patternTileSvg(tile)).toString("base64")}")`,
        backgroundSize: `${tile.size * 2}px ${tile.size * 2}px`,
        backgroundRepeat: "repeat",
      }
    : null;
  const bandWidth = side ? 700 : CARD_WIDTH;
  const size = titleSize(design.title, design.font);

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", backgroundColor: design.fill, fontFamily: "body" }}>
        <div
          style={{
            width: bandWidth,
            height: "100%",
            display: "flex",
            position: "relative",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {pattern && (
            <div
              style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: design.tileOpacity, display: "flex", ...pattern }}
            />
          )}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              textAlign: "center",
              padding: side ? "0 56px" : "0 90px",
              maxWidth: bandWidth,
            }}
          >
            {circle ? (
              // eslint-disable-next-line @next/next/no-img-element -- drawn into the picture, not a page
              <img
                src={circle}
                width={220}
                height={220}
                alt=""
                style={{ borderRadius: 110, border: "8px solid #ffffff", objectFit: "cover", marginBottom: 28 }}
              />
            ) : (
              design.iconSrc && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: 112,
                    height: 112,
                    borderRadius: 56,
                    backgroundColor: "#ffffff",
                    marginBottom: 28,
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- drawn into the picture, not a page */}
                  <img src={design.iconSrc} width={56} height={56} alt="" />
                </div>
              )
            )}
            <div
              style={{
                display: "flex",
                fontFamily: design.font,
                fontSize: side ? Math.round(size * 0.78) : size,
                lineHeight: 1.12,
                color: INK,
                textAlign: "center",
                justifyContent: "center",
              }}
            >
              {design.title}
            </div>
            {design.lines.map((line) => (
              <div key={line.text} style={{ display: "flex", marginTop: line.gap, fontSize: line.size, color: SECONDARY }}>
                {line.text}
              </div>
            ))}
          </div>
        </div>
        {side && (
          // eslint-disable-next-line @next/next/no-img-element -- drawn into the picture, not a page
          <img src={side} width={CARD_WIDTH - bandWidth} height={design.height} alt="" style={{ objectFit: "cover" }} />
        )}
      </div>
    ),
    { width: CARD_WIDTH, height: design.height, fonts: await loadFonts(), headers: { ...design.headers, "X-Robots-Tag": "noindex" } },
  );
}
