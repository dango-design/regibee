// Runs before each test file. It stands in for the parts of the app that need
// a phone: native modules, and the phone's storage. Everything else is the
// app's real code, Supabase's client included.
//
// A test that fails with "Cannot find native module" or "doesn't seem to be
// linked" needs a stand-in here for that package.

// Made-up addresses. Tests answer requests themselves (see launch.test.tsx).
process.env.EXPO_PUBLIC_SUPABASE_URL = "http://supabase.test";
process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";
process.env.EXPO_PUBLIC_SITE_URL = "http://site.test";

// The phone's storage, in memory. It holds the saved session.
jest.mock("expo-sqlite/kv-store", () => {
  const saved = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItem: async (key: string) => saved.get(key) ?? null,
      setItem: async (key: string, value: string) => void saved.set(key, value),
      removeItem: async (key: string) => void saved.delete(key),
      clear: async () => saved.clear(),
    },
  };
});

// No permission, so the app never asks for a push token.
jest.mock("expo-notifications", () => ({
  AndroidImportance: { HIGH: 4 },
  DEFAULT_ACTION_IDENTIFIER: "default",
  setNotificationHandler: () => {},
  useLastNotificationResponse: jest.fn(() => null),
  clearLastNotificationResponse: () => {},
  getPermissionsAsync: async () => ({ granted: false, canAskAgain: false }),
  setNotificationChannelAsync: async () => null,
}));

// Development builds never ask Google Play for updates, and tests count as one.
jest.mock("expo-in-app-updates", () => ({}));

jest.mock("react-native-keyboard-controller", () => jest.requireActual("react-native-keyboard-controller/jest"));

// Shows the address it would open.
jest.mock("react-native-webview", () => {
  const { Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return { WebView: ({ source }: { source: { uri: string } }) => <Text>{source.uri}</Text> };
});

// The colors of Android's own menus, which jest-expo's stand-in leaves out. A
// header's "…" menu reads them as it's drawn.
Object.assign((globalThis as unknown as { expo: { modules: { ExpoUI: object } } }).expo.modules.ExpoUI, {
  getMaterialColors: () => ({}),
});

// The phone's date picker, which the event form uses. No test opens it.
jest.mock("@react-native-community/datetimepicker", () => ({ __esModule: true, default: () => null }));

// Reanimated ships a mock, and expo-router's testing library uses it. Loading
// that mock runs this file, which throws without the native module.
jest.mock("react-native-reanimated/src/initializers", () => ({ initializeReanimatedModule: () => {} }));

// Doesn't work with Reanimated's mock. Plain lists, with no dragging.
jest.mock("react-native-reorderable-list", () => {
  const { FlatList, ScrollView } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    __esModule: true,
    default: FlatList,
    NestedReorderableList: FlatList,
    ScrollViewContainer: ScrollView,
    reorderItems: (items: unknown[]) => items,
    useReorderableDrag: () => () => {},
  };
});
