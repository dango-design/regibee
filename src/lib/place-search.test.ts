import { test } from "node:test";
import assert from "node:assert/strict";
import {
  appleMapsUrl,
  cleanPlaceId,
  cleanPlaceSession,
  formatPlaceAddress,
  isBusinessPlace,
  mapSearchText,
  mapsUrl,
  newPlaceSession,
  placePick,
  placeQuery,
} from "./place-search.ts";

const home = { location_name: "Sandra and Chris'", location_address: "88 Hillcrest Rd\nOakland, CA 94618" };
const costco = {
  location_name: "Costco Wholesale",
  location_address: "1000 N Rengstorff Ave\nMountain View, CA 94043",
  location_place_id: "ChIJ0fp4QK-wj4ARrSrXRTyX4ZA",
};

test("a typed place name stays out of the map search", () => {
  assert.equal(mapSearchText(home), "88 Hillcrest Rd, Oakland, CA 94618");
  assert.equal(
    mapsUrl(home),
    "https://www.google.com/maps/search/?api=1&query=88+Hillcrest+Rd%2C+Oakland%2C+CA+94618",
  );
  assert.equal(appleMapsUrl(home), "https://maps.apple.com/?q=88%20Hillcrest%20Rd%2C%20Oakland%2C%20CA%2094618");
});

test("a place picked from Google's suggestions searches its name and opens that place", () => {
  assert.equal(mapSearchText(costco), "Costco Wholesale, 1000 N Rengstorff Ave, Mountain View, CA 94043");
  const url = new URL(mapsUrl(costco)!);
  assert.equal(url.searchParams.get("query"), "Costco Wholesale, 1000 N Rengstorff Ave, Mountain View, CA 94043");
  assert.equal(url.searchParams.get("query_place_id"), costco.location_place_id);
});

test("no address, no map link", () => {
  assert.equal(mapsUrl({ location_name: "Grandma's house", location_address: null }), null);
  assert.equal(appleMapsUrl({ location_name: "Grandma's house", location_address: "  " }), null);
});

test("a short or empty query isn't searched", () => {
  assert.equal(placeQuery("  co "), null);
  assert.equal(placeQuery("costco\n  mountain view"), "costco mountain view");
  assert.equal(placeQuery("x".repeat(200))?.length, 120);
});

test("Google's addresses fill the Address field on two lines", () => {
  assert.equal(formatPlaceAddress("123 Main St, San Francisco, CA 94102, USA"), "123 Main St\nSan Francisco, CA 94102");
  assert.equal(formatPlaceAddress("10 Downing St, London SW1A 2AA, UK"), "10 Downing St\nLondon SW1A 2AA, UK");
  assert.equal(formatPlaceAddress("Golden Gate Park"), "Golden Gate Park");
});

test("a business fills in its name and keeps its id, an address fills in only the address", () => {
  const business = { placeId: "ChIJ0fp4QK-wj4ARrSrXRTyX4ZA", name: "Costco Wholesale", detail: "Mountain View, CA, USA", isBusiness: true };
  assert.deepEqual(placePick(business, "1000 N Rengstorff Ave, Mountain View, CA 94043, USA"), {
    name: "Costco Wholesale",
    address: "1000 N Rengstorff Ave\nMountain View, CA 94043",
    placeId: business.placeId,
  });
  const address = { ...business, name: "88 Hillcrest Rd", isBusiness: false };
  assert.deepEqual(placePick(address, "88 Hillcrest Rd, Oakland, CA 94618, USA"), {
    name: null,
    address: "88 Hillcrest Rd\nOakland, CA 94618",
    placeId: null,
  });
});

test("businesses are told apart from addresses by Google's types", () => {
  assert.equal(isBusinessPlace(["establishment", "store", "point_of_interest"]), true);
  assert.equal(isBusinessPlace(["street_address", "geocode"]), false);
  assert.equal(isBusinessPlace(undefined), false);
});

test("place ids and session tokens are checked before they're used", () => {
  assert.equal(cleanPlaceId(" ChIJ0fp4QK-wj4ARrSrXRTyX4ZA "), "ChIJ0fp4QK-wj4ARrSrXRTyX4ZA");
  assert.equal(cleanPlaceId("places/../../x"), null);
  assert.equal(cleanPlaceId(42), null);
  const session = newPlaceSession();
  assert.match(session, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  assert.equal(cleanPlaceSession(session), session);
  assert.equal(cleanPlaceSession("a b"), null);
});
