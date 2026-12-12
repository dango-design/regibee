import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { eventTheme, formatEventDate, type EventDetails } from "@/lib/events";
import { normalizeThemeColor, themeColors } from "@/lib/event-colors";
import { bandIcon, eventDesign, eventPattern, invitationScene, titleFont } from "@/lib/event-design";
import type { EventScene } from "@/lib/event-scenes";
import { patternTile, patternTileSvg } from "@/lib/list-headers";
import type { LucideIcon } from "lucide-react";
import { eventIconComponent } from "@/lib/event-icons";
import { isGuestId } from "@/lib/email-tracking";

// The invitation's design as a picture, for the top of the emails a host
// sends (src/lib/event-sends.ts). Email apps can't draw the band's pattern,
// its font or its icon, so the server draws the band here, the way the
// invitation page does (EventInvitation in src/components/event-invitation.tsx):
// the host's color with the pattern in white, the icon on a white circle,
// the name in the host's font, "Hosted by" and the date. An invitation on a
// scene with no card shows the same words straight on the scene.
//
// The address names the event's id, not its link, since image proxies log
// the addresses they load. designCardUrl (src/lib/event-sends-server.ts) adds
// `v`, which changes with the design, so a CDN can keep each picture for good.
//
// The renderer can't read the site's .woff2 fonts, so it uses .ttf copies in
// src/assets/fonts/card (README there). next.config.ts includes them in the
// function.

export const dynamic = "force-dynamic";

const WIDTH = 1200;
const HEIGHT = 750;
const INK = "rgb(35 27 24)"; // gray-900, the band's name
const SECONDARY = "rgb(77 68 64)"; // gray-700, "Hosted by"

// The occasion's colors when the host picked none (src/lib/occasion-theme.ts,
// with the values from src/styles/theme.css).
const TINTS: Record<string, { fill: string; ink: string }> = {
  "bg-blush-100": { fill: "rgb(255 223 223)", ink: "rgb(153 56 62)" },
  "bg-sunshine-100": { fill: "rgb(247 239 169)", ink: "rgb(138 110 8)" },
  "bg-mint-100": { fill: "rgb(205 246 233)", ink: "rgb(1 97 77)" },
};
const TEAL = { fill: "rgb(222 241 244)", ink: "rgb(0 70 89)" };

const FONT_DIR = join(process.cwd(), "src/assets/fonts/card");
const TITLE_FONTS = ["modern", "classic", "script", "playful", "typewriter", "elegant", "poster", "handwritten"];

type Font = { name: string; data: Buffer; weight: 400 | 700; style: "normal" };
let fonts: Promise<Font[]> | null = null;

