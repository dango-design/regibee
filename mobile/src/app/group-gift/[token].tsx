// A group gift's page, where friends chip in: the website's
// /group-gift/<token> page (src/components/group-gift-page.tsx), from the
// same loader (src/lib/group-gift-page.ts on the website), with its words.
// Everyone with the link sees the gift, the total and who's in, signed in or
// not. The organizer also sees what each person pledged, ticks them off as
// they pay, and marks it bought or calls it off. The list's owner only
// learns that it's a surprise.

import * as Clipboard from "expo-clipboard";
import { Stack, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useMemo, useState } from "react";
import { Platform, Pressable, RefreshControl, Share, StyleSheet, View } from "react-native";

import { NO_CONFIRMATION_EMAIL } from "@shared/account-levels";
import {
  groupGiftBanner,
  groupGiftFinishedText,
  groupGiftFinishText,
  groupGiftPath,
  groupGiftProgress,
  groupGiftUrl,
  parseGroupGiftAmount,
  type GroupGiftPledgeView,
  type GroupGiftView,
  type GroupGiftViewer,
} from "@shared/group-gifts";
import { formatAmount, formatPrice } from "@shared/money";
import { groupGiftPayback, paymentNote } from "@shared/payment-links";

import { GuestAgreeToTerms } from "@/components/agree-to-terms";
import { ConfirmDelete } from "@/components/confirm-delete";
import { Icon } from "@/components/icon";
import { ItemImage } from "@/components/item-image";
import { KeyboardScrollView } from "@/components/keyboard";
import { PaymentOptions } from "@/components/public-list/payment-options";
import { Button, Card, Divider, EmptyState, Field, haptic, LoadingState, Pill, ProgressBar, Text } from "@/components/ui";
import { UpdateFailedNotice, updatingHeader, useUpdateStatus } from "@/components/update-status";
import { errorMessage } from "@/lib/data";
import { useChangeGroupGift, useGroupGift, type GroupGiftChange } from "@/lib/group-gift-data";
import { pageContent } from "@/lib/layout";
import type { EventLink } from "@/lib/public-list-data";
import { usePullToRefresh } from "@/lib/pull-to-refresh";
import { SITE_URL } from "@/lib/supabase";
import { radius, spacing, useTheme } from "@/lib/theme";
import { openSite, openWebView } from "@/lib/web";

export default function GroupGiftScreen() {
  // `p` is a pledger's own pledge, from the link in their email. `event` and
  // `g` are the invitation it was opened from, to fill in the guest's name.
  const { token, p, event, g } = useLocalSearchParams<{ token: string; p?: string; event?: string; g?: string }>();
  const link: EventLink | null = useMemo(() => (event && g ? { event, token: g } : null), [event, g]);
  const theme = useTheme();
  const page = useGroupGift(token, p || null, link);
  const pull = usePullToRefresh(page.refetch);
  const update = useUpdateStatus(page, pull.refreshing);
  const data = page.data;

  if (data === undefined) {
    if (!page.isError) return <LoadingState />;
    const webPath = `${groupGiftPath(token)}${p ? `?p=${encodeURIComponent(p)}` : ""}`;
    return (
      <EmptyState
        icon="error"
        title="Couldn't load this"
        message={errorMessage(page.error)}
        action={
          <View style={{ gap: spacing.sm, alignItems: "center" }}>
            <Button title="Try again" icon="refresh" variant="secondary" size="medium" onPress={() => page.refetch()} />
            {/* An older website without the app's loader still has the page. */}
            <Button title="Open the website's page" variant="ghost" size="medium" onPress={() => openWebView(webPath, { replace: true })} />
          </View>
        }
      />
    );
  }
  if (data === null) {
    return (
      <EmptyState
        icon="gift"
        title="This link doesn't open a group gift"
        message="Check that you copied the whole link, or ask the person who started it to send it again."
      />
    );
  }
  if (data.surprise) {
    const { listSlug } = data;
    return (
      <EmptyState
        icon="gift"
        title="This one's a surprise"
        message="Someone is planning a gift from a list you manage."
        action={<Button title="Back to your list" variant="secondary" size="medium" onPress={() => openSite(`/r/${listSlug}`)} />}
      />
    );
  }
  return (
    <>
      <Stack.Screen options={{ title: "Group gift", ...updatingHeader(update, theme.textSecondary) }} />
      <KeyboardScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.xl, paddingBottom: 120 })}
        refreshControl={<RefreshControl {...pull} tintColor={theme.tint} />}
      >
        {update === "failed" ? <UpdateFailedNotice title="Couldn't update this group gift" onRetry={() => page.refetch()} /> : null}
        <GroupGift view={data.view} viewer={data.viewer} />
      </KeyboardScrollView>
    </>
  );
}

