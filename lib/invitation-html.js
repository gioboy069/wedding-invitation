import { isStoryMotionSrc, storyMotionSrc } from "./story-motion.js";

function storyPosterAttr(photo) {
  const value = String(photo || "");
  if (/2025-the-proposal\.mp4(?:[?#]|$)/i.test(value)) {
    return ' poster="img/story/2025-the-proposal-poster.jpg"';
  }
  return "";
}

const HEARTS = '<div class="timeline-ornament" aria-hidden="true"><span class="timeline-ornament-line"></span><span class="timeline-ornament-hearts"><svg viewBox="0 0 12 12" fill="currentColor"><path d="M6 10.5C6 10.5 1.5 7.4 1.5 4.4A2.5 2.5 0 0 1 6 3.2a2.5 2.5 0 0 1 4.5 1.2C10.5 7.4 6 10.5 6 10.5z"/></svg><svg viewBox="0 0 12 12" fill="currentColor"><path d="M6 10.5C6 10.5 1.5 7.4 1.5 4.4A2.5 2.5 0 0 1 6 3.2a2.5 2.5 0 0 1 4.5 1.2C10.5 7.4 6 10.5 6 10.5z"/></svg><svg viewBox="0 0 12 12" fill="currentColor"><path d="M6 10.5C6 10.5 1.5 7.4 1.5 4.4A2.5 2.5 0 0 1 6 3.2a2.5 2.5 0 0 1 4.5 1.2C10.5 7.4 6 10.5 6 10.5z"/></svg></span><span class="timeline-ornament-line"></span></div>';

const MARKER = '<div class="timeline-marker" aria-hidden="true"><svg viewBox="0 0 22 28" fill="none"><path d="M11 26C11 26 2 18.8 2 11.2A6 6 0 0 1 11 8.2a6 6 0 0 1 9 3C20 18.8 11 26 11 26z" fill="#e8dcc8" stroke="#0d2b45" stroke-width="0.7"/><path d="M11 8.2V3.5" stroke="#0d2b45" stroke-width="0.7"/><circle cx="11" cy="2.5" r="1.4" fill="#0d2b45"/></svg></div>';

export function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function timelineHtml(timeline) {
  return timeline.map((item, index) => {
    const delay = index ? ` reveal-delay-${Math.min(index, 3)}` : "";
    const year = escapeHtml(item.year || "");
    const heading = escapeHtml(item.heading || "");
    const text = escapeHtml(item.text || "");
    const photo = String(item.photo || "").trim();
    const alt = escapeHtml(item.photoAlt || [item.year, item.heading].filter(Boolean).join(" — "));
    const size = Number(item.textFontSize);
    const sizeStyle = Number.isFinite(size) && size > 0 ? ` style="font-size:${Math.round(size)}px"` : "";
    const photoHtml = photo
      ? (isStoryMotionSrc(photo)
        ? `<div class="timeline-photo"><video${storyPosterAttr(photo)} muted loop playsinline webkit-playsinline autoplay preload="auto" disablepictureinpicture aria-label="${alt}"><source src="${escapeHtml(storyMotionSrc(photo))}" type="video/mp4" /></video></div>`
        : `<div class="timeline-photo"><img src="${escapeHtml(photo)}" alt="${alt}" loading="lazy" decoding="async" /></div>`)
      : '<div class="timeline-photo is-empty"><span class="timeline-photo-placeholder">Add photo<br />Admin → Details</span></div>';
    return `<article class="timeline-item reveal${delay}"><div class="timeline-text-side"><p class="timeline-year">${year}</p>${HEARTS}<h3 class="timeline-heading">${heading}</h3><p class="timeline-text"${sizeStyle}>${text}</p></div>${MARKER}<div class="timeline-photo-side">${photoHtml}</div></article>`;
  }).join("");
}

export function renderInvitationHtml(html, content = {}) {
  let page = String(html || "");
  const timeline = Array.isArray(content.timeline) ? content.timeline : [];
  if (timeline.length) {
    page = page.replace(
      /<div class="timeline" id="timeline">[\s\S]*?<\/div>\s*<\/div>\s*<\/div>\s*<\/section>/,
      `<div class="timeline" id="timeline">${timelineHtml(timeline)}</div>\n      </div>\n    </div>\n  </section>`
    );
  }
  if (content.storyTitle) {
    page = page.replace(
      /(<h2 class="section-title reveal reveal-delay-1" id="storyTitle">)[\s\S]*?(<\/h2>)/,
      `$1${escapeHtml(content.storyTitle)}$2`
    );
  }
  if (content.storySubtitle) {
    page = page.replace(
      /(<p class="section-subtitle" id="storySubtitle">)[\s\S]*?(<\/p>)/,
      `$1${escapeHtml(content.storySubtitle)}$2`
    );
  }
  const deadline = String(content.rsvpDeadline || "").trim();
  if (deadline) {
    page = page.replace(
      /(<span id="detailsDeadline">)[\s\S]*?(<\/span>)/,
      `$1${escapeHtml(deadline)}$2`
    );
    page = page.replace(
      /(<span id="rsvpSubtitle">)[\s\S]*?(<\/span>)/,
      `$1Please let us know if you'll be joining us by ${escapeHtml(deadline)}. We can't wait to celebrate with you.$2`
    );
  }
  const envelopeHint = String(content.envelopeHint || "").trim() || "Open";
  page = page.replace(
    /(<p class="envelope-hint" id="envelopeHint">)[\s\S]*?(<\/p>)/,
    `$1${escapeHtml(envelopeHint)}$2`
  );
  const envelopeKicker = String(content.envelopeKicker || "").trim() || "A love letter from";
  page = page.replace(
    /(<p class="env-flap-kicker" id="envFlapKicker">)[\s\S]*?(<\/p>)/,
    `$1${escapeHtml(envelopeKicker)}$2`
  );
  const envelopeCardText = String(content.envelopeCardText || "").trim() || "You're Invited";
  page = page.replace(
    /(<p class="env-card-text" id="envCardText">)[\s\S]*?(<\/p>)/,
    `$1${escapeHtml(envelopeCardText)}$2`
  );
  const daySubtitle = String(content.weddingDaySubtitle || "").trim();
  page = page.replace(
    /<p class="section-subtitle reveal reveal-delay-1" id="weddingDaySubtitle"[^>]*>[\s\S]*?<\/p>/,
    daySubtitle
      ? `<p class="section-subtitle reveal reveal-delay-1" id="weddingDaySubtitle">${escapeHtml(daySubtitle)}</p>`
      : '<p class="section-subtitle reveal reveal-delay-1" id="weddingDaySubtitle" hidden></p>'
  );
  return page;
}
