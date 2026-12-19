import { readFileSync, writeFileSync, existsSync, unlinkSync, createReadStream, createWriteStream, statSync } from "fs";
import { Readable } from "stream";
import { pipeline } from "stream/promises";
import { join, extname } from "path";
import { randomBytes } from "crypto";

const TOKEN_FILE = "drive-token.json";
const ROOT_FOLDER_NAME = "Augiela & Gio — Guest album";
const ALBUM_LABELS = {
  main: "Guest album",
};
const SCOPES = [
  "https://www.googleapis.com/auth/drive.file",
  "https://www.googleapis.com/auth/drive.readonly",
  "https://www.googleapis.com/auth/userinfo.email",
].join(" ");

export function driveFolderId(value) {
  const input = String(value || "").trim();
  if (!input) return "";
  let match = input.match(/drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\/([a-zA-Z0-9_-]+)/i);
  if (match) return match[1];
  match = input.match(/drive\.google\.com\/(?:embedded)?folderview\?[^#]*\bid=([a-zA-Z0-9_-]+)/i);
  if (match) return match[1];
  return "";
}

function credentials() {
  const clientId = String(process.env.GOOGLE_CLIENT_ID || "").trim();
  const clientSecret = String(process.env.GOOGLE_CLIENT_SECRET || "").trim();
  return { clientId, clientSecret, configured: Boolean(clientId && clientSecret) };
}

function safeDriveName(value, fallback) {
  const cleaned = String(value || "")
    .replace(/[\\/:*?"<>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return cleaned || fallback;
}

export function cleanRefreshToken(value) {
  let token = String(value || "").trim();
  if (
    (token.startsWith('"') && token.endsWith('"')) ||
    (token.startsWith("'") && token.endsWith("'"))
  ) {
    token = token.slice(1, -1).trim();
  }
  const parts = token.split(/\s+/).filter(Boolean);
  if (parts.length > 1) {
    token = parts.find((part) => part.startsWith("1//")) || parts.slice().sort((a, b) => b.length - a.length)[0];
  }
  if (token.includes("%")) {
    try {
      const decoded = decodeURIComponent(token);
      if (decoded && !/\s/.test(decoded)) token = decoded;
    } catch {
      /* Keep the original value when it is not encoded. */
    }
  }
  return token;
}

function isAuthFailure(error) {
  const text = `${error?.status || ""} ${error?.reason || ""} ${error?.detail || ""} ${error?.message || ""}`.toLowerCase();
  return Number(error?.status) === 401 || /invalid_grant|invalid_client|unauthorized|autherror|invalid credentials|expired or revoked/.test(text);
}

function isTransientFailure(error) {
  const text = `${error?.status || ""} ${error?.reason || ""} ${error?.detail || ""}`.toLowerCase();
  return Number(error?.status) === 429 || Number(error?.status) >= 500 || /ratelimit|quotaexceeded|backenderror|unavailable/.test(text);
}

export function createDriveAlbum({ dataDir, publicBaseUrl }) {
  const tokenPath = join(dataDir, TOKEN_FILE);
  const pendingStates = new Map();
  let accessCache = { token: "", expires: 0 };
  let ignoreEnvToken = false;
  let lastFailure = null;

  function noteFailure(error) {
    lastFailure = {
      status: Number(error?.status) || 0,
      reason: String(error?.reason || ""),
      detail: String(error?.detail || error?.message || ""),
      auth: isAuthFailure(error),
    };
  }

  function noteSuccess() {
    lastFailure = null;
  }

  function readToken() {
    let saved = {};
    if (existsSync(tokenPath)) {
      try {
        saved = JSON.parse(readFileSync(tokenPath, "utf8")) || {};
      } catch {
        saved = {};
      }
    }
    if (saved.refreshToken) saved.refreshToken = cleanRefreshToken(saved.refreshToken);
    const fromEnv = cleanRefreshToken(process.env.GOOGLE_REFRESH_TOKEN || "");
    if (!saved.refreshToken && fromEnv && !ignoreEnvToken) {
      saved = {
        ...saved,
        refreshToken: fromEnv,
        email: saved.email || String(process.env.GOOGLE_DRIVE_EMAIL || "").trim(),
        rootFolderId: saved.rootFolderId || String(process.env.GOOGLE_DRIVE_ROOT_ID || "").trim(),
        recordsFolderId: saved.recordsFolderId || String(process.env.GOOGLE_DRIVE_RECORDS_ID || "").trim(),
        albums: saved.albums || {},
      };
      try {
        writeFileSync(tokenPath, JSON.stringify(saved, null, 2));
      } catch {
        /* The environment value is still used for this request. */
      }
    }
    return saved;
  }

  function writeToken(token) {
    writeFileSync(tokenPath, JSON.stringify(token, null, 2));
    accessCache = { token: "", expires: 0 };
  }

  function redirectUri(req) {
    const pinned = String(process.env.GOOGLE_REDIRECT_URI || "").trim();
    if (pinned) return pinned;
    return `${publicBaseUrl(req)}/api/admin/drive/callback`;
  }

  function failureMessage(err) {
    const info = err?.detail || err?.message || lastFailure?.detail || "";
    if (isAuthFailure(err) || lastFailure?.auth) {
      return "Google rejected the restart key saved in Render. Open Guest album, choose Connect again, copy the new restart key, and replace GOOGLE_REFRESH_TOKEN in Render. A deploy keeps showing this until that key is replaced.";
    }
    const detail = String(info || "").replace(/\s+/g, " ").trim().slice(0, 180);
    if (detail && !/album files could not be loaded/i.test(detail)) {
      return `Google Drive could not load the album: ${detail}`;
    }
    return "Google Drive is connected, but the album files could not be loaded. Try Refresh.";
  }

  function status(req) {
    const creds = credentials();
    const saved = readToken();
    const connected = Boolean(saved.refreshToken);
    const envToken = cleanRefreshToken(process.env.GOOGLE_REFRESH_TOKEN || "");
    const savedToken = cleanRefreshToken(saved.refreshToken || "");
    const envMatches = Boolean(envToken && savedToken && envToken === savedToken);
    const authBroken = Boolean(lastFailure?.auth);
    return {
      configured: creds.configured,
      connected,
      restartReady: Boolean(connected && envMatches && !authBroken),
      restartKey: connected && !envMatches && !authBroken ? savedToken : "",
      authError: authBroken ? failureMessage(lastFailure) : "",
      email: connected ? saved.email || "" : "",
      folderUrl: connected && saved.rootFolderId
        ? `https://drive.google.com/drive/folders/${saved.rootFolderId}`
        : "",
      redirectUri: req ? redirectUri(req) : "",
    };
  }

  function authUrl(req) {
    const creds = credentials();
    if (!creds.configured) {
      const error = new Error("Google Drive credentials are not set yet.");
      error.code = "not_configured";
      throw error;
    }
    const state = randomBytes(24).toString("hex");
    pendingStates.set(state, Date.now());
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.searchParams.set("client_id", creds.clientId);
    url.searchParams.set("redirect_uri", redirectUri(req));
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", SCOPES);
    url.searchParams.set("access_type", "offline");
    url.searchParams.set("prompt", "consent");
    url.searchParams.set("include_granted_scopes", "true");
    url.searchParams.set("state", state);
    return url.toString();
  }

  async function exchange(body) {
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(body),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error("Google Drive could not be authorized.");
      error.status = response.status;
      error.reason = String(data.error || "");
      error.detail = data.error_description || data.error || String(response.status);
      noteFailure(error);
      throw error;
    }
    return data;
  }

  async function finishAuth(req) {
    const creds = credentials();
    const state = String(req.query.state || "");
    const started = pendingStates.get(state);
    pendingStates.delete(state);
    if (!started || Date.now() - started > 10 * 60 * 1000) {
      throw new Error("That Google connection expired. Start it again from the admin page.");
    }
    const code = String(req.query.code || "");
    if (!code) throw new Error("Google did not return a connection code.");
    const token = await exchange({
      code,
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      redirect_uri: redirectUri(req),
      grant_type: "authorization_code",
    });
    if (!token.refresh_token) {
      throw new Error("Google did not grant a lasting connection. Disconnect the app in your Google account and connect again.");
    }
    accessCache = {
      token: token.access_token,
      expires: Date.now() + (Number(token.expires_in) || 3600) * 1000,
    };
    let email = "";
    try {
      const profile = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
        headers: { Authorization: `Bearer ${token.access_token}` },
      });
      const profileJson = await profile.json().catch(() => ({}));
      email = String(profileJson.email || "");
    } catch {
      email = "";
    }
    ignoreEnvToken = false;
    const saved = {
      refreshToken: token.refresh_token,
      email,
      rootFolderId: "",
      albums: {},
    };
    writeToken(saved);
    await ensureFolders();
    return status(req);
  }

  function disconnect() {
    ignoreEnvToken = true;
    accessCache = { token: "", expires: 0 };
    if (existsSync(tokenPath)) unlinkSync(tokenPath);
  }

  function connected() {
    return Boolean(readToken().refreshToken);
  }

  async function accessToken() {
    if (accessCache.token && Date.now() < accessCache.expires - 30000) return accessCache.token;
    const saved = readToken();
    const creds = credentials();
    if (!creds.configured) {
      const error = new Error("Google Drive credentials are not set yet.");
      error.code = "not_configured";
      throw error;
    }
    if (!saved.refreshToken) {
      const error = new Error("Google Drive is not connected yet.");
      error.code = "not_connected";
      throw error;
    }
    let token;
    try {
      token = await exchange({
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
        refresh_token: saved.refreshToken,
        grant_type: "refresh_token",
      });
    } catch (err) {
      noteFailure(err);
      throw err;
    }
    accessCache = {
      token: token.access_token,
      expires: Date.now() + (Number(token.expires_in) || 3600) * 1000,
    };
    return accessCache.token;
  }

  async function driveFetch(url, options = {}) {
    const token = await accessToken();
    const headers = { ...(options.headers || {}), Authorization: `Bearer ${token}` };
    const response = await fetch(url, { ...options, headers });
    return response;
  }

  async function searchFiles(q) {
    const bases = [
      "supportsAllDrives=true&includeItemsFromAllDrives=true",
      "",
    ];
    let lastError = null;
    for (const extra of bases) {
      const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)&spaces=drive&pageSize=5${extra ? `&${extra}` : ""}`;
      const response = await driveFetch(url);
      const data = await response.json().catch(() => ({}));
      if (response.ok) return data.files && data.files[0] ? data.files[0].id : "";
      const error = googleFailure(response, data, "Google Drive could not be searched.");
      lastError = error;
      if (isAuthFailure(error) || isTransientFailure(error)) {
        noteFailure(error);
        throw error;
      }
    }
    if (lastError) noteFailure(lastError);
    return "";
  }

  async function findFolder(name, parentId) {
    const escaped = name.replace(/'/g, "\\'");
    const parent = parentId ? `'${parentId}' in parents` : "'root' in parents";
    const q = `mimeType='application/vnd.google-apps.folder' and name='${escaped}' and ${parent} and trashed=false`;
    return searchFiles(q);
  }

  function googleFailure(response, data, fallback) {
    const reason = data?.error?.errors?.[0]?.reason || data?.error || "";
    const message = data?.error?.message || data?.error_description || "";
    const error = new Error(fallback);
    error.status = response.status;
    error.reason = String(reason || "");
    error.detail = [message, reason, response.status].filter(Boolean).join(" — ");
    return error;
  }

  async function findFile(name, parentId) {
    const escaped = name.replace(/'/g, "\\'");
    const q = `name='${escaped}' and '${parentId}' in parents and trashed=false`;
    return searchFiles(q);
  }

  async function ensureRecordsFolder() {
    const folders = await ensureFolders();
    const saved = readToken();
    let recordsId = saved.recordsFolderId || "";
    if (recordsId) {
      const check = await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(recordsId)}?fields=id,trashed&supportsAllDrives=true`);
      const info = await check.json().catch(() => ({}));
      if (!check.ok || info.trashed) recordsId = "";
    }
    if (!recordsId) {
      recordsId = await findFolder("Wedding records", folders.rootId) || await createFolder("Wedding records", folders.rootId);
      writeToken({ ...readToken(), recordsFolderId: recordsId });
    }
    return recordsId;
  }

  async function ensureUploadsFolder() {
    const folders = await ensureFolders();
    const saved = readToken();
    let uploadsId = saved.uploadsFolderId || "";
    if (uploadsId) {
      const check = await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(uploadsId)}?fields=id,trashed&supportsAllDrives=true`);
      const info = await check.json().catch(() => ({}));
      if (!check.ok || info.trashed) uploadsId = "";
    }
    if (!uploadsId) {
      uploadsId = await findFolder("Wedding uploads", folders.rootId) || await createFolder("Wedding uploads", folders.rootId);
      writeToken({ ...readToken(), uploadsFolderId: uploadsId });
    }
    return uploadsId;
  }

  async function saveKeptUpload({ filename, filePath, mimeType }) {
    if (!connected()) {
      const error = new Error("Google Drive is not connected yet.");
      error.code = "not_connected";
      throw error;
    }
    const name = String(filename || "").trim();
    if (!name || !filePath || !existsSync(filePath)) throw new Error("That upload could not be kept.");
    const parentId = await ensureUploadsFolder();
    const existing = await findFile(name, parentId);
    if (existing) return existing;
    const driveType = String(mimeType || "application/octet-stream").split(";")[0] || "application/octet-stream";
    const size = statSync(filePath).size;
    const start = await driveFetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id", {
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": driveType,
        "X-Upload-Content-Length": String(size),
      },
      body: JSON.stringify({ name, parents: [parentId] }),
    });
    if (!start.ok) throw new Error("Google Drive could not start keeping the upload.");
    const location = start.headers.get("location");
    if (!location) throw new Error("Google Drive did not accept the upload.");
    const put = await fetch(location, {
      method: "PUT",
      duplex: "half",
      headers: {
        "Content-Type": driveType,
        "Content-Length": String(size),
      },
      body: createReadStream(filePath),
    });
    const file = await put.json().catch(() => ({}));
    if (!put.ok || !file.id) throw new Error("Google Drive did not keep the upload.");
    return file.id;
  }

  async function downloadKeptUpload(filename, destPath) {
    if (!connected()) return null;
    const name = String(filename || "").trim();
    if (!name || !destPath) return null;
    const parentId = await ensureUploadsFolder();
    const fileId = await findFile(name, parentId);
    if (!fileId) return null;
    return downloadToFile(fileId, destPath);
  }

  async function saveJsonRecord(name, data) {
    if (!connected()) return;
    const parentId = await ensureRecordsFolder();
    const body = JSON.stringify(data);
    let fileId = await findFile(name, parentId);
    if (!fileId) {
      const created = await driveFetch("https://www.googleapis.com/drive/v3/files?fields=id&supportsAllDrives=true", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          mimeType: "application/json",
          parents: [parentId],
        }),
      });
      const createdJson = await created.json().catch(() => ({}));
      if (!created.ok || !createdJson.id) {
        const error = googleFailure(created, createdJson, "Google Drive could not store the wedding records.");
        noteFailure(error);
        throw error;
      }
      fileId = createdJson.id;
    }
    const saved = await driveFetch(`https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(fileId)}?uploadType=media`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body,
    });
    if (!saved.ok) throw new Error("Google Drive could not update the wedding records.");
  }

  async function loadJsonRecord(name) {
    if (!connected()) return null;
    const parentId = await ensureRecordsFolder();
    const fileId = await findFile(name, parentId);
    if (!fileId) return null;
    const file = await downloadFile(fileId);
    if (!file) return null;
    try {
      return JSON.parse(file.buffer.toString("utf8"));
    } catch {
      return null;
    }
  }

  async function createFolder(name, parentId) {
    const response = await driveFetch("https://www.googleapis.com/drive/v3/files?fields=id&supportsAllDrives=true", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        mimeType: "application/vnd.google-apps.folder",
        parents: parentId ? [parentId] : undefined,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.id) {
      const error = googleFailure(response, data, "Google Drive could not create the album folder.");
      noteFailure(error);
      throw error;
    }
    return data.id;
  }

  async function ensureFolders() {
    const saved = readToken();
    if (!saved.refreshToken) {
      const error = new Error("Google Drive is not connected yet.");
      error.code = "not_connected";
      throw error;
    }
    let rootId = saved.rootFolderId || "";
    if (rootId) {
      const check = await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(rootId)}?fields=id,trashed&supportsAllDrives=true`);
      const info = await check.json().catch(() => ({}));
      if (!check.ok || info.trashed) rootId = "";
    }
    if (!rootId) {
      rootId = await findFolder(ROOT_FOLDER_NAME, "") || await createFolder(ROOT_FOLDER_NAME, "");
    }
    const albums = { ...(saved.albums || {}) };
    for (const [id, label] of Object.entries(ALBUM_LABELS)) {
      let folderId = albums[id] || "";
      if (folderId) {
        const check = await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(folderId)}?fields=id,trashed&supportsAllDrives=true`);
        const info = await check.json().catch(() => ({}));
        if (!check.ok || info.trashed) folderId = "";
      }
      if (!folderId) {
        folderId = await findFolder(label, rootId) || await createFolder(label, rootId);
      }
      albums[id] = folderId;
    }
    writeToken({ ...saved, rootFolderId: rootId, albums });
    noteSuccess();
    return { rootId, albums };
  }

  async function uploadGuestFile({ filePath, mimeType, originalName, guestName, caption, albumId }) {
    const folders = await ensureFolders();
    const parentId = folders.albums[albumId] || folders.rootId;
    const mime = String(mimeType || "").toLowerCase();
    if (mime.includes("heic") || mime.includes("heif")) {
      const error = new Error("This HEIF photo has to become a JPEG before Google Drive will keep it.");
      error.code = "heif";
      throw error;
    }
    const ext = extname(originalName || "").toLowerCase();
    const allowed = [".jpg", ".jpeg", ".png", ".webp", ".gif", ".mp4", ".webm", ".mov"];
    const safeExt = allowed.includes(ext) ? ext : (String(mime).startsWith("video/") ? ".mp4" : ".jpg");
    const driveType = mime.startsWith("image/") || mime.startsWith("video/") ? mime : (safeExt === ".mp4" ? "video/mp4" : "image/jpeg");
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const filename = `${safeDriveName(guestName, "Guest")} ${stamp}${safeExt}`;
    const description = [guestName, caption].filter(Boolean).join(" — ").slice(0, 500);
    const size = statSync(filePath).size;
    const start = await driveFetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id", {
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": driveType,
        "X-Upload-Content-Length": String(size),
      },
      body: JSON.stringify({ name: filename, description, parents: [parentId] }),
    });
    if (!start.ok) throw new Error("Google Drive could not start the upload.");
    const location = start.headers.get("location");
    if (!location) throw new Error("Google Drive did not accept the upload.");
    const put = await fetch(location, {
      method: "PUT",
      duplex: "half",
      headers: {
        "Content-Type": driveType,
        "Content-Length": String(size),
      },
      body: createReadStream(filePath),
    });
    const file = await put.json().catch(() => ({}));
    if (!put.ok || !file.id) throw new Error("Google Drive did not save the file.");
    const permission = await driveFetch(`https://www.googleapis.com/drive/v3/files/${file.id}/permissions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "reader", type: "anyone" }),
    });
    if (!permission.ok) {
      console.error("Drive link sharing was not applied", permission.status);
    }
    return file.id;
  }

  async function deleteFile(fileId) {
    if (!fileId || !connected()) return;
    const response = await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`, {
      method: "DELETE",
    });
    if (!response.ok && response.status !== 404) {
      console.error("Drive delete failed", response.status);
    }
  }

  async function listPage(parentId, pageToken, shared) {
    const url = new URL("https://www.googleapis.com/drive/v3/files");
    url.searchParams.set("q", `'${parentId}' in parents and trashed=false`);
    url.searchParams.set("fields", "nextPageToken,files(id,name,mimeType,description,createdTime)");
    url.searchParams.set("pageSize", "100");
    url.searchParams.set("spaces", "drive");
    if (shared) {
      url.searchParams.set("supportsAllDrives", "true");
      url.searchParams.set("includeItemsFromAllDrives", "true");
    }
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const response = await driveFetch(url);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = googleFailure(response, data, "Google Drive could not list the album.");
      noteFailure(error);
      throw error;
    }
    return data;
  }

  async function listChildren(parentId, attempt = 0) {
    if (!/^[A-Za-z0-9_-]+$/.test(String(parentId || ""))) {
      const error = new Error("Google Drive could not list the album.");
      error.detail = "The album folder id is not valid.";
      noteFailure(error);
      throw error;
    }
    const files = [];
    let pageToken = "";
    let shared = true;
    do {
      let data;
      try {
        data = await listPage(parentId, pageToken, shared);
      } catch (err) {
        if (shared && !isAuthFailure(err) && Number(err.status) === 400) {
          shared = false;
          continue;
        }
        if (isTransientFailure(err) && attempt < 2) {
          await new Promise((resolve) => setTimeout(resolve, 700 * (attempt + 1)));
          return listChildren(parentId, attempt + 1);
        }
        throw err;
      }
      files.push(...(data.files || []));
      pageToken = data.nextPageToken || "";
    } while (pageToken);
    noteSuccess();
    return files
      .filter((file) => file.mimeType !== "application/vnd.google-apps.folder")
      .sort((a, b) => String(b.createdTime || "").localeCompare(String(a.createdTime || "")));
  }

  async function listFolder(folderId) {
    return listChildren(folderId);
  }

  async function listAlbumFiles() {
    const folders = await ensureFolders();
    const all = [];
    for (const [albumId, folderId] of Object.entries(folders.albums)) {
      if (!folderId) continue;
      const files = await listChildren(folderId);
      for (const file of files) all.push({ ...file, albumId });
    }
    noteSuccess();
    return all;
  }

  function folders() {
    const saved = readToken();
    return {
      rootFolderId: saved.rootFolderId || "",
      recordsFolderId: saved.recordsFolderId || "",
      uploadsFolderId: saved.uploadsFolderId || "",
      albums: saved.albums && typeof saved.albums === "object" ? saved.albums : {},
    };
  }

  function rememberFolders(ids) {
    if (!ids || typeof ids !== "object") return;
    const saved = readToken();
    const albums = {
      ...(ids.albums && typeof ids.albums === "object" ? ids.albums : {}),
      ...(saved.albums || {}),
    };
    writeToken({
      ...saved,
      rootFolderId: saved.rootFolderId || String(ids.rootFolderId || ""),
      recordsFolderId: saved.recordsFolderId || String(ids.recordsFolderId || ""),
      uploadsFolderId: saved.uploadsFolderId || String(ids.uploadsFolderId || ""),
      albums,
    });
  }

  async function downloadFile(fileId) {
    const response = await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`);
    if (!response.ok) return null;
    const contentType = response.headers.get("content-type") || "application/octet-stream";
    const length = Number(response.headers.get("content-length") || 0);
    if (length > 8 * 1024 * 1024) {
      await response.body?.cancel?.();
      return null;
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    if (!buffer.length || buffer.length > 8 * 1024 * 1024) return null;
    return { buffer, contentType };
  }

  async function downloadToFile(fileId, destPath) {
    const response = await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`);
    if (!response.ok || !response.body) {
      await response.body?.cancel?.();
      return null;
    }
    const contentType = response.headers.get("content-type") || "application/octet-stream";
    if (contentType.includes("text/html")) {
      await response.body.cancel?.();
      return null;
    }
    const length = Number(response.headers.get("content-length") || 0);
    if (length > 80 * 1024 * 1024) {
      await response.body.cancel?.();
      const error = new Error("That file is too large to package on this site.");
      error.status = 413;
      throw error;
    }
    await pipeline(Readable.fromWeb(response.body), createWriteStream(destPath));
    return { contentType, path: destPath };
  }

  async function openFile(fileId, range) {
    const headers = {};
    if (range) headers.Range = String(range);
    const response = await driveFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
      { headers }
    );
    if (response.ok || response.status === 206 || response.status === 416) return response;
    await response.body?.cancel?.();
    return null;
  }

  async function fetchThumbnail(fileId, width) {
    const size = Math.max(200, Math.min(1200, Number(width) || 720));
    const metaRes = await driveFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=thumbnailLink,mimeType`
    );
    const meta = await metaRes.json().catch(() => ({}));
    if (!metaRes.ok || !meta.thumbnailLink) return null;
    const link = String(meta.thumbnailLink).replace(/=s\d+/, `=s${size}`);
    let imgRes = await fetch(link, { signal: AbortSignal.timeout(8000) }).catch(() => null);
    if (!imgRes || !imgRes.ok) {
      const token = await accessToken();
      imgRes = await fetch(link, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(8000),
      }).catch(() => null);
    }
    if (!imgRes || !imgRes.ok) return null;
    const contentType = (imgRes.headers.get("content-type") || "").toLowerCase();
    if (!contentType.startsWith("image/")) return null;
    const buffer = Buffer.from(await imgRes.arrayBuffer());
    if (buffer.length < 32 || buffer.length > 800 * 1024) return null;
    return { buffer, contentType: contentType.split(";")[0] };
  }

  return {
    status,
    authUrl,
    finishAuth,
    disconnect,
    connected,
    configured: () => credentials().configured,
    uploadGuestFile,
    deleteFile,
    downloadFile,
    downloadToFile,
    openFile,
    fetchThumbnail,
    listAlbumFiles,
    listFolder,
    saveJsonRecord,
    loadJsonRecord,
    saveKeptUpload,
    downloadKeptUpload,
    redirectUri,
    failureMessage,
    folders,
    rememberFolders,
  };
}
