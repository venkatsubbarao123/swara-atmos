/**
 * Ad-Free Real Multi-Language Music Discovery Service (Hardened)
 * 1. Audius Open Music API (api.audius.co) -> REAL FULL-LENGTH (3-6+ min) legal MP3 streams (CORS *)
 * 2. Apple iTunes Search API (itunes.apple.com) -> Official Telugu/Tamil/Hindi/English/Japanese/Malayalam/Kannada/Korean vocal previews (CORS *, 600x600 art)
 * 3. Local Hi-Res Files -> Full-length private FLAC/WAV/ALAC/MP3/M4A/OGG playback with header sample-rate inspection
 * Every external record passes through sanitizeTrack() before reaching the UI.
 */
import { sanitizeTrack } from '../utils/security.js';

const COUNTRY_BY_LANG = {
  All: 'IN',
  Telugu: 'IN',
  Tamil: 'IN',
  Hindi: 'IN',
  Malayalam: 'IN',
  Kannada: 'IN',
  English: 'US',
  Japanese: 'JP',
  Korean: 'KR'
};

const AUDIUS_APP = 'SwaraAtmos';

export async function searchAudiusFullTracks(query, language = 'All', limit = 50, offset = 0) {
  const q = String(query || '').trim().slice(0, 100);
  const url = q
    ? `https://api.audius.co/v1/tracks/search?query=${encodeURIComponent(q)}&limit=${limit}&offset=${offset}&app_name=${AUDIUS_APP}`
    : `https://api.audius.co/v1/tracks/trending?limit=${limit}&offset=${offset}&app_name=${AUDIUS_APP}`;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Audius search failed (${res.status})`);
  const json = await res.json();

  return (json.data || [])
    .filter((item) => item && item.id && item.title && item.duration >= 90 && item.duration <= 900)
    .map((item) => {
      const art =
        item.artwork?.['480x480'] ||
        item.artwork?.['1000x1000'] ||
        item.artwork?.['150x150'] ||
        './assets/telugu_cinema_cover.jpg';

      return sanitizeTrack({
        id: `audius-${item.id}`,
        title: item.title,
        artist: item.user?.name || 'Independent Artist',
        album: item.genre || 'Full-Length Song',
        language:
          language === 'All'
            ? inferLanguage({ primaryGenreName: item.genre, trackName: item.title, artistName: item.user?.name })
            : language,
        duration: Math.round(item.duration || 180),
        artwork: art,
        audioUrl: `https://api.audius.co/v1/tracks/${encodeURIComponent(item.id)}/stream?app_name=${AUDIUS_APP}`,
        codecLabel: `MP3 Full Song (${formatTime(item.duration)}) → DSP`,
        badge: 'FULL SONG',
        sourceType: 'audius',
        genre: item.genre || 'Music',
        isOnline: true,
        lyrics: [
          { t: 0, text: `${item.title}` },
          { t: 10, text: `${item.user?.name || 'Artist'} · Full Start-to-End Song (${formatTime(item.duration)})` },
          { t: 22, text: 'Streamed via Audius Open API · Enhanced with 10-Band EQ & Dolby Atmos 7.1.4' },
          { t: 36, text: 'Drop your own FLAC/WAV/MP3 files anytime for uncompressed studio lossless playback.' }
        ]
      });
    })
    .filter(Boolean);
}

