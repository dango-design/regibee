import assert from "node:assert/strict";
import { test } from "node:test";
import { SETTING_COLUMNS, settingFieldsIn } from "./event-setting-fields.ts";

test("only an event's settings are taken from a form", () => {
  assert.deepEqual(settingFieldsIn(["message", "owner_id", "slug", "notifyGuests", "constructor"]), ["message"]);
  assert.deepEqual(settingFieldsIn([]), []);
});

test("the design, the linked lists and the exchange stay on the edit page", () => {
  assert.deepEqual(settingFieldsIn(["design", "themeColor", "imageUrl", "registryLinks", "exchangeEnabled"]), []);
});

test("a field that needs another is left out without it", () => {
  assert.deepEqual(settingFieldsIn(["endTime"]), []);
  assert.deepEqual(settingFieldsIn(["startTime", "endTime"]), ["startTime", "endTime"]);
  assert.deepEqual(settingFieldsIn(["locationPlaceId"]), []);
  assert.deepEqual(settingFieldsIn(["hostsShown", "hostedBy"]), ["hostsShown", "hostedBy"]);
});

test("no two settings write the same column", () => {
  // hideAddress is addressViewers as older app builds send it.
  const { hideAddress, ...fields } = SETTING_COLUMNS;
  assert.deepEqual(hideAddress, fields.addressViewers);
  const columns = Object.values(fields).flat();
  assert.equal(new Set(columns).size, columns.length);
});
