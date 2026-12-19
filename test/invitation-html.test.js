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
});
