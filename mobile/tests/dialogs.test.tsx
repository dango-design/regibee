// That screen readers can reach everything in the dialogs that ask first, and
// that a tap outside one closes it. On iPhone, VoiceOver treats an accessible
// view as one thing and can't reach anything inside it. A Pressable is
// accessible unless told otherwise, so a backdrop wrapped around a dialog's
// card hides the whole dialog.

import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { CHANGE_AUDIENCE_ORDER, type PendingChange } from "@shared/event-updates";

import { ConfirmDelete } from "@/components/confirm-delete";
import { CancelEventDialog } from "@/components/event/cancel-event";
import { ChangeNoticeDialog } from "@/components/event/change-notice";
import { queryClient } from "@/lib/query";

type Element = ReturnType<typeof screen.getByText>;

const NO_INSETS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, right: 0, bottom: 0, left: 0 } };

function Providers({ children }: { children: ReactNode }) {
  return (
    <SafeAreaProvider initialMetrics={NO_INSETS}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </SafeAreaProvider>
  );
}

/** Fails when the element is inside something VoiceOver reads as one thing. */
function expectReachable(element: Element) {
  for (let around = element.parent; around; around = around.parent) {
    if (around.props.accessible === true) {
      throw new Error(`VoiceOver can't reach this: it's inside "${around.props.accessibilityLabel ?? around.type}".`);
    }
  }
}

/** The backdrop. The card's own button can have the same name, so it's the one with no role. */
function backdrop(name: string) {
  const found = screen
    .getAllByLabelText(name, { includeHiddenElements: true })
    .filter((element) => element.props.accessibilityRole === undefined);
  expect(found).toHaveLength(1);
  return found[0];
}

const COUNTS = Object.fromEntries(CHANGE_AUDIENCE_ORDER.map((audience) => [audience, 2])) as PendingChange["counts"];
const PHRASE = "I want to delete this registry";

async function showDelete(phrase: string | null) {
  const onClose = jest.fn();
  const onConfirm = jest.fn();
  await render(
    <ConfirmDelete
      visible
      onClose={onClose}
      onConfirm={onConfirm}
      title="Delete this registry?"
      message="This can't be undone."
      phrase={phrase}
      confirmLabel="Delete registry"
    />,
    { wrapper: Providers },
  );
  return { onClose, onConfirm };
}

test("everything in a delete dialog with a sentence to type can be reached", async () => {
  const { onConfirm } = await showDelete(PHRASE);
  expectReachable(screen.getByRole("header", { name: "Delete this registry?" }));
  expectReachable(screen.getByText("This can't be undone."));
  expectReachable(screen.getByRole("button", { name: "Cancel" }));
  const confirm = screen.getByRole("button", { name: "Delete registry" });
  expectReachable(confirm);
  const field = screen.getByLabelText(`Type “${PHRASE}” to confirm`);
  expectReachable(field);

  await fireEvent.press(confirm);
  expect(onConfirm).not.toHaveBeenCalled();
  await fireEvent.changeText(field, PHRASE);
  await fireEvent.press(screen.getByRole("button", { name: "Delete registry" }));
  expect(onConfirm).toHaveBeenCalledTimes(1);
});

test("everything in a delete dialog with only buttons can be reached", async () => {
  const { onConfirm } = await showDelete(null);
  expectReachable(screen.getByRole("header", { name: "Delete this registry?" }));
  expectReachable(screen.getByText("This can't be undone."));
  expectReachable(screen.getByRole("button", { name: "Cancel" }));
  const confirm = screen.getByRole("button", { name: "Delete registry" });
  expectReachable(confirm);
  await fireEvent.press(confirm);
  expect(onConfirm).toHaveBeenCalledTimes(1);
});

test("a tap outside the delete dialog closes it, and a tap on its card doesn't", async () => {
  const { onClose } = await showDelete(null);
  await fireEvent.press(screen.getByText("This can't be undone."));
  expect(onClose).not.toHaveBeenCalled();
  await fireEvent.press(backdrop("Cancel"));
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("everything in the Cancel event dialog can be reached, and a tap outside closes it", async () => {
  const onClose = jest.fn();
  await render(<CancelEventDialog visible onClose={onClose} eventId="event" cancellationCount={2} />, { wrapper: Providers });
  expectReachable(screen.getByRole("header", { name: "Cancel this event?" }));
  expectReachable(screen.getByLabelText("Note to guests (optional)"));
  expectReachable(screen.getByRole("button", { name: "Keep it" }));
  expectReachable(screen.getByRole("button", { name: "Cancel event" }));
  await fireEvent.press(backdrop("Keep it"));
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("everything in the dialog about emailing a change can be reached, and a tap outside closes it", async () => {
  const onDone = jest.fn();
  await render(
    <ChangeNoticeDialog
      visible
      eventId="event"
      change={{ parts: ["time"], before: {} as PendingChange["before"], counts: COUNTS }}
      onDone={onDone}
    />,
    { wrapper: Providers },
  );
  expectReachable(screen.getByRole("header", { name: "Tell guests about the new time?" }));
  const choices = screen.getAllByRole("radio");
  expect(choices).toHaveLength(CHANGE_AUDIENCE_ORDER.length);
  choices.forEach(expectReachable);
  expectReachable(screen.getByRole("button", { name: "Don't send" }));
  expectReachable(screen.getByRole("button", { name: "Send to 2 guests" }));
  await fireEvent.press(backdrop("Don't send"));
  expect(onDone).toHaveBeenCalledTimes(1);
});
