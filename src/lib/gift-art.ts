// Pictures for items with no photo. Each is a small drawing in the "ink and
// color" style: dark lines over soft color printed a little off the lines, on
// warm paper. The owner can pick one for an item (`registry_items.gift_art`).
// Without a pick, the picture is guessed from the item's name, then from its
// category, so every item without a photo shows something that fits.
//
// The website and the phone app both draw them from here, so this file only
// imports other shared files. The website puts the SVG in the page, with CSS
// variables for the colors so dark mode can change them. The app gets the
// same SVG with real colors and shows it as an image.

import { broadNamesOf, score, words } from "./item-categories.ts";

// ---------------------------------------------------------------------------
// Colors
// ---------------------------------------------------------------------------

type Family = "coral" | "rose" | "teal" | "violet" | "mint" | "sun" | "orange" | "blue";

/** Each color family's main fill and its lighter second fill, in light and dark mode. */
const FAMILIES: Record<Family, { light: [string, string]; dark: [string, string] }> = {
  coral: { light: ["#f6b8ae", "#fbe0da"], dark: ["#8e5048", "#5c3a35"] },
  rose: { light: ["#f2b0c0", "#fadbe3"], dark: ["#8a4d5e", "#583745"] },
  teal: { light: ["#a3cdd6", "#d6ebef"], dark: ["#467a85", "#30505a"] },
  violet: { light: ["#c6b9f0", "#e6dffa"], dark: ["#6d5f9e", "#463e65"] },
  mint: { light: ["#9fd9c5", "#d2efe4"], dark: ["#437f6d", "#2f5249"] },
  sun: { light: ["#f0d986", "#f8edc0"], dark: ["#8a7838", "#5a4f2c"] },
  orange: { light: ["#f5c49a", "#fbe3cc"], dark: ["#90623f", "#5d4230"] },
  blue: { light: ["#afcbee", "#dae7f8"], dark: ["#4f6e98", "#36475f"] },
};

/** The paper behind the drawing and the color of its lines. */
const PAPER = { light: "#fbf7ef", dark: "#2b2421" } as const;
const INK = { light: "#3b4a50", dark: "#e7e1d6" } as const;

export type GiftArtMode = "light" | "dark";

/** The colors a picture is drawn with. */
export interface GiftArtColors {
  paper: string;
  ink: string;
  main: string;
  soft: string;
}

// ---------------------------------------------------------------------------
// Drawings
//
// Each drawing is a list of shapes in a 100 by 100 box. A shape's role says
// how it's drawn:
//   a: filled with the main color, outlined in ink
//   b: filled with the soft color, outlined in ink
//   l: outlined in ink only, like a label
//   d: ink, filled, or a line when it has `line`
//   p: a small ink dot
// `line` draws the shape as a line of that width instead of filling it.
// ---------------------------------------------------------------------------

type Role = "a" | "b" | "l" | "d" | "p";
type Shape =
  | { el: "path"; d: string; role: Role; line?: number; t?: string }
  | { el: "rect"; x: number; y: number; w: number; h: number; rx?: number; role: Role; line?: number; t?: string }
  | { el: "circle"; cx: number; cy: number; r: number; role: Role; line?: number; t?: string }
  | { el: "ellipse"; cx: number; cy: number; rx: number; ry: number; role: Role; line?: number; t?: string };

const path = (d: string, role: Role, line?: number, t?: string): Shape => ({ el: "path", d, role, line, t });
const rect = (x: number, y: number, w: number, h: number, rx: number, role: Role, t?: string): Shape => ({ el: "rect", x, y, w, h, rx, role, t });
const circle = (cx: number, cy: number, r: number, role: Role, line?: number): Shape => ({ el: "circle", cx, cy, r, role, line });
const ellipse = (cx: number, cy: number, rx: number, ry: number, role: Role, t?: string): Shape => ({ el: "ellipse", cx, cy, rx, ry, role, t });
const ink = (d: string) => path(d, "d", 2.4);

interface Art {
  /** What the picker calls it. */
  label: string;
  family: Family;
  shapes: Shape[];
  /** Words and phrases in an item's name that point to this picture. */
  words: string[];
}