type Finish = "bought" | "calloff";

function GroupGift({ view, viewer }: { view: GroupGiftView; viewer: GroupGiftViewer }) {
  const theme = useTheme();
  const change = useChangeGroupGift(view.token);
  const [notice, setNotice] = useState("");
  const [listError, setListError] = useState("");
  const [finishError, setFinishError] = useState("");
  // What the organizer is asked. It's kept while the dialog fades out, so its words don't change.
  const [asking, setAsking] = useState<{ open: boolean; kind: Finish }>({ open: false, kind: "bought" });
  // Whose "Paid" is saving, and what it was changed to, so the tick shows at once.
  const [ticked, setTicked] = useState<Record<string, boolean>>({});

  const organizer = viewer.role === "organizer";
  const open = view.status !== "ended";
  const goal = view.goalAmount;
  const { percent, toGo } = groupGiftProgress(view.pledged, goal);
  const banner = groupGiftBanner(view, viewer);
  const finish = groupGiftFinishText(asking.kind, view);

  async function setPaid(person: GroupGiftPledgeView, paid: boolean) {
    const id = person.id;
    if (!id || id in ticked) return;
    haptic();
    setListError("");
    setTicked((was) => ({ ...was, [id]: paid }));
    try {
      await change.mutateAsync({ kind: "paid", pledgeId: id, paid });
    } catch (e) {
      setListError(errorMessage(e));
    } finally {
      setTicked(({ [id]: _, ...rest }) => rest);
    }
  }

  async function finishIt() {
    setFinishError("");
    try {
      await change.mutateAsync({ kind: asking.kind });
      haptic("success");
      setNotice(groupGiftFinishedText(asking.kind, view));
    } catch (e) {
      setFinishError(errorMessage(e));
    } finally {
      setAsking((was) => ({ ...was, open: false }));
    }
  }

  return (
    <>
      {/* The gift */}
      <Card style={{ gap: spacing.lg }}>
        <View style={{ flexDirection: "row", gap: spacing.lg }}>
          <ItemImage uri={view.item.imageUrl} size={104} art={{ title: view.item.title }} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text variant="footnote" tone="tint" style={{ fontWeight: "700" }}>
              A group gift for {view.recipientName}
            </Text>
            <Text variant="title" accessibilityRole="header">
              {view.item.title}
            </Text>
            {view.item.price != null ? (
              <Text variant="callout" style={{ fontWeight: "600" }}>
                {formatPrice(view.item.price)}
              </Text>
            ) : null}
            <Text variant="footnote" tone="tertiary">
              Started by {organizer ? "you" : view.organizerName}
              {view.event ? (
                <>
                  {" for "}
                  <Text
                    variant="footnote"
                    tone="tint"
                    style={{ fontWeight: "600" }}
                    accessibilityRole="link"
                    onPress={() => openSite(`/e/${view.event!.slug}`)}
                  >
                    {view.event.title}
                  </Text>
                </>
              ) : null}
            </Text>
          </View>
        </View>
        {view.item.url || view.listSlug ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {view.item.url ? (
              <Button title="See it" icon="external" size="small" variant="secondary" onPress={() => WebBrowser.openBrowserAsync(view.item.url!)} />
            ) : null}
            {view.listSlug ? (
              <Button
                title={`${view.recipientName}'s list`}
                icon="gift"
                size="small"
                variant="secondary"
                onPress={() => openSite(`/r/${view.listSlug}`)}
              />
            ) : null}
          </View>
        ) : null}
      </Card>

      {banner ? (
        <View
          style={[
            styles.banner,
            { backgroundColor: banner.kind === "bought" ? theme.successSoft : banner.kind === "offList" ? theme.accentSoft : theme.surfaceAlt },
          ]}
        >
          {banner.title ? (
            <Text variant="callout" style={{ fontWeight: "600" }}>
              {banner.title}
            </Text>
          ) : null}
          {banner.body ? (
            <Text variant="subhead" tone={banner.title ? "secondary" : "primary"}>
              {banner.body}
            </Text>
          ) : null}
        </View>
      ) : null}

      {organizer && view.status === "open" ? <ShareLink url={groupGiftUrl(SITE_URL, view.token)} /> : null}

      {/* Progress */}
      <View style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: spacing.md }}>
          <Text variant="body" tone="secondary" style={{ flexShrink: 1 }}>
            <Text variant="title">{formatAmount(view.pledged)}</Text>
            {goal ? ` of ${formatAmount(goal)}` : " pledged so far"}
          </Text>
          {goal && open ? (
            <Text variant="footnote" tone="tertiary">
              {toGo > 0 ? `${formatAmount(toGo)} to go` : "That covers it"}
            </Text>
          ) : null}
        </View>
        {goal ? <ProgressBar value={percent / 100} /> : null}
      </View>

      {/* Once someone has chipped in, how to pay is in "Your share" below. */}
      {open && view.paybackNote && !groupGiftPayback(view, viewer) ? (
        <View style={[styles.banner, { backgroundColor: theme.surfaceAlt }]}>
          <Text variant="subhead" tone="secondary" selectable>
            {organizer ? "How people pay you back: " : `Pay ${view.organizerName} back: `}
            <Text variant="subhead" style={{ fontWeight: "600" }}>
              {view.paybackNote}
            </Text>
          </Text>
        </View>
      ) : open && !view.paybackNote && !organizer ? (
        <Text variant="subhead" tone="tertiary">
          Ask {view.organizerName} how to send your share.
        </Text>
      ) : null}

      {notice ? (
        <Text variant="subhead" tone="success" style={{ fontWeight: "600" }} accessibilityLiveRegion="polite">
          {notice}
        </Text>
      ) : null}

      {open ? <MyShare view={view} viewer={viewer} change={change} onNotice={setNotice} /> : null}

      {/* Who's in */}
      <View style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Icon name="people" size={18} color={theme.text} />
          <Text variant="headline" accessibilityRole="header">
            Who&apos;s in
          </Text>
        </View>
        {view.pledges.length === 0 ? (
          <Text variant="subhead" tone="tertiary">
            Nobody has chipped in yet.
          </Text>
        ) : (
          <Card style={{ padding: 0, gap: 0 }}>
            {view.pledges.map((person, index) => {
              const paid = person.id && person.id in ticked ? ticked[person.id] : person.paid;
              // The organizer ticks off everyone else. Their own share is the part they pay.
              const canTick = organizer && Boolean(person.id) && !person.isMine;
              return (
                <View key={person.id ?? `${person.name}-${index}`}>
                  {index > 0 ? <Divider inset={spacing.lg} /> : null}
                  <View style={styles.person}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text variant="callout">{person.isMine ? `${person.name} (you)` : person.name}</Text>
                      {person.email ? (
                        <Text variant="caption" tone="tertiary" numberOfLines={1}>
                          {person.email}
                        </Text>
                      ) : null}
                    </View>
                    {person.amount != null ? (
                      <Text variant="callout" style={{ fontWeight: "600", fontVariant: ["tabular-nums"] }}>
                        {formatAmount(person.amount)}
                      </Text>
                    ) : null}
                    {canTick ? (
                      <PaidCheck
                        name={person.name}
                        paid={paid}
                        disabled={view.status === "ended"}
                        onPress={() => setPaid(person, !paid)}
                      />
                    ) : !(organizer && person.isMine) && (organizer || person.isMine) && paid ? (
                      <Pill label="Paid" tone="success" icon="check" />
                    ) : null}
                  </View>
                </View>
              );
            })}
          </Card>
        )}
        {listError ? (
          <Text variant="footnote" tone="danger" accessibilityRole="alert">
            {listError}
          </Text>
        ) : null}
      </View>

      {/* The organizer finishes it */}
      {organizer && view.status === "open" ? (
        <View style={{ gap: spacing.md }}>
          <Text variant="headline" accessibilityRole="header">
            When you&apos;re ready
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {view.item.onList ? (
              <Button title="I bought it" size="medium" onPress={() => setAsking({ open: true, kind: "bought" })} />
            ) : null}
            <Button title="Call it off" size="medium" variant="ghost" onPress={() => setAsking({ open: true, kind: "calloff" })} />
          </View>
          {finishError ? (
            <Text variant="footnote" tone="danger" accessibilityRole="alert">
              {finishError}
            </Text>
          ) : null}
          {view.item.onList ? (
            <Text variant="footnote" tone="tertiary">
              It stays reserved until then.
            </Text>
          ) : null}
        </View>
      ) : null}
      <ConfirmDelete
        visible={asking.open}
        onClose={() => setAsking((was) => ({ ...was, open: false }))}
        title={asking.kind === "bought" ? "I bought it" : "Call it off"}
        message={finish.question}
        phrase={null}
        confirmLabel={finish.confirm}
        cancelLabel={finish.cancel}
        destructive={asking.kind === "calloff"}
        working={change.isPending}
        onConfirm={finishIt}
      />
      <Text variant="caption" tone="tertiary" style={{ textAlign: "center" }}>
        Regibee doesn&apos;t handle the money: everyone pays the organizer back directly.
      </Text>
    </>
  );
}

