// npm run fonts:update
//
// Downloads the site's Google fonts into src/assets/fonts and writes the
// next/font/local code that loads them: src/app/site-font-faces.ts and
// src/app/invitation-font-faces.ts. See src/assets/fonts/README.md.
//
// It asks Google for the same CSS that next/font/google asked for, using
// Next.js's own helpers, so the files are the ones the site loaded before.
// Google splits each font into files by alphabet (latin, latin-ext, cyrillic
// and so on). Each file gets its own next/font/local call with Google's
// unicode-range, so a browser still downloads only the files a page's text
// needs.

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../..");
const require = createRequire(path.join(root, "package.json"));
const google = (file) => require(`next/dist/compiled/@next/font/dist/google/${file}`);
const { validateGoogleFontFunctionCall } = google("validate-google-font-function-call.js");
const { getFontAxes } = google("get-font-axes.js");
const { getGoogleFontsUrl } = google("get-google-fonts-url.js");
const { fetchCSSFromGoogleFonts } = google("fetch-css-from-google-fonts.js");

// `google` and `options` are the function name and options the site passed
// to next/font/google. `fallback` is the system font Next.js sizes to match
// while the font loads: Times New Roman for serif fonts, Arial for the rest,
// as next/font/google chose.
const MODULES = {
  "site-font-faces.ts": {
    about: "The site's own fonts. src/app/fonts.ts uses them.",
    fonts: [
      { name: "geistSans", google: "Geist", options: { subsets: ["latin"] }, preload: true, fallback: "Arial" },
      { name: "geistMono", google: "Geist_Mono", options: { subsets: ["latin"] }, preload: false, fallback: "Arial" },
      {
        name: "bricolage",
        google: "Bricolage_Grotesque",
        options: { subsets: ["latin"], axes: ["opsz"] },
        preload: true,
        fallback: "Arial",
      },
    ],
  },
  "invitation-font-faces.ts": {
    about: "The fonts a host can pick for an invitation's name and its other words. src/app/invitation-fonts.ts uses them.",
    fonts: [
      {
        name: "playfairDisplay",
        google: "Playfair_Display",
        options: { subsets: ["latin"], weight: ["400", "600", "700"] },
        preload: false,
        fallback: "Times New Roman",
      },
      {
        name: "dancingScript",
        google: "Dancing_Script",
        options: { subsets: ["latin"], weight: ["600", "700"] },
        preload: false,
        fallback: "Arial",
      },
      {
        name: "fredoka",
        google: "Fredoka",
        options: { subsets: ["latin"], weight: ["400", "600"] },
        preload: false,
        fallback: "Arial",
      },
      {
        name: "specialElite",
        google: "Special_Elite",
        options: { subsets: ["latin"], weight: "400" },
        preload: false,
        fallback: "Arial",
      },
      {
        name: "cormorantGaramond",
        google: "Cormorant_Garamond",
        options: { subsets: ["latin"], weight: ["500", "600", "700"] },
        preload: false,
        fallback: "Times New Roman",
      },
      {
        name: "bebasNeue",
        google: "Bebas_Neue",
        options: { subsets: ["latin"], weight: "400" },
        preload: false,
        fallback: "Arial",
      },
      {
        name: "caveat",
        google: "Caveat",
        options: { subsets: ["latin"], weight: ["500", "700"] },
        preload: false,
        fallback: "Arial",
      },
    ],
  },
};

const camel = (text) => text.replace(/-(\w)/g, (_, letter) => letter.toUpperCase());
const capital = (text) => text[0].toUpperCase() + text.slice(1);
const slug = (family) => family.toLowerCase().replace(/ /g, "-");

// Google's CSS lists one @font-face per file and weight, each after a comment
// naming its subset.
function fontFaces(css) {
  return [...css.matchAll(/\/\* ([a-z0-9-]+) \*\/\s*@font-face\s*{([^}]*)}/g)].map(([, subset, body]) => {
    const value = (prop) => body.match(new RegExp(`${prop}:\\s*([^;]+);`))?.[1].trim();
    return {
      subset,
      style: value("font-style"),
      weight: value("font-weight"),
      url: value("src").match(/url\(([^)]+)\)/)[1],
      unicodeRange: value("unicode-range"),
    };
  });
}

