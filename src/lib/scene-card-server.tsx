import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import type { EventScene } from "@/lib/event-scenes";
import { CARD_WIDTH, INK, loadFonts, titleSize, type CardDesign } from "@/lib/share-card-server";

// Draws the picture of an invitation or a list that sits straight on its
// scene, with no card: for emails and link previews
// (src/app/api/event-card/[file]/route.tsx and list-card/[file]/route.tsx).
// next.config.ts includes the wide scenes in those routes' functions.

/**
 * The scene, cropped to the picture from the bottom up, as the page crops it.
 * The renderer can't read WebP, so it goes in as a JPEG.
 */
async function scenePictureUrl(scene: EventScene, height: number): Promise<string> {
  const picture = await readFile(join(process.cwd(), "public/scenes", `${scene.id}-wide.webp`));
  const jpeg = await sharp(picture).resize(CARD_WIDTH, height, { fit: "cover", position: "bottom" }).jpeg({ quality: 85 }).toBuffer();
  return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
}

export async function sceneCardResponse({
  scene,
  photo = null,
  title,
  font,
  lines,
  height,
  headers,
}: {
  scene: EventScene;
  /** A photo in a circle above the name, ready to draw (cardPhoto). */
  photo?: string | null;
} & Pick<CardDesign, "title" | "font" | "lines" | "height" | "headers">): Promise<Response> {
  // The words go in the top part, above what the scene shows at the bottom.
  const wordsHeight = Math.round(height * 0.7);
  const image = new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          justifyContent: "center",
          fontFamily: "body",
          color: scene.ink === "light" ? "#ffffff" : INK,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- drawn into the picture, not a page */}
        <img src={await scenePictureUrl(scene, height)} width={CARD_WIDTH} height={height} alt="" style={{ position: "absolute", top: 0, left: 0 }} />
        {/* A soft shade of the scene's own color behind the words. */}
        <div
          style={{
            position: "absolute",
            top: Math.round(height * 0.08),
            left: 120,
            width: CARD_WIDTH - 240,
            height: Math.round(height * 0.57),
            display: "flex",
            opacity: 0.6,
            backgroundImage: `radial-gradient(ellipse at center, ${scene.wash} 0%, ${scene.wash}00 70%)`,
          }}
        />
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            textAlign: "center",
            height: wordsHeight,
            padding: "0 130px",
          }}
        >
          {photo && (
            // eslint-disable-next-line @next/next/no-img-element -- drawn into the picture, not a page
            <img
              src={photo}
              width={170}
              height={170}
              alt=""
              style={{ borderRadius: 85, border: "7px solid #ffffff", objectFit: "cover", marginBottom: 20 }}
            />
          )}
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              fontFamily: font,
              fontSize: titleSize(title, font) * 1.1,
              lineHeight: 1.12,
              textWrap: "balance",
              textShadow: `0 0 24px ${scene.wash}`,
            }}
          >
            {title}
          </div>
          {lines.map((line) => (
            <div key={line.text} style={{ display: "flex", marginTop: line.gap, fontSize: line.size }}>
              {line.text}
            </div>
          ))}
        </div>
      </div>
    ),
    { width: CARD_WIDTH, height, fonts: await loadFonts() },
  );
  // A painting as a PNG is well over a megabyte, too much for an email.
  const jpeg = await sharp(Buffer.from(await image.arrayBuffer())).jpeg({ quality: 82 }).toBuffer();
  return new Response(new Uint8Array(jpeg), { headers: { ...headers, "X-Robots-Tag": "noindex", "Content-Type": "image/jpeg" } });
}
