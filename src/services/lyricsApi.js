/**
 * Real Millisecond-Synchronized Lyrics Service (LRCLIB.net Open API)
 * Plus Aesthetic Lyrics Quote Card PNG generator (LastWave-inspired signature feature).
 */
import { escapeHtml } from '../utils/security.js';

const LRC_TIME_RE = /^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)$/;

export function parseLrc(lrcText) {
  if (!lrcText || typeof lrcText !== 'string') return [];
  const lines = [];
  for (const raw of lrcText.split(/\r?\n/)) {
    const m = raw.trim().match(LRC_TIME_RE);
    if (!m) continue;
    const min = Number(m[1]);
    const sec = Number(m[2]);
    const msStr = m[3] || '0';
    const ms = Number(msStr.padEnd(3, '0').slice(0, 3));
    const text = m[4].trim();
    if (text) {
      lines.push({ t: min * 60 + sec + ms / 1000, text });
    }
  }
  return lines.sort((a, b) => a.t - b.t);
}

/**
 * Queries LRCLIB.net for real millisecond-synced lyrics matching track title & artist.
 * Safe timeout + sanitized plain-text output.
 */
export async function fetchSyncedLyrics(track) {
  if (!track || !track.title) return { synced: false, lines: [] };
  const cleanTitle = String(track.title)
    .replace(/\(.*?\)|\[.*?\]/g, '')
    .replace(/full\s*video|official\s*audio|lyric(al)?|song/gi, '')
    .trim()
    .slice(0, 90);
  const cleanArtist = String(track.artist || '')
    .replace(/official|lyrics|studio|·.*$/gi, '')
    .trim()
    .slice(0, 60);

  const q = `${cleanTitle} ${cleanArtist}`.trim();
  if (q.length < 2) return { synced: false, lines: [] };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(q)}`, {
      signal: controller.signal
    });
    clearTimeout(timer);
    if (!res.ok) return { synced: false, lines: [] };
    const arr = await res.json();
    if (!Array.isArray(arr) || !arr.length) return { synced: false, lines: [] };

    const best = arr.find((item) => item && item.syncedLyrics) || arr.find((item) => item && item.plainLyrics);
    if (!best) return { synced: false, lines: [] };

    if (best.syncedLyrics) {
      const parsed = parseLrc(best.syncedLyrics);
      if (parsed.length) return { synced: true, source: 'LRCLIB Synced', lines: parsed };
    }
    if (best.plainLyrics) {
      const dur = track.duration || 180;
      const rawLines = best.plainLyrics
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, 80);
      const step = Math.max(2, dur / Math.max(1, rawLines.length));
      return {
        synced: false,
        source: 'LRCLIB Plain',
        lines: rawLines.map((text, idx) => ({ t: Math.round(idx * step), text }))
      };
    }
  } catch {
    // Graceful silent fallback
  }
  return { synced: false, lines: [] };
}

/**
 * Generates and downloads an aesthetic Lyrics Quote Card PNG (1080x1080) using Canvas.
 */
export function exportLyricsQuoteCard(track, activeLineText, nextLineText = '') {
  const size = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Deep expressive gradient backdrop
  const bg = ctx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, '#1e1619');
  bg.addColorStop(0.55, '#120f14');
  bg.addColorStop(1, '#261a16');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Warm ambient glow
  const glow = ctx.createRadialGradient(220, 180, 40, 220, 180, 560);
  glow.addColorStop(0, 'rgba(229, 184, 158, 0.24)');
  glow.addColorStop(1, 'rgba(229, 184, 158, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  // Frosted inner card
  ctx.fillStyle = 'rgba(255, 240, 228, 0.05)';
  ctx.strokeStyle = 'rgba(255, 232, 214, 0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(76, 96, size - 152, size - 192, 42);
  ctx.fill();
  ctx.stroke();

  // Brand tag
  ctx.fillStyle = '#e5b89e';
  ctx.font = '600 24px monospace';
  ctx.fillText('SWARA ATMOS  ·  SYNCED LYRICS', 132, 178);

  // Wrap active lyric line
  ctx.fillStyle = '#f8f3ef';
  ctx.font = '700 54px sans-serif';
  const line = String(activeLineText || track?.title || 'Music without limits').slice(0, 180);
  const words = line.split(' ');
  let cur = '';
  let y = 340;
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > size - 270 && cur) {
      ctx.fillText(cur, 132, y);
      cur = w;
      y += 74;
      if (y > 680) break;
    } else {
      cur = test;
    }
  }
  if (cur && y <= 690) {
    ctx.fillText(cur, 132, y);
    y += 78;
  }

  // Secondary line
  if (nextLineText && y < 740) {
    ctx.fillStyle = 'rgba(248, 243, 239, 0.5)';
    ctx.font = '500 34px sans-serif';
    ctx.fillText(String(nextLineText).slice(0, 56), 132, y + 10);
  }

  // Footer track info
  ctx.fillStyle = 'rgba(255, 232, 214, 0.18)';
  ctx.fillRect(132, 818, size - 264, 2);

  ctx.fillStyle = '#f8f3ef';
  ctx.font = '700 32px sans-serif';
  ctx.fillText(String(track?.title || 'Swara Atmos').slice(0, 42), 132, 878);

  ctx.fillStyle = '#b9aeb0';
  ctx.font = '500 24px sans-serif';
  ctx.fillText(String(track?.artist || 'Hi-Res Spatial Audio').slice(0, 48), 132, 918);

  // Trigger download
  const safeName = escapeHtml(String(track?.title || 'lyrics').replace(/[^a-z0-9_-]+/gi, '_').slice(0, 40));
  const link = document.createElement('a');
  link.download = `swara-lyrics-${safeName}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
