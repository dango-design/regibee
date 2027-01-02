import Link from "next/link";
import {
  PolicyList as List,
  PolicyPage,
  PolicySection,
  PolicyText as P,
  policyLinkClass as linkClass,
} from "@/components/policy-page";
import { PRIVACY_FACTS } from "@/components/privacy-policy";

// The terms of use at /terms: what people may not do on Regibee, what happens
// if they do, and what Regibee is and isn't responsible for. Google Play asks
// for terms that say what isn't allowed. Keep them true to what the code does,
// and update TERMS_EFFECTIVE_DATE with any change.

const TERMS_EFFECTIVE_DATE = "January 2, 2027";

const sections = [
  { id: "who", title: "Who can use Regibee" },
  { id: "account", title: "Your account" },
  { id: "content", title: "What you add" },
  { id: "not-allowed", title: "What isn't allowed" },
  { id: "enforcement", title: "If someone breaks these rules" },
  { id: "gifts", title: "Gifts and money" },
  { id: "events", title: "Events and emails to guests" },
  { id: "other-sites", title: "Stores and other services" },
  { id: "ideas", title: "Checklists, plans and prices" },
  { id: "our-work", title: "Regibee's own work" },
  { id: "ending", title: "Leaving, and changes to Regibee" },
  { id: "liability", title: "What we're responsible for" },
  { id: "law", title: "Law and disputes" },
  { id: "changes", title: "Changes to these terms" },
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

function ContactEmail() {
  return (
    <a href={`mailto:${PRIVACY_FACTS.contactEmail}`} className={linkClass}>
      {PRIVACY_FACTS.contactEmail}
    </a>
  );
}

function Term({ children }: { children: React.ReactNode }) {
  return <strong className="font-semibold text-primary">{children}</strong>;
}

/** The terms page's markup. */
export function TermsOfUse({ nav }: { nav: React.ReactNode }) {
  return (
    <PolicyPage
      nav={nav}
      title="Terms of use"
      effectiveDate={TERMS_EFFECTIVE_DATE}
      sections={sections}
      intro={
        <>
          These are the rules for using Regibee. They cover regibee.com, the Regibee app for iPhone and Android, and
          the Regibee browser extension, with or without an account. By using Regibee, you agree to them. If you
          don&apos;t agree, please don&apos;t use it.
        </>
      }
      short={
        <>
          <li>What you add is yours. Only add things you have the right to share.</li>
          <li>
            No sexual or vulgar pictures, harassment, hate, threats, scams or spam. We can remove it and close the
            account, without warning.
          </li>
          <li>
            Gifts come from stores, and money for cash funds goes straight from one person to another, not through
            Regibee.
          </li>
          <li>We work to keep Regibee running well, but we can&apos;t promise it will always work or be right.</li>
        </>
      }
    >
      <Section id="who">
        <P>
          Regibee is for adults planning gifts and events. You must be at least 13 to use it. If you&apos;re under 18, a
          parent or guardian has to agree to these terms for you. You can&apos;t use Regibee if we&apos;ve closed your
          account for breaking these terms, or if the law doesn&apos;t allow it.
        </P>
      </Section>

      <Section id="account">
        <List>
          <li>Use your own email address, and a name people will know you by.</li>
          <li>
            Keep your password to yourself. You&apos;re responsible for what happens on your account, so email us if you
            think someone else is using it.
          </li>
          <li>
            If you let someone help manage a registry or an event, they can see and change things on it. Invite only
            people you trust.
          </li>
        </List>
      </Section>

      <Section id="content">
        <P>
          You own what you add to Regibee, such as photos, lists, invitations, messages and comments. You&apos;re
          responsible for it too.
        </P>
        <List>
          <li>
            <Term>What you let us do with it.</Term> You give us permission to store, copy, resize and show what you add,
            and to send it in emails, only to run Regibee for you and the people you share it with. The permission ends
            when you delete it, except for copies in emails already sent, on other people&apos;s registries or events, and
            in backups until they expire.
          </li>
          <li>
            <Term>What you promise us.</Term> You made it or have permission to use it, and sharing it doesn&apos;t break
            the law or anyone&apos;s rights.
          </li>
          <li>
            <Term>Other people&apos;s details.</Term> Add someone&apos;s name, email address, phone number or photo only for
            a real gift or event, and only if you think they&apos;d be fine with it. That goes for photos you add to
            an event&apos;s album too, most of all photos of other people&apos;s children.
          </li>
        </List>
        <P>
          Our{" "}
          <Link href="/privacy" className={linkClass}>
            privacy policy
          </Link>{" "}
          says who can see what you add, and how long we keep it.
        </P>
      </Section>

      <Section id="not-allowed">
        <P>
          These rules cover everything you add or send: photos, names, titles, notes, messages, comments, links and
          invitations. They apply to private lists and events too. Don&apos;t add, send or do any of these:
        </P>
        <List>
          <li>
            <Term>Sexual or vulgar content.</Term> No nudity, pornography or sexually explicit pictures or words.
          </li>
          <li>
            <Term>Anything that harms children.</Term> Nothing that sexualizes, exploits or endangers a child. We close the
            account and report it to the authorities.
          </li>
          <li>
            <Term>Harassment and hate.</Term> No bullying, threats or stalking, and no attacks on people for things such as
            their race, ethnicity, religion, disability, sex, gender identity or sexual orientation.
          </li>
          <li>
            <Term>Violence.</Term> Nothing that shows graphic violence, or encourages violence, terrorism, suicide or
            self-harm.
          </li>
          <li>
            <Term>Scams and lies about who you are.</Term> No pretending to be someone else, no made-up registries, events
            or cash funds, and no asking for money under false pretenses.
          </li>
          <li>
            <Term>Spam.</Term> Don&apos;t use invitations or messages to advertise, or to email people who have no reason to
            hear from you.
          </li>
          <li>
            <Term>Other people&apos;s private information.</Term> Don&apos;t post it without their permission.
          </li>
          <li>
            <Term>Other people&apos;s work.</Term> Don&apos;t use pictures, words or brands you don&apos;t have the right to
            use.
          </li>
          <li>
            <Term>Anything illegal.</Term> That includes asking for, offering or giving things that are against the law.
          </li>
          <li>
            <Term>Harm to Regibee.</Term> Don&apos;t spread malware, get into accounts or pages you aren&apos;t allowed to
            see, get around our limits, make accounts automatically, or collect people&apos;s information from our pages.
          </li>
        </List>
      </Section>

      <Section id="enforcement">
        <List>
          <li>
            <Term>Tell us.</Term> If you see something that breaks these rules, report it: use Report in the
            &ldquo;…&rdquo; menu on a profile, a comment or a photo in an event&apos;s album, or at the bottom of an invitation or a list. Or email{" "}
            <ContactEmail /> and say where it is and what&apos;s wrong. The person you report isn&apos;t told who
            reported them. If someone is in danger, call your local emergency number first.
          </li>
          <li>
            <Term>Automatic checks.</Term> Regibee refuses some words, such as slurs and sexual words, and photos that
            show nudity, when you save them. The checks miss things and sometimes refuse something fine, so the rules
            above apply either way.
          </li>
          <li>
            <Term>What you can do yourself.</Term> You can block someone from their profile or your list of followers,
            and an event&apos;s hosts can delete any comment or photo on it.
          </li>
          <li>
            <Term>What we can do.</Term> If we believe someone has broken these terms, or put other people or Regibee at
            risk, we can remove what they added, limit what they can do, or suspend or delete their account. For something
            serious, such as sexual content, threats, scams or harm to a child, we can do it right away and without
            warning. We can also pass information to the police when the law requires or allows it.
          </li>
          <li>
            <Term>If you think we got it wrong.</Term> Email us and we&apos;ll take another look.
          </li>
        </List>
        <P>
          We don&apos;t check everything people add before it shows, and we aren&apos;t responsible for what other people
          post.
        </P>
        <P>
          <Term>Copyright.</Term> If something on Regibee uses your work without permission, email us. Include your name
          and how to reach you, what the work is, a link to where it&apos;s used, a statement that you honestly believe the
          use isn&apos;t allowed, a statement under penalty of perjury that what you&apos;ve told us is accurate and that
          you own the work or act for its owner, and your signature (typing your name is fine). We close the accounts of
          people who keep doing this.
        </P>
      </Section>

      <Section id="gifts">
        <List>
          <li>
            <Term>Gifts come from stores.</Term> Unless we clearly say Regibee is the seller, you buy a gift from the store
            it links to. That store handles the order, delivery, returns and any problem with the product.
          </li>
          <li>
            <Term>Reserving isn&apos;t buying.</Term> Reserving a gift on Regibee tells others it&apos;s taken. It
            doesn&apos;t order or pay for it, and we can&apos;t promise that the person who reserved it will buy it.
          </li>
          <li>
            <Term>Money goes straight between people.</Term> Unless we clearly say a payment goes through Regibee, people
            pay each other directly for cash funds and group gifts, with a service such as Venmo, PayPal or Zelle. We
            can&apos;t see, check, stop or refund those payments. Pay only people you know, and check the details before
            you send.
          </li>
          <li>
            <Term>Disagreements.</Term> Anything about a gift or a payment is between the people involved. Any tax on it is
            theirs to work out too.
          </li>
        </List>
      </Section>

      <Section id="events">
        <List>
          <li>
            The hosts are responsible for their event: what it says, who comes, and what happens there. Regibee
            doesn&apos;t run, check or insure events.
          </li>
          <li>
            When you send invitations, reminders or messages, we email them for you. Send them only to people you know or
            who&apos;d expect to hear from you.
          </li>
          <li>We limit how many emails an account can send, and can stop sending for anyone who misuses them.</li>
          <li>An email can be late or land in spam. For anything important, check with your guests another way.</li>
        </List>
      </Section>

      <Section id="other-sites">
        <P>
          Regibee links to stores, payment services, maps and other sites, and reads product details from some of them. We
          don&apos;t run those sites, and their own terms apply when you use them. A store&apos;s name or product on Regibee
          doesn&apos;t mean the store works with us, unless we say so.
        </P>
        <P>
          <Term>How Regibee may earn money.</Term> We may earn a commission when someone buys through a store link on
          Regibee, or be paid by a store to show its products. We&apos;ll say so where you see those links or products.
        </P>
      </Section>

      <Section id="ideas">
        <P>
          Prices, product details, stock and tax estimates can be wrong or out of date, so check the store&apos;s page
          before you buy. Our checklists, gift suggestions and ready-made event plans are ideas to start from. They
          aren&apos;t medical, safety or other professional advice. Check for recalls, age limits and allergies yourself.
        </P>
      </Section>

      <Section id="our-work">
        <P>
          Regibee&apos;s name, design, illustrations and code belong to us or to the people we got them from. You can use
          them as part of using Regibee for your own gifts and events. Don&apos;t copy, resell or take them apart beyond
          what the law or their own licenses allow. If you send us an idea for Regibee, we can use it without paying you.
        </P>
        <P>
          If you got the app from Apple&apos;s App Store, Apple&apos;s standard license agreement for apps covers it too.
        </P>
      </Section>

      <Section id="ending">
        <List>
          <li>
            You can stop at any time, and delete your account on your{" "}
            <Link href="/dashboard/account" className={linkClass}>
              Account page
            </Link>{" "}
            or on the Account tab in the app. The{" "}
            <Link href="/privacy#your-choices" className={linkClass}>
              privacy policy
            </Link>{" "}
            says what that deletes.
          </li>
          <li>
            We can add, change or stop parts of Regibee. If we ever shut it down, we&apos;ll try to tell account holders
            first, so they can save what they need.
          </li>
          <li>
            The parts of these terms that should still apply after you leave do, such as those about what we&apos;re
            responsible for and about disputes.
          </li>
        </List>
      </Section>

      <Section id="liability">
        <P>Some places don&apos;t allow limits like these. There, they apply only as far as the law lets them.</P>
        <List>
          <li>
            <Term>No guarantees.</Term> Regibee is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;. We make no
            warranties of any kind, express or implied, including that it&apos;s fit for a particular purpose, is of a
            certain quality, doesn&apos;t infringe anyone&apos;s rights, or will always be available, secure or free of
            mistakes.
          </li>
          <li>
            <Term>What we don&apos;t cover.</Term> We aren&apos;t responsible for indirect or unexpected losses, for lost
            money, profits, information or gifts, or for what guests, hosts, gift givers, stores or payment services do.
          </li>
          <li>
            <Term>The most we&apos;d owe.</Term> If we are responsible for something, the most we&apos;d owe you in total is
            $100, or what you paid us in the 12 months before, whichever is more.
          </li>
          <li>
            <Term>If you cause a claim against us.</Term> If someone makes a legal claim against us because of what you
            added or because you broke these terms, you agree to cover what it reasonably costs us.
          </li>
        </List>
        <P>
          Nothing here limits responsibility that the law doesn&apos;t let us limit, such as for fraud, or takes away rights
          the law gives you as a consumer.
        </P>
      </Section>

      <Section id="law">
        <P>
          If something goes wrong, please email us first. Most problems can be sorted out that way. These terms follow the
          laws of California, United States. If we can&apos;t sort it out, the case goes to the state or federal courts in
          California, unless the law where you live gives you the right to use your own courts.
        </P>
        <P>
          If a court finds that one part of these terms doesn&apos;t hold, the rest still applies. If we don&apos;t enforce a
          part right away, we can still do so later.
        </P>
      </Section>

      <Section id="changes">
        <P>
          When we change these terms, we&apos;ll update the date at the top. If a change matters to your rights, we&apos;ll
          tell account holders by email or on the site before it starts. If you keep using Regibee after that, you agree to
          the new terms.
        </P>
      </Section>

      <Section id="contact">
        <P>
          Regibee is run from {PRIVACY_FACTS.location}. Questions about these terms go to <ContactEmail />.
        </P>
      </Section>
    </PolicyPage>
  );
}
