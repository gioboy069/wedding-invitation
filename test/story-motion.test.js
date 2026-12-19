import test from "node:test";
import assert from "node:assert/strict";
import { localGifPath, storyMotionSrc } from "../lib/story-motion.js";

test("a local story GIF is played through the phone clip route", () => {
  assert.equal(
    storyMotionSrc("/uploads/photo-1797699761801-ebe5632f.gif"),
    "/api/story-motion?src=%2Fuploads%2Fphoto-1797699761801-ebe5632f.gif"
  );
  assert.equal(storyMotionSrc("img/story/2025-the-proposal.mp4"), "img/story/2025-the-proposal.mp4");
  assert.equal(storyMotionSrc("img/story/2021-first-glance.jpg"), "img/story/2021-first-glance.jpg");
});

test("story clip conversion only reads local GIF files", () => {
  assert.equal(localGifPath("/uploads/../server.js", "/site"), "");
  assert.equal(localGifPath("/uploads/photo-1-abcd.gif", "/site"), "/site/uploads/photo-1-abcd.gif");
  assert.equal(localGifPath("https://example.com/clip.gif", "/site"), "");
});
