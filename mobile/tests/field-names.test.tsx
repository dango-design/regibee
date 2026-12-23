// That text fields have a name for screen readers. VoiceOver and TalkBack read
// a field's accessibility label. Without one they say "text field" and leave
// people to guess which. The text drawn above a field doesn't count: it's a
// separate thing on the screen.

import { render } from "@testing-library/react-native";
import { renderRouter, screen } from "expo-router/testing-library";
import Storage from "expo-sqlite/kv-store";
import { Platform } from "react-native";

import { Field } from "@/components/ui";
import { queryClient } from "@/lib/query";

// The first test also compiles the whole app, which takes a while on GitHub.
jest.setTimeout(120_000);

beforeEach(async () => {
  globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
    const answer = String(input).startsWith("http://site.test/") ? { data: null } : {};
    return new Response(JSON.stringify(answer), { status: 200 });
  });
  queryClient.clear();
  await Storage.clear();
});

test("the sign-in screen's Email and Password fields have names", async () => {
  await renderRouter("./src/app", { initialUrl: "/sign-in" });
  expect((await screen.findByLabelText("Email")).props.keyboardType).toBe("email-address");
  expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(true);
});

test("a field is named by its label, which isn't read a second time", async () => {
  await render(<Field label="Email" value="" />);
  expect(screen.getByLabelText("Email").props.value).toBe("");
  // Still drawn, but screen readers skip it.
  expect(screen.queryByText("Email")).toBeNull();
  expect(screen.getByText("Email", { includeHiddenElements: true })).toBeTruthy();
});

test("a field's own accessibility label wins over its label", async () => {
  await render(<Field label="Name" accessibilityLabel="Guest 2 name" />);
  expect(screen.getByLabelText("Guest 2 name")).toBeTruthy();
  expect(screen.queryByLabelText("Name")).toBeNull();
});

test("a field says its hint, or what's wrong with it", async () => {
  await render(<Field label="Email" hint="We'll only use it for this event." />);
  expect(screen.getByLabelText("Email").props.accessibilityHint).toBe("We'll only use it for this event.");

  await render(<Field label="Email" hint="We'll only use it for this event." error="Check this address." />);
  expect(screen.getByLabelText("Email").props.accessibilityHint).toBe("Check this address.");
});

// TalkBack skips a field's label once the field shows text, even a placeholder,
// so there the field also has to be set as its own label (see TextInput in ui.tsx).
(Platform.OS === "android" ? test : test.skip).each([
  ["a placeholder", { placeholder: "you@example.com" }, true],
  ["something typed", { value: "alex@example.com" }, true],
  ["nothing", { value: "" }, false],
  ["a password", { value: "secret", secureTextEntry: true }, false],
])("on Android, a field that shows %s names itself only if it has to", async (_, props, itself) => {
  await render(<Field label="Email" {...props} />);
  const field = screen.getByLabelText("Email").props;
  expect(field.id).toBeTruthy();
  expect(field.accessibilityLabelledBy).toBe(itself ? field.id : undefined);
});