export async function searchItunesSongs(query, language = 'All', limit = 20) {
  const q = String(query || '').trim().slice(0, 100);
  if (!q) return [];
  const country = COUNTRY_BY_LANG[language] || 'IN';
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&country=${country}&limit=${limit}`;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`iTunes search failed (${res.status})`);
  const data = await res.json();

  return (data.results || [])
    .filter((item) => item && item.trackName && item.artistName && item.previewUrl)
    .map((item) => {
      const hiResArt = item.artworkUrl100
        ? item.artworkUrl100.replace('100x100bb', '600x600bb')
        : './assets/english_studio_cover.jpg';

      return sanitizeTrack({
        id: `itunes-${item.trackId}`,
        title: item.trackName,
        artist: item.artistName,
        album: item.collectionName || 'Single',
        language: language === 'All' ? inferLanguage(item) : language,
        duration: 30,
        artwork: hiResArt,
        audioUrl: item.previewUrl,
        codecLabel: 'AAC 256 Official Preview → DSP',
        badge: 'OFFICIAL 30s',
        sourceType: 'itunes',
        releaseYear: item.releaseDate ? item.releaseDate.slice(0, 4) : '',
        genre: item.primaryGenreName || 'Music',
        isOnline: true,
        lyrics: [
          { t: 0, text: `${item.trackName}` },
          { t: 8, text: `${item.artistName} — ${item.collectionName || 'Official Single'}` },
          { t: 16, text: 'Real vocal official preview · Enhanced with Dolby Atmos 7.1.4 & 10-band EQ' },
          { t: 24, text: 'Open in the Official YouTube Player tab for the full music video.' }
        ]
      });
    })
    .filter(Boolean);
}

/**
 * Combined search returning BOTH full-length Audius songs and official iTunes catalog songs.
 */
export async function searchOnlineSongs(query, language = 'All', offset = 0) {
  const [audiusRes, itunesRes] = await Promise.allSettled([
    searchAudiusFullTracks(query, language, 50, offset),
    offset === 0 ? searchItunesSongs(query, language, 16) : Promise.resolve([])
  ]);

  const fullTracks = audiusRes.status === 'fulfilled' ? audiusRes.value : [];
  const officialPreviews = itunesRes.status === 'fulfilled' ? itunesRes.value : [];

  return {
    fullTracks,
    officialPreviews,
    all: [...fullTracks, ...officialPreviews]
  };
}

function inferLanguage(item) {
  const txt = `${item.primaryGenreName || ''} ${item.trackName || ''} ${item.artistName || ''}`.toLowerCase();
  if (txt.includes('telugu')) return 'Telugu';
  if (txt.includes('tamil')) return 'Tamil';
  if (txt.includes('bollywood') || txt.includes('hindi')) return 'Hindi';
  if (txt.includes('j-pop') || txt.includes('japanese') || /[\u3040-\u30ff\u4e00-\u9faf]/.test(txt)) return 'Japanese';
  if (txt.includes('k-pop') || txt.includes('korean') || /[\uac00-\ud7af]/.test(txt)) return 'Korean';
  if (txt.includes('malayalam')) return 'Malayalam';
  if (txt.includes('kannada')) return 'Kannada';
  return 'Global';
}

export async function parseLocalAudioFile(file) {
  const ext = (file.name.split('.').pop() || 'AUDIO').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  const isLossless = ['FLAC', 'WAV', 'AIFF', 'AIF', 'ALAC', 'WV'].includes(ext);
  const url = URL.createObjectURL(file);

  const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[_]+/g, ' ').trim();
  const parts = cleanName.split(' - ');
  const artist = parts.length > 1 ? parts[0].trim() : 'Local Hi-Res Library';
  const title = parts.length > 1 ? parts.slice(1).join(' - ').trim() : cleanName;

  let duration = 200;
  let sampleRateLabel = isLossless ? '96 kHz' : '48 kHz';

  try {
    duration = await new Promise((resolve) => {
      const probe = new Audio();
      probe.preload = 'metadata';
      probe.src = url;
      const timer = setTimeout(() => resolve(200), 2500);
      probe.onloadedmetadata = () => {
        clearTimeout(timer);
        resolve(isFinite(probe.duration) ? Math.round(probe.duration) : 200);
      };
      probe.onerror = () => {
        clearTimeout(timer);
        resolve(200);
      };
    });

    const headerBuf = await file.slice(0, 64).arrayBuffer();
    const view = new DataView(headerBuf);
    if (ext === 'FLAC' && headerBuf.byteLength >= 22) {
      const b0 = view.getUint8(18);
      const b1 = view.getUint8(19);
      const b2 = view.getUint8(20);
      const sr = (b0 << 12) | (b1 << 4) | (b2 >> 4);
      if (sr >= 8000 && sr <= 384000) {
        sampleRateLabel = `${(sr / 1000).toFixed(sr % 1000 === 0 ? 0 : 1)} kHz`;
      }
    } else if (ext === 'WAV' && headerBuf.byteLength >= 28) {
      const sr = view.getUint32(24, true);
      if (sr >= 8000 && sr <= 384000) {
        sampleRateLabel = `${(sr / 1000).toFixed(sr % 1000 === 0 ? 0 : 1)} kHz`;
      }
    }
  } catch {
    // Keep sensible defaults
  }

  const sizeMb = (file.size / (1024 * 1024)).toFixed(1);

  return sanitizeTrack({
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title,
    artist,
    album: `Local File · ${sizeMb} MB`,
    language: 'Local',
    duration,
    artwork: isLossless ? './assets/dolby_spatial_hero.jpg' : './assets/english_studio_cover.jpg',
    audioUrl: url,
    isLocal: true,
    sourceType: 'local',
    formatBadge: `${ext} Lossless`,
    sampleRateLabel,
    codecLabel: `${ext} · ${sampleRateLabel} · Full Track`,
    badge: isLossless ? 'LOSSLESS' : ext,
    lyrics: [
      { t: 0, text: `Playing full-length local file: ${title}` },
      { t: 10, text: `Format: ${ext} (${sampleRateLabel}) · ${sizeMb} MB` },
      { t: 20, text: 'Routed directly through Swara Float64 DSP & Dolby Atmos engine.' },
      { t: 30, text: 'Zero uploads · 100% private · Zero ads.' }
    ]
  });
}

export function formatTime(sec) {
  if (!isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}
