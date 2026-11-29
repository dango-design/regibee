// Keeps Android phones upright and lets Android tablets turn.
//
// `orientation: "portrait"` in app.config.ts writes
// android:screenOrientation="portrait" on the activity. Android 16 and later
// ignore that on a screen 600dp or wider, so tablets turn there anyway. But
// Android 14 and 15 obey it, and show the app in a phone-sized strip in the
// middle of a tablet held sideways. So this takes the lock off the activity
// and sets it from code instead, only when the screen is phone-sized (under
// 600dp at its narrowest). It checks again when the screen changes, so a
// foldable turns when it's open and stays upright when it's folded.
//
// iPhones stay upright through the same `orientation` setting. iPads already
// turn: Expo lists all four orientations for iPad because supportsTablet is on.

const { withAndroidManifest, withMainActivity } = require("expo/config-plugins");
const { mergeContents } = require("@expo/config-plugins/build/utils/generateCode");

const PHONE_WIDTH_DP = 600;

function withUnlockedActivity(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0];
    const main = app?.activity?.find((a) => a.$["android:name"] === ".MainActivity");
    if (!main) throw new Error("with-tablet-orientation: no .MainActivity in AndroidManifest.xml");
    main.$["android:screenOrientation"] = "unspecified";
    return cfg;
  });
}

function withPhoneLock(config) {
  return withMainActivity(config, (cfg) => {
    if (cfg.modResults.language !== "kt") throw new Error("with-tablet-orientation: MainActivity isn't Kotlin");
    let src = cfg.modResults.contents;

    src = mergeContents({
      src,
      tag: "regibee-tablet-orientation-imports",
      newSrc: ["import android.content.pm.ActivityInfo", "import android.content.res.Configuration"].join("\n"),
      anchor: /^import android\.os\.Bundle$/m,
      offset: 1,
      comment: "//",
    }).contents;

    // Before super.onCreate, so a phone held sideways never draws sideways.
    src = mergeContents({
      src,
      tag: "regibee-tablet-orientation-create",
      newSrc: "    keepPhonesUpright(resources.configuration)",
      anchor: /super\.onCreate\(/,
      offset: 0,
      comment: "//",
    }).contents;

    src = mergeContents({
      src,
      tag: "regibee-tablet-orientation-methods",
      newSrc: [
        "  override fun onConfigurationChanged(newConfig: Configuration) {",
        "    super.onConfigurationChanged(newConfig)",
        "    keepPhonesUpright(newConfig)",
        "  }",
        "",
        "  // A phone stays upright. A tablet, or an open foldable, turns.",
        "  private fun keepPhonesUpright(config: Configuration) {",
        `    val phone = config.smallestScreenWidthDp < ${PHONE_WIDTH_DP}`,
        "    val wanted = if (phone) ActivityInfo.SCREEN_ORIENTATION_PORTRAIT else ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED",
        "    if (requestedOrientation != wanted) requestedOrientation = wanted",
        "  }",
      ].join("\n"),
      anchor: /class MainActivity : ReactActivity\(\) \{/,
      offset: 1,
      comment: "//",
    }).contents;

    cfg.modResults.contents = src;
    return cfg;
  });
}

module.exports = function withTabletOrientation(config) {
  return withPhoneLock(withUnlockedActivity(config));
};
