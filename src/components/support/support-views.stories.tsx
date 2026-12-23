import type { Meta, StoryObj } from "@storybook/react";
import type { ListPageData } from "@/lib/list-page-types";
import type { EventPageData } from "@/lib/events-page-types";
import type { SupportAccount, SupportListFacts, SupportSearchResults } from "@/lib/support";
import { guestForHost } from "@/lib/events";
import { sampleEvent, sampleGuests } from "@/lib/event-sample-data";
import { SupportAccountView } from "./support-account";
import { SupportEventView } from "./support-event";
import { SupportListView } from "./support-list";
import { SupportSearch } from "./support-search";
import { SupportReports } from "./support-reports";
import { ReportHandledButton, SuspendButton } from "./support-actions";
import type { SupportReport } from "@/lib/reports-server";
import { SupportSubpage } from "./support-subpage";
import { RegistrySettingsView } from "@/components/registry-settings-view";
import { AccountSettings } from "@/components/account-settings";
import { EventForm } from "@/components/event-form";
import { SupportGroupView } from "./support-group";
import { DashboardHome, type DashboardHomeProps } from "@/components/dashboard-home";
import HomeStories, { Busy as BusyHome } from "@/components/dashboard-home.stories";
import { SupportGroupGiftView } from "./support-group-gift";
import { ChecklistManager } from "@/components/checklist-manager";
import { checklistStatus, countedEntry } from "@/lib/checklist-matching";
import type { ChecklistPageData } from "@/lib/checklist-page-types";
import type { RegistrySettingsData } from "@/lib/registry-settings-types";

// The support team's pages (/support). The data is made up. The list and
// event pages show the manager's own page under the support facts, read only.