/** The link the organizer sends to friends. */
function ShareLink({ url }: { url: string }) {
  const theme = useTheme();
  const [copied, setCopied] = useState(false);
  return (
    <Card style={{ backgroundColor: theme.tintSoft, borderColor: theme.tintSoft }}>
      <View style={{ gap: 2 }}>
        <Text variant="headline" accessibilityRole="header">
          Share this link with friends
        </Text>
        <Text variant="footnote" tone="secondary">
          Anyone with the link can chip in.
        </Text>
      </View>
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <Button
          title="Share"
          icon="share"
          size="medium"
          style={{ flex: 1 }}
          onPress={() => Share.share(Platform.OS === "ios" ? { url } : { message: url }).catch(() => {})}
        />
        <Button
          title={copied ? "Copied" : "Copy link"}
          icon={copied ? "check" : "copy"}
          size="medium"
          variant="secondary"
          style={{ flex: 1 }}
          onPress={async () => {
            await Clipboard.setStringAsync(url);
            haptic("success");
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
        />
      </View>
    </Card>
  );
}

/** A tick the organizer sets once someone has paid them back. */
function PaidCheck({ name, paid, disabled, onPress }: { name: string; paid: boolean; disabled: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: paid, disabled }}
      accessibilityLabel={`${name} paid`}
      disabled={disabled}
      hitSlop={10}
      onPress={onPress}
      style={{ flexDirection: "row", alignItems: "center", gap: 6, opacity: disabled ? 0.5 : 1 }}
    >
      <View
        style={[
          styles.check,
          { borderColor: paid ? theme.success : theme.border, backgroundColor: paid ? theme.success : theme.surface },
        ]}
      >
        {paid ? <Icon name="check" size={13} color={theme.surface} weight="bold" /> : null}
      </View>
      <Text variant="subhead">Paid</Text>
    </Pressable>
  );
}