const ART = {
  gift: {
    label: "Present",
    family: "teal",
    shapes: [
      rect(24, 44, 52, 34, 3, "a"),
      rect(20, 34, 60, 12, 3, "a"),
      rect(46, 34, 8, 44, 0, "b"),
      path("M50 34 C 40 18 28 26 40 34 Z", "b"),
      path("M50 34 C 60 18 72 26 60 34 Z", "b"),
    ],
    words: ["gift", "present", "surprise", "gift basket", "keepsake", "surprise us", "anything"],
  },
  shirt: {
    label: "Clothes",
    family: "rose",
    shapes: [
      path("M37 22 L20 31 L26 46 L34 43 L34 78 L66 78 L66 43 L74 46 L80 31 L63 22 Q50 33 37 22 Z", "a"),
      rect(34, 54, 32, 6, 0, "b"),
      rect(34, 64, 32, 6, 0, "b"),
    ],
    words: [
      "shirt", "t-shirt", "tee", "sweater", "jumper", "hoodie", "sweatshirt", "cardigan", "jacket", "coat", "dress",
      "pants", "jeans", "leggings", "skirt", "pajamas", "pajama", "pjs", "top", "blouse", "clothes", "clothing",
      "socks", "scarf", "hat", "beanie", "gloves", "mittens", "robe", "vest", "shorts", "outfit", "fleece",
    ],
  },
  onesie: {
    label: "Baby clothes",
    family: "mint",
    shapes: [
      path("M38 22 Q50 31 62 22 L76 30 L72 42 L64 40 L64 64 Q64 78 56 80 L56 75 Q50 71 44 75 L44 80 Q36 78 36 64 L36 40 L28 42 L24 30 Z", "a"),
      path("M50 62 C 47 57 40 59 43 64 L50 70 L57 64 C 60 59 53 57 50 62 Z", "b"),
    ],
    words: ["onesie", "bodysuit", "romper", "sleeper", "footie", "footed", "baby clothes", "newborn outfit", "snowsuit"],
  },
  shoe: {
    label: "Shoes",
    family: "blue",
    shapes: [
      path("M18 68 L20 42 Q27 40 32 46 Q40 56 54 56 L72 58 Q82 60 82 68 Z", "a"),
      rect(16, 66, 68, 9, 4, "b"),
      ink("M34 50 L41 45"),
      ink("M40 54 L47 49"),
    ],
    words: ["shoes", "shoe", "sneakers", "sneaker", "boots", "boot", "sandals", "slippers", "trainers", "heels", "loafers", "booties", "cleats"],
  },
  ring: {
    label: "Jewelry",
    family: "violet",
    shapes: [
      circle(50, 60, 18, "a", 6),
      path("M41 34 L50 24 L59 34 L50 45 Z", "b"),
      ink("M41 34 H59"),
    ],
    words: ["jewelry", "jewellery", "ring", "necklace", "bracelet", "earrings", "earring", "pendant", "charm", "locket", "anklet", "brooch", "cufflinks"],
  },
  watch: {
    label: "Watch",
    family: "teal",
    shapes: [
      rect(42, 16, 16, 22, 3, "b"),
      rect(42, 62, 16, 22, 3, "b"),
      circle(50, 50, 16, "a"),
      circle(50, 50, 11, "l"),
      ink("M50 50 V43"),
      ink("M50 50 L55 53"),
    ],
    words: ["watch", "smartwatch", "smart watch", "apple watch", "fitness tracker", "fitbit", "garmin"],
  },
  bag: {
    label: "Bag",
    family: "coral",
    shapes: [
      path("M38 42 V36 a12 12 0 0 1 24 0 V42", "a", 4),
      path("M24 42 H76 L72 78 H28 Z", "a"),
      rect(45, 50, 10, 7, 1.5, "b"),
    ],
    words: ["bag", "handbag", "purse", "tote", "backpack", "wallet", "clutch", "crossbody", "belt bag", "diaper bag", "lunch box"],
  },
  bottle: {
    label: "Beauty",
    family: "rose",
    shapes: [
      rect(44, 34, 12, 10, 1.5, "b"),
      path("M47 34 V26 H62", "d", 2.4),
      rect(34, 44, 32, 36, 8, "a"),
      rect(40, 56, 20, 12, 2, "l"),
    ],
    words: [
      "perfume", "cologne", "fragrance", "lotion", "serum", "skincare", "skin care", "moisturizer", "cleanser", "shampoo",
      "conditioner", "soap", "body wash", "makeup", "lipstick", "mascara", "nail polish", "cream", "beauty", "sunscreen",
    ],
  },
  mug: {
    label: "Coffee and tea",
    family: "coral",
    shapes: [
      path("M64 44 h3 a8 8 0 0 1 0 16 h-3", "a", 6),
      path("M30 38 h34 v26 a10 10 0 0 1 -10 10 h-14 a10 10 0 0 1 -10 -10 z", "a"),
      rect(30, 48, 34, 7, 0, "b"),
      ink("M41 31 q-3 -4 0 -7 q3 -4 0 -7"),
      ink("M52 31 q-3 -4 0 -7 q3 -4 0 -7"),
    ],
    words: ["mug", "mugs", "cup", "coffee", "tea", "espresso", "latte", "kettle", "teapot", "french press", "pour over", "tumbler", "travel mug"],
  },
  wine: {
    label: "Drinks",
    family: "violet",
    shapes: [
      path("M28 80 V46 Q28 38 34 34 V18 H42 V34 Q48 38 48 46 V80 Z", "a"),
      rect(28, 54, 20, 14, 0, "b"),
      path("M58 44 H78 Q78 60 68 62 Q58 60 58 44 Z", "b"),
      ink("M68 62 V78"),
      ink("M61 79 H75"),
    ],
    words: [
      "wine", "champagne", "prosecco", "whiskey", "whisky", "bourbon", "scotch", "beer", "cocktail", "cocktails", "decanter",
      "wine glasses", "gin", "vodka", "rum", "tequila", "sake", "bar cart", "bar set", "shaker",
    ],
  },
  cupcake: {
    label: "Treats",
    family: "rose",
    shapes: [
      path("M30 54 H70 L64 80 H36 Z", "a"),
      path("M28 55 Q24 42 38 40 Q40 28 50 28 Q60 28 62 40 Q76 42 72 55 Z", "b"),
      circle(50, 23, 5, "a"),
      ink("M42 58 L44 78"),
      ink("M50 58 V78"),
      ink("M58 58 L56 78"),
    ],
    words: [
      "cake", "cupcake", "cupcakes", "cookies", "cookie", "chocolate", "chocolates", "candy", "baking", "snacks", "treats",
      "sweets", "dessert", "bakeware", "food", "snack", "macarons", "donut", "donuts",
    ],
  },
  dice: {
    label: "Games",
    family: "blue",
    shapes: [
      rect(48, 26, 28, 28, 6, "b", "rotate(14 62 40)"),
      { el: "circle", cx: 56, cy: 34, r: 2.6, role: "p", t: "rotate(14 62 40)" },
      { el: "circle", cx: 68, cy: 46, r: 2.6, role: "p", t: "rotate(14 62 40)" },
      rect(22, 40, 34, 34, 7, "a", "rotate(-10 39 57)"),
      { el: "circle", cx: 31, cy: 49, r: 3, role: "p", t: "rotate(-10 39 57)" },
      { el: "circle", cx: 39, cy: 57, r: 3, role: "p", t: "rotate(-10 39 57)" },
      { el: "circle", cx: 47, cy: 65, r: 3, role: "p", t: "rotate(-10 39 57)" },
    ],
    words: ["game", "games", "board game", "card game", "puzzle", "jigsaw", "dice", "chess", "checkers", "trivia", "uno", "catan"],
  },
  controller: {
    label: "Video games",
    family: "violet",
    shapes: [
      path("M30 40 H70 Q82 40 84 56 Q86 72 76 72 Q70 72 66 64 H34 Q30 72 24 72 Q14 72 16 56 Q18 40 30 40 Z", "a"),
      ink("M30 50 V60"),
      ink("M25 55 H35"),
      circle(66, 51, 2.6, "p"),
      circle(72, 57, 2.6, "p"),
    ],
    words: ["video game", "video games", "nintendo", "switch", "playstation", "ps5", "ps4", "xbox", "controller", "console", "gaming", "steam deck"],
  },
  teddy: {
    label: "Stuffed animal",
    family: "orange",
    shapes: [
      path("M29 33 A8 8 0 1 1 40 25", "a"),
      path("M60 25 A8 8 0 1 1 71 33", "a"),
      ellipse(50, 68, 18, 13, "a"),
      circle(50, 40, 16, "a"),
      ellipse(50, 46, 8, 5.5, "b"),
      ellipse(50, 70, 9, 7, "b"),
      circle(43, 37, 2.2, "p"),
      circle(57, 37, 2.2, "p"),
      circle(50, 44, 2.2, "p"),
    ],
    words: ["teddy", "teddy bear", "bear", "plush", "plushie", "stuffed animal", "stuffie", "jellycat", "lovey", "doll", "bunny", "squishmallow"],
  },
  blocks: {
    label: "Toys",
    family: "sun",
    shapes: [
      rect(22, 52, 26, 26, 3, "a"),
      rect(52, 52, 26, 26, 3, "b"),
      rect(37, 24, 26, 26, 3, "b"),
      ink("M29 72 L35 58 L41 72 M31.5 67 H38.5"),
      ink("M61 58 V72 H66 a3.5 3.5 0 0 0 0 -7 H61 M61 58 H65 a3.5 3.5 0 0 1 0 7"),
      ink("M55 31 a7 7 0 1 0 0 12"),
    ],
    words: ["toy", "toys", "blocks", "lego", "building", "stacking", "rattle", "teether", "activity", "play mat", "playset", "magna tiles", "wooden"],
  },
  book: {
    label: "Book",
    family: "teal",
    shapes: [
      rect(28, 20, 44, 58, 4, "a"),
      rect(28, 20, 9, 58, 3, "d"),
      rect(45, 32, 20, 12, 2, "l"),
      path("M58 74 v12 l4 -3 l4 3 v-12 z", "b"),
    ],
    words: ["book", "books", "novel", "hardcover", "paperback", "board book", "cookbook", "series", "box set", "audiobook"],
  },
  headphones: {
    label: "Headphones",
    family: "violet",
    shapes: [
      path("M27 60 v-10 a23 23 0 0 1 46 0 v10", "d", 2.6),
      rect(19, 52, 15, 24, 7, "a"),
      rect(66, 52, 15, 24, 7, "a"),
      rect(31, 56, 6, 16, 3, "b"),
      rect(63, 56, 6, 16, 3, "b"),
    ],
    words: ["headphones", "headphone", "earbuds", "airpods", "speaker", "headset", "earphones", "bluetooth speaker", "sonos", "beats"],
  },
  laptop: {
    label: "Tech",
    family: "blue",
    shapes: [
      rect(26, 26, 48, 36, 3, "a"),
      rect(31, 31, 38, 26, 1, "l"),
      path("M18 66 H82 L78 74 H22 Z", "b"),
    ],
    words: [
      "laptop", "computer", "tablet", "ipad", "monitor", "keyboard", "mouse", "phone", "iphone", "charger", "kindle",
      "e reader", "macbook", "chromebook", "electronics", "tech", "gadget", "smart home", "alexa", "echo",
    ],
  },
  camera: {
    label: "Camera",
    family: "teal",
    shapes: [
      path("M36 36 L40 28 H56 L60 36", "a"),
      rect(20, 36, 60, 40, 6, "a"),
      circle(50, 56, 13, "b"),
      circle(50, 56, 6, "l"),
      rect(66, 42, 8, 5, 1, "l"),
    ],
    words: ["camera", "polaroid", "instax", "lens", "gopro", "film camera", "photo printer", "tripod", "baby monitor", "video monitor", "nanit", "owlet"],
  },
  pot: {
    label: "Kitchen",
    family: "orange",
    shapes: [
      path("M24 54 H15", "a", 5),
      path("M76 54 H85", "a", 5),
      path("M24 46 H76 V68 Q76 78 66 78 H34 Q24 78 24 68 Z", "a"),
      path("M22 46 Q50 28 78 46 Z", "b"),
      circle(50, 33, 4, "b"),
    ],
    words: [
      "pot", "pots", "pan", "pans", "skillet", "dutch oven", "cookware", "knife", "knives", "cutting board", "blender",
      "mixer", "stand mixer", "air fryer", "instant pot", "kitchen", "utensils", "baking dish", "casserole", "toaster", "le creuset",
    ],
  },
  candle: {
    label: "Candle",
    family: "sun",
    shapes: [
      path("M50 18 C 56 26 56 32 50 34 C 44 32 44 26 50 18 Z", "b"),
      ink("M50 34 V40"),
      rect(32, 40, 36, 38, 5, "a"),
      rect(32, 54, 36, 12, 0, "l"),
    ],
    words: ["candle", "candles", "diffuser", "incense", "wax melt", "wax melts", "candle holder"],
  },
  plant: {
    label: "Plant",
    family: "mint",
    shapes: [
      path("M50 56 C 49 41 42 30 28 27 C 28 43 37 54 50 56 Z", "a"),
      path("M50 56 C 51 37 59 25 73 22 C 73 41 64 53 50 56 Z", "a"),
      path("M50 56 C 50 46 46 38 38 34", "d", 2),
      path("M50 56 C 51 44 56 35 64 30", "d", 2),
      path("M35 62 h30 l-4 18 h-22 z", "b"),
      rect(32, 55, 36, 8, 2, "b"),
    ],
    words: [
      "plant", "plants", "succulent", "succulents", "flowers", "flower", "bouquet", "seeds", "planter", "garden", "gardening",
      "tree", "terrarium", "monstera", "orchid", "houseplant", "watering can", "herb",
    ],
  },
  ball: {
    label: "Sports",
    family: "orange",
    shapes: [
      circle(50, 52, 26, "a"),
      ink("M24 52 H76"),
      ink("M50 26 V78"),
      ink("M32 33 Q44 52 32 71"),
      ink("M68 33 Q56 52 68 71"),
    ],
    words: ["ball", "basketball", "soccer", "football", "baseball", "softball", "tennis", "golf", "volleyball", "sports", "frisbee", "pickleball", "glove", "bat"],
  },
  dumbbell: {
    label: "Fitness",
    family: "blue",
    shapes: [
      rect(32, 48, 36, 6, 2, "b"),
      rect(14, 42, 8, 18, 2, "a"),
      rect(78, 42, 8, 18, 2, "a"),
      rect(22, 36, 10, 30, 3, "a"),
      rect(68, 36, 10, 30, 3, "a"),
    ],
    words: ["dumbbell", "dumbbells", "weights", "kettlebell", "yoga mat", "yoga", "gym", "fitness", "workout", "resistance band", "peloton", "foam roller", "jump rope"],
  },
  bike: {
    label: "Bike",
    family: "mint",
    shapes: [
      circle(29, 62, 14, "a", 4),
      circle(71, 62, 14, "a", 4),
      ink("M29 62 L43 42 H63 L71 62 M43 42 L50 62 L63 42 M29 62 H50"),
      ink("M38 36 H48 M43 36 V42"),
      ink("M63 42 L60 34 H67"),
    ],
    words: ["bike", "bicycle", "scooter", "helmet", "balance bike", "tricycle", "trike", "skateboard", "roller skates", "cycling"],
  },
  palette: {
    label: "Art supplies",
    family: "sun",
    shapes: [
      path("M50 22 C 28 22 18 38 20 54 C 22 70 36 80 50 78 C 58 77 58 70 54 66 C 50 62 54 56 62 58 C 74 62 82 56 82 46 C 82 32 68 22 50 22 Z", "b"),
      circle(37, 38, 5, "a"),
      circle(53, 33, 5, "a"),
      circle(68, 42, 5, "a"),
      circle(32, 55, 5, "a"),
    ],
    words: [
      "paint", "paints", "paintbrush", "paintbrushes", "watercolor", "watercolors", "crayons", "markers", "sketchbook",
      "canvas", "easel", "art", "art supplies", "craft", "crafts", "yarn", "knitting", "crochet", "sewing", "clay", "embroidery", "colored pencils",
    ],
  },
  music: {
    label: "Music",
    family: "violet",
    shapes: [
      path("M44 38 L74 32 V24 L44 30 Z", "d"),
      ink("M44 66 V30"),
      ink("M74 60 V24"),
      ellipse(36, 68, 9, 7, "a", "rotate(-15 36 68)"),
      ellipse(66, 62, 9, 7, "a", "rotate(-15 66 62)"),
    ],
    words: [
      "music", "vinyl", "record", "records", "guitar", "ukulele", "piano", "instrument", "drum", "drums", "album",
      "record player", "turntable", "violin", "keyboard piano", "microphone", "karaoke",
    ],
  },
  pencil: {
    label: "Stationery",
    family: "sun",
    shapes: [
      rect(20, 20, 40, 52, 3, "l"),
      ink("M28 32 H52 M28 40 H52 M28 48 H44"),
      path("M36 74 L66 44 L74 52 L44 82 Z", "a"),
      path("M36 74 L44 82 L32 86 Z", "b"),
      path("M66 44 L70 40 Q74 36 78 40 Q82 44 78 48 L74 52 Z", "b"),
    ],
    words: ["pen", "pens", "pencil", "pencils", "notebook", "journal", "planner", "stationery", "notepad", "stickers", "desk", "office", "notecards", "calendar"],
  },
  paw: {
    label: "Pets",
    family: "orange",
    shapes: [
      path("M50 50 C 38 50 30 62 34 70 C 38 78 46 74 50 74 C 54 74 62 78 66 70 C 70 62 62 50 50 50 Z", "a"),
      ellipse(31, 46, 6, 8, "a", "rotate(-20 31 46)"),
      ellipse(43, 33, 6, 8, "a"),
      ellipse(57, 33, 6, 8, "a"),
      ellipse(69, 46, 6, 8, "a", "rotate(20 69 46)"),
    ],
    words: [
      "dog", "dogs", "cat", "cats", "pet", "pets", "puppy", "kitten", "leash", "collar", "dog bed", "cat tree",
      "pet toy", "dog toy", "cat toy", "dog treats", "litter", "chew", "harness", "kibble",
    ],
  },
  babybottle: {
    label: "Feeding",
    family: "blue",
    shapes: [
      path("M44 30 Q44 18 50 18 Q56 18 56 30 Z", "b"),
      rect(37, 30, 26, 8, 2, "a"),
      rect(39, 38, 22, 42, 7, "b"),
      ink("M39 50 H46 M39 58 H46 M39 66 H46"),
    ],
    words: [
      "baby bottle", "baby bottles", "bottles", "formula", "breast pump", "pump", "sippy", "sippy cup", "pacifier",
      "pacifiers", "bib", "bibs", "bottle warmer", "sterilizer", "high chair", "highchair", "nursing", "burp cloth", "burp cloths", "baby food",
    ],
  },
  stroller: {
    label: "Stroller",
    family: "mint",
    shapes: [
      path("M30 50 A22 22 0 0 1 52 28 V50 Z", "a"),
      path("M26 50 H74 Q72 66 56 66 H40 Q28 66 26 50 Z", "b"),
      ink("M74 50 L82 34 H87"),
      ink("M40 66 L36 71 M60 66 L64 71"),
      circle(35, 76, 6, "a"),
      circle(65, 76, 6, "a"),
    ],
    words: ["stroller", "car seat", "carrier", "baby carrier", "wagon", "jogging stroller", "pram", "travel system", "baby wrap", "sling"],
  },
  crib: {
    label: "Nursery",
    family: "violet",
    shapes: [
      rect(20, 60, 60, 8, 1, "b"),
      rect(20, 34, 60, 6, 2, "a"),
      ink("M34 40 V60 M44 40 V60 M56 40 V60 M66 40 V60"),
      rect(16, 28, 7, 54, 2, "a"),
      rect(77, 28, 7, 54, 2, "a"),
    ],
    words: [
      "crib", "bassinet", "bassinest", "swivel sleeper", "bedside sleeper", "mattress", "crib sheet", "crib sheets", "mobile",
      "rocker", "glider", "sound machine", "white noise", "nightlight", "night light", "dresser",
      "changing table", "pack n play", "playard", "play yard", "sleep sack", "nursery", "baby swing", "bouncer",
    ],
  },
  duck: {
    label: "Bath",
    family: "sun",
    shapes: [
      path("M24 60 Q26 52 36 50 L52 50 Q58 52 62 56 L80 50 Q80 78 52 78 Q26 78 24 60 Z", "a"),
      circle(44, 38, 12, "a"),
      path("M32 37 L22 41 L32 44 Z", "b"),
      circle(42, 35, 2.2, "p"),
      ink("M50 66 Q60 68 66 60"),
    ],
    words: ["bath", "bathtub", "bath tub", "baby bath", "towel", "towels", "hooded towel", "washcloth", "washcloths", "rubber duck", "bath toys", "bath toy"],
  },
  diaper: {
    label: "Diapers",
    family: "teal",
    shapes: [
      path("M20 40 H80 V48 Q68 50 62 62 Q57 72 50 72 Q43 72 38 62 Q32 50 20 48 Z", "b"),
      rect(20, 32, 60, 9, 3, "a"),
      rect(22, 42, 9, 6, 2, "a"),
      rect(69, 42, 9, 6, 2, "a"),
    ],
    words: ["diaper", "diapers", "wipes", "baby wipes", "diaper pail", "changing pad", "diaper cream", "nappy", "nappies", "potty"],
  },
  suitcase: {
    label: "Travel",
    family: "coral",
    shapes: [
      path("M40 36 V28 Q40 24 44 24 H56 Q60 24 60 28 V36", "d", 2.4),
      rect(22, 36, 56, 40, 6, "a"),
      rect(34, 36, 6, 40, 0, "b"),
      rect(60, 36, 6, 40, 0, "b"),
      circle(32, 80, 3, "p"),
      circle(68, 80, 3, "p"),
    ],
    words: ["suitcase", "luggage", "carry on", "duffel", "duffle", "travel", "packing cubes", "weekender", "passport", "travel pillow"],
  },
  ticket: {
    label: "Experience",
    family: "rose",
    shapes: [
      path("M20 34 H80 V44 A6 6 0 0 0 80 56 V66 H20 V56 A6 6 0 0 0 20 44 Z", "a", undefined, "rotate(-8 50 50)"),
      path("M41 41 L43.5 47 L50 47.5 L45 51.5 L46.5 58 L41 54.5 L35.5 58 L37 51.5 L32 47.5 L38.5 47 Z", "b", undefined, "rotate(-8 50 50)"),
      { el: "circle", cx: 63, cy: 39, r: 1.5, role: "p", t: "rotate(-8 50 50)" },
      { el: "circle", cx: 63, cy: 46, r: 1.5, role: "p", t: "rotate(-8 50 50)" },
      { el: "circle", cx: 63, cy: 54, r: 1.5, role: "p", t: "rotate(-8 50 50)" },
      { el: "circle", cx: 63, cy: 61, r: 1.5, role: "p", t: "rotate(-8 50 50)" },
    ],
    words: [
      "ticket", "tickets", "concert", "show", "experience", "experiences", "class", "classes", "lesson", "lessons", "museum",
      "membership", "date night", "spa day", "massage", "theater", "theatre", "workshop", "zoo", "aquarium", "trip",
    ],
  },
  card: {
    label: "Gift card",
    family: "teal",
    shapes: [
      rect(18, 30, 64, 42, 5, "a", "rotate(-6 50 51)"),
      rect(60, 30, 7, 42, 0, "b", "rotate(-6 50 51)"),
      { el: "path", d: "M26 60 H44 M26 66 H38", role: "d", line: 2.4, t: "rotate(-6 50 51)" },
    ],
    words: ["gift card", "gift cards", "gift certificate", "egift", "e gift", "voucher", "cash", "money", "fund"],
  },
  blanket: {
    label: "Blanket",
    family: "coral",
    shapes: [
      rect(24, 28, 52, 15, 5, "a"),
      rect(20, 45, 60, 15, 5, "b"),
      rect(24, 62, 52, 15, 5, "a"),
      ink("M31 35.5 H69"),
      ink("M28 52.5 H72"),
      ink("M31 69.5 H69"),
    ],
    words: [
      "blanket", "blankets", "throw", "throw blanket", "quilt", "swaddle", "swaddles", "muslin", "baby blanket",
      "sheets", "bedding", "duvet", "comforter", "weighted blanket",
    ],
  },
  lamp: {
    label: "Home",
    family: "sun",
    shapes: [
      ink("M50 50 V73"),
      ink("M62 50 V58"),
      path("M36 26 H64 L72 50 H28 Z", "a"),
      path("M35 79 Q35 72 50 72 Q65 72 65 79 Z", "b"),
    ],
    words: [
      "lamp", "light", "lighting", "pillow", "pillows", "rug", "vase", "frame", "picture frame",
      "decor", "home decor", "chair", "furniture", "mirror", "clock", "home",
    ],
  },
  heart: {
    label: "With love",
    family: "rose",
    shapes: [
      path("M50 76 C 20 58 20 34 36 30 C 44 28 48 34 50 38 C 52 34 56 28 64 30 C 80 34 80 58 50 76 Z", "a"),
      ink("M33 44 Q33 37 40 36"),
    ],
    words: ["maternity", "postpartum", "pregnancy", "nursing bra", "belly band", "mama", "self care", "love", "valentine"],
  },
  firstaid: {
    label: "Health",
    family: "coral",
    shapes: [
      path("M42 36 V30 H58 V36", "d", 2.4),
      rect(24, 36, 52, 40, 5, "a"),
      path("M46 45 H54 V52 H61 V60 H54 V67 H46 V60 H39 V52 H46 Z", "b"),
    ],
    words: [
      "thermometer", "first aid", "medicine", "humidifier", "vitamins", "vitamin", "aspirator", "safety", "baby gate",
      "outlet covers", "health", "nail clippers", "grooming kit", "heating pad", "massager",
    ],
  },
} satisfies Record<string, Art>;