const meta: Meta = {
  title: "Pages/Support",
  parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj;

const OWNER_ID = "00000000-0000-4000-8000-000000000001";
const LIST_ID = "00000000-0000-4000-8000-000000000002";
const GROUP_ID = "00000000-0000-4000-8000-000000000008";
const GROUP_GIFT_ID = "00000000-0000-4000-8000-000000000009";

const results: SupportSearchResults = {
  accounts: [
    { id: OWNER_ID, email: "remi@example.com", name: "Remi Chen", confirmed: true, createdAt: "2026-10-02T18:20:00Z" },
    { id: "00000000-0000-4000-8000-000000000003", email: "remi.c@example.com", name: null, confirmed: false, createdAt: "2026-11-20T09:05:00Z" },
  ],
  lists: [
    {
      id: LIST_ID,
      title: "Remi & Max's Baby Registry",
      slug: "remi-max-s-baby-registry-k7m2p9qx4tab",
      ownerId: OWNER_ID,
      ownerName: "Remi Chen",
      isPrivate: false,
      isPublic: false,
      createdAt: "2026-10-03T16:00:00Z",
    },
  ],
  events: [
    {
      id: "00000000-0000-4000-8000-00000000000a",
      title: "Welcome, Baby Chen",
      eventType: "baby_shower",
      eventDate: "2027-01-23",
      ownerId: OWNER_ID,
      ownerName: "Remi Chen",
      cancelled: false,
      createdAt: "2026-11-02T19:30:00Z",
    },
  ],
};

export const Search: Story = {
  render: () => <SupportSearch query="remi" results={results} />,
};

const account: SupportAccount = {
  id: OWNER_ID,
  email: "remi@example.com",
  name: "Remi Chen",
  profilePath: "/u/remi-chen-k7m2p9qx4t",
  confirmed: true,
  createdAt: "2026-10-02T18:20:00Z",
  lastSignInAt: "2026-11-21T22:41:00Z",
  signInMethods: ["email"],
  level: "basic",
  emailsToday: { sent: 12, limit: 50 },
  ownedLists: [
    {
      id: LIST_ID,
      title: "Remi & Max's Baby Registry",
      slug: "remi-max-s-baby-registry-k7m2p9qx4tab",
      isPrivate: false,
      isPublic: false,
      registryType: "baby",
      eventType: null,
      eventDate: "2027-02-14",
      createdAt: "2026-10-03T16:00:00Z",
      itemCount: 24,
    },
    {
      id: "00000000-0000-4000-8000-000000000004",
      title: "Remi's Christmas List",
      slug: "remi-s-christmas-list-a2b3c4d5e6f7",
      isPrivate: true,
      isPublic: false,
      registryType: "personal",
      eventType: "christmas",
      eventDate: null,
      createdAt: "2026-11-10T12:00:00Z",
      itemCount: 3,
    },
  ],
  managedLists: [],
  events: [
    {
      id: "00000000-0000-4000-8000-000000000005",
      title: "Remi's Baby Shower",
      eventType: "baby_shower",
      eventDate: "2027-01-10",
      guestCount: 18,
      owns: true,
      cancelled: false,
    },
  ],
  invitations: [
    {
      id: "00000000-0000-4000-8000-000000000008",
      title: "Jo's 70th Birthday",
      eventType: "birthday",
      eventDate: "2026-12-12",
      hostedBy: "The Upland family",
      rsvp: "yes",
      cancelled: false,
    },
  ],
  groups: [{ id: GROUP_ID, name: "The Chens", memberCount: 4 }],
  organizedGroupGifts: [],
  pledgedGroupGifts: [
    {
      id: GROUP_GIFT_ID,
      itemTitle: "Hot air balloon ride for two",
      recipientName: "Dorothy",
      organizerName: "Uncle Oz",
      status: "open",
      pledgeCount: 3,
      pledged: 145,
      goal: 240,
    },
  ],
  giftIdeas: [
    {
      id: "00000000-0000-4000-8000-000000000006",
      recipient: "Mom",
      title: "Cashmere Wrap Scarf",
      externalUrl: "https://example.com/scarf",
      imageUrl: null,
      price: 89,
      notes: null,
      boughtAt: null,
      createdAt: "2026-11-15T10:00:00Z",
    },
  ],
};

export const Account: Story = {
  render: () => <SupportAccountView account={account} />,
};

const page = {
  registry: {
    id: LIST_ID,
    owner_id: OWNER_ID,
    title: "Remi & Max's Baby Registry",
    slug: "remi-max-s-baby-registry-k7m2p9qx4tab",
    event_date: "2027-02-14",
    registry_type: "baby",
    event_type: null,
    settings: { hide_reservations: true },
    is_public: false,
    is_private: false,
    created_at: "2026-10-03T16:00:00Z",
  },
  isOwner: true,
  categories: [{ id: "c1", name: "Nursery", sort_order: 0 }],
  items: [
    {
      id: "i1",
      registry_id: LIST_ID,
      title: "Hatch Rest Sound Machine",
      external_url: "https://example.com/hatch",
      image_url: null,
      price: 59.99,
      quantity_needed: 1,
      quantity_fulfilled: 0,
      is_essential: true,
      is_parent_purchased: false,
      is_open_to_used: false,
      minimum_condition: null,
      notes: null,
      category_id: "c1",
      sort_order: 0,
      created_at: "2026-10-03T16:05:00Z",
      home_registry_id: LIST_ID,
      placed: false,
      otherLists: [],
      otherListIds: [],
    },
    {
      id: "i2",
      registry_id: LIST_ID,
      title: "Muslin Swaddle Blankets, 4 pack",
      external_url: null,
      image_url: null,
      price: 39,
      quantity_needed: 2,
      quantity_fulfilled: 0,
      is_essential: false,
      is_parent_purchased: false,
      is_open_to_used: true,
      minimum_condition: null,
      notes: "Any neutral colors",
      category_id: null,
      sort_order: 1,
      created_at: "2026-10-03T16:06:00Z",
      home_registry_id: LIST_ID,
      placed: false,
      otherLists: ["Remi's Christmas List"],
      otherListIds: ["00000000-0000-4000-8000-000000000004"],
    },
  ],
  funds: [{ id: "f1", title: "Diaper Fund", description: null, goal_amount: 300, current_amount: 0 }],
  purchases: [],
  suggestions: [
    {
      id: "s1",
      title: "Baby Bjorn Bouncer",
      external_url: null,
      price: 199,
      notes: null,
      suggested_by_name: "Aunt Linda",
      suggested_by_email: "linda@example.com",
      status: "pending",
      created_at: "2026-11-18T08:00:00Z",
    },
  ],
  pendingSuggestionCount: 1,
  hideReservations: true,
  turnedOnByExchange: false,
  linkedEvents: [
    {
      id: "e1",
      slug: "remi-s-baby-shower",
      title: "Remi's Baby Shower",
      event_date: "2027-01-10",
      event_type: "baby_shower",
      canManage: true,
    },
  ],
  showChecklist: true,
  checklistProgress: { matched: 2, total: 40 },
  checklistEssentials: { done: 1, total: 12 },
  plainLinkGroups: [],
  perkRows: [],
  perkEmails: false,
  readyPerkCount: 0,
  canPlanEvents: true,
  eventPromptDismissed: false,
  showPlanEventButton: false,
} as unknown as ListPageData;

const facts: SupportListFacts = {
  owner: { id: OWNER_ID, name: "Remi Chen", email: "remi@example.com" },
  managers: [{ id: "00000000-0000-4000-8000-000000000007", name: "Max Chen", email: "max@example.com" }],
  pendingInvites: [{ email: "grandma@example.com", expiresAt: "2026-11-28T00:00:00Z" }],
  oldLinkCount: 1,
  groupGifts: [
    {
      id: GROUP_GIFT_ID,
      itemTitle: "Muslin Swaddle Blankets, 4 pack",
      recipientName: "Remi & Max",
      organizerName: "Ann Chen",
      status: "bought",
      pledgeCount: 2,
      pledged: 48,
      goal: 48,
    },
  ],
};

export const List: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  render: () => <SupportListView page={page} facts={facts} showHiddenGifts={false} ownerHidesGifts />,
};

