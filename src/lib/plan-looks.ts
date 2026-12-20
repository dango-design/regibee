// The looks a ready-made plan can have: every picture the invitation designer
// has (src/lib/event-scenes.ts), one set of colors, or a host's own. Each says
// what it means for the party: colors, a table, a wall and a cake. A kind of
// event writes its own words for the pictures that suit it best (ReadyTheme in
// shower-plan.ts and birthday-plan.ts), and gets these for the rest.
//
// A kid's party can pick any of them, so nothing here has a flame, glass or
// small things to swallow.
//
// Only shared files here.

import { EVENT_SCENES, eventScene, scenesFor, type EventScene } from "./event-scenes.ts";
import { HEADER_COLORS, type HeaderOccasion } from "./list-headers.ts";
import type { ReadyChoices, ReadyTheme } from "./ready-plan.ts";

/** [the colors in words, what it's like, for the tables, what it costs, for the wall, what it costs, for the cake] */
type LookWords = [shades: string, note: string, table: string, tableCost: number, wall: string, wallCost: number, cake: string];

const SCENE_LOOKS: Record<string, LookWords> = {
  "painted-moon": ["Soft blue, lilac and gold", "Stars, clouds and a crescent moon, with warm string lights.", "Battery string lights in jars", 20, "Paper stars and a moon to hang", 12, "Gold stars on top"],
  "paper-woodland": ["Sage, cream and rust", "Foxes, deer and greenery, with wood and wicker.", "Greenery and pinecones for the tables", 20, "Paper foxes and deer to hang", 12, "Paper animals on top"],
  "print-stork": ["Sky blue, cream and sage", "A stork, soft clouds and small bundles tied with string.", "Small cloth bundles for the tables", 15, "Paper clouds and a stork to hang", 12, "A paper stork on top"],
  "painted-ducks": ["Yellow, aqua and cream", "Yellow ducks and pond blues.", "Rubber ducks in bowls of water", 15, "Paper ducks and cattails to hang", 12, "A row of ducks on top"],
  "paper-mobile": ["Cream, sand and pale gray", "Moons, stars and clouds hanging over the table, in quiet colors.", "White flowers in small jars", 25, "Paper mobiles to hang", 15, "A paper mobile on top"],
  "print-elephants": ["Gray, peach and green", "Elephants and palm leaves, in soft safari colors.", "Palm leaves for the tables", 20, "Paper elephants to hang", 12, "An elephant on top"],
  "print-cookout": ["Green, red and white", "Checked cloths, cold drinks and games on the grass.", "Checked runners and flowers in jars", 20, "Paper flag banner", 10, "Berries on top"],
  "paper-games": ["Gold, cream and teal", "Dice, cards and big wooden pieces, with a game on every table.", "Playing cards and wooden pieces for the tables", 12, "Paper dice and cards to hang", 10, "A checkerboard on top"],
  "painted-balloons": ["Peach, cream and green", "Hot air balloons over the hills, early in the morning.", "Small baskets of flowers", 25, "Paper hot air balloons to hang", 15, "A paper balloon on top"],
  "paper-party": ["Pink, aqua, yellow and purple", "Bright colors, paper flags and a big cake.", "Paper streamers for the tables", 8, "Paper flag banner", 8, "Sprinkles on top"],
  "print-dinosaurs": ["Green, mint and orange", "Dinosaurs, palm leaves and a volcano.", "Palm leaves and big toy dinosaurs", 14, "Paper footprints and dinosaurs to hang", 8, "A dinosaur on top"],
  "paper-space": ["Deep blue, lilac and gold", "Rockets, planets and stars.", "Foil stars for the tables", 8, "Paper planets to hang", 10, "A rocket on top"],
  "paper-ocean": ["Blue, sand and coral", "Whales, waves and fish.", "Blue paper waves for the tables", 8, "Paper fish and whales to hang", 10, "A whale on top"],
  "paper-pizza": ["Red, cream and basil green", "Red checked cloths and a slice for everyone.", "Checked cloths and pots of basil", 18, "Paper pizza slices to hang", 8, "A cake that looks like a pizza"],
  "paper-pool": ["Pink, yellow and pool blue", "Pool floats, palm leaves and stripes.", "Beach balls and paper umbrellas", 12, "Paper palm leaves to hang", 8, "A beach ball on top"],
  "paper-court": ["Blue, orange and yellow", "Balls, nets and team colors.", "Balls and cones for the tables", 10, "Paper pennants to hang", 8, "A ball on top"],
  "print-stadium": ["Navy, green and white", "Stadium lights, pennants and team colors.", "Pennants and green runners", 12, "Paper pennants and a scoreboard", 12, "Green frosting with yard lines"],
  "paper-stage": ["Magenta, purple and gold", "A small stage, colored lights and a song list.", "Mini disco balls for the tables", 18, "Shiny foil curtain for the stage", 12, "A disco ball on top"],
  "print-movies": ["Red, cream and navy", "Blankets, pillows and a movie on the wall.", "Striped snack boxes", 10, "Paper tickets and film reels to hang", 8, "Tickets and stars on top"],
  "painted-campfire": ["Forest green, navy and orange", "Tents, lanterns and stories, outside or in the living room.", "Battery lanterns for the tables", 15, "String lights", 10, "A little tent on top"],
  "paper-garden": ["Blush, cream and green", "Flowers everywhere, real or paper.", "Flowers in small jars for the tables", 35, "Big paper flowers for the wall", 18, "Sugar flowers on top"],
  "painted-garden": ["Pink, pale blue and green", "Cherry blossom, like a walk in the park in spring.", "Branches of blossom, real or silk", 30, "Paper blossom to hang", 14, "Sugar blossom on top"],
  "painted-lavender": ["Lavender, cream and green", "Bunches of lavender, linen and wood.", "Lavender in small pots", 28, "Dried lavender to hang", 20, "Lavender frosting"],
  "painted-lanterns": ["Plum, peach and gold", "Paper lanterns and sunset colors.", "Battery lanterns for the tables", 18, "Paper lanterns to hang", 20, "Frosting that fades from plum to peach"],
  "painted-brunch": ["Peach, butter yellow and green", "A long table, citrus and flowers.", "Lemons and flowers for the tables", 25, "Linen or paper runners", 15, "Candied citrus on top"],
  "print-cocktails": ["Emerald, gold and blush", "A bar cart, good glasses and small plates. It works with no alcohol too.", "Citrus and gold paper for the tables", 18, "Gold foil curtain for behind the bar", 12, "Citrus on top"],
  "painted-evening": ["Navy, gold and cream", "String lights and one long table.", "Battery lights and greenery for the tables", 25, "String lights", 20, "Fresh fruit on top"],
  "paper-city": ["Violet, pink and gold", "A skyline at night, with the lamps turned low.", "Gold paper stars for the tables", 10, "Paper buildings and stars to hang", 14, "Gold stars on top"],
  "painted-books": ["Navy, green and brown", "Stacks of books, soft chairs and lamps.", "Stacks of books and greenery", 12, "Paper book pages to hang", 8, "A cake that looks like a book"],
  "painted-winter": ["Deep blue, white and pine", "A cabin, pine trees and snow.", "Pine branches and pinecones", 18, "Paper snowflakes to hang", 8, "White frosting and a little pine tree"],
  "painted-aurora": ["Navy, mint and white", "Northern lights, with mint and blue lamps.", "Battery lights under white cloth", 18, "Mint and blue streamers to hang", 10, "Frosting in mint and blue swirls"],
  "painted-meadow": ["Blue, mint and yellow", "Wildflowers and blue sky.", "Wildflowers in jars", 25, "Paper flowers and grass to hang", 12, "Sugar wildflowers on top"],
  "print-desert": ["Coral, plum and sand", "Cactus, warm colors and a low sun.", "Small potted cactuses, out of reach of little ones", 25, "Paper suns and cactuses to hang", 10, "A frosting cactus on top"],
  "paper-balloons": ["Sky blue, green and white", "Paper balloons over the hills.", "Small baskets and paper clouds", 12, "Paper balloons to hang", 12, "Paper balloons on top"],
  "print-garden": ["Blush, green and cream", "Hills, tulips and spring colors.", "Tulips in jars", 30, "Paper tulips to hang", 12, "Sugar tulips on top"],
  "print-evening": ["Gold, purple and navy", "Supper outside as the sun goes down.", "Gold runners and sunflowers", 28, "String lights", 20, "Gold frosting"],
  "print-haunted": ["Orange, purple and black", "Pumpkins, bats and a crooked house.", "Small pumpkins for the tables", 18, "Paper bats to hang", 8, "A frosting ghost on top"],
  "paper-winter": ["Pale blue, white and lilac", "Paper snow and quiet winter colors.", "White branches and paper snow", 16, "Paper snowflakes to hang", 8, "Paper snowflakes on top"],
  "print-winter": ["Red, white and navy", "A red house in the snow.", "Red ribbon and pine branches", 18, "Paper houses and snowflakes to hang", 10, "A little red house on top"],
  "painted-night": ["Midnight blue, lilac and silver", "A lake under the stars.", "Battery lights and silver stars", 15, "Paper stars to hang", 10, "Dark blue frosting and stars"],
  "painted-sea": ["Blue, white and sand", "A lighthouse, sails and rope.", "Rope and paper sailboats", 12, "Paper sails to hang", 10, "A little lighthouse on top"],
  "paper-sea": ["Peach, gold and blue", "The beach as the sun sets.", "Sand and big shells in bowls", 16, "Paper suns and waves to hang", 10, "Frosting in sunset colors"],
  "print-sea": ["Blue, red and sand", "A striped umbrella and the sea.", "Striped runners and big shells", 18, "Striped paper umbrellas to hang", 12, "A paper umbrella on top"],
  "painted-autumn": ["Gold, rust and brown", "Golden leaves and warm cider.", "Leaves and small pumpkins", 18, "Strings of paper leaves", 10, "Frosting leaves on top"],
  "paper-autumn": ["Gold, orange and brown", "Cut paper leaves in warm colors.", "Paper leaves and wheat for the tables", 14, "Strings of paper leaves", 10, "Paper leaves on top"],
  "print-autumn": ["Red, gold and green", "Harvest hills, apples and pumpkins.", "Bowls of apples and small pumpkins", 20, "Strings of paper leaves", 10, "An apple cake, or apples on top"],
};