export type GiftArtKey = keyof typeof ART;

/** Every picture, in the order the picker shows them. */
export const GIFT_ART_KEYS = Object.keys(ART) as GiftArtKey[];

/** What the picker calls a picture. */
export function giftArtLabel(key: GiftArtKey): string {
  return ART[key].label;
}

/** A saved or sent picture's key, or null when it isn't one of ours. */
export function readGiftArt(raw: unknown): GiftArtKey | null {
  return typeof raw === "string" && Object.prototype.hasOwnProperty.call(ART, raw) ? (raw as GiftArtKey) : null;
}

/**
 * The column to save from a form's `giftArt` field: a picture's key, or null
 * for no pick (the guess). Nothing when the form didn't send the field, as
 * older app builds don't, so a saved pick stays.
 */
export function giftArtColumn(raw: unknown): { gift_art?: GiftArtKey | null } {
  if (raw === null || raw === undefined) return {};
  return { gift_art: readGiftArt(raw) };
}

// ---------------------------------------------------------------------------
// Guessing
// ---------------------------------------------------------------------------

/** The picture for each broad category in src/lib/item-categories.ts. */
const BROAD_DEFAULTS: Record<string, GiftArtKey> = {
  Clothing: "shirt",
  "Jewelry & Accessories": "ring",
  Beauty: "bottle",
  "Food & Drink": "mug",
  Games: "dice",
  Toys: "teddy",
  Books: "book",
  Electronics: "laptop",
  "Home & Kitchen": "lamp",
  "Garden & Outdoor": "plant",
  "Sports & Fitness": "ball",
  "Health & Wellness": "firstaid",
  "Arts & Crafts": "palette",
  Music: "music",
  "Office & Stationery": "pencil",
  Pets: "paw",
  Baby: "onesie",
  Travel: "suitcase",
  "Gift Cards & Experiences": "ticket",
};