const eventPage = {
  event: { ...sampleEvent, owner_id: OWNER_ID, created_at: "2026-01-20T17:00:00Z" },
  isOwner: true,
  viewerId: OWNER_ID,
  replyToEmail: "remi@example.com",
  guests: sampleGuests.map(guestForHost),
  registries: [{ id: LIST_ID, slug: "remi-max-s-baby-registry-k7m2p9qx4tab", title: "Remi & Max's Baby Registry", honoree: null, eventCanHide: false, isRegistry: true }],
  exchange: null,
  exchangeStatus: null,
  exclusions: [],
  hosts: [{ userId: OWNER_ID, name: "Remi Chen", isOwner: true }],
  invites: [],
  copySources: [],
  groups: [],
  listRequests: [],
  signupSheet: null,
  mealTrain: false,
  questions: [],
  audienceCounts: { going: 2, going_maybe: 3, not_declined: 4 },
  messages: [],
  time: "2:00 PM",
  typeLabel: "Baby shower",
  followedPeople: [],
  comments: null,
} as unknown as EventPageData;

export const Event: Story = {
  render: () => (
    <SupportEventView page={eventPage} owner={{ id: OWNER_ID, name: "Remi Chen", email: "remi@example.com" }} />
  ),
};

const settings: RegistrySettingsData = {
  registry: {
    title: "Remi & Max's Baby Registry",
    parent_names: "Remi & Max",
    honoree_names: "Remi & Max",
    event_date: "2027-02-14",
    description: "Thank you for celebrating with us!",
    photo_url: null,
    is_public: false,
    is_private: false,
    listed_on_profile: true,
    profile_audience: "followers",
    slug: "remi-max-s-baby-registry-k7m2p9qx4tab",
    owner_id: OWNER_ID,
    registry_type: "baby",
    event_type: null,
    settings: {
      payment_methods: { venmo: "@remi-chen" },
      shipping_address: "Remi Chen\n123 Main Street\nPortland, OR 97201",
      zip_code: "97201",
      hide_reservations: true,
    } as RegistrySettingsData["registry"]["settings"],
  },
  categories: [
    { id: "c1", name: "Nursery", sort_order: 0 },
    { id: "c2", name: "Feeding", sort_order: 1 },
  ],
  currentUserId: OWNER_ID,
  hasProfile: true,
  managers: [
    { id: "m1", userId: OWNER_ID, role: "owner", name: "Remi Chen", email: "remi@example.com", createdAt: "2026-10-03T16:00:00Z" },
    {
      id: "m2",
      userId: "00000000-0000-4000-8000-000000000007",
      role: "manager",
      name: "Max Chen",
      email: "max@example.com",
      createdAt: "2026-10-04T16:00:00Z",
    },
  ],
  invites: [
    {
      id: "inv1",
      email: "grandma@example.com",
      max_uses: 1,
      use_count: 0,
      expires_at: "2027-11-28T00:00:00Z",
      created_at: "2026-11-21T00:00:00Z",
    },
  ],
  groups: { groups: [{ id: "g1", name: "The Chens", memberCount: 6 }], sharedWith: ["g1"] },
  eventTitles: [],
};

