import Link from "next/link";
import {
  Baby,
  CalendarHeart,
  Cake,
  CookingPot,
  Gift,
  HandCoins,
  ListChecks,
  Mail,
  Settings,
  Shuffle,
  TreePine,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import { HeadlineStickers, LandingMotion, MarkedWords, TINT_ICONS, type LandingTint, type Sticker } from "@/components/landing-decor";
import { DEMO_STROLLER_GROUP_GIFT_TOKEN } from "@/lib/demo-group-gifts";
import { DEMO_ME, demoProfilePath } from "@/lib/demo-people";
import { groupGiftPath } from "@/lib/group-gifts";
import { cx } from "@/lib/utils/cx";

type Stop = { href: string; icon: LucideIcon; title: string; body: string };

/** One celebration to try: what Remi & Max do as hosts, and what their guests do. */
type Track = {
  id: string;
  tint: LandingTint;
  icon: LucideIcon;
  title: string;
  intro: string;
  hosts: Stop[];
  guests: Stop[];
};

const TRACKS: Track[] = [
  {
    id: "baby-shower",
    tint: "blush",
    icon: Baby,
    title: "A baby shower",
    intro: "Remi & Max are expecting. Glinda is throwing them a shower.",
    hosts: [
      {
        href: "/demo/dashboard/registry/baby",
        icon: Gift,
        title: "Manage the baby registry",
        body: "Items, gifts and suggestions.",
      },
      {
        href: "/demo/dashboard/events/baby-shower",
        icon: CalendarHeart,
        title: "Co-host the shower",
        body: "RSVPs, reminders and messages.",
      },
    ],
    guests: [
      {
        href: "/demo",
        icon: Gift,
        title: "Reserve a gift",
        body: "No account needed.",
      },
      {
        href: "/demo/e/remi-and-max-baby-shower?g=demo-s8",
        icon: Mail,
        title: "RSVP to the shower",
        body: "As Jordan.",
      },
      {
        href: groupGiftPath(DEMO_STROLLER_GROUP_GIFT_TOKEN, "/demo"),
        icon: HandCoins,
        title: "Chip in on a group gift",
        body: "Going in on the stroller.",
      },
      {
        href: "/demo/e/meals-for-remi-and-max?g=demo-mt-g4",
        icon: CookingPot,
        title: "Sign up to bring a meal",
        body: "As Oz.",
      },
    ],
  },
  {
    id: "family-christmas",
    tint: "mint",
    icon: TreePine,
    title: "A family Christmas",
    intro: "Christmas dinner with family, and a Secret Santa with friends.",
    hosts: [
      {
        href: "/demo/dashboard/events/christmas",
        icon: TreePine,
        title: "Host Christmas dinner",
        body: "Who's coming and who brings what.",
      },
      {
        href: "/demo/dashboard/events/secret-santa",
        icon: Shuffle,
        title: "Run a Secret Santa",
        body: "Draw names and keep couples apart.",
      },
      {
        href: "/demo/dashboard/registry/christmas-list",
        icon: ListChecks,
        title: "Your Christmas list",
        body: "What family has reserved.",
      },
    ],
    guests: [
      {
        href: "/demo/e/family-christmas?g=demo-c5",
        icon: Mail,
        title: "RSVP with your wishlist",
        body: "As Nessa.",
      },
      {
        href: "/demo/e/friendsmas-secret-santa?g=demo-ss2",
        icon: Shuffle,
        title: "See who you drew",
        body: "As Glinda.",
      },
      {
        href: "/demo/r/lily-and-sams-christmas-list",
        icon: Gift,
        title: "Shop the kids' list",
        body: "Lily & Sam's list.",
      },
    ],
  },
];

const MORE: Stop[] = [
  {
    href: "/demo/dashboard/registry/wishlist",
    icon: Cake,
    title: "Max's birthday wishlist",
    body: "Shown to approved followers.",
  },
  {
    href: "/demo/dashboard/following",
    icon: Users,
    title: "Follow friends' registries",
    body: "Find people.",
  },
  {
    href: "/demo/dashboard/account#follow-requests",
    icon: Settings,
    title: "Approve follow requests",
    body: "And choose what your profile shows.",
  },
  {
    href: demoProfilePath(DEMO_ME),
    icon: UserRound,
    title: "Remi & Max's profile",
    body: "Every list they share.",
  },
];

// The round icons take these in turn, as on the home page.
const MORE_TINTS: LandingTint[] = ["sunshine", "teal", "blush", "mint"];

/** A link to one place in the demo. */
function StopLink({ stop, tint }: { stop: Stop; tint: LandingTint }) {
  const Icon = stop.icon;
  return (
    <li>
      <Link
        href={stop.href}
        className="flex items-start gap-3 rounded-2xl p-2 outline-focus-ring transition-colors hover:bg-secondary focus-visible:outline-2"
      >
        <span className={cx("flex size-10 shrink-0 items-center justify-center rounded-full", TINT_ICONS[tint])}>
          <Icon aria-hidden="true" className="size-4.5" />
        </span>
        <span className="min-w-0">
          <span className="block font-semibold text-primary">{stop.title}</span>
          <span className="block text-sm text-tertiary">{stop.body}</span>
        </span>
      </Link>
    </li>
  );
}

function StopList({ heading, stops, tint }: { heading: string; stops: Stop[]; tint: LandingTint }) {
  return (
    <div>
      <h4 className="px-2 text-sm font-semibold text-tertiary">{heading}</h4>
      <ul className="mt-1.5 grid gap-1">
        {stops.map((stop) => (
          <StopLink key={stop.href} stop={stop} tint={tint} />
        ))}
      </ul>
    </div>
  );
}

// Beside the guide's headline, above its cards. At the edges until the guide is
// wide enough for them to move in.
const STICKERS: Sticker[] = [
  { src: "/hero/star-teal-left.svg", className: "top-3 left-3 w-7 -rotate-6 sm:top-6 sm:left-4 sm:w-9 lg:top-7 lg:left-[5%] lg:w-11" },
  { src: "/hero/heart-yellow.svg", className: "top-26 left-3 w-6 max-[359px]:hidden -rotate-12 [animation-delay:-2s] sm:top-28 sm:left-4 sm:w-9 lg:top-24 lg:left-[16%] lg:w-13" },
  { src: "/hero/star-teal-right.svg", className: "top-3 right-3 w-7 rotate-6 [animation-delay:-3s] sm:top-6 sm:right-4 sm:w-9 lg:top-25 lg:right-[5%] lg:w-11" },
  { src: "/hero/heart-red.svg", className: "top-26 right-3 w-6 max-[359px]:hidden rotate-12 [animation-delay:-1s] sm:top-28 sm:right-4 sm:w-9 lg:top-7 lg:right-[16%] lg:w-13" },
];

/** A white card on the guide's tint, like the home page's pictures. */
const CARD = "rounded-3xl border border-secondary bg-primary p-4 shadow-[0_8px_24px_rgba(35,27,24,0.06)] sm:p-5";

function TrackCard({ track }: { track: Track }) {
  const Icon = track.icon;
  return (
    <section aria-labelledby={`tour-${track.id}`} className={cx(CARD, "flex flex-col gap-5")}>
      <div className="flex items-start gap-4 px-2 pt-1">
        <span className={cx("flex size-12 shrink-0 items-center justify-center rounded-full", TINT_ICONS[track.tint])}>
          <Icon aria-hidden="true" className="size-5.5" />
        </span>
        <div className="min-w-0">
          <h3 id={`tour-${track.id}`} className="font-display text-xl font-semibold text-primary">
            {track.title}
          </h3>
          <p className="mt-0.5 text-sm text-tertiary">{track.intro}</p>
        </div>
      </div>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <StopList heading="As Remi & Max" stops={track.hosts} tint={track.tint} />
        <StopList heading="As a guest" stops={track.guests} tint={track.tint} />
      </div>
    </section>
  );
}

/**
 * The demo dashboard's guide: two celebrations to try, a baby shower and a
 * family Christmas, each from the hosts' side and a guest's. Then the rest.
 * It looks like the top of the home page, which links here.
 */
export function DemoTour() {
  return (
    <section aria-labelledby="demo-tour-heading" className="relative isolate overflow-hidden rounded-[1.75rem] bg-blush-50 px-4 pt-10 pb-4 sm:px-6 sm:pt-12 sm:pb-6 dark:bg-blush-300/8">
      <LandingMotion />
      <HeadlineStickers stickers={STICKERS} />
      <div className="relative text-center">
        <h2 id="demo-tour-heading" className="mx-auto max-w-60 text-3xl font-bold tracking-tight text-balance sm:max-w-none sm:text-5xl">
          Explore the <MarkedWords inline>demo</MarkedWords>
        </h2>
        <p className="mx-auto mt-4 max-w-64 text-balance text-tertiary sm:max-w-2xl sm:text-lg">
          You&apos;re Remi & Max. It&apos;s all sample data, so click anything.
        </p>
      </div>
      <div className="relative mt-8 grid gap-4 sm:mt-10 lg:grid-cols-2">
        {TRACKS.map((track) => (
          <TrackCard key={track.id} track={track} />
        ))}
        <section aria-labelledby="tour-more" className={cx(CARD, "lg:col-span-2")}>
          <h3 id="tour-more" className="px-2 pt-1 font-display text-xl font-semibold text-primary">
            More to try
          </h3>
          <ul className="mt-3 grid gap-1 sm:grid-cols-2 xl:grid-cols-4">
            {MORE.map((stop, i) => (
              <StopLink key={stop.href} stop={stop} tint={MORE_TINTS[i % MORE_TINTS.length]} />
            ))}
          </ul>
        </section>
      </div>
    </section>
  );
}
