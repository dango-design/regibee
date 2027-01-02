import Link from "next/link";
import {
  PolicyList as List,
  PolicyPage,
  PolicySection,
  PolicyText as P,
  policyLinkClass as linkClass,
} from "@/components/policy-page";
import { EXTENSION_STORES } from "@/lib/retailers";

// The privacy policy at /privacy. The app stores and the Chrome Web Store link
// here, so keep it true to what the code does: when Regibee starts collecting
// something new, sharing it with a new service, or keeping it somewhere new,
// change this page in the same pull request and update EFFECTIVE_DATE.
//
// The nav is passed in because the real one is a server component, which
// Storybook can't render. Stories pass the presentational NavBar instead.

/** Where Regibee is run from, how to reach it, and when this version took effect. */
export const PRIVACY_FACTS = {
  effectiveDate: "January 2, 2027",
  contactEmail: "contact@regibee.com",
  location: "California, United States",
};

// "Amazon, Target, Walmart and Pottery Barn Kids", from the same list the
// extension's site access is built from.
const storeNames = EXTENSION_STORES.map((s) => s.name);
const extensionStores =
  storeNames.length > 1 ? `${storeNames.slice(0, -1).join(", ")} and ${storeNames[storeNames.length - 1]}` : storeNames.join("");

const sections = [
  { id: "accounts", title: "If you have an account" },
  { id: "guests", title: "If you give a gift, suggest one or RSVP" },
  { id: "app", title: "The Regibee app" },
  { id: "extension", title: "The browser extension" },
  { id: "emails", title: "Emails" },
  { id: "cookies", title: "Cookies and what's stored on your device" },
  { id: "reports", title: "Reporting something" },
  { id: "use", title: "How we use it" },
  { id: "sharing", title: "Who else handles it" },
  { id: "your-choices", title: "See, change or delete your information" },
  { id: "keeping", title: "How long we keep it" },
  { id: "security", title: "Security" },
  { id: "children", title: "Children" },
  { id: "changes", title: "Changes to this policy" },
  { id: "contact", title: "Contact us" },
] as const;

type SectionId = (typeof sections)[number]["id"];

function Section({ id, children }: { id: SectionId; children: React.ReactNode }) {
  return (
    <PolicySection id={id} title={sections.find((s) => s.id === id)!.title}>
      {children}
    </PolicySection>
  );
}

function H3({ children }: { children: React.ReactNode }) {
  return <h3 className="mt-6 font-semibold text-primary">{children}</h3>;
}

function ContactEmail() {
  return (
    <a href={`mailto:${PRIVACY_FACTS.contactEmail}`} className={linkClass}>
      {PRIVACY_FACTS.contactEmail}
    </a>
  );
}