export const ListSettings: Story = {
  parameters: { nextjs: { appDirectory: true } },
  render: () => (
    <SupportSubpage back={{ href: `/support/lists/${LIST_ID}`, label: settings.registry.title }}>
      <RegistrySettingsView registryId={LIST_ID} data={settings} readOnly />
    </SupportSubpage>
  ),
};

const checklistThings = [
  { id: "i1", kind: "item" as const, title: "Babyletto Hudson 3-in-1 Convertible Crib" },
  { id: "i2", kind: "item" as const, title: "Hatch Rest Sound Machine" },
  { id: "f1", kind: "fund" as const, title: "Diaper Fund" },
];
const checklistStatusNow = checklistStatus(checklistThings, []);
const checklist: ChecklistPageData = {
  registry: { id: LIST_ID, title: "Remi & Max's Baby Registry", slug: "remi-max-s-baby-registry-k7m2p9qx4tab" },
  categories: [{ id: "c1", name: "Nursery" }],
  paymentMethods: null,
  things: checklistThings.map((thing) => ({
    id: thing.id,
    kind: thing.kind,
    title: thing.title,
    image_url: null,
    placed: false,
    entry: countedEntry(thing).key,
    chosen: countedEntry(thing).chosen,
  })),
  dismissed: checklistStatusNow.dismissed,
  done: checklistStatusNow.done,
  total: checklistStatusNow.total,
  essentialsDone: checklistStatusNow.essentialsDone,
  essentialsTotal: checklistStatusNow.essentialsTotal,
};

export const Checklist: Story = {
  parameters: { nextjs: { appDirectory: true } },
  render: () => (
    <SupportSubpage back={{ href: `/support/lists/${LIST_ID}`, label: checklist.registry.title }}>
      <ChecklistManager data={checklist} readOnly />
    </SupportSubpage>
  ),
};

// An account's Account page, as its owner sees it, read only.
export const AccountPage: Story = {
  parameters: { nextjs: { appDirectory: true } },
  render: () => (
    <SupportSubpage back={{ href: `/support/users/${OWNER_ID}`, label: "Remi Chen" }}>
      <AccountSettings
        profile={{
          public_id: "k7m2p9qx4t",
          full_name: "Remi Chen",
          discoverable: true,
          findable_by_email: false,
          show_friends_in_common: true,
          email_follow_requests: true,
          public_note: "We're due in February!",
        }}
        registries={[
          {
            id: LIST_ID,
            title: "Remi & Max's Baby Registry",
            is_public: false,
            listed_on_profile: true,
            profile_audience: "followers",
            has_shipping_address: true,
            registry_type: "baby",
            event_type: null,
          },
        ]}
        follows={{
          requests: [{ public_id: "r4d8w2nb6h", full_name: "Grandma Dorothy", status: "pending" }],
          followers: [{ public_id: "a3f9c2xz7e", full_name: "Alex Kim", status: "approved" }],
          following: [{ public_id: "a3f9c2xz7e", full_name: "Alex Kim", status: "approved" }],
        }}
        giftProfile={{ birthday: { month: 3, day: 12 }, sizes: { shoes: "8" }, likes: ["Coffee"], audience: { sizes: "friends" } }}
        birthdayEmails
        giftEmails="daily"
        planEmails
        readOnly
      />
    </SupportSubpage>
  ),
};

