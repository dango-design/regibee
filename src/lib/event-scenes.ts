// The illustrated scenes a host can put behind their invitation
// (design.scene in src/lib/event-design.ts), for the website and the phone
// app (@shared/event-scenes). Only shared files here.
//
// Each scene is a picture saved in public/scenes, in a wide and a tall
// layout, so a phone gets a picture made for it and not a slice of the wide
// one. scripts/invitation-scenes draws them (README there). Small things move
// on top of the picture: what falls or twinkles (`motion`), and the lights
// and balloons listed in src/lib/event-scene-parts.ts.

import { SCENE_PARTS, type SceneParts, type SceneShape } from "./event-scene-parts.ts";
import type { HeaderOccasion } from "./list-headers.ts";

export type { SceneParts, SceneShape };

/** What moves over the whole picture. */
export type SceneMotion = "snow" | "petals" | "leaves" | "seeds" | "fireflies" | "stars" | "glints";

/** The colors of what falls, over a scene or when a guest replies. */
export const FALLING_COLORS: Record<"snow" | "petals" | "leaves" | "confetti", string[]> = {
  snow: ["#ffffff"],
  petals: ["#ffffff", "#f9c6cf", "#f5b3c0"],
  leaves: ["#d9824f", "#e3a252", "#c46a45", "#a9793f"],
  confetti: ["#f9b8b9", "#a0e4d4", "#f1cd78", "#93c4e8", "#d9c8f0", "#ff9f8a"],
};

export type SceneStyle = "painted" | "paper" | "print";

export const SCENE_STYLES: { id: SceneStyle; label: string }[] = [
  { id: "painted", label: "Painted" },
  { id: "paper", label: "Cut paper" },
  { id: "print", label: "Storybook print" },
];

export interface EventScene {
  id: string;
  label: string;
  style: SceneStyle;
  /** Kinds of event it suits. The picker shows these first. */
  suits: HeaderOccasion[];
  /** The color of words placed straight on it: white, or the site's dark text. */
  ink: "light" | "dark";
  /** A soft shade behind those words, close to the picture's own color there. */
  wash: string;
  /** The picture's color along its bottom edge. A list's page goes on in it under the picture. */
  ground: string;
  /**
   * Where a list cuts the picture off at the bottom, from the top, 0 to 1, for
   * a scene whose main thing is high in the sky. Left out, at its bottom edge.
   * `ground` is the color at the cut.
   */
  stands?: Record<SceneShape, number>;
  /**
   * For the same scenes, how a list on a phone draws them (SceneStage). The
   * title would cover the top of a picture that fills the space, so the wide
   * picture is drawn `height` pixels tall at any title length, with its right
   * side showing. That puts the stork or the moon in the gap between the words
   * and the summary card. `stands` is its cut, and `sky` the color along its
   * top edge, which goes on above it behind the words.
   */
  phone?: { height: number; stands: number; sky: string };
  /**
   * For the same scenes, the part of the wide picture a list's card shows
   * (sceneOnCard): from the left and the top, 0 to 100. The moon or the stork
   * stays in view.
   */
  card?: { x: number; y: number };
  motion: SceneMotion | null;
  /** Where the light glints on the water, from the left and the top, 0 to 1. */
  glint?: Record<SceneShape, [number, number]>;
  /** The card's color and pattern, and the title's font, that go with it. */
  color: string;
  pattern: string;
  font: string;
}