/** The picture for each of a baby registry's starting categories. */
const BABY_DEFAULTS: Record<string, GiftArtKey> = {
  "nursery & sleep": "crib",
  feeding: "babybottle",
  diapering: "diaper",
  "gear & travel": "stroller",
  bath: "duck",
  clothing: "onesie",
  "health & safety": "firstaid",
  "toys & books": "teddy",
  "maternity & postpartum": "heart",
  "gifts & extras": "gift",
};

/** The picture whose words best match the text, or null when none do. Ties go to the first. */
function bestMatch(text: string): GiftArtKey | null {
  const plain = words(text);
  let best: GiftArtKey | null = null;
  let bestScore = 0;
  for (const key of GIFT_ART_KEYS) {
    const s = score(plain, ART[key].words);
    if (s > bestScore) {
      best = key;
      bestScore = s;
    }
  }
  return best;
}

/**
 * The picture that fits an item best: from its name first, then its
 * category: a baby registry's or broad category's own picture when the name
 * is one of those, then the words in the name, then the broad category the
 * name stands for. A present when nothing fits.
 */
export function guessGiftArt({ title, categoryName }: { title: string; categoryName?: string | null }): GiftArtKey {
  const fromTitle = bestMatch(title);
  if (fromTitle) return fromTitle;
  if (categoryName) {
    const key = categoryName.trim().toLowerCase();
    const named = BABY_DEFAULTS[key] ?? Object.entries(BROAD_DEFAULTS).find(([name]) => name.toLowerCase() === key)?.[1];
    if (named) return named;
    const fromName = bestMatch(categoryName);
    if (fromName) return fromName;
    for (const broad of broadNamesOf(categoryName)) {
      if (BROAD_DEFAULTS[broad]) return BROAD_DEFAULTS[broad];
    }
  }
  return "gift";
}