// An event's edit page, as its owner sees it, read only.
export const EditEvent: Story = {
  parameters: { nextjs: { appDirectory: true } },
  render: () => (
    <SupportSubpage back={{ href: `/support/events/${sampleEvent.id}`, label: sampleEvent.title }}>
      <div className="container mx-auto max-w-2xl px-4 py-8 lg:max-w-5xl">
        <h1 className="text-3xl font-bold">Edit event</h1>
        <div className="mt-6">
          <EventForm
            eventId={sampleEvent.id}
            initial={{ ...sampleEvent, capacity: 30, show_guest_list: true, allow_comments: true }}
            registries={[{ id: LIST_ID, title: "Remi & Max's Baby Registry" }]}
            linkedRegistries={[{ id: LIST_ID, title: "Remi & Max's Baby Registry", honoree: null, isRegistry: true }]}
            readOnly
          />
        </div>
      </div>
    </SupportSubpage>
  ),
};

// A group, as its owner sees it, read only, with where it's used above.
export const Group: Story = {
  parameters: { nextjs: { appDirectory: true } },
  render: () => (
    <SupportGroupView
      owner={{ id: OWNER_ID, name: "Remi Chen", email: "remi@example.com" }}
      page={{
        group: { id: GROUP_ID, name: "The Chens" },
        members: [
          { id: "m1", name: "Grandma Rose", email: null },
          { id: "m2", name: "Ann Chen", email: "ann@example.com" },
          { id: "m3", name: "Ben Chen", email: null, email_hidden: true, from_account: true },
        ],
        events: [
          {
            id: sampleEvent.id,
            slug: sampleEvent.slug,
            title: "The Chens gift exchange",
            event_date: "2026-12-20",
            created_at: "2026-11-01T10:00:00Z",
            hasExchange: true,
            drawn: false,
            exchangeKind: "draw",
            finished: false,
          },
        ],
        sharedLists: [{ id: LIST_ID, slug: "remi-max-s-baby-registry-k7m2p9qx4tab", title: "Remi & Max's Baby Registry" }],
      }}
    />
  ),
};

// A group gift, as its organizer sees it, with every pledge, read only.
export const GroupGift: Story = {
  parameters: { nextjs: { appDirectory: true } },
  render: () => (
    <SupportGroupGiftView
      organizer={{ id: "00000000-0000-4000-8000-000000000010", name: "Uncle Oz", email: "oz@example.com" }}
      list={{ id: LIST_ID, title: "Dorothy's 40th", ownerId: OWNER_ID, ownerName: "Dorothy Gale" }}
      eventId={sampleEvent.id}
      shareUrl="https://regibee.com/group-gift/story-group-gift-token-0000"
      view={{
        token: "story-group-gift-token-0000",
        status: "open",
        item: { title: "Hot air balloon ride for two", imageUrl: null, url: "https://www.example.com/balloon-ride", price: 240, onList: true },
        recipientName: "Dorothy",
        listTitle: "Dorothy's 40th",
        listSlug: "dorothy-40th",
        organizerName: "Uncle Oz",
        goalAmount: 240,
        paybackNote: "Venmo @uncle-oz",
        pledged: 145,
        pledges: [
          { id: "p1", name: "Uncle Oz", amount: 80, email: "oz@example.com", paid: false, isMine: true },
          { id: "p2", name: "Glinda Good", amount: 40, email: "glinda@example.com", paid: false, isMine: false },
          { id: "p3", name: "Scarecrow", amount: 25, email: "scarecrow@example.com", paid: true, isMine: false },
        ],
        event: { title: "Dorothy's 40th birthday party", slug: "dorothy-40th-party" },
      }}
      viewer={{
        role: "organizer",
        signedIn: true,
        myPledge: { token: "story-pledge-token-oz-0000", name: "Uncle Oz", amount: 80, paid: false },
        prefill: null,
      }}
    />
  ),
};