/** Every font, latin and latin-ext, read once per server. */
function loadFonts(): Promise<Font[]> {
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
function iconDataUrl(icon: LucideIcon, color: string): string | null {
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

/**
 * The scene's picture, cropped to the card from the bottom up, as the page
 * crops it. The renderer can't read WebP, so it goes in as a JPEG.
 */
async function scenePictureUrl(scene: EventScene): Promise<string> {
  const picture = await readFile(join(process.cwd(), "public/scenes", `${scene.id}-wide.webp`));
  const jpeg = await sharp(picture).resize(WIDTH, HEIGHT, { fit: "cover", position: "bottom" }).jpeg({ quality: 85 }).toBuffer();
  return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
}

/** A smaller name for a longer title, so it fits in three lines. */
function titleSize(title: string, font: string): number {
  const base = font === "poster" ? 110 : font === "script" || font === "handwritten" ? 96 : 84;
  if (title.length > 60) return Math.round(base * 0.55);
  if (title.length > 36) return Math.round(base * 0.72);
  if (title.length > 22) return Math.round(base * 0.86);
  return base;
}

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const id = (await params).file.replace(/\.png$/i, "");
  if (!isGuestId(id)) return new Response("Not found", { status: 404 });
  const { data } = await supabaseAdmin
    .from("events")
    .select("id, title, hosted_by, event_type, event_date, theme_color, header_pattern, title_font, design")
    .eq("id", id)
    .maybeSingle();
  if (!data) return new Response("Not found", { status: 404 });
  const event = data as Pick<
    EventDetails,
    "id" | "title" | "hosted_by" | "event_type" | "event_date" | "theme_color" | "header_pattern" | "title_font" | "design"
  >;

  const headers = {
    // `v` in the address changes with the design, so each picture can be kept for good.
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Robots-Tag": "noindex",
  };

  const design = eventDesign(event.design);
  // The picture on top of the email is a design, not the host's photo, so a photo doesn't matter here.
  const scene = design.cover === "none" ? invitationScene(design) : null;
  if (scene) {
    const ink = scene.ink === "light" ? "#ffffff" : INK;
    const font = titleFont(event.title_font).id;
    const image = new ImageResponse(
      (
        <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", justifyContent: "center", fontFamily: "body", color: ink }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- drawn into the picture, not a page */}
          <img src={await scenePictureUrl(scene)} width={WIDTH} height={HEIGHT} alt="" style={{ position: "absolute", top: 0, left: 0 }} />
          {/* A soft shade of the scene's own color behind the words. */}
          <div
            style={{
              position: "absolute",
              top: 60,
              left: 120,
              width: WIDTH - 240,
              height: 430,
              display: "flex",
              opacity: 0.6,
              backgroundImage: `radial-gradient(ellipse at center, ${scene.wash} 0%, ${scene.wash}00 70%)`,
            }}
          />
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", height: 520, padding: "0 130px" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                fontFamily: font,
                fontSize: titleSize(event.title, font) * 1.1,
                lineHeight: 1.12,
                textWrap: "balance",
                textShadow: `0 0 24px ${scene.wash}`,
              }}
            >
              {event.title}
            </div>
            {event.hosted_by && <div style={{ display: "flex", marginTop: 22, fontSize: 36 }}>Hosted by {event.hosted_by}</div>}
            {event.event_date && (
              <div style={{ display: "flex", marginTop: event.hosted_by ? 10 : 24, fontSize: 32 }}>{formatEventDate(event.event_date)}</div>
            )}
          </div>
        </div>
      ),
      { width: WIDTH, height: HEIGHT, fonts: await loadFonts() },
    );
    // A painting as a PNG is well over a megabyte, too much for an email.
    const jpeg = await sharp(Buffer.from(await image.arrayBuffer())).jpeg({ quality: 82 }).toBuffer();
    return new Response(new Uint8Array(jpeg), { headers: { ...headers, "Content-Type": "image/jpeg" } });
  }

  const hostColor = normalizeThemeColor(event.theme_color);
  const colors = hostColor ? themeColors(hostColor) : (TINTS[eventTheme(event.event_type).bg.split(" ")[0]] ?? TEAL);
  const fill = colors.fill;
  const ink = colors.ink;
  const tile = patternTile(eventPattern(event.header_pattern).id, "#ffffff");
  const font = titleFont(event.title_font).id;
  const iconId = bandIcon(design, event.event_type);
  const iconSrc = iconId ? iconDataUrl(eventIconComponent(iconId), ink) : null;
  // Tiles are drawn at twice their size, since the picture shows at about half its width.
  const pattern = tile
    ? {
        backgroundImage: `url("data:image/svg+xml;base64,${Buffer.from(patternTileSvg(tile)).toString("base64")}")`,
        backgroundSize: `${tile.size * 2}px ${tile.size * 2}px`,
        backgroundRepeat: "repeat",
      }
    : null;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: fill,
          fontFamily: "body",
        }}
      >
        {pattern && <div style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: 0.7, display: "flex", ...pattern }} />}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
            padding: "0 90px",
            maxWidth: WIDTH,
          }}
        >
          {iconSrc && (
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
              <img src={iconSrc} width={56} height={56} alt="" />
            </div>
          )}
          <div
            style={{
              display: "flex",
              fontFamily: font,
              fontSize: titleSize(event.title, font),
              lineHeight: 1.12,
              color: INK,
              textAlign: "center",
              justifyContent: "center",
            }}
          >
            {event.title}
          </div>
          {event.hosted_by && (
            <div style={{ display: "flex", marginTop: 22, fontSize: 36, color: SECONDARY }}>Hosted by {event.hosted_by}</div>
          )}
          {event.event_date && (
            <div style={{ display: "flex", marginTop: event.hosted_by ? 10 : 24, fontSize: 32, color: SECONDARY }}>
              {formatEventDate(event.event_date)}
            </div>
          )}
        </div>
      </div>
    ),
    {
      width: WIDTH,
      height: HEIGHT,
      fonts: await loadFonts(),
      headers,
    },
  );
}
