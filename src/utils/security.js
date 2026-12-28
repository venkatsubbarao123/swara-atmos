/**
 * Security & Input Sanitization Utilities for Swara Atmos
 * Protects against XSS, unsafe URL schemes, malformed embeds, and prototype pollution.
 */

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isSafeHttpUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  // Allow clean local relative assets and blob URLs created for local user files
  if (trimmed.startsWith('./assets/') || trimmed.startsWith('blob:')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function safeUrl(url, fallback = './assets/dolby_spatial_hero.jpg') {
  return isSafeHttpUrl(url) ? url.trim() : fallback;
}

const YT_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export function isValidYouTubeId(id) {
  return typeof id === 'string' && YT_ID_RE.test(id.trim());
}

/**
 * Safely extracts an 11-char YouTube Video ID from a watch URL, youtu.be URL, embed URL, or raw ID.
 * Returns null for anything invalid or non-YouTube.
 */
export function extractYouTubeId(input) {
  if (!input || typeof input !== 'string') return null;
  const raw = input.trim();
  if (isValidYouTubeId(raw)) return raw;
  try {
    const url = new URL(raw);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();
    if (!['youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be', 'youtube-nocookie.com'].includes(host)) {
      return null;
    }
    if (host === 'youtu.be') {
      const id = url.pathname.replace('/', '').split('/')[0];
      return isValidYouTubeId(id) ? id : null;
    }
    const v = url.searchParams.get('v');
    if (isValidYouTubeId(v)) return v;
    const parts = url.pathname.split('/').filter(Boolean);
    if ((parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live') && isValidYouTubeId(parts[1])) {
      return parts[1];
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Builds a privacy-enhanced, cookie-free official YouTube embed URL (zero scraping, zero piracy).
 */
export function buildSafeYouTubeEmbedUrl(videoId) {
  if (!isValidYouTubeId(videoId)) return null;
  return `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1&autoplay=1`;
}

/**
 * Sanitizes external API track objects before storing or rendering.
 */
export function sanitizeTrack(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const safeId = String(raw.id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
  if (!safeId) return null;
  return {
    ...raw,
    id: safeId,
    title: String(raw.title || 'Untitled').slice(0, 140),
    artist: String(raw.artist || 'Unknown Artist').slice(0, 120),
    album: String(raw.album || '').slice(0, 120),
    language: String(raw.language || 'Global').slice(0, 32),
    duration: Number.isFinite(Number(raw.duration)) ? Math.max(0, Math.min(14400, Math.round(Number(raw.duration)))) : 0,
    artwork: safeUrl(raw.artwork, './assets/telugu_cinema_cover.jpg'),
    audioUrl: raw.audioUrl && isSafeHttpUrl(raw.audioUrl) ? raw.audioUrl : null,
    codecLabel: String(raw.codecLabel || '').slice(0, 64),
    badge: String(raw.badge || 'SONG').slice(0, 20),
    genre: String(raw.genre || 'Music').slice(0, 40)
  };
}
