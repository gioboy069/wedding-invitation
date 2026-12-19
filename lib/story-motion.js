import { spawn } from "child_process";
import { existsSync, mkdirSync, renameSync, statSync, unlinkSync } from "fs";
import { basename, dirname, extname, join, resolve } from "path";
import ffmpegStatic from "ffmpeg-static";

const locks = new Map();

export function isStoryMotionSrc(src) {
  return /\.(gif|mp4)(?:[?#]|$)/i.test(String(src || "").trim());
}

export function storyMotionSrc(src) {
  const value = String(src || "").trim();
  if (!value) return "";
  if (/\.mp4(?:[?#]|$)/i.test(value)) return value;
  if (localGifPath(value, "/")) return `/api/story-motion?src=${encodeURIComponent(value)}`;
  return value;
}

export function localGifPath(src, root) {
  const value = String(src || "").trim().split("?")[0].split("#")[0];
  if (!/\.gif$/i.test(value)) return "";
  let relative = "";
  if (value.startsWith("/uploads/")) relative = value.slice(1);
  else if (value.startsWith("uploads/")) relative = value;
  else if (value.startsWith("/img/story/")) relative = value.slice(1);
  else if (value.startsWith("img/story/")) relative = value;
  if (!relative || relative.includes("..")) return "";
  const full = resolve(root, relative);
  const base = resolve(root);
  const prefix = base.endsWith("/") ? base : `${base}/`;
  if (full !== base && !full.startsWith(prefix)) return "";
  return full;
}

function mp4PathFor(gifPath) {
  return gifPath.replace(/\.gif$/i, ".mp4");
}

function runFfmpeg(args) {
  const command = ffmpegStatic && existsSync(ffmpegStatic) ? ffmpegStatic : "ffmpeg";
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: ["ignore", "ignore", "pipe"],
      env: { ...process.env, MALLOC_ARENA_MAX: "2" },
    });
    const chunks = [];
    const timer = setTimeout(() => child.kill("SIGKILL"), 30000);
    child.stderr.on("data", (buf) => {
      chunks.push(buf);
      if (chunks.length > 20) chunks.shift();
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(Buffer.concat(chunks).toString("utf8").trim().slice(-400) || "GIF conversion failed"));
    });
  });
}

export async function ensureStoryMotion(gifPath) {
  if (!gifPath || !existsSync(gifPath)) return "";
  const mp4Path = mp4PathFor(gifPath);
  if (existsSync(mp4Path) && statSync(mp4Path).mtimeMs >= statSync(gifPath).mtimeMs && statSync(mp4Path).size > 32) {
    return mp4Path;
  }
  if (locks.has(gifPath)) return locks.get(gifPath);
  const work = (async () => {
    mkdirSync(dirname(mp4Path), { recursive: true });
    const tmp = `${mp4Path}.part.mp4`;
    try {
      await runFfmpeg([
        "-y",
        "-i", gifPath,
        "-vf", "scale=540:-2,fps=15",
        "-an",
        "-c:v", "libx264",
        "-profile:v", "main",
        "-level", "3.1",
        "-preset", "veryfast",
        "-crf", "23",
        "-pix_fmt", "yuv420p",
        "-movflags", "+faststart",
        tmp,
      ]);
      renameSync(tmp, mp4Path);
      return mp4Path;
    } finally {
      if (existsSync(tmp)) {
        try { unlinkSync(tmp); } catch { /* ignore */ }
      }
    }
  })();
  locks.set(gifPath, work);
  try {
    return await work;
  } finally {
    locks.delete(gifPath);
  }
}

export function storyMotionFileName(gifName) {
  const name = basename(String(gifName || ""));
  if (!/\.gif$/i.test(name)) return "";
  return `${name.slice(0, -extname(name).length)}.mp4`;
}
