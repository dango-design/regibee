// Real products for some baby checklist entries (src/lib/checklist-data.ts),
// shown when an owner adds the entry: a few points on what to think about
// when choosing one, and two or three popular products to add in one tap.
// The website's checklist page and the phone app's both show them.
//
// Only entries where people compare brands have picks, such as car seats and
// strollers. Simple supplies like washcloths have none: the owner adds the
// entry, and guests choose one.
//
// How the picks were chosen: from the 2025–2026 guides of Babylist, Lucie's
// List, BabyGearLab, NBC Select and others, and from Consumer Reports'
// ratings, read with a member account. Most picks are recommended by more
// than one of them. The comment above each pick names them. Each pick had no
// open CPSC or NHTSA recall when checked. The text is our own. Consumer
// Reports doesn't allow its name or ratings in product promotion, so never
// show either in the app.
//
// Products change, go out of stock and get recalled, so check every pick
// again when PICKS_CHECKED is more than three months old. In between, a weekly
// job looks for dead links and new recalls (scripts/checklist-picks/check.mts).
//
// No imports but types, so the phone app and Node's test runner can load it.

import type { ChecklistItem } from "./checklist-data.ts";

/** The month the picks, links, prices and recalls were last checked. */
export const PICKS_CHECKED = "2026-11";

export interface ChecklistPick {
  brand: string;
  /** The product's name without the brand. */
  name: string;
  /** A page where guests can buy it. Adding the pick reads this link, as if the owner pasted it. */
  url: string;
  /** A rough US price, as people see it: "$180" or "$25 for 3". */
  price: string;
  /** Who it suits, in a few words: "Small spaces: folds flat for travel". */
  goodFor: string;
}

export interface ChecklistPicks {
  /** Two or three short points on what to check when choosing one. */
  thinkAbout: string[];
  /** Two or three products, from a budget pick up. */
  picks: ChecklistPick[];
}

/**
 * By checklist entry key. The comment above each pick names the guides that
 * recommend it.
 */