/** The privacy policy page's markup. */
export function PrivacyPolicy({ nav }: { nav: React.ReactNode }) {
  return (
    <PolicyPage
      nav={nav}
      title="Privacy policy"
      effectiveDate={PRIVACY_FACTS.effectiveDate}
      sections={sections}
      intro={
        <>
          Regibee is a gift registry. Owners make registries and events and share them. Guests reserve gifts
          and RSVP without an account. This page says what we collect from each, why, who else handles it,
          and how to see, change or delete it. It covers regibee.com, the Regibee app for iPhone and Android,
          and the Regibee browser extension.
        </>
      }
      short={
        <>
          <li>
            We collect what you give us, what Regibee needs to work, and counts of how Regibee is used, so we
            can make it better.
          </li>
          <li>
            There are no ads and no tracking cookies. With PostHog, we count things like how many lists are made
            and which pages are opened, without your name, your email or anything about your gift ideas or your inspiration. We also
            record some visits to the website to see how people use its pages. A recording shows what was on the
            page and where you clicked, but never what you type into a field, your gift ideas, your inspiration, your gift history or
            the private part of a link. Our emails record whether they&apos;re opened and clicked. We don&apos;t sell your information or
            share it for advertising.
          </li>
          <li>Regibee doesn&apos;t handle money. Guests pay owners directly, with Venmo, PayPal, Zelle or however the owner asks.</li>
          <li>
            You can change or delete what you&apos;ve added at any time, and delete your account on your{" "}
            <Link href="/dashboard/account" className={linkClass}>
              Account page
            </Link>
            .
          </li>
        </>
      }
    >
      <Section id="accounts">
        <H3>Your account</H3>
        <P>
          To make an account you give your name, email address and a password. Supabase, which runs our
          sign-in, keeps only a scrambled form of the password (a hash), so nobody at Regibee can read it.
          We also keep what kind of page or email led you to sign up, such as an invitation, but not which one.
        </P>
        <P>
          You can sign in with Google or Apple instead. Then you don&apos;t make a password with us. Google or
          Apple gives us your name and email address, and Supabase keeps an ID for your Google or Apple account
          so it knows you next time. With Apple you can hide your email address: Apple then gives us an address
          of its own that forwards our emails to you. We don&apos;t take your Google photo or anything else from
          your Google or Apple account. Google or Apple knows that you signed in to Regibee.
        </P>
        <P>
          When you use Regibee to email other people, such as invitations or messages to your guests, we keep
          how many emails went out, when and what kind, but not who they went to. We count the emails a list,
          event or group gift sends when someone reserves a gift, RSVPs or chips in there the same way. That
          lets us limit how many one account, or one page, sends in a day. To limit how many go to one
          person, we also keep a scrambled code made from the email address someone typed there, not the address.
          We delete the code within two days. When you send a test invitation, we keep the time of it for about
          a day, to limit those too. Some accounts, such as people helping us test Regibee, have higher limits.
        </P>

        <H3>Your profile</H3>
        <P>
          Every account has a profile page with your name and the registries you choose to show there. Its
          link has a random code in it, so people find it only if you share it or they find you in search.
          Profiles are hidden from search engines. You can pick the color and pattern at the top of it, and we
          keep your choice.
        </P>
        <P>
          When someone sends a link to a profile, a list or an invitation, the app they send it in, such as
          Messages or Slack, may load a preview from us. It shows only what anyone with the link can see, such
          as the name and photo at the top of the page. A private list has no preview.
        </P>
        <P>
          You can add a profile photo, which anyone who opens your profile can see. Before it&apos;s uploaded,
          your browser makes a small square copy of it, which leaves out the photo&apos;s other details, such
          as where it was taken. We delete it when you change or remove it, or delete your account.
          We may ask you to add one when you follow or invite someone. If you say not now, or remove your
          photo, we keep the date so we don&apos;t ask again.
        </P>
        <P>
          You can save your shipping address on your Account page. It fills in your answer when a guest asks
          where to send a gift. It isn&apos;t on your profile. Only you and our support team can see it, until
          you send it to someone.
        </P>
        <P>
          Signed-in people can find you on Regibee by name if you turn that on, and by typing your whole email
          address unless you turn that off. The &ldquo;Let friends find me&rdquo; box when you sign up covers
          both, and each has its own setting on your Account page. Search never shows your email address.
        </P>

        <H3>Your gift profile</H3>
        <P>
          If you fill it in on your Account page, we keep your birthday (the month and day, no year), your
          sizes, favorite colors, likes, things to skip and notes. It shows on your personal wishlists and your
          profile. You choose who sees your birthday, your sizes, and your likes and dislikes: only you, your
          friends (people you follow who follow you back), the followers you&apos;ve approved, or everyone who
          opens your profile or wishlists. Unless you change it, your birthday shows to your approved
          followers and the rest to your friends. Followers or friends who see your birthday also get it on
          their Following page, and in an email we send them 10 days before.
        </P>
        <P>
          You can also write a public note on your Account page. We keep it, and anyone who opens your profile
          sees it under your name.
        </P>
        <P>
          A list you manage for someone else, such as a child, can have its own gift profile, which you and anyone
          helping you manage the list fill in on its settings page. It shows on that list, to anyone who opens it.
          That person&apos;s birthday shows only to the people who manage the list and to followers you&apos;ve approved, while the list is on your
          profile.
        </P>

        <H3>Your registries</H3>
        <List>
          <li>
            What you put on them: the title, date, description and photo, names such as the parents&apos; or the
            guest of honor&apos;s, the items with their links, prices, pictures and notes, your categories and your
            cash funds. When a store&apos;s page shows a product&apos;s barcode number (its UPC or EAN), we keep
            that with the item too.
          </li>
          <li>
            You choose who can open each registry. New registries start as &ldquo;Anyone with the link&rdquo;:
            the link ends in a random code, so people find it only if someone shares it with them. These are
            hidden from search engines. Public registries open for anyone with the link and can show up in search
            engines.
          </li>
          <li>
            You also choose who sees each registry on your profile: nobody, your friends (people you follow who
            follow you back), followers you&apos;ve approved, or, for a public registry, anyone who opens your
            profile. A registry also shows there to people in a group you&apos;ve shared it with. This choice is
            only about your profile: anyone who has a registry&apos;s link can still open it, unless it&apos;s
            private.
          </li>
          <li>
            Private registries open only for you and your co-managers. Their link doesn&apos;t work for anyone
            else, guests&apos; gift emails included. They don&apos;t show on your profile, and making a registry
            private takes it off any event or group you&apos;ve shared it with.
          </li>
          <li>
            You can get a new link for a registry at any time, and the old one stops opening it. We keep the old
            link so the emails guests got about their gifts still take them to those gifts. It doesn&apos;t open
            the registry for anyone else.
          </li>
          <li>
            Photos you upload for a registry or an item can be seen by anyone with the registry&apos;s link.
          </li>
          <li>
            <strong className="font-semibold text-primary">Shipping address.</strong> If you add one, a guest sees
            it only after they reserve a gift from your registry. If you don&apos;t, a guest can ask for it. We
            email you their name and email address, and you choose whether to send yours. It goes only to that
            email address.
          </li>
          <li>
            <strong className="font-semibold text-primary">Payment handles.</strong> If you add your Venmo, PayPal
            or Zelle details for cash funds, anyone with your registry&apos;s link can see them, because guests
            use them to pay you directly. Regibee doesn&apos;t see or move the money. When a guest says they sent
            some, we record the amount they tell us.
          </li>
          <li>
            <strong className="font-semibold text-primary">ZIP code.</strong> If you turn on tax estimates, we use
            your ZIP code to estimate sales tax on prices.
          </li>
          <li>Links to your registries at other stores, if you add them.</li>
          <li>
            <strong className="font-semibold text-primary">Gifts you mark yourself.</strong> When you mark an item
            as gifted, you say who gave it, and you can add their email address and a note. Your co-managers see
            them too. We don&apos;t email the person you name.
          </li>
          <li>
            If you invite someone to help manage a registry, we email them a link. Once they join, they see and
            can change everything on it that you can, gift givers&apos; details included. Each of you sees who
            added each item.
          </li>
        </List>

        <H3>Your events</H3>
        <P>
          For an event you add its details, which can include a date, a place and its address, a link for
          joining online, a message, a gift note, an invitation picture and design, a limit on how many can come,
          questions to ask when guests RSVP, a sign-up sheet, and a guest list with names, email addresses and
          phone numbers. When you invite a family as one, the list names each person in it and which of them are
          kids, and the family sees those names when they RSVP. You can also add an email address for any person
          in the family, so they get their own copy of every email the family gets. Only you, your co-hosts and
          our support team see those addresses: the family&apos;s invitation page and other guests don&apos;t,
          and each copy goes on its own, so nobody in the family sees another&apos;s address. You and your co-hosts
          can also plan the event on its Planning tab: a theme with pictures you upload and links, the places
          you&apos;re considering, to-dos, supplies, a schedule, a simple map of where things go, rental prices, costs with who paid, and notes. If you use a
          ready-made plan, we keep what you picked for it, such as how many people, what kind of food, who helps with which part and, for a kid&apos;s party, their age group.
          When you copy or share what a helper has to do, we keep the date and a short code that shows whether it has changed since, not the text.
          Only the event&apos;s hosts and our support team see the plan. Guests don&apos;t, except for a supply
          or a to-do you put on the sign-up sheet. We only add the costs up and don&apos;t handle the money. We keep a copy of each
          email you send guests, and of the ones Regibee sends them about a new date, time or place and the day
          before, with who it went to, so you and your co-hosts can open it as the guest got it, whatever you
          change later. A copy has the event&apos;s details from that day, the name it greeted and, in the
          day-before reminder, their RSVP and what they signed up for. It doesn&apos;t have their RSVP link. We delete the
          copies when you delete the event, and the name a copy greeted when you remove that guest. We show the messages on the event&apos;s page, with a line when its date, time or place changes, so
          guests without email see them too. You can link
          registries to it, yours or anyone else&apos;s you have the link to, and we email a registry&apos;s
          owners when you link it. Guests opening the event&apos;s link see its details. Event pages are hidden
          from search engines.
        </P>
        <List>
          <li>
            The guest list and the RSVPs are only for you and your co-hosts, unless you choose to show guests
            who&apos;s coming. Then guests on their own RSVP link see the names of the people going or saying
            maybe, and how many come with each. Anyone else with the event&apos;s link sees only how many are
            going. You can invite co-hosts by email or with a link, and choose whether they can see the event,
            add guests, manage all the guests or change the event too. We keep which host added each guest, so a
            co-host who can only add guests can change the ones they added and nobody else&apos;s. When a host
            changes a guest&apos;s RSVP, we keep who did it and the answer before, and only the event&apos;s hosts
            and our support team see it.
          </li>
          <li>
            You can add a guest&apos;s phone number to text them their invitation from your own phone. Regibee
            doesn&apos;t send texts: your phone&apos;s messaging app opens with their link, and you send it. Only
            you and your co-hosts see the number.
          </li>
          <li>
            For guests who haven&apos;t replied, you and your co-hosts see how far each one got: whether their
            invitation email was delivered or bounced, whether they opened it, and whether they&apos;ve opened
            their own RSVP link, and when. We record the first and the latest time a guest opens their link, on
            the website or in the app. We don&apos;t count your own visits, link previews made by messaging
            apps, or a guest opening the plain event link. Invitation and reminder emails, and messages you send
            to a group of guests, hold a tiny image, and we record the first time a guest&apos;s email app loads it. Some email apps load it on their own, so
            it can show as opened before the guest reads it. Our email provider tells us whether each one was
            delivered or bounced. For every email we send your guests, we count bounces, and after an
            address bounces twice in a row we stop emailing it, unless you choose to keep trying. We do the same
            for each address you add for a person in a family. We keep each invitation, save the date, reminder
            and message you send, with its words, who it went to and whether each email was delivered or opened,
            so you and your co-hosts can see them on the event&apos;s page.
          </li>
          <li>
            You can tag guests, such as &ldquo;Family&rdquo; or &ldquo;Kids table&rdquo;, to sort the guest list
            and message one group. Only you and your co-hosts see tags. Guests never do. A message to a tag is
            emailed only, and isn&apos;t shown on the event&apos;s page.
          </li>
          <li>
            If you allow comments, guests on their own RSVP link and the event&apos;s hosts can post on the
            invitation, and they all see each comment with the name of the person who posted it. They can
            also react to each other&apos;s comments with an emoji, and reply to them, shown with their name. Hosts can delete any
            comment. You choose which answers the guest list shows, whether guests see it before
            they reply, whether the comments say who replied, and whether they show when each was posted.
          </li>
          <li>
            An event can have a photo album. Guests on their own RSVP link, and the event&apos;s hosts, can add
            photos and see everyone&apos;s, with the name of the person who added each one. Hosts can remove any
            photo or turn the album off, which hides its photos and keeps them. Deleting the event deletes them.
          </li>
          <li>
            If you cancel an event, its page stays up and says it&apos;s cancelled, with your note, and we email
            the guests who were invited or replied and haven&apos;t said no.
          </li>
          <li>
            Emails we send for your event, such as invitations, reminders, your messages, updates when its
            details change, Secret Santa names and gift list requests, reply to your email address, so people
            who reply see it. For an invitation, save the date or reminder, whoever sends it can choose which of
            the event&apos;s hosts get the replies, or nobody. If a co-host chooses you, people who reply see your
            address.
          </li>
          <li>
            In a gift exchange that draws names, you see who has joined and how many have added a wishlist or
            address, but not who drew whom or what anyone added. When everyone gives everyone, you and your
            guests see everyone&apos;s wishlists on the invitation. If its gifts are mailed, you choose whether
            every guest taking part sees each guest&apos;s address, or only guests who reserved a gift from that
            guest&apos;s list. You see who has added one, not the address.
          </li>
          <li>
            You can ask the person an event is for to make a gift list. We email them a link, and keep their name
            and email address with the event.
          </li>
          <li>
            You can add people who approved your follow to your guest list without typing their email address.
            We use the email address on their Regibee account to send their invitation and keep it with the
            event. A host sees it only if they and that guest follow each other. Otherwise it shows as private,
            on the guest list and on any group saved from it.
          </li>
        </List>

        <H3>Your groups</H3>
        <P>
          A group is a list of people you keep, like a family or a book club, with their names and, if you add
          them, email addresses. Only you see who&apos;s in it, and we don&apos;t email people when you add them.
          A family saved from a guest list keeps each person&apos;s name and any email address you added for
          them, so inviting the group brings them back. We match members to Regibee accounts by email address. When you share a registry with a group,
          members who have an account see it, with the group&apos;s name, on their Following page and your
          profile, even if the registry is private.
        </P>

        <H3>Your gift ideas</H3>
        <P>
          If you save gift ideas for other people, we keep what you save: the name you give the person, such as
          &ldquo;Mom&rdquo;, and the idea&apos;s name, link, price, picture and your note, and the product&apos;s
          barcode number when the store&apos;s page shows it. No one else using Regibee can see them.
          They aren&apos;t on any registry and have no link, and we never show them to the person or anyone else.
        </P>
        <P>
          You can say which Regibee account a name is, among the people you follow. We keep that, and remind you
          how many ideas you saved for them: on their birthday, their profile and their invitations, and in your
          birthday reminder email. Only you see these reminders. The person isn&apos;t told, and can&apos;t find
          out from Regibee.
        </P>

        <H3>Your inspiration</H3>
        <P>
          When you save something to Inspiration, such as a reel or a TikTok, we keep its link, the name and note
          you give it, and when you saved it. We don&apos;t open the link or copy the video, its pictures or who
          posted it. No one else using Regibee can see what you save there. When you add a product to a wishlist
          from it, only the product goes on the list, not the link or your note.
        </P>

        <H3>Your gift history</H3>
        <P>
          You can write down gifts you got and gave, in Gifts under Friends. We keep what you write: each gift and
          your note about it, what it was for and when, who it was from or for, who&apos;s in a couple or family,
          who your partner is, and whether you&apos;ve thanked someone. After a holiday or a party of yours, we also
          keep who you said gave you nothing, and whether you finished or skipped filling it in.
        </P>
        <P>
          Your gift history also shows gifts you gave and got through Regibee, and links to the profiles of people you
          follow. No one else using Regibee can see it, not even the people in it or your partner. They aren&apos;t told
          about it.
        </P>

        <H3>Following and blocking</H3>
        <P>
          We keep who you follow, who follows you, follow requests and who you&apos;ve blocked. When you search
          for people by name or email, we keep the time of each search, not what you typed, so we can limit
          how many searches one account makes. If you send a follow invite to an email address, we email it and keep
          only a scrambled form of the address, so the same address can&apos;t be invited again and again.
          The email shows your name and your account&apos;s email address, so they can tell it&apos;s really you.
          Someone whose follow you&apos;ve approved can add you to an event&apos;s guest list, and we send the
          invitation to your account&apos;s email address. They see that address only if you follow each other.
        </P>
        <P>
          When you and someone else are both going to an event, or host it, each of you sees it on the
          other&apos;s profile. Friends also see it on their Friends tab.
        </P>
        <P>
          A friend who opens your profile sees which of their other friends you&apos;re friends with. You&apos;re
          named the same way on your friends&apos; profiles, only to people who are friends with both of you. You
          can turn this off on your Account page. That takes it off your profile, and stops you being named on
          anyone else&apos;s.
        </P>
      </Section>

      <Section id="guests">
        <P>You don&apos;t need an account to give a gift or RSVP.</P>
        <List>
          <li>
            <strong className="font-semibold text-primary">Giving a gift.</strong> You give your name, your email
            address and, if you like, a message. We record what you gave: the item and how many, or the amount
            you sent to a cash fund. The registry&apos;s owner and anyone helping them manage it see your name,
            email, message and gift. If the owner hides what&apos;s been reserved from themselves, they see it the
            day after an event the list is part of. Other guests only see that an item is reserved or given, not
            by whom. If you give from an event&apos;s invitation, the gift is matched to your RSVP. At an event
            where everyone gives everyone, that event&apos;s other guests then see your name on what you
            reserved from the lists on its invitation. The owner or anyone helping them can send you a
            thank-you for the gift, which we email to you. You and the people who manage the registry can see
            it. We keep it until the gift or the account of whoever sent it is deleted. Someone who manages a
            registry can also add a gift you gave them another way, with your name and, if they choose, your
            email address. We email you about that gift only if they send you a thank-you.
          </li>
          <li>
            <strong className="font-semibold text-primary">Asking for an address.</strong> If a registry has no
            shipping address, you can ask its owner for it with your name and email address. Only the owner and
            our support team can see that you asked. We keep your name, your email address and whether the owner
            answered until the registry is deleted.
          </li>
          <li>
            <strong className="font-semibold text-primary">Suggesting an item.</strong> The owners get your
            suggestion with your name and email address.
          </li>
          <li>
            <strong className="font-semibold text-primary">RSVPing.</strong> A host may add your name and email
            address to their guest list to invite you. When you reply, the host and their co-hosts see your
            answer, how many people are coming (and how many are children, if the host asks) and any note you add.
            They also see your answers to any questions they ask, such as meal choices, allergies or dietary
            needs, and the names of the people coming with you. Other guests don&apos;t, except that if the host
            shows who&apos;s coming, guests on their own RSVP link see your name, whether you said yes or maybe,
            and how many come with you. Your personal RSVP link has a secret code in it, so keep it to yourself.
            When you open it, we record when, and the host and their co-hosts can see whether and when you first
            and last opened it. A host&apos;s invitations, reminders and messages hold a tiny image: when your email
            app loads it, we record the first time, and the host and co-hosts see that you may have opened the email. Our
            email provider tells us whether the email was delivered or bounced, and they see that too. If the
            host&apos;s emails to your address bounce twice in a row, we stop sending them there, unless the host
            chooses to keep trying. Nobody else sees this. If the host invites your family as one and adds your
            own email address, you get a copy of each email to your family, with the family&apos;s one RSVP link,
            and all of this applies to your address too. The rest of your family doesn&apos;t see it. When you
            RSVP, you can give an email address for each person you bring. They then get a copy of each email
            to you, with your RSVP link, and all of this applies to their address too. You, the host, their
            co-hosts and our support team see those addresses, and so does anyone who opens your RSVP link,
            since your form shows them so you can change them. If an address is already on the event&apos;s
            guest list, we don&apos;t add it again. Saying you can&apos;t go, or taking someone off your RSVP,
            stops their copies. Turning off images in your email app stops the image
            from loading.
          </li>
          <li>
            <strong className="font-semibold text-primary">Comments.</strong> If the host allows comments, what
            you post on the invitation shows to the event&apos;s guests and hosts, with your name. A public message
            you share with your RSVP is a comment too, shown with your answer. A private note to the host goes
            only to the hosts. If the host shows the guest list, the comments can also say that you replied and
            how, to the guests who can see the guest list. An emoji you add to someone&apos;s comment shows to
            the same people, with your name, until you take it away. When someone replies to your comment, we
            email you, at most once a day for each event, and send a notification to your phone if you use the
            app. This goes for hosts too. We record whether that email was delivered and the first time your
            email app loads a tiny image in it, to learn whether these emails are useful. You can
            delete your own comments, and the hosts can delete any. Other people&apos;s replies to a deleted
            comment stay.
          </li>
          <li>
            <strong className="font-semibold text-primary">Photos.</strong> If an event has a photo album, photos
            you add show to the event&apos;s guests and hosts, with your name. Anyone who has a guest&apos;s RSVP
            link can see them too. Your browser makes a smaller copy before it&apos;s uploaded, which leaves out
            the photo&apos;s other details, such as where it was taken. The links to the photos stop working after
            a few hours, and opening the invitation again makes new ones. You can remove your own photos, and the
            hosts can remove any. They stay if the host takes you off the guest list. To have one removed after
            that, ask the host, or email us.
          </li>
          <li>
            <strong className="font-semibold text-primary">Sign-up sheets.</strong> If an event has one, you can
            take a spot, like bringing a dish or a meal train day, with a note. Hosts see who took what. Other
            guests see what&apos;s taken, not by whom. A meal train&apos;s drop-off address shows only to guests
            who signed up for a day.
          </li>
          <li>
            <strong className="font-semibold text-primary">Gift exchanges (Secret Santa).</strong> If you join
            one, you can add a wishlist link and gift ideas, and a shipping address when gifts are mailed. Only
            the person who draws your name sees them, and only you see whose name you drew. A gift you give as
            someone&apos;s Secret Santa shows their registry&apos;s owners &ldquo;Secret Santa&rdquo; instead of
            your name and email, even after the event. We keep those apart, only to send you emails about your
            gift.
          </li>
          <li>
            <strong className="font-semibold text-primary">Everyone gives everyone.</strong> At an event where
            every guest gives to everyone, you add one of your Regibee wishlists after you RSVP, which takes an
            account. The event&apos;s guests and hosts see it on the invitation, with your name. When gifts are
            mailed, you also give a shipping address. The host chooses who sees it: every guest taking part, or
            only guests who reserve a gift from your list. The hosts don&apos;t see it, unless they&apos;re taking
            part too.
          </li>
          <li>
            <strong className="font-semibold text-primary">Group gifts.</strong> Someone with an account can
            start a group gift on an item and share its link, so friends can chip in. The item shows as reserved
            by their first name &ldquo;and others&rdquo;, and anyone with the link sees the total they&apos;re
            collecting and how to pay them back. To chip in, you give your name, your email address and an
            amount. The person who started it sees your name, email, amount and whether they&apos;ve marked it
            paid. Others with the link see your name and the total so far, not your amount. The person the gift
            is for, and anyone helping manage their list, see only that the item is reserved, never who chipped
            in or how much. Regibee doesn&apos;t handle the money: you pay the person who started it directly.
          </li>
          <li>
            When you give a gift or suggest an item, your browser gets an anonymous Regibee session: a random
            ID with no name or email attached. A cookie also remembers which gifts you gave from that browser,
            so the registry can show you your own gifts.
          </li>
          <li>
            If you have an account with a confirmed email address, its Saved tab lists the gifts given and the
            group gifts chipped in to with that email address, on any list. Only you see that list.
          </li>
        </List>
      </Section>

      <Section id="app">
        <P>
          The app signs in to the same account and does what your account can do on the website, under the
          same rules: your registries, saved items, gift ideas and inspiration, events, following and settings. For most
          screens it asks regibee.com for what to show, and sends your changes there, with your sign-in.
        </P>
        <List>
          <li>
            <strong className="font-semibold text-primary">Sharing and pasting products.</strong> When you share
            a product to Regibee or paste a link, the app reads the product&apos;s name, price, pictures,
            barcode number and the store&apos;s category for it on your phone. The category only helps suggest
            one of yours and isn&apos;t saved. A link from another app, or a pasted one, opens in a hidden browser view on your phone, so the
            store sees a visit from your phone just as if you&apos;d opened the page yourself. Nothing goes to
            Regibee until you save the item.
          </li>
          <li>The app reads your clipboard only when you tap Paste.</li>
          <li>
            <strong className="font-semibold text-primary">Other people&apos;s pages.</strong> Someone else&apos;s
            registry, profile or invitation opens as its regibee.com page inside the app, signed in as you, so
            it works the way it does for your account on the website. That page keeps the same cookies in the
            app that regibee.com keeps in a browser. The app and that page share which gifts you gave: when the
            app opens a page, it sends regibee.com your gifts so the page shows them as yours, and it reads the
            page&apos;s gifts cookie to learn about gifts you gave there. The cookie inside the app also notes
            which account the gifts belong to, so another account signed in on the same phone doesn&apos;t get
            them. A link to a store or any other site opens in your
            phone&apos;s browser.
          </li>
          <li>
            <strong className="font-semibold text-primary">Updates.</strong> Each time the app opens, it asks
            Expo, which delivers the app&apos;s updates, whether there&apos;s a newer version. It sends which
            version it&apos;s running, whether your phone is an iPhone or Android, and a random ID the app made
            for your phone, which Expo uses to count how many phones run each version. Your account and
            registries aren&apos;t sent.
          </li>
          <li>
            <strong className="font-semibold text-primary">Kept on your phone.</strong> Your sign-in session, a
            copy of what you last saw, such as your registries, events and gift history, so the app opens quickly, the
            registry you last added to, and the gifts you gave on other people&apos;s lists, so the app knows
            they&apos;re yours. It also keeps, for each account, the date of the newest update you closed What&apos;s
            new on, so it shows only once. It keeps which invitations were opened on the phone, so each one&apos;s opening
            animation plays once, and whether you turned on the compact guest list for your events. If you close the offer of a free account on a page for guests, it keeps that, so the offer doesn&apos;t
            show again, and while you sign up or log in from the offer, it keeps the page to go back to, for up to a day. With notifications on, it also keeps the phone&apos;s notification token
            and whether you turned notifications off. Signing out removes the session, the copy and the token. Deleting the app removes everything it kept.
          </li>
          <li>
            <strong className="font-semibold text-primary">The demo.</strong> &ldquo;Look around first&rdquo;
            shows a sample registry held in the app&apos;s memory. Nothing you do in it is saved or sent to us.
          </li>
          <li>
            <strong className="font-semibold text-primary">Photos and the camera.</strong> When you add a photo,
            you choose between taking one and picking one. Picking opens your phone&apos;s photo picker, and the
            app only gets the photo you choose. Taking one asks for the camera the first time, and the app only
            gets the photo you take. Either way it shrinks the photo and uploads it as the picture for an item, a
            registry, an invitation or your profile, the same as the website does.
          </li>
          <li>
            <strong className="font-semibold text-primary">Contacts.</strong> When you tap Add from contacts on
            an event&apos;s guest list or a group, your phone&apos;s contact picker opens. The app reads the name,
            email addresses and phone numbers of the one person you pick and puts them in the form. Nothing is
            sent until you tap Add, and then only that name and the email and phone number you chose. On iPhone this needs no permission. On
            Android the app has to ask to read your contacts first, and it still only reads the person you pick.
          </li>
          <li>
            <strong className="font-semibold text-primary">Notifications.</strong> After you sign in, the app
            asks whether to send you notifications. If you allow them, it saves a token for your phone with your
            account, so we can tell you when someone asks to follow you, replies to your event&apos;s
            invitation or comments on it, gives a gift on your registry, suggests an item for it, or asks for
            your address, when someone replies to your comment on an invitation or thanks you for a gift, and
            when a host invites you to an event, reminds you about it, writes to its guests,
            changes it, cancels it or takes you off its sign-up sheet. In a Secret Santa, we also tell you when
            names are drawn, when the person you drew adds a wishlist, and before the event, without saying whose
            name you drew. A notification can include what they wrote. A gift you hid from yourself stays hidden. We send them
            through Expo, which passes them to Apple or Google to deliver. A notification shows on your lock
            screen unless you change that in your phone&apos;s settings. Turn them off on the Account tab or in
            your phone&apos;s settings. Signing out or turning them off deletes the token. For each notification
            we send you, we keep a record of what kind it was, such as a new RSVP, whether Expo delivered it, and
            when you tapped it, not what it said, so we can check that notifications work and are useful.
          </li>
          <li>
            <strong className="font-semibold text-primary">Usage counts.</strong> The app tells PostHog which
            screens you open and when it opens or closes, with your phone&apos;s model, system version and
            language and the app&apos;s version, whether you saw, tapped or closed the offer of an account while signed out,
            which kind of page led you to sign up,
            and, once you sign in, your account&apos;s ID. Screen names
            never say which registry, item or event, and the gift idea, inspiration and gift history screens aren&apos;t counted. The app keeps a
            random ID for your phone and any counts it hasn&apos;t sent yet. Signing out starts a new ID.
          </li>
          <li>The app doesn&apos;t ask for your location or microphone.</li>
        </List>
      </Section>

      <Section id="extension">
        <P>
          The Chrome extension brings the items on your registries at {extensionStores} into Regibee. It reads
          pages only in these cases:
        </P>
        <List>
          <li>
            <strong className="font-semibold text-primary">Your store registry pages.</strong> When you open your
            registry at one of those stores, it reads the items on the page: their names, prices, pictures,
            quantities and registry links. It compares them with your Regibee registry. Items are added to
            Regibee when you pick them, or on their own if you turn on automatic mode. Items already on Regibee
            get their store registry links, so gifts bought through Regibee count at the store.
            Regibee keeps the link each one had before, so you can switch back.
          </li>
          <li>
            <strong className="font-semibold text-primary">What&apos;s been bought from your Amazon baby
            registry.</strong> When you open that registry, or a list with items from it on regibee.com, the
            extension reads how many of each item have been bought, at most once an hour. It reads the page your
            guests see on Amazon, as whoever is signed in there. From regibee.com, it does this in a background tab
            and then closes it. It sends the counts to Regibee, which shows those items as taken to your guests, and
            to you unless you chose not to see your gifts. It doesn&apos;t read who bought them.
          </li>
          <li>
            <strong className="font-semibold text-primary">The page you&apos;re on, when you ask.</strong> It reads
            a product page only when you click its toolbar button, use its &ldquo;Add to Regibee&rdquo; menu item
            or press its shortcut. It reads the product&apos;s name, price, pictures, barcode number and the
            store&apos;s category for it. The category only helps suggest one of yours and isn&apos;t saved. You can add
            the product to a registry or save it as a gift idea, which only you can see.
          </li>
          <li>
            <strong className="font-semibold text-primary">An Elfster wishlist, when you ask.</strong> When you
            click its toolbar button on a wishlist on elfster.com, it reads that wishlist&apos;s items from
            Elfster: their names, prices, pictures, quantities, notes and the links to their shops. It compares
            them with your Regibee registry and adds the ones you pick. If you keep a list in sync with the
            wishlist, it also reads how many of each item have been bought or received on Elfster, and sends
            the wishlist and those counts to Regibee each time you open the wishlist there. Regibee adds
            items that are new on the wishlist to your list. It uses the counts only to show those items as
            taken to your guests, and never shows them to you.
          </li>
          <li>
            <strong className="font-semibold text-primary">A Babylist registry, when you ask.</strong> When you
            click its toolbar button on a registry on babylist.com, it reads that registry&apos;s items from
            Babylist as whoever is signed in there: their names, prices, pictures, quantities, notes and links.
            It doesn&apos;t read what&apos;s been bought. It compares them with your Regibee registry and adds the
            ones you pick.
          </li>
          <li>
            <strong className="font-semibold text-primary">A synced Elfster wishlist, in the background, if you
            allow it.</strong> If you let the extension read Elfster, which Chrome asks you about first, it also
            syncs the list when you open it on regibee.com, at most once an hour. It opens a page on elfster.com
            in a background tab, reads the same wishlist and counts as whoever is signed in to Elfster in your
            browser, sends them to Regibee and closes the tab. It reads nothing else on Elfster. You can take
            the access away in Chrome&apos;s settings for the extension.
          </li>
          <li>
            <strong className="font-semibold text-primary">Store links on regibee.com.</strong> When
            you paste a link from one of those stores while adding an item, or click &ldquo;Fill them in&rdquo; on
            a list whose items are missing a photo or price, the extension may open each link in a background tab,
            read the product, and close the tab. If the link is a short one, such as a.co, Regibee saves the full
            address it opens instead. When you open one of your lists, it also checks the prices of a
            few items whose price hasn&apos;t been checked for a week, the same way. The list shows when it&apos;s
            checking, and you can stop it. Your browser remembers for a week which items it couldn&apos;t read, so
            it can try the others first. That stays in your browser and isn&apos;t sent to us.
          </li>
        </List>
        <P>
          It doesn&apos;t read any other pages or your browsing history. In your browser it keeps its own Regibee
          session, your name and email address, your list of registries, the names of the people you&apos;ve
          saved gift ideas for, which store items you&apos;ve already seen, and when it last synced each Elfster
          wishlist in the background or read each Amazon registry. Disconnecting the extension removes them, and removing it from Chrome removes
          everything it kept.
        </P>
      </Section>

      <Section id="emails">
        <P>
          We send account emails, such as confirming your address, resetting your password, telling you when
          your password changed, and one welcome email when you make an account. We also send emails
          about things people do on Regibee. Emails in a host&apos;s name come from
          regibee@invites.regibee.com, and the rest from notifications@regibee.com. They go:
        </P>
        <List>
          <li>
            to owners and hosts, when someone replies to a comment they wrote on an invitation, asks for their address, and when someone gives a gift, sends money to a fund,
            suggests an item, or RSVPs, either one
            at a time or in one email a day, and a few days after a list&apos;s date, with who gave what;
          </li>
          <li>
            to guests, to send an address they asked for, to confirm a gift or an RSVP, to remind them before a reservation ends, to invite them to
            an event, with the host&apos;s messages and any changes to it, to remind them before the reply-by
            date and before the event, if the event is cancelled, when someone replies to a comment they wrote on
            an invitation, with a thank-you for a gift, if an item they gave or reserved is taken off a
            list, and if the list&apos;s owner cancels their reservation;
          </li>
          <li>
            to people invited to help manage a registry or co-host an event, to people someone asks to follow,
            and to people whose follow request is approved;
          </li>
          <li>
            to gift exchange members, with the name they drew, when that person adds a wishlist, and before the
            event;
          </li>
          <li>
            to followers, 10 days before the birthday of someone they follow who approved them and added a
            birthday to their gift profile;
          </li>
          <li>
            to owners who hide what&apos;s been reserved, once, the day after an event, when its gifts are
            revealed;
          </li>
          <li>
            to the person who starts a group gift, with its link and when someone chips in, and to people who
            chip in, with their own link to change it and when it&apos;s bought or called off, and to the person
            who started it when it reaches its goal;
          </li>
          <li>to hosts who can change an event&apos;s plan, on Mondays before it, with what&apos;s due that week;</li>
          <li>to the person an event is for, when its host asks them to make a gift list;</li>
          <li>
            to owners when someone links their registry to an event, or when a store&apos;s completion discount
            for their registry may be open.
          </li>
        </List>
        <P>
          You can choose how you get gift emails, and turn off follow request emails, birthday emails and weekly
          planning emails, on your Account page. You can turn off RSVP emails and the reply-by reminder for each event you host.
        </P>
        <P>
          Our email service, Resend, records when one of our emails is opened and which of its links are
          clicked. It does this with a tiny image in the email, and by sending links through its own address on
          the way to where they go. Your email app may block the image. We look at this to check that our
          emails arrive and work, never for advertising. For an event&apos;s invitations, reminders and messages, we also
          show the host and their co-hosts whether each guest&apos;s email was delivered, bounced or opened.
        </P>
      </Section>

      <Section id="cookies">
        <List>
          <li>Sign-in cookies keep you signed in, and keep a guest&apos;s anonymous session.</li>
          <li>A cookie remembers the gifts a guest gave from that browser, for up to a year.</li>
          <li>
            When a guest opens a gift link from an event invitation, a cookie remembers who they are for up to
            60 days, so the gift form fills in their name and email, and, when everyone gives everyone, so they
            see which of the other guests reserved what.
          </li>
          <li>
            When you chip in on a group gift, a cookie remembers your pledge for up to a year, so you can change
            it from that browser.
          </li>
          <li>
            If you pick light or dark in the account menu, your browser remembers it. It stays in your browser
            and isn&apos;t sent to us.
          </li>
          <li>
            If you turn on the compact guest list for your events, your browser remembers it. It stays in your
            browser and isn&apos;t sent to us.
          </li>
          <li>
            When you&apos;re signed in, your browser remembers the date of the newest update you closed the
            What&apos;s new box on, so the box shows only once.
          </li>
          <li>
            Some invitations open with a short animation. Your browser remembers which invitations you&apos;ve
            opened, so each plays only once. It stays in your browser and isn&apos;t sent to us.
          </li>
          <li>
            If you close the box that suggests making an account after you RSVP or give a gift, your browser
            remembers it, so the box stays closed. It stays in your browser and isn&apos;t sent to us.
          </li>
          <li>
            In the Regibee app, a cookie tells a regibee.com page that it&apos;s showing inside the app, so the
            page leaves out the website&apos;s top bar.
          </li>
          <li>
            There are no advertising or tracking cookies. The website runs PostHog&apos;s script to count which
            pages are opened, see where people click and scroll, and record some visits (see{" "}
            <a href="#sharing" className={linkClass}>
              who else handles it
            </a>
            ). It keeps a random visitor ID and visit ID in your browser&apos;s session storage, which your
            browser clears when you close the tab. Our fonts load from regibee.com itself.
          </li>
        </List>
        <P>The app and the extension keep the things listed in their sections above.</P>
        <P>
          Regibee doesn&apos;t follow you across other sites, and doesn&apos;t let advertising companies collect
          information about you on Regibee. If your browser sends &ldquo;Do Not Track&rdquo;, the website&apos;s
          PostHog script doesn&apos;t count or record your visits.
        </P>
      </Section>

      <Section id="reports">
        <P>
          Anyone can report a profile, a comment or a photo on an invitation, an invitation or a list. A report keeps the
          reason you picked, your note, when you sent it and a copy of what you reported as you saw it, such as
          the comment&apos;s words or the list&apos;s title, and the account it belongs to. For a photo in an event&apos;s album, it keeps who added it and the event&apos;s title, not the photo. We email it to our
          support team. If you&apos;re signed in, the report keeps your account, and our team can reply to your
          account&apos;s email address. If you aren&apos;t, we keep a scrambled form of your internet address for a
          day, only to limit how many reports one person can send, then delete it. The person you report
          isn&apos;t told, and never learns who reported them. When our support team has looked into a report, they
          mark it handled, with a note if they like, which is deleted with the report.
        </P>
        <P>
          If our support team suspends an account, it can&apos;t sign in, and its profile, lists, invitations and
          comments don&apos;t show to anyone else. We keep the reason, when it happened and who on our team did it
          until the suspension is lifted or the account is deleted. We keep a record of each suspension, each lifted
          suspension and each report marked handled, with its note, which is deleted with the account it was about.
        </P>
        <P>
          We also check new words and photos before saving them where other people can see them, such as comments,
          titles, item names, profile photos and photos in an event&apos;s album. Words are checked against a list of slurs and sexual words, and
          photos for nudity, on our own server. No other service sees them, and we don&apos;t keep anything from the
          check. If something is refused, it isn&apos;t saved, and an uploaded photo is deleted.
        </P>
      </Section>

      <Section id="use">
        <P>We use your information only to run Regibee:</P>
        <List>
          <li>to show your registries, events and profile to the people you share them with;</li>
          <li>to record gifts and RSVPs, and tell the right people about them;</li>
          <li>to send the emails above;</li>
          <li>to keep accounts secure, look into reports, stop abuse such as mass searches for people, and fix problems;</li>
          <li>to see which parts of Regibee people use and where they get stuck, so we can improve it.</li>
        </List>
        <P>We don&apos;t use it to build advertising profiles, and we don&apos;t sell it.</P>
      </Section>

      <Section id="sharing">
        <P>These services handle information for us, only to run Regibee:</P>
        <List>
          <li>
            <strong className="font-semibold text-primary">Supabase</strong> stores the database and uploaded
            photos, and runs sign-in.
          </li>
          <li>
            <strong className="font-semibold text-primary">Google and Apple</strong> sign you in when you choose
            &ldquo;Continue with Google&rdquo; or &ldquo;Continue with Apple&rdquo;, and send us your name and
            email address. They don&apos;t get anything from your Regibee account.
          </li>
          <li>
            <strong className="font-semibold text-primary">Vercel</strong> hosts the website and runs its server.
          </li>
          <li>
            <strong className="font-semibold text-primary">GitHub and Cloudflare</strong> help us keep our own
            backups, in case something goes wrong with the database. Each night a job on GitHub&apos;s servers
            copies the database and uploaded photos, except the photos in event albums, encrypts the copy and sends it to Cloudflare, which stores
            it. Only we have the key that opens it. GitHub doesn&apos;t keep a copy.
          </li>
          <li>
            <strong className="font-semibold text-primary">Resend</strong> sends our emails, including the
            ones that confirm your email address and reset your password, and records whether they&apos;re
            opened and clicked.
          </li>
          <li>
            <strong className="font-semibold text-primary">Expo</strong> builds the app, delivers its updates,
            and sends its notifications through Apple and Google. Each notification goes with your phone&apos;s
            token, and holds the words you see.
          </li>
          <li>
            <strong className="font-semibold text-primary">Google Maps</strong> suggests places when you&apos;re
            signed in and type in an event&apos;s Place or Address field, or the street of a shipping address. It
            gets what you type in that field and your rough location, worked out from your IP address, so nearby
            places come first. It doesn&apos;t get your name, your email or anything else you typed. When you pick a place for an event, we save Google&apos;s ID for it with the
            event, so the maps link opens that place.
          </li>
          <li>
            <strong className="font-semibold text-primary">PostHog</strong> counts how Regibee is used, and
            stores what it collects in the United States. It gets events such as &ldquo;made a registry&rdquo;,
            &ldquo;added an item&rdquo;, &ldquo;gave a gift&rdquo;, &ldquo;wrote down a gift&rdquo;, &ldquo;opened a page&rdquo; or &ldquo;used
            Regibee while signed in&rdquo;, with your account&apos;s ID if you&apos;re signed in, the kind of device
            and browser, your rough location (country,
            region and city), which website or app it came from, and which store a product came from. When you add an
            item, it gets how you added it, such as from a link or one of our baby checklist&apos;s suggestions, and
            which entry on our checklist it was for, such as &ldquo;stroller&rdquo;. When you make an account, it also
            gets what kind of page or email led you to sign up, such as an invitation or a registry, but not which one.
            Apart from the checklist entry, these counts never include your name, your email, messages, what a registry
            holds, the words of a comment, the private part of a registry&apos;s or invitation&apos;s link, or anything
            about your gift ideas. For something you save to Inspiration, they say only that you saved something. For a gift you write down, they never say what it was, who it was from or for, or
            when. Guests&apos; gifts and RSVPs are counted
            without any ID that ties them to each other or to a person. On the website, PostHog also gets where
            people click and scroll on each page and whether the offer of an account was seen, tapped or closed, and
            records some visits: the page as it looked, how it changed,
            and where the mouse moved and clicked. A recording shows the words and pictures on the page, so it
            can show the names of registries, items and people, and messages and comments that were on the
            screen. It never shows what you type into a field, your gift ideas, your inspiration, your gift history or the support team&apos;s pages,
            and the private part of every registry&apos;s and invitation&apos;s link is hidden. Recordings
            aren&apos;t tied to your account. The app isn&apos;t recorded. PostHog works out the rough location
            from your IP address when an event arrives, then throws the address away without keeping it.
          </li>
        </List>
        <P>
          Like most websites, these services keep logs of requests, such as IP addresses and times, to keep
          things running and secure.
        </P>
        <P>Some things reach other sites because of how the web works:</P>
        <List>
          <li>
            When you paste a product link on regibee.com, our server opens that page to read the product.
          </li>
          <li>
            Item pictures often load from the store that hosts them, so that store sees the request when you view
            a registry.
          </li>
          <li>
            Links to stores, Venmo, PayPal, maps and calendars take you to those services, and their own privacy
            policies apply there.
          </li>
        </List>
        <P>
          We&apos;ll share information with anyone else only if you ask us to, or if the law requires it.
        </P>
      </Section>

      <Section id="your-choices">
        <List>
          <li>
            <strong className="font-semibold text-primary">See and change.</strong> Edit your registries, items,
            funds, events, gift ideas, inspiration and gift history wherever you see them on your dashboard. Change your name and how people can find
            you on your{" "}
            <Link href="/dashboard/account" className={linkClass}>
              Account page
            </Link>
            .
          </li>
          <li>
            <strong className="font-semibold text-primary">Delete.</strong> Delete items, registries, events,
            gift ideas, inspiration and gifts you wrote down whenever you like. Delete your whole account on your{" "}
            <Link href="/dashboard/account" className={linkClass}>
              Account page
            </Link>
            , or on the Account tab in the app. That deletes your sign-in and profile, your follows, follow
            requests and blocks, your groups, your gift ideas, your inspiration, your gift history, your phones&apos; notification tokens and the records of notifications sent to them, the events you made with their guest lists and RSVPs, and what PostHog counted under your account&apos;s ID. It signs you out of
            the website, the app and the extension.
          </li>
          <li>
            <strong className="font-semibold text-primary">Your registries when you delete your account.</strong>{" "}
            A registry only you manage is deleted with its items, funds, photos, suggestions and the gifts
            guests gave on it. A registry you share goes to the person who joined first in helping you manage
            it, with everything on it. Registries you only help manage stay with their owner, and you lose access.
          </li>
          <li>
            <strong className="font-semibold text-primary">Gifts and RSVPs.</strong> These stay with the registry
            or event they were for, and a gift is deleted when the owner deletes the item or cash fund it was
            for. They aren&apos;t tied to an account, even if you have one, because we only have the name and
            email you typed. To have yours removed, ask the owner, or email us.
          </li>
          <li>
            <strong className="font-semibold text-primary">Anything else.</strong> Email us at <ContactEmail /> for
            a copy of your information, or for anything you can&apos;t do yourself. We&apos;ll reply within 30
            days.
          </li>
        </List>
        <P>
          Depending on where you live, the law may give you more rights over your information, such as getting
          a copy of it, correcting it, deleting it or objecting to how it&apos;s used. You can use any of them by
          emailing us, and we won&apos;t treat you differently for doing so.
        </P>
      </Section>

      <Section id="keeping">
        <P>
          We keep your information until you delete it or your account. Gifts, suggestions and RSVPs stay with
          the registry or event they were for until its owner deletes it. A gift goes sooner if the owner deletes
          the item or cash fund it was for. A group gift and the pledges on it stay until the registry is deleted
          or the person who started it deletes their account, and so does its reservation of the item, even if
          the owner deletes the item. We keep a note of
          each birthday email we send for 60 days, so the same one is never sent twice, and the record of each
          notification we send, and of each email about replies to your comments, for 30 days. We delete each report a
          year after it&apos;s sent. Deleted information stays in our own encrypted backups until
          they expire: we keep each night&apos;s copy for 30 days, and one copy a month for a year. It can also
          stay in our
          providers&apos; backups, and records of emails already sent can stay in our email service&apos;s logs,
          until they expire on those providers&apos; own schedules. Usage counts and recordings stay in PostHog
          until its plan&apos;s retention period removes them. Counts under your account&apos;s ID are deleted
          with your account. Recordings aren&apos;t tied to an account, so they stay until that period ends.
        </P>
      </Section>

      <Section id="security">
        <P>
          Every connection to Regibee is encrypted. Access rules in the database let each person reach only what
          they&apos;re allowed to. Guest lists, gift exchanges, groups, group gifts, gift histories, follows, blocks, the
          notes of birthday emails sent, the records of notifications and reply emails sent, reports and suspensions can be read only by our server. Our support team can access the
          information in your account, including private registries, gift ideas and inspiration, when they need to help with
          a problem. No system
          is perfectly secure, so if you find a problem, please email us at <ContactEmail />.
        </P>
      </Section>

      <Section id="children">
        <P>
          Regibee is for adults planning gifts and events, and isn&apos;t meant for children. Please don&apos;t
          use it if you&apos;re under 13. A registry may mention a child, such as a baby&apos;s name, or a
          child&apos;s sizes and birthday on a list kept for them, and you decide what to put there. If you think a child has given us their information, email us and we&apos;ll
          delete it.
        </P>
      </Section>

      <Section id="changes">
        <P>
          When we change this policy, we&apos;ll update the date at the top. If a change affects how we use
          information you&apos;ve already given us, we&apos;ll tell account holders by email or on the site
          first.
        </P>
      </Section>

      <Section id="contact">
        <P>
          Regibee is run from {PRIVACY_FACTS.location}. Questions and requests about your information go to{" "}
          <ContactEmail />.
        </P>
      </Section>
    </PolicyPage>
  );
}
