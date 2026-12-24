// The row at the end of a sheet of choices that makes a new one, such as "New
// category…" on the item form. It's typed in the sheet, which stays open until
// the choice is made.

import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ChoiceSheet } from "@/components/choice-sheet";

function CategorySheet({ onAdd, onClose }: { onAdd: (name: string) => Promise<void>; onClose: () => void }) {
  const [visible, setVisible] = useState(true);
  return (
    <ChoiceSheet
      visible={visible}
      onClose={() => {
        onClose();
        setVisible(false);
      }}
      title="Category"
      choices={[{ label: "Kitchen", onPress: () => {} }]}
      add={{ label: "New category…", fieldLabel: "New category", onAdd }}
    />
  );
}

async function openField(onAdd: (name: string) => Promise<void>) {
  const onClose = jest.fn();
  await render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
      <CategorySheet onAdd={onAdd} onClose={onClose} />
    </SafeAreaProvider>
  );
  await fireEvent.press(screen.getByRole("button", { name: "New category…" }));
  return onClose;
}

test("the sheet stays open, with its choices, while a new one is typed", async () => {
  const onClose = await openField(async () => {});
  expect(screen.getByLabelText("New category")).toBeTruthy();
  expect(screen.getByText("Category")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Kitchen" })).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();
});

test("it closes once the new choice is made", async () => {
  let finish = () => {};
  const onAdd = jest.fn(() => new Promise<void>((resolve) => (finish = resolve)));
  const onClose = await openField(onAdd);
  await fireEvent.changeText(screen.getByLabelText("New category"), " Clothing ");
  await fireEvent.press(screen.getByRole("button", { name: "Add" }));
  expect(onAdd).toHaveBeenCalledWith("Clothing");
  expect(onClose).not.toHaveBeenCalled();

  await act(async () => finish());
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
});

test("it stays open and says why when the choice can't be made", async () => {
  const onClose = await openField(async () => {
    throw new Error("The category wasn't added. Try again.");
  });
  await fireEvent.changeText(screen.getByLabelText("New category"), "Clothing");
  await fireEvent.press(screen.getByRole("button", { name: "Add" }));
  expect(await screen.findByText("The category wasn't added. Try again.")).toBeTruthy();
  expect(screen.getByLabelText("New category").props.value).toBe("Clothing");
  expect(onClose).not.toHaveBeenCalled();
});

test("Cancel goes back to the choices first, then closes", async () => {
  const onClose = await openField(async () => {});
  await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.queryByLabelText("New category")).toBeNull();
  expect(screen.getByRole("button", { name: "New category…" })).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
  expect(onClose).toHaveBeenCalledTimes(1);
});
