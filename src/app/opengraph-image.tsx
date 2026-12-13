import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ReactNode } from "react";
import { Baby, Cake } from "lucide-react";
import { ImageResponse } from "next/og";
import { themeColors } from "@/lib/event-colors";
import { giftArtColors, giftArtFor, giftArtSvg } from "@/lib/gift-art";
import { listHeader, patternTile, patternTileSvg } from "@/lib/list-headers";
import { CARD_WIDTH, iconDataUrl, INK, LINK_CARD_HEIGHT, loadFonts } from "@/lib/share-card-server";

// The picture that shows when someone shares a Regibee link in Messenger,
// iMessage, Slack and other apps. Next writes it into the og:image and
// twitter:image tags. Every page uses it unless the page sets its own image,
// as an event page with a photo does. Without it, Messenger picked the first
// picture on the home page, a small sticker, and blew it up.
//
// It has no dynamic data, so Next renders it to a PNG once, at build time.
// It looks like the home page's hero (src/components/landing-hero.tsx): the
// pink background, the dotted path, an invitation and a list. It keeps its own
// headline, since the hero's changes with the occasion someone picks.

export const alt = "Regibee: gift lists and invitations for every celebration";
export const size = { width: CARD_WIDTH, height: LINK_CARD_HEIGHT };
export const contentType = "image/png";

// From src/styles/theme.css.
const color = {
  white: "rgb(255 255 255)",
  pink: "rgb(255 244 244)", // blush-50
  path: "rgb(239 148 148)", // blush-300
  secondary: "rgb(77 68 64)", // gray-700
  line: "rgb(238 233 228)", // gray-200
  brand: "rgb(0 70 89)", // brand-600
  highlight: "rgb(249 235 128)", // sunshine-200
  mint: "rgb(9 198 154)", // mint-500
};

const dataUrl = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

