import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync } from "fs";
import { basename, join } from "path";

const KEPT_NAME = /^photo-\d+-[a-f0-9]+\.(jpe?g|png|webp|gif|heic|heif|mp4|mov|webm)$/i;
const UPLOAD_PATH = /\/uploads\/(photo-\d+-[a-f0-9]+\.(?:jpe?g|png|webp|gif|heic|heif|mp4|mov|webm))/gi;

const TYPES = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".heic": "image/heic",
  ".heif": "image/heif",
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
};

export function safeKeptUploadName(name) {
  const base = basename(String(name || "").trim());
  return KEPT_NAME.test(base) ? base : "";
}

export function keptUploadType(name) {
  const safe = safeKeptUploadName(name);
  if (!safe) return "";
  const ext = safe.slice(safe.lastIndexOf(".")).toLowerCase();
  return TYPES[ext] || "application/octet-stream";
}

export function referencedKeptUploads(records) {
  const found = new Set();
  const visit = (value) => {
    if (typeof value === "string") {
      UPLOAD_PATH.lastIndex = 0;
      let match = UPLOAD_PATH.exec(value);
      while (match) {
        const name = safeKeptUploadName(match[1]);
        if (name) found.add(name);
        match = UPLOAD_PATH.exec(value);
      }
      return;
    }
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (value && typeof value === "object") Object.values(value).forEach(visit);
  };
  (Array.isArray(records) ? records : [records]).forEach(visit);
  return [...found];
}

export function createKeptUploadStore({ uploadDir, drive }) {
  const locks = new Map();

  function localPath(name) {
    return join(uploadDir, name);
  }

  async function keepFile(file) {
    const filename = safeKeptUploadName(file?.filename || file?.path || "");
    const filePath = file?.path || (filename ? localPath(filename) : "");
    if (!filename || !filePath || !existsSync(filePath)) return false;
    if (!drive?.connected?.()) return false;
    try {
      await drive.saveKeptUpload({
        filename,
        filePath,
        mimeType: file?.mimetype || keptUploadType(filename),
      });
      return true;
    } catch (err) {
      console.error("Could not keep the upload in Google Drive:", err.detail || err.message);
      return false;
    }
  }

  async function restoreFile(name) {
    const filename = safeKeptUploadName(name);
    if (!filename) return false;
    const dest = localPath(filename);
    if (existsSync(dest)) return true;
    if (!drive?.connected?.()) return false;
    if (locks.has(filename)) return locks.get(filename);
    const work = (async () => {
      mkdirSync(uploadDir, { recursive: true });
      const tmp = `${dest}.part`;
      try {
        const saved = await drive.downloadKeptUpload(filename, tmp);
        if (!saved || !existsSync(tmp)) return false;
        renameSync(tmp, dest);
        return existsSync(dest);
      } catch (err) {
        console.error("Could not restore the upload from Google Drive:", err.detail || err.message);
        return false;
      } finally {
        if (existsSync(tmp)) {
          try { unlinkSync(tmp); } catch { /* ignore */ }
        }
      }
    })();
    locks.set(filename, work);
    try {
      return await work;
    } finally {
      locks.delete(filename);
    }
  }

  async function syncUploads(records) {
    if (!drive?.connected?.()) return { restored: 0, kept: 0 };
    let restored = 0;
    let kept = 0;
    for (const name of referencedKeptUploads(records)) {
      if (existsSync(localPath(name))) continue;
      if (await restoreFile(name)) restored += 1;
    }
    let files = [];
    try {
      files = readdirSync(uploadDir);
    } catch {
      files = [];
    }
    for (const name of files) {
      const filename = safeKeptUploadName(name);
      if (!filename) continue;
      if (await keepFile({ filename, path: localPath(filename), mimetype: keptUploadType(filename) })) kept += 1;
    }
    return { restored, kept };
  }

  return { keepFile, restoreFile, syncUploads };
}

export function readUploadRecords(dataDir) {
  const records = [];
  for (const name of ["content.json", "gallery.json"]) {
    try {
      records.push(JSON.parse(readFileSync(join(dataDir, name), "utf8")));
    } catch {
      /* missing or unreadable records are skipped */
    }
  }
  return records;
}