/** The viewer's own pledge, or the form to chip in. */
function MyShare({
  view,
  viewer,
  change,
  onNotice,
}: {
  view: GroupGiftView;
  viewer: GroupGiftViewer;
  change: ReturnType<typeof useChangeGroupGift>;
  onNotice: (text: string) => void;
}) {
  const mine = viewer.myPledge;
  const payback = groupGiftPayback(view, viewer);
  const organizer = viewer.role === "organizer";
  const [name, setName] = useState(viewer.prefill?.name ?? "");
  const [email, setEmail] = useState(viewer.prefill?.email ?? "");
  const [amount, setAmount] = useState("");
  const [editing, setEditing] = useState(false);
  const [working, setWorking] = useState<GroupGiftChange["kind"] | null>(null);
  const [error, setError] = useState("");

  /** `doneNoEmail` is said instead of `done` when the confirmation email was over a limit. */
  async function run(next: GroupGiftChange, done: string, doneNoEmail = done) {
    setWorking(next.kind);
    setError("");
    onNotice("");
    try {
      const { emailSkipped } = await change.mutateAsync(next);
      haptic("success");
      setAmount("");
      setEditing(false);
      onNotice(emailSkipped ? doneNoEmail : done);
    } catch (e) {
      haptic("warning");
      setError(errorMessage(e));
    } finally {
      setWorking(null);
    }
  }

  function submit() {
    if (working) return;
    const value = parseGroupGiftAmount(amount);
    if (value === null) {
      setError("Enter an amount, like 20.");
      return;
    }
    if (editing && mine) {
      void run({ kind: "change", pledgeToken: mine.token, amount: value }, `Changed to ${formatAmount(value)}.`);
      return;
    }
    const inFor = `You're in for ${formatAmount(value)}.`;
    void run(
      { kind: "pledge", amount: value, name: name.trim(), email: email.trim() },
      viewer.signedIn ? inFor : `${inFor} We emailed you a link to change it later.`,
      viewer.signedIn ? inFor : `${inFor} ${NO_CONFIRMATION_EMAIL} Come back to this page to change it.`,
    );
  }

  if (mine && !editing) {
    return (
      <Card>
        <Text variant="headline" accessibilityRole="header">
          Your share
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
          <Text variant="callout" tone="secondary">
            You&apos;re chipping in{" "}
            <Text variant="callout" style={{ fontWeight: "600" }}>
              {formatAmount(mine.amount)}
            </Text>
          </Text>
          {mine.paid ? <Pill label="Paid" tone="success" icon="check" /> : null}
        </View>
        {payback ? (
          <View style={{ gap: spacing.sm }}>
            <Text variant="subhead" style={{ fontWeight: "600" }}>
              {`Send ${formatAmount(mine.amount)} to ${view.organizerName}`}
            </Text>
            <PaymentOptions methods={payback} amount={mine.amount} note={paymentNote(view.item.title)} parentName={view.organizerName} />
          </View>
        ) : null}
        {mine.paid ? (
          organizer ? null : (
            <Text variant="footnote" tone="tertiary">
              {view.organizerName} marked it paid. Thank you!
            </Text>
          )
        ) : (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            <Button
              title="Change amount"
              size="medium"
              variant="secondary"
              disabled={working !== null}
              onPress={() => {
                setError("");
                onNotice("");
                setAmount(String(mine.amount));
                setEditing(true);
              }}
            />
            <Button
              title="Take it back"
              size="medium"
              variant="ghost"
              loading={working === "withdraw"}
              onPress={() => run({ kind: "withdraw", pledgeToken: mine.token }, "You took back your pledge.")}
            />
          </View>
        )}
        {error ? (
          <Text variant="footnote" tone="danger" accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
      </Card>
    );
  }

  return (
    <Card>
      <Text variant="headline" accessibilityRole="header">
        {editing ? "Your share" : "Chip in"}
      </Text>
      {/* Signed in, the name and email come from the account. */}
      {!editing && viewer.signedIn && viewer.prefill?.name ? (
        <Text variant="footnote" tone="tertiary">
          Chipping in as {viewer.prefill.name}.
        </Text>
      ) : null}
      {!editing && (!viewer.signedIn || !viewer.prefill?.name) ? (
        <>
          <Field
            label="Your name"
            value={name}
            onChangeText={setName}
            placeholder="Alex Kim"
            autoComplete="name"
            textContentType="name"
          />
          {viewer.signedIn ? null : (
            <Field
              label="Your email"
              value={email}
              onChangeText={setEmail}
              placeholder="alex@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              hint="We'll send you a link to change it."
            />
          )}
        </>
      ) : null}
      <Field
        label={editing ? "Your new amount" : "Your share"}
        value={amount}
        onChangeText={setAmount}
        placeholder="20"
        keyboardType="decimal-pad"
        autoFocus={editing}
        leading={
          <Text variant="body" tone="tertiary">
            $
          </Text>
        }
      />
      {error ? (
        <Text variant="footnote" tone="danger" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <Button
          title={editing ? "Save" : "Chip in"}
          size="medium"
          loading={working === "pledge" || working === "change"}
          onPress={submit}
          style={{ flex: 1 }}
        />
        {editing ? (
          <Button
            title="Cancel"
            size="medium"
            variant="ghost"
            disabled={working !== null}
            onPress={() => {
              setError("");
              setAmount("");
              setEditing(false);
            }}
          />
        ) : null}
      </View>
      {editing ? null : (
        <Text variant="footnote" tone="tertiary">
          {view.recipientName} won&apos;t see who chipped in or how much.
        </Text>
      )}
      {editing ? null : <GuestAgreeToTerms by="continuing" align="left" />}
    </Card>
  );
}

const styles = StyleSheet.create({
  banner: { gap: 2, borderRadius: radius.lg, padding: spacing.lg },
  person: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 52, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
});