// An SVG from public/hero as a data URL. The files write each fill as
// var(--fill-0, #hex), which the image renderer can't read, so this keeps
// just the hex color.
async function sticker(name: string) {
  const svg = await readFile(join(process.cwd(), "public/hero", name), "utf8");
  return dataUrl(svg.replace(/var\(--fill-0,\s*(#[0-9a-fA-F]{3,8})\)/g, "$1"));
}

const PATH = dataUrl(
  `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="260" fill="none"><path d="M560 60C640 10 730 30 800 86S950 170 1070 112" stroke="${color.path}" stroke-width="8" stroke-linecap="round" stroke-dasharray="0.1 24"/></svg>`,
);

/** A pattern's tile as a repeating background, over the band's color. */
function patternStyle(id: string, tint: string) {
  const tile = patternTile(id, tint);
  return tile ? { backgroundImage: `url("${dataUrl(patternTileSvg(tile))}")`, backgroundSize: `${tile.size}px ${tile.size}px`, backgroundRepeat: "repeat" } : {};
}

/** A white card, tilted like the hero's. */
function Card({ left, top, width, tilt, children }: { left: number; top: number; width: number; tilt: number; children: ReactNode }) {
  return (
    <div
      style={{
        position: "absolute",
        left,
        top,
        width,
        display: "flex",
        flexDirection: "column",
        backgroundColor: color.white,
        border: `1px solid ${color.line}`,
        borderRadius: 30,
        overflow: "hidden",
        boxShadow: "0 18px 44px rgba(35, 27, 24, 0.18)",
        transform: `rotate(${tilt}deg)`,
      }}
    >
      {children}
    </div>
  );
}

/** A band's icon, in a white circle. */
function Circle({ src }: { src: string | null }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 48, height: 48, borderRadius: 24, backgroundColor: color.white }}>
      {src && <img src={src} width={26} height={26} alt="" />}
    </div>
  );
}

export default async function OpenGraphImage() {
  const [fonts, panda, starLeft, starRight, heartRed, heartYellow] = await Promise.all([
    loadFonts(),
    sticker("panda.svg"),
    sticker("star-teal-left.svg"),
    sticker("star-teal-right.svg"),
    sticker("heart-red.svg"),
    sticker("heart-yellow.svg"),
  ]);

  const invitation = themeColors("#a0e6d2");
  const header = listHeader({ color: "rose", pattern: "animals" }).color.light;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          backgroundColor: color.pink,
          fontFamily: "modern",
          color: INK,
        }}
      >
        <img src={PATH} width={1200} height={260} alt="" style={{ position: "absolute", left: 0, top: 0 }} />
        <img src={starLeft} width={60} height={61} alt="" style={{ position: "absolute", left: 600, top: 530, transform: "rotate(-10deg)" }} />
        <img src={heartRed} width={64} height={52} alt="" style={{ position: "absolute", left: 468, top: 44, transform: "rotate(-12deg)" }} />

        <Card left={684} top={204} width={262} tilt={-6}>
          <div style={{ display: "flex", flexDirection: "column", padding: 16 }}>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 12,
                padding: "30px 8px 24px",
                borderRadius: "115px 115px 18px 18px",
                overflow: "hidden",
                backgroundColor: invitation.fill,
                ...patternStyle("balloons", "rgba(255, 255, 255, 0.6)"),
              }}
            >
              <Circle src={iconDataUrl(Cake, invitation.ink)} />
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", fontFamily: "classic", fontSize: 34, lineHeight: 1.15 }}>
                <span>Max</span>
                <span>Turns 30</span>
              </div>
            </div>
            <span style={{ marginTop: 18, fontSize: 20 }}>Can you make it?</span>
            <div style={{ display: "flex", gap: 8, marginTop: 10, marginBottom: 4, fontSize: 17 }}>
              <span style={{ padding: "9px 22px", borderRadius: 10, backgroundColor: color.brand, color: color.white }}>Going</span>
              <span style={{ padding: "8px 20px", borderRadius: 10, border: `1px solid ${color.line}`, color: color.secondary }}>Maybe</span>
            </div>
          </div>
        </Card>

        <Card left={900} top={178} width={268} tilt={5}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 12,
              padding: "26px 8px 44px",
              backgroundColor: header.bg,
              ...patternStyle("animals", header.pattern),
            }}
          >
            <Circle src={iconDataUrl(Baby, header.ink)} />
            <span style={{ fontFamily: "playful", fontSize: 32 }}>Baby Registry</span>
          </div>
          <div
            style={{
              display: "flex",
              margin: "-24px 18px 0",
              padding: "18px 16px",
              borderRadius: 14,
              border: `1px solid ${color.line}`,
              backgroundColor: color.white,
            }}
          >
            <div style={{ display: "flex", width: "100%", height: 10, borderRadius: 5, backgroundColor: color.line }}>
              <div style={{ width: "55%", height: 10, borderRadius: 5, backgroundColor: color.mint }} />
            </div>
          </div>
          <div style={{ display: "flex", gap: 12, padding: "14px 18px 20px" }}>
            {["Crib", "Baby bottle"].map((title) => {
              const art = giftArtFor({ title });
              return (
                <div
                  key={title}
                  style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "center", height: 112, borderRadius: 14, backgroundColor: giftArtColors(art, "light").paper }}
                >
                  <img src={dataUrl(giftArtSvg(art, "light"))} width={104} height={104} alt="" />
                </div>
              );
            })}
          </div>
        </Card>

        {/* The panda at the end of the path, in front of the cards. */}
        <img src={panda} width={134} height={154} alt="" style={{ position: "absolute", left: 1034, top: 28, transform: "rotate(6deg)" }} />
        <img src={heartYellow} width={70} height={57} alt="" style={{ position: "absolute", left: 1112, top: 534, transform: "rotate(12deg)" }} />
        <img src={starRight} width={58} height={59} alt="" style={{ position: "absolute", left: 866, top: 540, transform: "rotate(10deg)" }} />

        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", paddingLeft: 64, width: 720 }}>
          {/* The wordmark, as in the site's header logo. */}
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <img src={panda} width={56} height={64} alt="" />
            <span style={{ fontSize: 48, color: color.brand, letterSpacing: -0.5 }}>Regibee</span>
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              // Each line only as wide as its text, so the marker stroke
              // stops where "every celebration" does.
              alignItems: "flex-start",
              marginTop: 34,
              fontSize: 78,
              lineHeight: 1.08,
              letterSpacing: -2.5,
            }}
          >
            <span>Gift lists and</span>
            <span>invitations for</span>
            <div style={{ display: "flex", position: "relative", color: color.brand }}>
              {/* The yellow marker stroke under "every celebration". */}
              <div style={{ position: "absolute", left: -4, right: -4, bottom: 8, height: 26, borderRadius: 999, backgroundColor: color.highlight }} />
              <span>every celebration</span>
            </div>
          </div>
        </div>
      </div>
    ),
    { ...size, fonts },
  );
}
