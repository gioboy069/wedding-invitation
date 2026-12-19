const WEDDING_ZONE = "Asia/Manila";

function calendarDay(value, timeZone = WEDDING_ZONE) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function weddingDayReached(weddingDate, now = new Date()) {
  const weddingDay = calendarDay(weddingDate);
  const today = calendarDay(now);
  return Boolean(weddingDay && today && today >= weddingDay);
}

export function guestAlbumAccess(content = {}, now = new Date()) {
  const manualOpen = content.guestAlbumOpen === true;
  const autoOpen = content.guestAlbumAutoOpen !== false;
  const weddingDay = weddingDayReached(content.weddingDate, now);
  const open = manualOpen || (autoOpen && weddingDay);
  const opensOn = String(content.weddingDateDisplay || "").trim() || "the wedding day";
  let reason = "closed";
  if (manualOpen) reason = "manual";
  else if (autoOpen && weddingDay) reason = "wedding-day";
  const message = open
    ? ""
    : autoOpen
      ? `The guest album opens on ${opensOn}.`
      : "The guest album is closed for now.";
  return {
    open,
    manualOpen,
    autoOpen,
    weddingDay,
    reason,
    opensOn,
    message,
  };
}

export function guestAlbumDriveIds(album) {
  const posts = Array.isArray(album?.posts) ? album.posts : [];
  const ids = new Set();
  for (const post of posts) {
    const id = String(post?.driveId || "").trim();
    if (id) ids.add(id);
    const src = String(post?.src || "");
    const match = src.match(/\/api\/media\/drive\/([a-zA-Z0-9_-]+)/);
    if (match) ids.add(match[1]);
  }
  return ids;
}