/** The picture to show for an item: the one its owner picked, or a guess. */
export function giftArtFor(item: { gift_art?: string | null; title: string; categoryName?: string | null }): GiftArtKey {
  return readGiftArt(item.gift_art) ?? guessGiftArt(item);
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

/** The colors a picture is drawn with in light or dark mode. */
export function giftArtColors(key: GiftArtKey, mode: GiftArtMode): GiftArtColors {
  const [main, soft] = FAMILIES[ART[key].family][mode];
  return { paper: PAPER[mode], ink: INK[mode], main, soft };
}

/**
 * Colors as CSS variables, for the website: it sets --gift-art-paper,
 * --gift-art-ink, --gift-art-main and --gift-art-soft on the element around
 * the picture, so dark mode can change them.
 */
export const GIFT_ART_CSS_COLORS: GiftArtColors = {
  paper: "var(--gift-art-paper)",
  ink: "var(--gift-art-ink)",
  main: "var(--gift-art-main)",
  soft: "var(--gift-art-soft)",
};

/** How far the color sits off the ink lines, in the 100 by 100 box. */
const OFFSET = 3.5;
const LINE = 2.4;

function shapeTag(shape: Shape, paint: Record<string, string | number>): string {
  const geometry: Record<string, string | number> =
    shape.el === "path"
      ? { d: shape.d }
      : shape.el === "rect"
        ? { x: shape.x, y: shape.y, width: shape.w, height: shape.h, rx: shape.rx ?? 0 }
        : shape.el === "circle"
          ? { cx: shape.cx, cy: shape.cy, r: shape.r }
          : { cx: shape.cx, cy: shape.cy, rx: shape.rx, ry: shape.ry };
  const attrs = { ...geometry, ...paint };
  if (shape.t) attrs.transform = attrs.transform ? `${attrs.transform} ${shape.t}` : shape.t;
  return `<${shape.el} ${Object.entries(attrs)
    .map(([k, v]) => `${k}="${v}"`)
    .join(" ")}/>`;
}

/** The color under the lines: the filled shapes, moved a little off the lines. */
function colorLayer(shape: Shape, c: GiftArtColors): string {
  if (shape.role !== "a" && shape.role !== "b") return "";
  const color = shape.role === "a" ? c.main : c.soft;
  const move = `translate(${OFFSET} ${OFFSET})`;
  return shapeTag(
    shape,
    shape.line
      ? { fill: "none", stroke: color, "stroke-width": shape.line + 1.5, "stroke-linecap": "round", transform: move }
      : { fill: color, transform: move },
  );
}

/** The ink lines on top. */
function inkLayer(shape: Shape, c: GiftArtColors): string {
  if (shape.role === "p" || (shape.role === "d" && !shape.line)) return shapeTag(shape, { fill: c.ink });
  return shapeTag(shape, {
    fill: "none",
    stroke: c.ink,
    "stroke-width": shape.role === "d" ? (shape.line ?? LINE) : LINE,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  });
}

/** The shapes of a picture, to go inside an <svg viewBox="0 0 100 100">. The paper isn't drawn. */
export function giftArtShapes(key: GiftArtKey, colors: GiftArtColors): string {
  const shapes = ART[key].shapes;
  return shapes.map((s) => colorLayer(s, colors)).join("") + shapes.map((s) => inkLayer(s, colors)).join("");
}

/**
 * A whole picture as an SVG file, for an image. `wide` draws the paper wider
 * than tall by that ratio, with the drawing in the middle, for a box that's
 * wider than it is tall.
 */
export function giftArtSvg(key: GiftArtKey, mode: GiftArtMode, { wide = 1 }: { wide?: number } = {}): string {
  const colors = giftArtColors(key, mode);
  const width = 100 * wide;
  const left = -(width - 100) / 2;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${left} 0 ${width} 100">` +
    `<rect x="${left}" y="0" width="${width}" height="100" fill="${colors.paper}"/>` +
    giftArtShapes(key, colors) +
    `</svg>`
  );
}
