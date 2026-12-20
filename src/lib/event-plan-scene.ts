// Which invitation scene suits a plan's theme, by its name. "Forest woodland"
// finds "Woodland friends". Only shared files here.

import { EVENT_SCENES, type EventScene } from "./event-scenes.ts";

/** Words that say nothing about a theme, or that many scenes share. */
const PLAIN = new Set(["the", "and", "for", "with", "under", "party", "night", "big", "little", "theme", "baby", "shower", "paper", "painted", "print"]);

function words(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((word) => word.length >= 3 && !PLAIN.has(word))
    // "Dinosaurs" and "dinosaur" are the same word here.
    .map((word) => word.replace(/s$/, ""));
}

/**
 * The scene whose name shares the most words with the theme's, or null when
 * none shares any. A word in the scene's name counts for more than one that's
 * only in its id.
 */
export function sceneForTheme(theme: string): EventScene | null {
  // A ready-made look has its scene's own name, and two scenes can share a word ("Paper sunset", "Desert sunset").
  const exact = EVENT_SCENES.find((scene) => scene.label.toLowerCase() === theme.trim().toLowerCase());
  if (exact) return exact;
  const wanted = new Set(words(theme));
  if (wanted.size === 0) return null;
  let best: { scene: EventScene; score: number } | null = null;
  for (const scene of EVENT_SCENES) {
    const named = new Set(words(scene.label));
    const filed = new Set(words(scene.id));
    let score = 0;
    for (const word of wanted) score += named.has(word) ? 2 : filed.has(word) ? 1 : 0;
    if (score > 0 && (!best || score > best.score)) best = { scene, score };
  }
  return best?.scene ?? null;
}
