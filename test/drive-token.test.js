import test from "node:test";
import assert from "node:assert/strict";
import { cleanRefreshToken, driveFolderId } from "../lib/drive-album.js";

test("a restart key keeps its slashes and drops wrapping quotes", () => {
  assert.equal(cleanRefreshToken('  "1//abc-DEF_xyz"  '), "1//abc-DEF_xyz");
});

test("a pasted label does not stay attached to the restart key", () => {
  assert.equal(cleanRefreshToken("Restart key 1//real-token"), "1//real-token");
});

test("an encoded restart key is decoded once", () => {
  assert.equal(cleanRefreshToken("1%2F%2Fencoded-token"), "1//encoded-token");
});

test("a Drive folder link yields the folder id", () => {
  assert.equal(
    driveFolderId("https://drive.google.com/drive/folders/1AbC-folder_id?usp=sharing"),
    "1AbC-folder_id"
  );
  assert.equal(
    driveFolderId("https://drive.google.com/drive/u/0/folders/Folder123"),
    "Folder123"
  );
  assert.equal(driveFolderId("https://drive.google.com/file/d/not-a-folder/view"), "");
});