// An account's Home tab, as they see it today, read only. The same data as
// the Home tab's own Busy story.
export const Home: Story = {
  parameters: { nextjs: { appDirectory: true } },
  render: () => (
    <SupportSubpage back={{ href: `/support/users/${OWNER_ID}`, label: "Remi Chen" }}>
      <DashboardHome {...({ ...HomeStories.args, ...BusyHome.args } as DashboardHomeProps)} supportUserId={OWNER_ID} />
    </SupportSubpage>
  ),
};

const reports: SupportReport[] = [
  {
    id: "r1",
    createdAt: "2026-12-20T22:31:00Z",
    kind: "comment",
    reason: "harassment",
    note: "This keeps happening.",
    copy: { text: "A comment someone shouldn't have posted.", name: "Theo Marsh", title: "Backyard movie night" },
    href: "/support/events/00000000-0000-4000-8000-000000000005",
    reporter: { id: OWNER_ID, name: "Priya Nair" },
    reportedUserId: OWNER_ID,
    handled: null,
  },
  {
    id: "r2",
    createdAt: "2026-12-20T17:05:00Z",
    kind: "profile",
    reason: "other",
    note: "Pretending to be someone I know.",
    copy: { name: "Dana Whitfield" },
    href: `/support/users/${OWNER_ID}`,
    reporter: null,
    reportedUserId: OWNER_ID,
    handled: null,
  },
  {
    id: "r3",
    createdAt: "2026-12-19T04:47:00Z",
    kind: "list",
    reason: "scam",
    note: null,
    copy: { title: "Help us win a free phone", name: "Jo Lindgren" },
    href: `/support/lists/${LIST_ID}`,
    reporter: { id: OWNER_ID, name: null },
    reportedUserId: OWNER_ID,
    handled: null,
  },
  {
    id: "r4",
    createdAt: "2026-12-03T00:12:00Z",
    kind: "event",
    reason: "sexual",
    note: "The photo.",
    copy: { title: "Backyard movie night", name: "Theo Marsh" },
    href: null,
    reporter: null,
    reportedUserId: null,
    handled: null,
  },
];

const handledReports: SupportReport[] = [
  {
    ...reports[1],
    id: "r5",
    handled: {
      at: "2026-12-20T18:40:00Z",
      by: { id: OWNER_ID, name: "Sam Ortiz" },
      note: "Checked with the person they named. It's really them.",
    },
  },
  {
    ...reports[3],
    id: "r6",
    handled: { at: "2026-12-04T09:15:00Z", by: null, note: null },
  },
];

async function noAction() {
  return { error: null };
}

/** The reports people sent, newest first. Each opens the support page of what was reported. */
export const Reports: Story = {
  render: () => <SupportReports reports={reports} />,
};

/** No reports yet. */
export const NoReports: Story = {
  parameters: { storyScreenshot: { skip: true } },
  render: () => <SupportReports reports={[]} />,
};

/** The handled reports: who handled each, when, and their note. */
export const HandledReports: Story = {
  render: () => <SupportReports reports={handledReports} filter="handled" />,
};

/** Marking a report handled asks first, with an optional note. */
export const MarkReportHandled: Story = {
  render: () => (
    <div className="p-8">
      <ReportHandledButton reportId="r1" handled={false} markAction={noAction} defaultOpen />
    </div>
  ),
};

/** A suspended account: why, when and who, with the reports about them. */
export const SuspendedAccount: Story = {
  render: () => (
    <SupportAccountView
      account={account}
      suspension={{
        reason: "Scam list asking guests for money. Two reports.",
        suspendedAt: "2026-12-20T19:02:00Z",
        suspendedBy: { id: OWNER_ID, name: "Sam Ortiz" },
      }}
      reports={[reports[2], handledReports[0]]}
    />
  ),
};

/** Suspending asks for a reason first. */
export const SuspendAccount: Story = {
  render: () => (
    <div className="p-8">
      <SuspendButton accountId={OWNER_ID} suspended={false} suspendAction={noAction} defaultOpen />
    </div>
  ),
};
