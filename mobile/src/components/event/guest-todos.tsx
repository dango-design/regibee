// "Needs you" above the guest list: guests not invited yet, emails that
// bounced, guests who haven't replied and guests invited in person or by
// mail, each with what fixes it (guestTodos in src/lib/guest-table.ts). The
// website's GuestTodos (src/components/guest-todos.tsx), in its words.

import { Fragment, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import type { EventGuest } from "@shared/events";
import type { GuestTodos as Todos } from "@shared/guest-table";

import { Button, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

function people(count: number, one: string, many: string) {
  return count === 1 ? one : `${count} ${many}`;
}

/** Names that open each guest's details, at most `max`, then "and 3 more". */
function Names({ guests, onOpen, max = 4 }: { guests: EventGuest[]; onOpen?: (id: string) => void; max?: number }) {
  const theme = useTheme();
  const shown = guests.slice(0, max);
  const rest = guests.length - shown.length;
  return (
    <Text variant="footnote" tone="secondary">
      {shown.map((guest, i) => (
        <Fragment key={guest.id}>
          {i > 0 ? (i === shown.length - 1 && rest === 0 ? " and " : ", ") : ""}
          <Text
            variant="footnote"
            accessibilityRole={onOpen ? "link" : undefined}
            onPress={onOpen ? () => onOpen(guest.id) : undefined}
            style={{ fontWeight: "600", color: theme.text, textDecorationLine: onOpen ? "underline" : "none" }}
          >
            {guest.name}
          </Text>
        </Fragment>
      ))}
      {rest > 0 ? ` and ${rest} more` : ""}
    </Text>
  );
}

function Todo({
  title,
  tone = "plain",
  children,
  actions,
}: {
  title: string;
  tone?: "plain" | "error";
  children: ReactNode;
  actions?: ReactNode;
}) {
  const theme = useTheme();
  const error = tone === "error";
  return (
    <View
      style={[
        styles.todo,
        { backgroundColor: error ? theme.dangerSoft : theme.surface, borderColor: error ? theme.dangerSoft : theme.border },
      ]}
    >
      <Text variant="subhead" tone={error ? "danger" : "primary"} style={{ fontWeight: "600" }}>
        {title}
      </Text>
      {children}
      {actions ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, paddingTop: 2 }}>{actions}</View> : null}
    </View>
  );
}

export function GuestTodos({
  todos,
  textCount,
  sending,
  onSendInvitations,
  onText,
  onRemind,
  onOpen,
}: {
  todos: Todos<EventGuest>;
  /** Guests "Text N" walks through (textQueue): anyone with a number not invited yet. */
  textCount: number;
  /** While invitations go out on a server without the composer. */
  sending?: boolean;
  onSendInvitations: () => void;
  onText: () => void;
  onRemind: () => void;
  onOpen?: (guestId: string) => void;
}) {
  const notSent = [...todos.toEmail, ...todos.toText, ...todos.noWay];
  const any = notSent.length + todos.bounced.length + todos.remind.length + todos.offline.length > 0;
  if (!any) return null;
  return (
    <View style={{ gap: spacing.md }}>
      <Text variant="title" style={{ fontSize: 20 }} accessibilityRole="header">
        Needs you
      </Text>
      {notSent.length > 0 ? (
        <Todo
          title={people(notSent.length, "1 guest hasn't been invited", "guests haven't been invited")}
          actions={
            todos.toEmail.length > 0 || textCount > 0 ? (
              <>
                {todos.toEmail.length > 0 ? (
                  <Button title="Send invitations" icon="send" size="small" loading={sending} onPress={onSendInvitations} />
                ) : null}
                {textCount > 0 ? (
                  <Button
                    title={`Text ${textCount}`}
                    icon="message"
                    size="small"
                    variant={todos.toEmail.length > 0 ? "secondary" : "primary"}
                    onPress={onText}
                  />
                ) : null}
              </>
            ) : undefined
          }
        >
          <Names guests={notSent} onOpen={onOpen} />
          {todos.noWay.length > 0 ? (
            <Text variant="footnote" tone="tertiary">
              {todos.noWay.length === 1 ? "1 has" : `${todos.noWay.length} have`} no email or phone. Share their link from
              their details.
            </Text>
          ) : null}
        </Todo>
      ) : null}
      {todos.bounced.length > 0 ? (
        <Todo tone="error" title={people(todos.bounced.length, "1 email bounced", "emails bounced")}>
          <Names guests={todos.bounced} onOpen={onOpen} />
          <Text variant="footnote" tone="tertiary">
            Fix the address in their details, then send it again.
          </Text>
        </Todo>
      ) : null}
      {todos.remind.length > 0 ? (
        <Todo
          title={people(todos.remind.length, "1 guest hasn't replied", "guests haven't replied")}
          actions={<Button title={`Remind ${todos.remind.length}`} icon="bell" size="small" variant="secondary" onPress={onRemind} />}
        >
          <Names guests={todos.remind} onOpen={onOpen} />
        </Todo>
      ) : null}
      {todos.offline.length > 0 ? (
        <Todo title={people(todos.offline.length, "1 invited in person or by mail", "invited in person or by mail")}>
          <Names guests={todos.offline} onOpen={onOpen} />
          <Text variant="footnote" tone="tertiary">
            Set their answer when they tell you.
          </Text>
        </Todo>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  todo: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
});
