import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renderInvitationHtml } from "../lib/invitation-html.js";

const page = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const content = JSON.parse(readFileSync(new URL("../data/content.json", import.meta.url), "utf8"));

test("the invitation HTML carries the saved story and reply date", () => {
  const html = renderInvitationHtml(page, content);
  assert.match(html, /LitMatch/);
  assert.match(html, /Kaohsiung/);
  assert.match(html, /January 1, 2027/);
  assert.doesNotMatch(html, /San Francisco/);
  assert.doesNotMatch(html, /Big Sur/);
  assert.doesNotMatch(html, /May 1, 2027/);
  assert.doesNotMatch(html, /among the vines/);
  assert.match(html, /id="weddingDaySubtitle" hidden/);
  assert.match(html, /img\/story\/2025-the-proposal\.mp4/);
  assert.match(html, /<video[^>]+playsinline/);
  assert.match(html, /<video[^>]+autoplay/);
  assert.match(html, /<video[^>]+muted/);
  assert.match(html, /<video[^>]+loop/);
  assert.match(html, /webkit-playsinline/);
  assert.match(html, /type="video\/mp4"/);
});

test("the invitation HTML carries the saved envelope note", () => {
  const html = renderInvitationHtml(page, {
    ...content,
    envelopeHint: "Tap the seal to open",
    envelopeKicker: "A love letter from",
    envelopeCardText: "You're Invited",
  });
  assert.match(html, /id="envelopeHint">Tap the seal to open</);
  assert.doesNotMatch(html, /id="envelopeHint">Open</);
});

test("a story GIF is served as a phone clip", () => {
  const html = renderInvitationHtml(page, {
    ...content,
    timeline: [{ year: "2025", heading: "The Proposal", text: "Kaohsiung", photo: "/uploads/photo-1797699761801-ebe5632f.gif", photoAlt: "2025 — The Proposal" }],
  });
  assert.match(html, /\/api\/story-motion\?src=%2Fuploads%2Fphoto-1797699761801-ebe5632f\.gif/);
  assert.doesNotMatch(html, /<img[^>]+photo-1797699761801-ebe5632f\.gif/);
});