const PLAIN_SHADES: Record<string, string> = {
  sky: "Pale blue and teal",
  mint: "Mint and deep green",
  sunshine: "Soft yellow and gold",
  peach: "Peach and terracotta",
  blush: "Blush and rose",
  lavender: "Lavender and purple",
  sand: "Cream and tan",
  lagoon: "Aqua and deep teal",
  meadow: "Bright mint and forest green",
  marigold: "Marigold and brown",
  apricot: "Apricot and rust",
  rose: "Pink and wine",
  iris: "Lilac and violet",
};

const plain = (id: string, name: string, colors: string[], shades: string): ReadyTheme => ({
  id,
  name,
  scene: null,
  colors,
  shades,
  note: "Just the colors. Use what you have, and add greenery.",
  table: { label: "Flowers or greenery in these colors", estimate: 20 },
  wall: { label: "Paper garland in these colors", estimate: 10 },
  cake: "Frosting in these colors",
});

/** One set of colors and no picture, such as "color-sky". */
export const PLAIN_LOOKS: ReadyTheme[] = HEADER_COLORS.map(({ id, label, light }) =>
  plain(`color-${id}`, label, [light.pattern, light.bg, light.ink], PLAIN_SHADES[id] ?? label),
);

/** The id of a look the host named and colored. */
export const OWN_LOOK = "own";
const OWN_COLORS = ["#8fa98f", "#f3ead8", "#c8743c"];
/** The most colors a host's own look has. */
export const MOST_OWN_COLORS = 5;

