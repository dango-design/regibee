// The app's tests (npm test). See "Tests" in README.md. They run twice, once
// as an iPhone and once as Android, since some files and libraries differ.
module.exports = {
  projects: ["ios", "android"].map((platform) => ({
    preset: `jest-expo/${platform}`,
    // Not src/app: Expo Router makes a screen of every file there.
    roots: ["<rootDir>/tests"],
    // The preset reads the other paths from tsconfig.json. This one has to
    // come before "@/*", since Jest uses the first path that matches.
    moduleNameMapper: { "^@/assets/(.*)$": "<rootDir>/assets/$1" },
    setupFiles: ["<rootDir>/tests/setup.tsx"],
  })),
};
