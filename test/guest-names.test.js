import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { namesMatch } from "../lib/guest-names.js";

const guests = JSON.parse(readFileSync(new URL("../data/guests.json", import.meta.url)));

test("the names on the guest list match themselves", () => {
  for (const guest of guests) {
    assert.equal(namesMatch(guest, { firstName: guest.firstName, surname: guest.surname }), true);
    assert.equal(namesMatch(guest, guest.name), true);
  }
});

test("Jordan Lee matches either order and a missing accent", () => {
  const jordan = guests.find((guest) => guest.surname === "Lee");
  assert.ok(jordan);
  assert.equal(namesMatch(jordan, { firstName: "Jordan", surname: "Lee" }), true);
  assert.equal(namesMatch(jordan, "Jordan Lee"), true);
  assert.equal(namesMatch(jordan, { firstName: "Jordán", surname: "Lee" }), true);
});

test("Alex Rivera matches a comma name and an extra suffix", () => {
  const alex = guests.find((guest) => guest.surname === "Rivera");
  assert.ok(alex);
  assert.equal(namesMatch(alex, "Rivera, Alex"), true);
  assert.equal(namesMatch(alex, { firstName: "Alex", surname: "Rivera Jr." }), true);
  assert.equal(namesMatch(alex, { firstName: "Alex III", surname: "Rivera" }), true);
});

test("Filipino particles and suffixes match the same person", () => {
  const listed = { firstName: "Maria Elena", surname: "de la Cruz" };
  assert.equal(namesMatch(listed, { firstName: "María Elena", surname: "dela Cruz" }), true);
  assert.equal(namesMatch(listed, { firstName: "Maria Elena", surname: "De La Cruz Jr" }), true);
  assert.equal(namesMatch(
    { firstName: "Juan", surname: "delos Santos" },
    { firstName: "Juan", surname: "de los Santos Sr." }
  ), true);
});

test("a different person does not match", () => {
  const jordan = guests.find((guest) => guest.surname === "Lee");
  const alex = guests.find((guest) => guest.surname === "Rivera");
  assert.equal(namesMatch(jordan, alex), false);
  assert.equal(namesMatch(jordan, { firstName: "Joan", surname: "Lee" }), false);
  assert.equal(namesMatch(alex, { firstName: "Alex", surname: "Reyes" }), false);
  assert.equal(namesMatch(jordan, { firstName: "", surname: "" }), false);
  assert.equal(namesMatch(
    { firstName: "Maria Elena", surname: "de la Cruz" },
    { firstName: "Elena", surname: "Cruz" }
  ), false);
});