export const CHECKLIST_PICKS: Record<string, ChecklistPicks> = {
  crib: {
    thinkAbout: [
      "Buy new or recent: old drop-side cribs don't meet today's rules",
      "A standard crib mattress should fit with no gaps at the sides",
      "Convertible cribs become a toddler bed, but the kit may cost extra",
    ],
    picks: [
      // Consumer Reports
      {
        brand: "Graco",
        name: "Olivia 3-in-1 Convertible Crib",
        url: "https://www.walmart.com/ip/Graco-Olivia-3-in-1-Convertible-Baby-Crib-Driftwood/5318328830",
        price: "$200",
        goodFor: "Tight budget: simple crib that converts later",
      },
      // Babylist, BabyGearLab, Lucie's List, Today's Parent
      {
        brand: "Babyletto",
        name: "Hudson 3-in-1 Convertible Crib",
        url: "https://www.target.com/p/-/A-1007159515",
        price: "$400",
        goodFor: "Most families: comes with the toddler bed kit",
      },
      // Babylist, Lucie's List
      {
        brand: "Babyletto",
        name: "Origami Mini Crib",
        url: "https://www.target.com/p/babyletto-origami-mini-portable-folding-crib-with-wheels/-/A-1007800215",
        price: "$330",
        goodFor: "Small rooms: folds flat and rolls on wheels",
      },
    ],
  },
  "crib-mattress": {
    thinkAbout: [
      "Choose firm and flat: a soft mattress is a suffocation risk",
      "It should fit snugly, with no gap wider than two fingers",
      "A waterproof or washable cover makes night accidents easier",
    ],
    picks: [
      // Babylist
      {
        brand: "Graco",
        name: "Premium Foam Crib & Toddler Mattress",
        url: "https://www.amazon.com/dp/B010S7VZI0",
        price: "$100",
        goodFor: "Tight budget: firm foam, washable cover",
      },
      // Babylist, Lucie's List
      {
        brand: "Moonlight Slumber",
        name: "Little Dreamer Crib Mattress",
        url: "https://www.amazon.com/dp/B003XT43MG",
        price: "$180",
        goodFor: "Firm baby side flips to a softer toddler side",
      },
      // Babylist, BabyGearLab, Lucie's List
      {
        brand: "Newton Baby",
        name: "Breathable 2-Stage Crib Mattress",
        url: "https://www.amazon.com/dp/B00WR958TA",
        price: "$300",
        goodFor: "Splurge: breathable core you can wash",
      },
    ],
  },
  bassinet: {
    thinkAbout: [
      "Move baby to a crib once they can roll or hit the weight limit",
      "Mesh sides let you see baby and let air through",
      "For a bedside one, check it adjusts to your bed's height",
    ],
    picks: [
      // Babylist, Consumer Reports
      {
        brand: "Chicco",
        name: "LullaGo Anywhere Portable Bassinet",
        url: "https://www.target.com/p/chicco-lullago-anywhere-le-portable-bassinet-serene/-/A-84012794",
        price: "$150",
        goodFor: "Travel and small rooms: light and folds up",
      },
      // Consumer Reports, Babylist
      {
        brand: "Maxi-Cosi",
        name: "Iora Bedside Bassinet",
        url: "https://www.target.com/p/maxi-cosi-iora-bedside-bassinet/-/A-84199167",
        price: "$250",
        goodFor: "Bedside sleeping: slides close, adjusts height",
      },
      // Babylist, The Bump, Consumer Reports
      {
        brand: "HALO",
        name: "BassiNest Swivel Sleeper 3.0",
        url: "https://www.target.com/p/halo-innovations-bassinest-swivel-sleeper-3-0/-/A-83703603",
        price: "$270",
        goodFor: "C-section recovery: swivels over your bed",
      },
    ],
  },
  swaddles: {
    thinkAbout: [
      "Stop swaddling as soon as baby shows signs of rolling",
      "Skip weighted swaddles: the AAP advises against them",
      "Zip and velcro styles are easier at 3 a.m. than a blanket",
    ],
    picks: [
      // Babylist, Reviewed, NBC Select
      {
        brand: "SwaddleMe",
        name: "Swaddle Wraps (3-pack)",
        url: "https://www.target.com/p/swaddleme-by-ingenuity-monogram-collection-swaddle-s-m-0-3-months-3pk/-/A-91348062",
        price: "$35 for 3",
        goodFor: "Budget: three easy velcro wraps",
      },
      // Babylist, Reviewed
      {
        brand: "HALO",
        name: "SleepSack Cotton Swaddle",
        url: "https://www.target.com/p/halo-sleepsack-100-cotton-swaddle/-/A-54561787",
        price: "$30",
        goodFor: "Most babies: zip sack with velcro wings",
      },
      // Babylist, NBC Select
      {
        brand: "Love to Dream",
        name: "Swaddle Up Original",
        url: "https://www.target.com/p/love-to-dream-original-swaddle-up/-/A-18788750",
        price: "$35",
        goodFor: "Babies who fight swaddles: arms stay up",
      },
    ],
  },
  "sleep-sacks": {
    thinkAbout: [
      "Use one instead of a loose blanket once swaddling ends",
      "Pick the TOG (warmth rating) that suits your room's temperature",
      "Skip weighted sleep sacks: the AAP advises against them",
    ],
    picks: [
      // Babylist, NBC Select
      {
        brand: "HALO",
        name: "SleepSack Cotton Wearable Blanket",
        url: "https://www.target.com/p/-/A-82020237",
        price: "$30",
        goodFor: "Most babies: simple light cotton sack",
      },
      // Babylist, NBC Select
      {
        brand: "Kyte Baby",
        name: "Sleep Bag 1.0 TOG",
        url: "https://www.target.com/p/-/A-81106705",
        price: "$55",
        goodFor: "Softest feel: stretchy bamboo fabric",
      },
      // Babylist, NBC Select
      {
        brand: "Woolino",
        name: "4 Season Baby Sleep Bag",
        url: "https://www.amazon.com/dp/B07S7G7JSK",
        price: "$110",
        goodFor: "One wool sack for every season, to age 2",
      },
    ],
  },
  "baby-monitor": {
    thinkAbout: [
      "Wi-Fi monitors work on your phone; others keep video in the house",
      "Some features need a paid plan after the free trial",
      "Keep the camera and its cord at least 3 feet from the crib",
    ],
    picks: [
      // Babylist, BabyGearLab
      {
        brand: "Momcozy",
        name: "Video Baby Monitor BM01",
        url: "https://www.target.com/p/-/A-91251235",
        price: "$100",
        goodFor: "No Wi-Fi: simple camera and 5-inch screen",
      },
      // Babylist, BabyGearLab
      {
        brand: "eufy",
        name: "Baby Monitor E21",
        url: "https://www.target.com/p/-/A-93284004",
        price: "$170",
        goodFor: "Screen plus phone app; works without Wi-Fi",
      },
      // Babylist, BabyGearLab, Consumer Reports
      {
        brand: "Nanit",
        name: "Pro Camera & Wall Mount",
        url: "https://www.target.com/p/nanit-pro-camera-and-wall-mount/-/A-80234658",
        price: "$290",
        goodFor: "Phone first: sleep tracking over Wi-Fi",
      },
    ],
  },
  "sound-machine": {
    thinkAbout: [
      "Set it across the room from the crib and keep the volume low",
      "Make sure it can play all night, not just on a timer",
      "A night light or app is handy but not needed",
    ],
    picks: [
      // Babylist
      {
        brand: "Yogasleep",
        name: "Dohm Classic Sound Machine",
        url: "https://www.target.com/p/dohm-classic-natural-white-noise-machine/-/A-82385639",
        price: "$50",
        goodFor: "Real fan sound; no app, no lights",
      },
      // Babylist, BabyGearLab
      {
        brand: "Hatch",
        name: "Baby Sound Machine & Night Light",
        url: "https://www.target.com/p/hatch-baby-electric-sound-machine/-/A-95220343",
        price: "$80",
        goodFor: "Sound, light and bedtime schedules in one app",
      },
      // Babylist, Pampers
      {
        brand: "Yogasleep",
        name: "Hushh 2 Portable Sound Machine",
        url: "https://www.target.com/p/yogasleep-hushh2-sound-machine/-/A-91808262",
        price: "$30",
        goodFor: "Travel and strollers: small, runs on battery",
      },
    ],
  },
  "glider-rocker": {
    thinkAbout: [
      "Sit in it if you can: arms should suit feeding and burping",
      "A recline or footrest helps on long night feeds",
      "Gliders have pinch points, so watch crawling babies and pets",
    ],
    picks: [
      // Babylist
      {
        brand: "Storkcraft",
        name: "Tuscany Glider and Ottoman",
        url: "https://www.target.com/p/-/A-1006998075",
        price: "$260",
        goodFor: "Tight budget: glider with a matching ottoman",
      },
      // Babylist
      {
        brand: "DaVinci",
        name: "Suzy Recliner and Swivel Glider",
        url: "https://www.target.com/p/-/A-1006527886",
        price: "$450",
        goodFor: "Wide seat that reclines and swivels",
      },
      // Babylist parent survey
      {
        brand: "Babyletto",
        name: "Kiwi Recliner and Swivel Glider",
        url: "https://www.target.com/p/babyletto-kiwi-recliner-and-swivel-glider/-/A-1006652466",
        price: "$650",
        goodFor: "Popular pick: quiet manual recline and swivel",
      },
    ],
  },
  bottles: {
    thinkAbout: [
      "Babies can be picky: register for one small pack to try first",
      "Start with 4–5 oz bottles and slow-flow nipples for a newborn",
      "Fewer parts mean less to scrub after every feed",
    ],
    picks: [
      // Babylist, Mommyhood101
      {
        brand: "Philips Avent",
        name: "Natural Bottles, 4 oz (3-pack)",
        url: "https://www.target.com/p/philips-avent-natural-baby-bottle-with-natural-response-nipple-blue-4oz-3pk/-/A-83273624",
        price: "$24 for 3",
        goodFor: "Wide, soft nipple and few parts to wash",
      },
      // Babylist, Mommyhood101
      {
        brand: "Dr. Brown's",
        name: "Anti-Colic Options+ Wide-Neck Bottles, 5 oz (3-pack)",
        url: "https://www.target.com/p/dr-brown-39-s-5oz-anti-colic-options-wide-neck-baby-bottle-with-level-1-slow-flow-nipple-3pk-0m/-/A-75573248",
        price: "$18 for 3",
        goodFor: "Vent to cut gas; take it out later if not needed",
      },
      // Mommyhood101, Lucie's List
      {
        brand: "Comotomo",
        name: "Silicone Bottles, 5 oz (2-pack)",
        url: "https://www.target.com/p/comotomo-silicone-baby-bottles-gen-2-yellow-2pk/-/A-95138502",
        price: "$24 for 2",
        goodFor: "Soft silicone for babies who refuse other bottles",
      },
    ],
  },
  "breast-pump": {
    thinkAbout: [
      "US health insurance often covers a pump: check before registering",
      "Flange size matters: measure so the pump fits and works well",
      "Wearables are handy but usually weaker than a plug-in pump",
    ],
    picks: [
      // Babylist, Mommyhood101
      {
        brand: "Medela",
        name: "Harmony Manual Breast Pump",
        url: "https://www.target.com/p/medela-harmony-manual-breast-pump/-/A-80126438",
        price: "$25",
        goodFor: "Low-cost hand pump for now-and-then use",
      },
      // Babylist, Mommyhood101
      {
        brand: "Spectra",
        name: "S1 Plus Double Electric Breast Pump",
        url: "https://www.target.com/p/spectra-s1-plus-portable-38-rechargeable-hospital-strength-double-electric-breast-pump/-/A-75557559",
        price: "$225",
        goodFor: "Daily pumping at home or work; built-in battery",
      },
      // Babylist, Mumsnet
      {
        brand: "Momcozy",
        name: "M5 Wearable Breast Pump",
        url: "https://www.target.com/p/momcozy-m5-double-hands-free-breast-pump-set/-/A-91954306",
        price: "$200",
        goodFor: "In-bra cups for pumping on the go",
      },
    ],
  },
  "nursing-pillow": {
    thinkAbout: [
      "For awake feeding only: never for sleep or propping a baby",
      "Firm, flat tops hold baby at breast height better than soft ones",
      "A washable cover helps: spills and spit-up happen daily",
    ],
    picks: [
      // Mommyhood101, Babylist
      {
        brand: "Boppy",
        name: "Nursing Pillow",
        url: "https://www.target.com/p/boppy-nursing-pillow-gray-beige-leaves/-/A-92156302",
        price: "$50",
        goodFor: "Classic soft C-shape for breast or bottle feeds",
      },
      // Babylist, Mommyhood101
      {
        brand: "My Brest Friend",
        name: "Deluxe Nursing Pillow",
        url: "https://www.target.com/p/my-brest-friend-deluxe-nursing-pillow/-/A-21540472",
        price: "$48",
        goodFor: "Firm wraparound pillow that buckles in place",
      },
      // Babylist, Mommyhood101
      {
        brand: "Momcozy",
        name: "Adjustable Nursing Pillow",
        url: "https://www.target.com/p/momcozy-upgraded-adjustable-nursing-pillow/-/A-94675562",
        price: "$70",
        goodFor: "Adjustable strap and big cushion for a snug fit",
      },
    ],
  },
  "high-chair": {
    thinkAbout: [
      "Check the tray and seat wipe clean: food gets everywhere",
      "Measure your kitchen: a folding chair helps in small spaces",
      "Grow-with-me chairs may need a baby seat bought separately",
    ],
    picks: [
      // Babylist, NBC Select
      {
        brand: "IKEA",
        name: "Antilop High Chair with Tray",
        url: "https://www.ikea.com/us/en/p/antilop-high-chair-with-tray-white-white-s39597517/",
        price: "$25",
        goodFor: "Very cheap, wipes clean, comes apart to travel",
      },
      // Babylist, NBC Select, Consumer Reports
      {
        brand: "Chicco",
        name: "Zest 4-in-1 Folding High Chair",
        url: "https://www.target.com/p/chicco-zest-4-in-1-folding-high-chair/-/A-93127165",
        price: "$100",
        goodFor: "Folds flat and turns into a toddler chair",
      },
      // Babylist, NBC Select
      {
        brand: "Stokke",
        name: "Tripp Trapp High Chair² with Baby Set",
        url: "https://www.target.com/p/stokke-tripp-trapp-high-chair-2/-/A-94073877",
        price: "$300",
        goodFor: "Wooden chair that grows into a kids' seat",
      },
    ],
  },
  "bottle-sterilizer": {
    thinkAbout: [
      "The CDC says sanitize daily under 2 months or if born early",
      "A dishwasher with a hot dry cycle can do the job instead",
      "Check it fits your bottles and pump parts",
    ],
    picks: [
      // Babylist
      {
        brand: "Philips Avent",
        name: "Microwave Steam Sterilizer",
        url: "https://www.target.com/p/philips-avent-microwave-steam-sterilizer/-/A-508389",
        price: "$27",
        goodFor: "Cheap, fast steam cleaning in the microwave",
      },
      // Babylist, Mommyhood101
      {
        brand: "Dr. Brown's",
        name: "All-in-One Sterilizer & Dryer",
        url: "https://www.target.com/p/dr-brown-39-s-all-in-one-sterilizer-38-dryer-for-baby-bottles-and-newborn-essentials/-/A-83848877",
        price: "$80",
        goodFor: "Steams and dries 6 bottles, no microwave needed",
      },
      // NBC Select, Mommyhood101
      {
        brand: "Baby Brezza",
        name: "Bottle Washer Pro",
        url: "https://www.target.com/p/baby-brezza-bottle-washer-pro/-/A-94269966",
        price: "$300",
        goodFor: "Washes, sterilizes and dries 4 bottles for you",
      },
    ],
  },
  "diaper-pail": {
    thinkAbout: [
      "Some pails need their own refill bags, and those costs add up",
      "Steel holds smells in better than plastic",
      "Pick one you can open with one hand while changing",
    ],
    picks: [
      // Babylist, Mommyhood101
      {
        brand: "Diaper Genie",
        name: "Classic Diaper Pail",
        url: "https://www.target.com/p/diaper-genie-classic-diaper-pail/-/A-89854014",
        price: "$28",
        goodFor: "Low price up front; uses Diaper Genie refills",
      },
      // Babylist, Mommyhood101
      {
        brand: "Ubbi",
        name: "Steel Diaper Pail",
        url: "https://www.target.com/p/ubbi-steel-diaper-pail/-/A-14253840",
        price: "$70",
        goodFor: "Steel pail that takes regular kitchen trash bags",
      },
    ],
  },
  "diaper-bag": {
    thinkAbout: [
      "A backpack keeps both hands free for the baby",
      "Look for a wipe-clean lining and a changing pad",
      "Insulated pockets keep bottles cool on longer trips",
    ],
    picks: [
      // Babylist, NBC Select
      {
        brand: "Skip Hop",
        name: "Forma Next Diaper Backpack",
        url: "https://www.target.com/p/skip-hop-forma-next-diaper-backpack/-/A-95022306",
        price: "$79",
        goodFor: "Light backpack with lots of pockets and a pad",
      },
      // NBC Select
      {
        brand: "Freshly Picked",
        name: "Classic II Diaper Bag",
        url: "https://www.target.com/p/freshly-picked-classic-ii-diaper-bag/-/A-92330352",
        price: "$180",
        goodFor: "Vegan leather; wear as backpack, crossbody or purse",
      },
    ],
  },
  "infant-car-seat": {
    thinkAbout: [
      "Check it fits your car and clicks into the stroller you want",
      "Lift it in the store: you'll carry it with your baby inside",
      "Babies often outgrow it by height first, so check both limits",
    ],
    picks: [
      // Babylist, Zola, Consumer Reports
      {
        brand: "Graco",
        name: "SnugRide SnugFit 35 DLX",
        url: "https://www.target.com/p/graco-snugride-snugfit-35-dlx-infant-car-seat-with-anti-rebound-bar-spencer/-/A-82136108",
        price: "$240",
        goodFor: "Lower price, clicks into Graco strollers",
      },
      // Babylist, Consumer Reports
      {
        brand: "Chicco",
        name: "KeyFit Max ClearTex",
        url: "https://www.target.com/p/chicco-keyfit-max-cleartex-infant-car-seat-legend/-/A-94575219",
        price: "$250",
        goodFor: "Easy to install, works with many strollers",
      },
      // Babylist, Zola, Consumer Reports
      {
        brand: "UPPAbaby",
        name: "Aria V2 Infant Car Seat",
        url: "https://www.target.com/p/uppababy-aria-v2-lightweight-infant-car-seat-evelyn/-/A-95019214",
        price: "$400",
        goodFor: "Very light to carry, clicks into UPPAbaby strollers",
      },
    ],
  },
  "convertible-car-seat": {
    thinkAbout: [
      "Check it fits rear-facing without pushing the front seat forward",
      "A higher rear-facing limit lets your child face back for longer",
      "Practice the install: you want a tight fit every time",
    ],
    picks: [
      // Babylist, BabyGearLab
      {
        brand: "Graco",
        name: "Extend2Fit 3-in-1 Car Seat",
        url: "https://www.target.com/p/graco-extend2fit-3-in-1-convertible-car-seat-cullen/-/A-94674575",
        price: "$270",
        goodFor: "Long rear-facing use at a good price",
      },
      // Babylist, BabyGearLab
      {
        brand: "Graco",
        name: "SlimFit3 LX 3-in-1 Car Seat",
        url: "https://www.target.com/p/graco-slimfit3-lx-3-in-1-convertible-car-seat-katrina/-/A-82136116",
        price: "$300",
        goodFor: "Narrow, for small cars or three seats across",
      },
      // BabyGearLab, Consumer Reports, Babylist
      {
        brand: "Chicco",
        name: "Fit360 ClearTex Rotating Car Seat",
        url: "https://www.target.com/p/chicco-fit360-cleartex-rotating-convertible-car-seat-obsidian/-/A-94371984",
        price: "$440",
        goodFor: "Turns toward the door for easier loading",
      },
    ],
  },
  "full-size-stroller": {
    thinkAbout: [
      "Check which infant car seats click in, and if you need adapters",
      "Fold it and lift it into your trunk before you decide",
      "Think about where you'll walk: curbs, gravel or tight shops",
    ],
    picks: [
      // Babylist
      {
        brand: "Graco",
        name: "Modes Pramette Stroller",
        url: "https://www.target.com/p/graco-modes-pramette-strollers-pierce/-/A-86056710",
        price: "$250",
        goodFor: "Low price, with a seat that lies flat from birth",
      },
      // Babylist, Mommyhood101, The Bump
      {
        brand: "Mockingbird",
        name: "Single-to-Double Stroller 3.0",
        url: "https://www.target.com/p/mockingbird-modular-single-to-double-full-size-stroller-3-0-oat/-/A-95018320",
        price: "$550",
        goodFor: "Room to add a second seat later",
      },
      // Babylist, BabyGearLab, The Bump, Consumer Reports
      {
        brand: "UPPAbaby",
        name: "Cruz V3 Stroller",
        url: "https://www.target.com/p/uppababy-cruz-v3-full-size-stroller-owen/-/A-95019227",
        price: "$900",
        goodFor: "Premium everyday stroller, narrower than most",
      },
    ],
  },
  "baby-carrier-wrap": {
    thinkAbout: [
      "Check the weight range: some start at birth, some need an insert",
      "Keep baby's face in view and their chin off their chest",
      "Try it on: buckles you can do up alone matter every day",
    ],
    picks: [
      // Babylist
      {
        brand: "Boba",
        name: "Wrap Baby Carrier",
        url: "https://www.target.com/p/boba-wrap-baby-carrier-gray/-/A-14634296",
        price: "$40",
        goodFor: "Low-cost stretchy wrap for newborn snuggles",
      },
      // Babylist, The Bump
      {
        brand: "Ergobaby",
        name: "Omni Deluxe Baby Carrier",
        url: "https://www.target.com/p/ergobaby-omni-deluxe-cotton-all-in-one-baby-carrier-pearl-gray/-/A-94330013",
        price: "$220",
        goodFor: "One carrier from birth to toddler, no insert",
      },
      // Babylist, Mumsnet
      {
        brand: "BabyBjörn",
        name: "Baby Carrier Harmony",
        url: "https://www.target.com/p/babybjorn-carrier-harmony-in-3d-mesh-anthracite/-/A-82675540",
        price: "$230",
        goodFor: "Cool mesh, easy front buckles, faces in or out",
      },
    ],
  },
  "play-yard": {
    thinkAbout: [
      "For sleep, use only its own flat mattress, with nothing added",
      "Check when baby outgrows it: many stop at 35 inches or 30 lbs",
      "Practice the fold at home before your first trip",
    ],
    picks: [
      // Babylist
      {
        brand: "Graco",
        name: "Pack 'n Play Portable Playard",
        url: "https://www.target.com/p/graco-pack-39-n-play-portable-playard-kolb/-/A-88374316",
        price: "$65",
        goodFor: "Lowest price, for home and car trips",
      },
      // BabyGearLab, Babylist
      {
        brand: "BabyBjörn",
        name: "Travel Crib Light",
        url: "https://www.target.com/p/babybj-214-rn-travel-crib-light-light-silver/-/A-16114551",
        price: "$220",
        goodFor: "Sets up in seconds, light to take on trips",
      },
      // Babylist, Mommyhood101
      {
        brand: "Guava Family",
        name: "Lotus Travel Crib",
        url: "https://www.amazon.com/dp/B00AKKDSNG",
        price: "$280",
        goodFor: "Backpack bag for flights, with a zip-open side",
      },
    ],
  },
  bouncer: {
    thinkAbout: [
      "For awake time only: move baby to a flat crib if they fall asleep",
      "Always use the harness, and keep it on the floor, never up high",
      "Check the weight limit: some double as a toddler seat later",
    ],
    picks: [
      // Babylist, BabyGearLab, Consumer Reports
      {
        brand: "Baby Delight",
        name: "Alpine Deluxe Portable Bouncer",
        url: "https://www.target.com/p/baby-delight-alpine-deluxe-portable-bouncer-charcoal-gray/-/A-80369217",
        price: "$80",
        goodFor: "Low price, folds flat to move room to room",
      },
      // Babylist, BabyGearLab, Consumer Reports
      {
        brand: "Ergobaby",
        name: "Evolve 3-in-1 Bouncer",
        url: "https://www.target.com/p/ergobaby-evolve-3-in-1-baby-bouncer-in-cozy-knit-cream/-/A-94821512",
        price: "$200",
        goodFor: "Newborn insert, then becomes a toddler seat",
      },
      // BabyGearLab, Babylist, The Bump, Consumer Reports
      {
        brand: "BabyBjörn",
        name: "Bouncer Balance Soft",
        url: "https://www.target.com/p/babybjorn-bouncer-soft-woven-jersey-beige/-/A-92331704",
        price: "$200",
        goodFor: "Rocks with baby's own kicks, folds flat to store",
      },
    ],
  },
  "baby-bathtub": {
    thinkAbout: [
      "Check where it fits: a sink, the big tub, or the floor",
      "A sling or support holds a newborn who can't sit up yet",
      "Mesh and seats can grow mold, so pick parts that drain and dry",
    ],
    picks: [
      // Babylist, Today's Parent, Mumsnet
      {
        brand: "Angelcare",
        name: "Baby Bath Support",
        url: "https://www.target.com/p/angelcare-baby-bath-support---gray/-/A-52972601",
        price: "$20",
        goodFor: "Newborns, when you'd rather not store a tub",
      },
      // Babylist, Reviewed
      {
        brand: "Skip Hop",
        name: "Moby Smart Sling 3-Stage Tub",
        url: "https://www.target.com/p/skip-hop-moby-smart-sling-3-stage-baby-bath-tub-white/-/A-90606364",
        price: "$40",
        goodFor: "Compact tub with a sling that adjusts as baby sits up",
      },
      // The Bump, Today's Parent, Reviewed
      {
        brand: "Fisher-Price",
        name: "4-in-1 Sling 'n Seat Tub",
        url: "https://www.amazon.com/dp/B00JBYNKWG",
        price: "$45",
        goodFor: "Roomy tub that lasts from newborn to toddler",
      },
    ],
  },
  thermometer: {
    thinkAbout: [
      "A rectal reading is the most accurate under 3 months",
      "For rectal use, pick a digital one with a short, flexible tip",
      "Ear thermometers are only reliable from 6 months on",
    ],
    picks: [
      // NBC Select, Popular Science
      {
        brand: "Vicks",
        name: "ComfortFlex Digital Thermometer",
        url: "https://www.amazon.com/dp/B0C82Z3479",
        price: "$13",
        goodFor: "One flexible-tip stick for the whole family",
      },
      // Babylist, NBC Select
      {
        brand: "Frida Baby",
        name: "Quick-Read Rectal Thermometer",
        url: "https://www.target.com/p/-/A-95053604",
        price: "$15",
        goodFor: "Newborns: a short tip made just for rectal readings",
      },
      // Babylist, NBC Select, Consumer Reports
      {
        brand: "Braun",
        name: "ThermoScan 7 Ear Thermometer",
        url: "https://www.amazon.com/dp/B07KVNC3SW",
        price: "$60",
        goodFor: "Quick ear checks once baby is 6 months or older",
      },
    ],
  },
  "nasal-aspirator": {
    thinkAbout: [
      "Loosen mucus with saline drops before you suction",
      "Check what replacement filters cost if it uses them",
      "Look for parts that come apart and wash easily",
    ],
    picks: [
      // Babylist, Mumsnet, Healthline
      {
        brand: "Frida Baby",
        name: "NoseFrida Nasal Aspirator",
        url: "https://www.target.com/p/fridababy-nosefrida-nasal-aspirator/-/A-11355332",
        price: "$15",
        goodFor: "Cheap, strong suction you control by mouth",
      },
      // Babylist, The Bump, Mumsnet
      {
        brand: "Grownsy",
        name: "Electric Nasal Aspirator",
        url: "https://www.amazon.com/dp/B08CMWHD3B",
        price: "$35",
        goodFor: "Electric suction, with no tube to suck on",
      },
      // Babylist, The Bump, Reviewed
      {
        brand: "Dr. Noze Best",
        name: "NozeBot Baby Aspirator",
        url: "https://www.target.com/p/-/A-94323905",
        price: "$120",
        goodFor: "Strongest suction, for babies who are often stuffy",
      },
    ],
  },
  humidifier: {
    thinkAbout: [
      "Choose cool mist: warm mist can burn a curious child",
      "Empty and clean it often so mold doesn't grow",
      "Distilled water cuts down on white mineral dust",
    ],
    picks: [
      // Babylist, BestReviews
      {
        brand: "Levoit",
        name: "Classic 160 Cool Mist Humidifier",
        url: "https://www.amazon.com/dp/B0C2C9NHZW",
        price: "$35",
        goodFor: "Simple, quiet and dark, at a low price",
      },
      // Babylist, Mommyhood101, Lucie's List
      {
        brand: "Crane",
        name: "4-in-1 Drop Cool Mist Humidifier",
        url: "https://www.target.com/p/-/A-82863881",
        price: "$55",
        goodFor: "Big tank, plus white noise and a night light",
      },
      // Consumer Reports, Babylist
      {
        brand: "Levoit",
        name: "Sprout Evaporative Humidifier",
        url: "https://levoit.com/products/sprout-humidifier",
        price: "$190",
        goodFor: "Nursery pick: no visible mist, quiet, with a night light",
      },
    ],
  },
  "play-gym": {
    thinkAbout: [
      "Bold black-and-white toys hold a newborn's eye best",
      "Toys that move or come off let it grow with baby",
      "A machine-washable mat makes spit-up easy to deal with",
    ],
    picks: [
      // Babylist
      {
        brand: "Fisher-Price",
        name: "Glow & Grow Kick and Play Gym",
        url: "https://www.target.com/p/fisher-price-glow-38-grow-kick-and-play-gym-blue/-/A-89409570",
        price: "$60",
        goodFor: "Light-up kick piano and toys for tummy time",
      },
      // Babylist, GoodTo
      {
        brand: "Tiny Love",
        name: "Black & White Gymini",
        url: "https://www.target.com/p/tiny-love-magical-tales-black-38-white-gymini-play-activity-gym/-/A-76152398",
        price: "$70",
        goodFor: "Newborns, with bold black-and-white toys",
      },
      // Babylist, BabyGearLab, Time
      {
        brand: "Lovevery",
        name: "The Play Gym",
        url: "https://www.target.com/p/lovevery-the-play-gym/-/A-77676766",
        price: "$150",
        goodFor: "Sturdy wood frame and play zones for the first year",
      },
    ],
  },
};

/** The entry's picks, or null when it has none. */
export function picksFor(entry: Pick<ChecklistItem, "key">): ChecklistPicks | null {
  return CHECKLIST_PICKS[entry.key] ?? null;
}

/** "UPPAbaby Vista V3": the name an added pick gets until its page is read. */
export function pickTitle(pick: Pick<ChecklistPick, "brand" | "name">): string {
  return pick.name.toLowerCase().startsWith(pick.brand.toLowerCase()) ? pick.name : `${pick.brand} ${pick.name}`;
}