function sceneLook(scene: EventScene): ReadyTheme | null {
  const words = SCENE_LOOKS[scene.id];
  if (!words) return null;
  const [shades, note, table, tableCost, wall, wallCost, cake] = words;
  return {
    id: scene.id,
    name: scene.label,
    scene: scene.id,
    colors: [scene.color, scene.wash, scene.ground],
    shades,
    note,
    table: { label: table, estimate: tableCost },
    wall: { label: wall, estimate: wallCost },
    cake,
  };
}

/** Every look with a picture, the ones that suit this kind of event first. `themes` are the kind's own. */
export function sceneLooks(themes: ReadyTheme[], occasion: HeaderOccasion): ReadyTheme[] {
  return scenesFor(occasion)
    .map((scene) => themes.find((theme) => theme.scene === scene.id) ?? sceneLook(scene))
    .filter((look): look is ReadyTheme => look !== null);
}

/** The look for an invitation's scene, or null for none. */
export function lookForScene(themes: ReadyTheme[], scene: string | null): ReadyTheme | null {
  const found = eventScene(scene);
  return found && (themes.find((theme) => theme.scene === found.id) ?? sceneLook(found));
}

const ownLook = ({ ownName, ownColors }: Partial<ReadyChoices>): ReadyTheme => ({
  ...plain(OWN_LOOK, ownName?.trim() || "Your own look", ownColors?.length ? ownColors : OWN_COLORS, "Your colors"),
  note: "",
});

function known(themes: ReadyTheme[], id: unknown): ReadyTheme | null {
  if (typeof id !== "string") return null;
  return themes.find((theme) => theme.id === id) ?? PLAIN_LOOKS.find((look) => look.id === id) ?? lookForScene(themes, id);
}

/** The look these choices have. One this version doesn't know is the kind's first. */
export function lookOf(themes: ReadyTheme[], choices: Pick<ReadyChoices, "theme" | "ownName" | "ownColors">): ReadyTheme {
  return choices.theme === OWN_LOOK ? ownLook(choices) : (known(themes, choices.theme) ?? themes[0]);
}

/** A saved look's id, or `otherwise` for one this version doesn't know. */
export const readLook = (themes: ReadyTheme[], id: unknown, otherwise: string): string =>
  id === OWN_LOOK ? OWN_LOOK : known(themes, id) ? String(id) : otherwise;

/** Every scene has words. The tests check it. */
export const SCENES_WITH_WORDS = EVENT_SCENES.filter((scene) => SCENE_LOOKS[scene.id]).length;
