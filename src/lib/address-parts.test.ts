import assert from "node:assert/strict";
import { test } from "node:test";
import { ADDRESS_PART_LIMITS, joinAddress, splitAddress, withPickedAddress, type AddressParts } from "./address-parts.ts";
import { MAX_ADDRESS_LENGTH, cleanAddress } from "./address-requests.ts";

const parts = (over: Partial<AddressParts>): AddressParts => ({
  name: "",
  street: "",
  unit: "",
  city: "",
  state: "",
  zip: "",
  ...over,
});

test("splits a full address, and joins it back the same", () => {
  const text = "Remi & Max Porter\n123 Main Street\nApt 4B\nNew York, NY 10001";
  const split = splitAddress(text);
  assert.deepEqual(split, {
    name: "Remi & Max Porter",
    street: "123 Main Street",
    unit: "Apt 4B",
    city: "New York",
    state: "NY",
    zip: "10001",
  });
  assert.equal(joinAddress(split), text);
});

test("tells a name from a street", () => {
  assert.deepEqual(splitAddress("123 Main St\nSan Jose, CA"), parts({ street: "123 Main St", city: "San Jose", state: "CA" }));
  assert.deepEqual(splitAddress("Cleo Cousin\n3 Cedar St"), parts({ name: "Cleo Cousin", street: "3 Cedar St" }));
  assert.deepEqual(
    splitAddress("Maya\nPO Box 12\nReno, NV 89501-1234"),
    parts({ name: "Maya", street: "PO Box 12", city: "Reno", state: "NV", zip: "89501-1234" }),
  );
  assert.equal(splitAddress("Flat 2\n10 High St\nLondon").street, "Flat 2");
});

test("splits an address typed on one line", () => {
  assert.deepEqual(
    splitAddress("123 Main St, San Jose, CA 95131"),
    parts({ street: "123 Main St", city: "San Jose", state: "CA", zip: "95131" }),
  );
  assert.deepEqual(splitAddress("123 Main St"), parts({ street: "123 Main St" }));
});

test("reads the ways people write the last line", () => {
  const last = (line: string) => {
    const { city, state, zip } = splitAddress(`1 A St\n${line}`);
    return [city, state, zip];
  };
  assert.deepEqual(last("San Jose CA 95131"), ["San Jose", "CA", "95131"]);
  assert.deepEqual(last("San Jose, California 95131"), ["San Jose", "California", "95131"]);
  assert.deepEqual(last("San Jose, 95131"), ["San Jose", "", "95131"]);
  assert.deepEqual(last("Toronto, ON M5V 2T6"), ["Toronto", "ON", "M5V 2T6"]);
  assert.deepEqual(last("London SW1A 2AA, UK"), ["London SW1A 2AA, UK", "", ""]);
  assert.deepEqual(last("San Jose, CA 95131\nUSA"), ["San Jose", "CA", "95131"]);
});

test("never drops a line it can't place", () => {
  const text = "Maya\nc/o Alex\n10 High St\nFlat 2\nCamden\nLondon NW1 8AB";
  const joined = joinAddress(splitAddress(text));
  for (const line of text.split("\n")) assert.ok(joined.includes(line), line);
});

test("empty fields join to nothing", () => {
  assert.deepEqual(splitAddress(" \n "), parts({}));
  assert.equal(joinAddress(parts({ name: " " })), "");
});

test("joined text is already as the server saves it, and fits", () => {
  const messy = joinAddress(parts({ name: " Remi ", street: "1  A St ", city: " Reno " }));
  assert.equal(messy, "Remi\n1 A St\nReno");
  assert.equal(cleanAddress(messy), messy);
  const full = Object.fromEntries(Object.entries(ADDRESS_PART_LIMITS).map(([key, max]) => [key, "x".repeat(max)]));
  assert.ok(joinAddress(full as unknown as AddressParts).length <= MAX_ADDRESS_LENGTH);
});

test("picking a suggestion keeps the name and apartment", () => {
  const typed = parts({ name: "Maya", street: "1535 four", unit: "Apt 2", city: "Old", state: "TX", zip: "00000" });
  assert.deepEqual(withPickedAddress(typed, "1535 Example Cir\nSan Jose, CA 95131"), {
    name: "Maya",
    street: "1535 Example Cir",
    unit: "Apt 2",
    city: "San Jose",
    state: "CA",
    zip: "95131",
  });
});