/** In the order the picker shows them, before the event's own kind goes first. */
export const EVENT_SCENES: EventScene[] = [
  { id: "painted-moon", label: "Sleepy moon", style: "painted", suits: ["baby"], ink: "dark", wash: "#e9dff2", ground: "#eed5dc", stands: { wide: 0.62, tall: 0.74 }, phone: { height: 290, stands: 0.84, sky: "#929fd4" }, card: { x: 100, y: 0 }, motion: "stars", color: "#d9c8f0", pattern: "dreams", font: "script" },
  { id: "paper-woodland", label: "Woodland friends", style: "paper", suits: ["baby"], ink: "dark", wash: "#f7f0de", ground: "#6a8270", motion: "seeds", color: "#bcd3b5", pattern: "flowers", font: "classic" },
  { id: "print-stork", label: "Special delivery", style: "print", suits: ["baby"], ink: "light", wash: "#3f638c", ground: "#bac6b4", stands: { wide: 0.8, tall: 0.74 }, phone: { height: 400, stands: 0.8, sky: "#99b7d3" }, card: { x: 100, y: 25 }, motion: "seeds", color: "#93c4e8", pattern: "dreams", font: "playful" },
  { id: "painted-ducks", label: "Duck pond", style: "painted", suits: ["baby"], ink: "dark", wash: "#e8f3ee", ground: "#56989b", motion: "glints", glint: { wide: [0.52, 0.7], tall: [0.5, 0.68] }, color: "#f9eb80", pattern: "dots", font: "handwritten" },
  { id: "paper-mobile", label: "Paper mobile", style: "paper", suits: ["baby"], ink: "dark", wash: "#fcefe6", ground: "#eceff4", motion: "stars", color: "#e6dccf", pattern: "dreams", font: "elegant" },
  { id: "print-elephants", label: "Little elephants", style: "print", suits: ["baby"], ink: "dark", wash: "#fdeed2", ground: "#88a27c", motion: "seeds", color: "#ffd2b3", pattern: "dots", font: "playful" },
  { id: "print-cookout", label: "Backyard cookout", style: "print", suits: ["food", "party", "outdoors"], ink: "dark", wash: "#d6ebdc", ground: "#5c9a68", motion: "seeds", color: "#ff9f8a", pattern: "gingham", font: "handwritten" },
  { id: "paper-games", label: "Board games", style: "paper", suits: ["party", "games"], ink: "dark", wash: "#fcf2e0", ground: "#2c6d75", motion: null, color: "#f1cd78", pattern: "games", font: "playful" },
  { id: "painted-balloons", label: "Balloon morning", style: "painted", suits: ["birthday", "baby", "graduation", "party"], ink: "dark", wash: "#fff1e2", ground: "#637b67", motion: null, color: "#ffd2b3", pattern: "balloons", font: "playful" },
  { id: "paper-party", label: "Cake and bunting", style: "paper", suits: ["birthday", "party"], ink: "dark", wash: "#f9f2e4", ground: "#de827e", motion: null, color: "#f9b8b9", pattern: "cake", font: "playful" },
  { id: "print-dinosaurs", label: "Dinosaur valley", style: "print", suits: ["birthday", "baby"], ink: "dark", wash: "#d8ebd3", ground: "#548467", motion: "seeds", color: "#a0e4d4", pattern: "animals", font: "playful" },
  { id: "paper-space", label: "Paper planets", style: "paper", suits: ["birthday", "graduation", "baby"], ink: "light", wash: "#2f3172", ground: "#d4cbea", motion: "stars", color: "#d9c8f0", pattern: "stars", font: "poster" },
  { id: "paper-ocean", label: "Under the sea", style: "paper", suits: ["birthday", "baby"], ink: "dark", wash: "#c6e9e5", ground: "#cecaa3", motion: null, color: "#93c4e8", pattern: "waves", font: "playful" },
  { id: "paper-pizza", label: "Pizza party", style: "paper", suits: ["food", "birthday", "party"], ink: "dark", wash: "#fcf2e4", ground: "#e8ac5a", motion: null, color: "#f9eb80", pattern: "food", font: "playful" },
  { id: "paper-pool", label: "Pool party", style: "paper", suits: ["birthday", "party", "outdoors"], ink: "dark", wash: "#ffeeda", ground: "#38a4bb", motion: "glints", glint: { wide: [0.52, 0.84], tall: [0.6, 0.82] }, color: "#93c4e8", pattern: "beach", font: "playful" },
  { id: "paper-court", label: "On the court", style: "paper", suits: ["birthday", "party", "games", "outdoors"], ink: "dark", wash: "#e2f0ea", ground: "#348099", motion: null, color: "#ff9f8a", pattern: "stripes", font: "poster" },
  { id: "print-stadium", label: "Big game", style: "print", suits: ["party", "games"], ink: "light", wash: "#1f3f6e", ground: "#35795c", motion: "stars", color: "#93c4e8", pattern: "stars", font: "poster" },
  { id: "paper-stage", label: "Karaoke night", style: "paper", suits: ["birthday", "party"], ink: "light", wash: "#4a2f70", ground: "#8a2451", motion: null, color: "#eeb2d1", pattern: "music", font: "poster" },
  { id: "print-movies", label: "Movie night", style: "print", suits: ["birthday", "party", "outdoors"], ink: "light", wash: "#1f3f60", ground: "#1e4b56", motion: "fireflies", color: "#c3e3e8", pattern: "stars", font: "typewriter" },
  { id: "painted-campfire", label: "Around the campfire", style: "painted", suits: ["birthday", "party", "outdoors"], ink: "light", wash: "#1c4260", ground: "#364643", motion: "fireflies", color: "#ffd2b3", pattern: "stars", font: "handwritten" },
  { id: "paper-garden", label: "Paper flowers", style: "paper", suits: ["wedding", "baby", "housewarming"], ink: "dark", wash: "#fdeee5", ground: "#dfb4ac", motion: "petals", color: "#f9b8b9", pattern: "flowers", font: "classic" },
  { id: "painted-garden", label: "Cherry blossom path", style: "painted", suits: ["wedding", "housewarming"], ink: "dark", wash: "#e4f3f4", ground: "#729a84", motion: "petals", color: "#eeb2d1", pattern: "flowers", font: "script" },
  { id: "painted-lavender", label: "Lavender fields", style: "painted", suits: ["wedding", "housewarming"], ink: "dark", wash: "#ecdfe8", ground: "#7b74a3", motion: "seeds", color: "#d9c8f0", pattern: "flowers", font: "elegant" },
  { id: "painted-lanterns", label: "Floating lanterns", style: "painted", suits: ["wedding", "graduation", "party"], ink: "light", wash: "#4a3470", ground: "#231c46", motion: "stars", color: "#ffd2b3", pattern: "stars", font: "script" },
  { id: "painted-brunch", label: "Sunday brunch", style: "painted", suits: ["food", "wedding", "baby"], ink: "dark", wash: "#e6efe8", ground: "#e1e0e1", motion: "petals", color: "#ffd2b3", pattern: "flowers", font: "classic" },
  { id: "print-cocktails", label: "Cocktail hour", style: "print", suits: ["party", "wedding"], ink: "light", wash: "#1c564e", ground: "#582c3a", motion: null, color: "#a0e4d4", pattern: "cheers", font: "elegant" },
  { id: "painted-evening", label: "Dinner under the lights", style: "painted", suits: ["food", "wedding", "party"], ink: "light", wash: "#2a2a55", ground: "#223c42", motion: "fireflies", color: "#e6dccf", pattern: "plain", font: "elegant" },
  { id: "paper-city", label: "City lights", style: "paper", suits: ["party", "graduation", "housewarming"], ink: "light", wash: "#4a3a7c", ground: "#1c1e4a", motion: "stars", color: "#f9b8b9", pattern: "cheers", font: "poster" },
  { id: "painted-books", label: "Book club", style: "painted", suits: ["party", "housewarming", "graduation"], ink: "light", wash: "#33496f", ground: "#7a5244", motion: null, color: "#bcd3b5", pattern: "plain", font: "classic" },
  { id: "painted-winter", label: "Cabin in the snow", style: "painted", suits: ["christmas"], ink: "light", wash: "#24486f", ground: "#a0b2ca", motion: "snow", color: "#c3e3e8", pattern: "snowflakes", font: "classic" },
  { id: "painted-aurora", label: "Northern lights", style: "painted", suits: ["christmas", "party"], ink: "light", wash: "#1c4068", ground: "#7a9cb4", motion: "snow", color: "#a0e4d4", pattern: "snowflakes", font: "elegant" },
  { id: "painted-meadow", label: "Summer meadow", style: "painted", suits: ["birthday", "housewarming", "food", "outdoors"], ink: "light", wash: "#1f5f9c", ground: "#9faa8f", motion: "seeds", color: "#a0e4d4", pattern: "sunny", font: "handwritten" },
  { id: "print-desert", label: "Desert sunset", style: "print", suits: ["party", "housewarming", "outdoors"], ink: "light", wash: "#5c3f66", ground: "#8e5456", motion: "stars", color: "#ff9f8a", pattern: "sunny", font: "poster" },
  { id: "paper-balloons", label: "Paper balloons", style: "paper", suits: ["birthday", "graduation"], ink: "dark", wash: "#eef4f6", ground: "#507269", motion: null, color: "#93c4e8", pattern: "balloons", font: "playful" },
  { id: "print-garden", label: "Spring hills", style: "print", suits: ["wedding", "birthday", "housewarming"], ink: "dark", wash: "#fdebe0", ground: "#30665b", motion: "petals", color: "#f9b8b9", pattern: "flowers", font: "handwritten" },
  { id: "print-evening", label: "Sunset supper", style: "print", suits: ["food", "party"], ink: "light", wash: "#2f2560", ground: "#1e2846", motion: "fireflies", color: "#f1cd78", pattern: "cheers", font: "poster" },
  { id: "print-haunted", label: "Haunted hill", style: "print", suits: ["party"], ink: "light", wash: "#3c2c66", ground: "#4c3446", motion: "leaves", color: "#f1cd78", pattern: "spooky", font: "typewriter" },
  { id: "paper-winter", label: "Paper winter", style: "paper", suits: ["christmas"], ink: "dark", wash: "#f3ecf4", ground: "#d9e6f4", motion: "snow", color: "#c3e3e8", pattern: "snowflakes", font: "elegant" },
  { id: "print-winter", label: "Red house", style: "print", suits: ["christmas"], ink: "light", wash: "#1d3c69", ground: "#e1e8ea", motion: "snow", color: "#c3e3e8", pattern: "holiday", font: "typewriter" },
  { id: "painted-night", label: "Lake at night", style: "painted", suits: ["party", "graduation"], ink: "light", wash: "#101a3c", ground: "#0a1229", motion: "stars", color: "#d9c8f0", pattern: "stars", font: "poster" },
  { id: "painted-sea", label: "Lighthouse bay", style: "painted", suits: ["party", "outdoors"], ink: "light", wash: "#1a5f94", ground: "#e4cca4", motion: "glints", glint: { wide: [0.42, 0.56], tall: [0.42, 0.52] }, color: "#93c4e8", pattern: "beach", font: "handwritten" },
  { id: "paper-sea", label: "Paper sunset", style: "paper", suits: ["party", "outdoors"], ink: "dark", wash: "#fdeccb", ground: "#edc48e", motion: "glints", glint: { wide: [0.47, 0.6], tall: [0.5, 0.58] }, color: "#ffd2b3", pattern: "beach", font: "playful" },
  { id: "print-sea", label: "Beach umbrella", style: "print", suits: ["party", "outdoors"], ink: "light", wash: "#1f6f92", ground: "#e6c48e", motion: "glints", glint: { wide: [0.45, 0.56], tall: [0.7, 0.52] }, color: "#93c4e8", pattern: "beach", font: "poster" },
  { id: "painted-autumn", label: "Golden path", style: "painted", suits: ["food"], ink: "dark", wash: "#fff2d2", ground: "#8e6442", motion: "leaves", color: "#f1cd78", pattern: "gingham", font: "handwritten" },
  { id: "paper-autumn", label: "Paper leaves", style: "paper", suits: ["food"], ink: "dark", wash: "#fff3d8", ground: "#975c44", motion: "leaves", color: "#f1cd78", pattern: "flowers", font: "classic" },
  { id: "print-autumn", label: "Harvest hills", style: "print", suits: ["food"], ink: "dark", wash: "#ffedc9", ground: "#793a38", motion: "leaves", color: "#ff9f8a", pattern: "food", font: "typewriter" },
];

