import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import {
  createKeptUploadStore,
  referencedKeptUploads,
  safeKeptUploadName,
} from "../lib/kept-uploads.js";

test("only site upload names are kept", () => {
  assert.equal(safeKeptUploadName("photo-1797690349737-b73b9ed1.gif"), "photo-1797690349737-b73b9ed1.gif");
  assert.equal(safeKeptUploadName("/uploads/photo-1797690349737-b73b9ed1.gif"), "photo-1797690349737-b73b9ed1.gif");
  assert.equal(safeKeptUploadName("../secret.gif"), "");
  assert.equal(safeKeptUploadName("guest-1-abcd.jpg"), "");
});

test("story and gallery paths name the files to restore", () => {
  const names = referencedKeptUploads([
    { timeline: [{ photo: "/uploads/photo-1797690349737-b73b9ed1.gif" }] },
    [{ src: "/uploads/photo-1797645120117-ad01c513.jpg" }, { src: "img/story/2025-the-proposal.jpg" }],
  ]);
  assert.deepEqual(names.sort(), [
    "photo-1797645120117-ad01c513.jpg",
    "photo-1797690349737-b73b9ed1.gif",
  ]);
});

test("a missing upload comes back from the kept copy", async () => {
  const dir = mkdtempSync(join(tmpdir(), "kept-uploads-"));
  const kept = new Map();
  const drive = {
    connected: () => true,
    async saveKeptUpload({ filename, filePath }) {
      kept.set(filename, readFileSync(filePath));
      return filename;
    },
    async downloadKeptUpload(filename, destPath) {
      const bytes = kept.get(filename);
      if (!bytes) return null;
      writeFileSync(destPath, bytes);
      return { path: destPath };
    },
  };
  const store = createKeptUploadStore({ uploadDir: dir, drive });
  const filename = "photo-1797690349737-b73b9ed1.gif";
  const filePath = join(dir, filename);
  writeFileSync(filePath, Buffer.from("GIF89a-kept"));
  assert.equal(await store.keepFile({ filename, path: filePath, mimetype: "image/gif" }), true);
  rmSync(filePath);
  assert.equal(existsSync(filePath), false);
  assert.equal(await store.restoreFile(filename), true);
  assert.equal(readFileSync(filePath, "utf8"), "GIF89a-kept");
  rmSync(dir, { recursive: true, force: true });
});