async function download(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

// Each font's licence, from Google's own repository of the fonts it serves.
async function licence(family) {
  const name = family.toLowerCase().replace(/ /g, "");
  for (const [folder, file] of [
    ["ofl", "OFL.txt"],
    ["apache", "LICENSE.txt"],
    ["ufl", "UFL.txt"],
  ]) {
    const response = await fetch(`https://raw.githubusercontent.com/google/fonts/main/${folder}/${name}/${file}`);
    if (response.ok) return { file, text: await response.text() };
  }
  throw new Error(`No licence found for ${family}`);
}

for (const [moduleFile, { about, fonts }] of Object.entries(MODULES)) {
  const consts = [];
  const exports = [];
  for (const font of fonts) {
    const call = validateGoogleFontFunctionCall(font.google, font.options);
    const axes = getFontAxes(call.fontFamily, call.weights, call.styles, call.selectedVariableAxes);
    const css = await fetchCSSFromGoogleFonts(getGoogleFontsUrl(call.fontFamily, axes, call.display), call.fontFamily, false);
    const faces = fontFaces(css);
    if (!faces.length) throw new Error(`No @font-face for ${call.fontFamily} in Google's CSS`);

    const dir = path.join(here, slug(call.fontFamily));
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    const { file: licenceFile, text } = await licence(call.fontFamily);
    writeFileSync(path.join(dir, licenceFile), text);

    // Latin goes last: only its call has the sized fallback font, and that
    // must come after every subset in the font-family list.
    const subsets = [...new Set(faces.map((face) => face.subset))].sort(
      (a, b) => (a === "latin") - (b === "latin") || a.localeCompare(b),
    );
    if (subsets.at(-1) !== "latin") throw new Error(`${call.fontFamily} has no latin subset`);

    const names = [];
    for (const subset of subsets) {
      const subsetFaces = faces.filter((face) => face.subset === subset);
      // The weights of a variable font share one file.
      const files = new Map();
      for (const face of subsetFaces) {
        if (!files.has(face.url)) files.set(face.url, files.size ? `${subset}-${files.size + 1}.woff2` : `${subset}.woff2`);
      }
      for (const [url, file] of files) {
        const bytes = await download(url);
        if (bytes.subarray(0, 4).toString("latin1") !== "wOF2") throw new Error(`${url} is not a woff2 file`);
        writeFileSync(path.join(dir, file), bytes);
      }

      const ranges = new Set(subsetFaces.map((face) => face.unicodeRange));
      if (ranges.size !== 1) throw new Error(`${call.fontFamily} ${subset} has more than one unicode-range`);
      const latin = subset === "latin";
      const name = `${font.name}${capital(camel(subset))}`;
      names.push(name);
      const src = subsetFaces
        .map(
          (face) =>
            `    { path: "../assets/fonts/${slug(call.fontFamily)}/${files.get(face.url)}", weight: "${face.weight}", style: "${face.style}" },`,
        )
        .join("\n");
      consts.push(
        `const ${name} = localFont({\n` +
          `  src: [\n${src}\n  ],\n` +
          `  display: "${call.display}",\n` +
          `  preload: ${latin && font.preload},\n` +
          `  adjustFontFallback: ${latin ? `"${font.fallback}"` : "false"},\n` +
          `  declarations: [{ prop: "unicode-range", value: "${[...ranges][0]}" }],\n` +
          `});`,
      );
    }

    // next/font/google put the weight and style in a font's style object when
    // the site asked for only one of each. Keep them, so text looks the same.
    const style = [`fontFamily: [${names.join(", ")}].map((font) => font.style.fontFamily).join(", ")`];
    if (call.weights.length === 1 && call.weights[0] !== "variable") style.push(`fontWeight: ${Number(call.weights[0])}`);
    if (call.styles.length === 1) style.push(`fontStyle: "${call.styles[0]}"`);
    exports.push(`/** ${call.fontFamily}. */\nexport const ${font.name} = {\n  ${style.join(",\n  ")},\n};`);
    console.log(`${call.fontFamily}: ${subsets.join(", ")}`);
  }

  const header =
    `// Made by \`npm run fonts:update\` (src/assets/fonts/update.mjs). Don't edit it by hand.\n` +
    `// ${about}\n` +
    `//\n` +
    `// Each call loads one of Google's files for a font, with Google's\n` +
    `// unicode-range, so a page downloads only the files its text needs. A\n` +
    `// font's fontFamily lists them all, latin last.\n\n` +
    `import localFont from "next/font/local";\n\n`;
  writeFileSync(path.join(root, "src", "app", moduleFile), `${header}${consts.join("\n\n")}\n\n${exports.join("\n\n")}\n`);
  console.log(`Wrote src/app/${moduleFile}`);
}