/** A scene by its id, or null for none or one this version doesn't know. */
export function eventScene(id: string | null | undefined): EventScene | null {
  return EVENT_SCENES.find((scene) => scene.id === id) ?? null;
}

/**
 * The part of a scene's picture to show on a list's or an event's card,
 * as percentages from the left and the top. It's low in most pictures, where
 * what they show is: their top is kept empty for words, and a list's card has
 * none. An event's picture has its name on it (`words`), so it shows the middle.
 */
export function sceneOnCard(scene: Pick<EventScene, "card">, words = false): { left: `${number}%`; top: `${number}%` } {
  if (words) return { left: "50%", top: "50%" };
  const { x, y } = scene.card ?? { x: 50, y: 75 };
  return { left: `${x}%`, top: `${y}%` };
}

/** The scenes in the order to show for a kind of event: the ones that suit it first. */
export function scenesFor(occasion: HeaderOccasion | null): EventScene[] {
  if (!occasion) return EVENT_SCENES;
  const suits = EVENT_SCENES.filter((scene) => scene.suits.includes(occasion));
  return [...suits, ...EVENT_SCENES.filter((scene) => !suits.includes(scene))];
}

// Browsers and the phone app keep a scene's picture for a year. Raise this
// after drawing the pictures again, so everyone gets the new ones.
const PICTURES_VERSION = 1;

/** A picture's address on the website, such as "/scenes/painted-winter-tall.webp?v=1". */
export function scenePicture(id: string, picture: SceneShape | "small"): string {
  return `/scenes/${id}-${picture}.webp?v=${PICTURES_VERSION}`;
}

/** A balloon's address on the website. */
export function sceneFloatPicture(file: string): string {
  return `/scenes/${file}?v=${PICTURES_VERSION}`;
}

/** The pictures' width divided by their height. */
export const SCENE_RATIOS: Record<SceneShape, number> = { wide: 1920 / 1200, tall: 860 / 1500 };

/** The lights and balloons on one of a scene's pictures. */
export function sceneParts(id: string, shape: SceneShape): SceneParts {
  return SCENE_PARTS[id]?.[shape] ?? { lights: [], floats: [] };
}
