// What the "Planning tab" switch on an event's Settings says under it. It says
// a plan is saved only when a host planned something. Unlike the other tests,
// this draws only the Settings tab, with its save held until the test lets it go.

import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import type { EventPageData } from "@shared/events-page-types";

import { SettingsPanel } from "@/components/event/settings-panel";

const PLAN_SAVED = "Your plan is saved. Turn this on to see it again.";
const NOTHING_PLANNED = "A theme, to-dos, supplies, a schedule and costs.";

let letSaveFinish: () => void = () => {};
jest.mock("@/lib/events-data", () => ({
  useRunEventAction: () => ({ run: () => new Promise<void>((done) => (letSaveFinish = done)) }),
}));

const event = { id: "event-1", event_type: "other", max_party_size: 2, open_rsvp: true };
const shown = { plan: { plan: {}, people: {} }, planHidden: false };
const hidden = { plan: null, planHidden: true };

function panel(page: object, plannedOnTab: boolean | null = null) {
  const data = { event, mealTrain: false, questions: [], exchange: null, ...page } as unknown as EventPageData;
  const phone = { frame: { x: 0, y: 0, width: 400, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
  return (
    <SafeAreaProvider initialMetrics={phone}>
      <SettingsPanel data={data} viewOnly={false} wide={false} plannedOnTab={plannedOnTab} onEdit={() => {}} hosts={null} />
    </SafeAreaProvider>
  );
}

const hides = () => fireEvent.press(screen.getByRole("switch", { name: "Planning tab" }));
const says = (hint: string, not: string) => {
  expect(screen.getByText(hint)).toBeTruthy();
  expect(screen.queryByText(not)).toBeNull();
};

test("a hidden tab says a plan is saved only when there is one", async () => {
  await render(panel({ ...hidden, anythingPlanned: false }));
  says(NOTHING_PLANNED, PLAN_SAVED);
  await screen.rerender(panel({ ...hidden, anythingPlanned: true }));
  says(PLAN_SAVED, NOTHING_PLANNED);
});

test("an older server, which doesn't say, keeps the words it had", async () => {
  await render(panel(hidden));
  says(PLAN_SAVED, NOTHING_PLANNED);
});

test("the hint is right from the tap on, with nothing planned", async () => {
  await render(panel({ ...shown, anythingPlanned: false }));
  await hides();
  says(NOTHING_PLANNED, PLAN_SAVED);
  await screen.rerender(panel({ ...hidden, anythingPlanned: false }));
  letSaveFinish();
  await waitFor(() => says(NOTHING_PLANNED, PLAN_SAVED));
});

test("a change that's still saving counts, before the page has it", async () => {
  await render(panel({ ...shown, anythingPlanned: false }, true));
  await hides();
  says(PLAN_SAVED, NOTHING_PLANNED);
  // The first page after hiding the tab is from before the plan was saved.
  await screen.rerender(panel({ ...hidden, anythingPlanned: false }, true));
  letSaveFinish();
  await waitFor(() => says(PLAN_SAVED, NOTHING_PLANNED));
  await screen.rerender(panel({ ...hidden, anythingPlanned: true }, true));
  says(PLAN_SAVED, NOTHING_PLANNED);
});
