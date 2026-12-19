import test from "node:test";
import assert from "node:assert/strict";
import { guestAlbumAccess, weddingDayReached } from "../lib/guest-album-access.js";

const wedding = "2027-02-18T05:00:00.000Z";

test("the wedding day starts at midnight in the Philippines", () => {
  assert.equal(weddingDayReached(wedding, new Date("2027-02-17T15:59:00.000Z")), false);
  assert.equal(weddingDayReached(wedding, new Date("2027-02-17T16:00:00.000Z")), true);
});

test("a closed album opens on the wedding day when automatic opening is on", () => {
  const before = guestAlbumAccess(
    { weddingDate: wedding, weddingDateDisplay: "February 18, 2027", guestAlbumOpen: false, guestAlbumAutoOpen: true },
    new Date("2027-02-17T15:00:00.000Z")
  );
  assert.equal(before.open, false);
  assert.match(before.message, /February 18, 2027/);

  const onDay = guestAlbumAccess(
    { weddingDate: wedding, weddingDateDisplay: "February 18, 2027", guestAlbumOpen: false, guestAlbumAutoOpen: true },
    new Date("2027-02-17T16:30:00.000Z")
  );
  assert.equal(onDay.open, true);
  assert.equal(onDay.reason, "wedding-day");
});

test("the album can be opened early, and automatic opening can be turned off", () => {
  const early = guestAlbumAccess(
    { weddingDate: wedding, guestAlbumOpen: true, guestAlbumAutoOpen: true },
    new Date("2026-12-20T00:00:00.000Z")
  );
  assert.equal(early.open, true);
  assert.equal(early.reason, "manual");

  const held = guestAlbumAccess(
    { weddingDate: wedding, guestAlbumOpen: false, guestAlbumAutoOpen: false },
    new Date("2027-02-18T02:00:00.000Z")
  );
  assert.equal(held.open, false);
  assert.equal(held.message, "The guest album is closed for now.");
});
