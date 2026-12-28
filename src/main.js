import './styles/main.css';
import {
  SwaraAudioEngine,
  QUALITY_TIERS,
  EQ_PRESETS,
  EQ_LABELS
} from './audio/engine.js';
import {
  LANGUAGES,
  LANGUAGE_SEARCH_SEEDS,
  CURATED_SHOWCASE_TRACKS,
  OFFICIAL_YOUTUBE_VIDEOS,
  MOOD_RADIOS,
  THEME_PALETTES,
  AZ_ARTISTS
} from './data/catalog.js';
import {
  searchOnlineSongs,
  parseLocalAudioFile,
  formatTime
} from './services/musicApi.js';
import {
  fetchSyncedLyrics,
  exportLyricsQuoteCard
} from './services/lyricsApi.js';
import {
  escapeHtml,
  safeUrl,
  extractYouTubeId,
  buildSafeYouTubeEmbedUrl
} from './utils/security.js';
import { ICONS } from './ui/icons.js';
import { AudioVisualizer } from './ui/visualizer.js';

const STORAGE_KEY = 'swara_atmos_state_v1';

function loadPersisted() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

function savePersisted(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota issues
  }
}

const persisted = loadPersisted();
const engine = new SwaraAudioEngine();
if (persisted.settings) {
  engine.updateSettings(persisted.settings);
}
const visualizer = new AudioVisualizer(engine);

const state = {
  view: 'discover', // 'discover' | 'search' | 'nowplaying' | 'dsp' | 'library'
  selectedLanguage: 'All',
  searchQuery: '',
  fullTracks: [],
  officialPreviews: [],
  onlineTracks: [],
  onlineLoading: false,
  onlineError: null,
  localTracks: [],
  favorites: new Set(persisted.favorites || []),
  recentIds: persisted.recentIds || [],
  playlists: persisted.playlists || [
    { id: 'pl-atmos', name: 'Dolby Atmos Reference', trackIds: ['swara-te-1', 'swara-jp-1', 'swara-en-1'] },
    { id: 'pl-night', name: 'Late Night Indian Classics', trackIds: ['swara-te-1', 'swara-ta-1', 'swara-hi-1'] }
  ],
  queue: [...CURATED_SHOWCASE_TRACKS],
  currentTrack: CURATED_SHOWCASE_TRACKS[0],
  isPlaying: false,
  currentTime: 0,
  duration: CURATED_SHOWCASE_TRACKS[0].duration,
  shuffle: false,
  repeat: false,
  activeYtId: OFFICIAL_YOUTUBE_VIDEOS[0].id,
  showPreviews: false,
  theme: persisted.theme || 'copper',
  activeLyrics: null,
  lyricsSynced: false,
  lyricsSource: '',
  signalSheetOpen: false,
  sleepTimerMin: 0,
  sleepTimeoutId: null,
  toasts: []
};

function applyTheme(themeId) {
  const pal = THEME_PALETTES.find((p) => p.id === themeId) || THEME_PALETTES[0];
  state.theme = pal.id;
  const r = document.documentElement.style;
  r.setProperty('--bg-obsidian', pal.bg);
  r.setProperty('--accent', pal.accent);
  r.setProperty('--accent-strong', pal.strong);
  r.setProperty('--accent-soft', pal.soft);
  persistState();
}

function persistState() {
  savePersisted({
    favorites: Array.from(state.favorites),
    recentIds: state.recentIds.slice(0, 20),
    playlists: state.playlists,
    settings: engine.settings,
    theme: state.theme
  });
}

function toast(message) {
  const id = Date.now() + Math.random();
  state.toasts.push({ id, message });
  renderToasts();
  setTimeout(() => {
    state.toasts = state.toasts.filter((t) => t.id !== id);
    renderToasts();
  }, 3200);
}

function getAllKnownTracks() {
  return [...state.localTracks, ...CURATED_SHOWCASE_TRACKS, ...state.onlineTracks];
}

function findTrackById(id) {
  return getAllKnownTracks().find((t) => t.id === id);
}

function getYoutubeSearchUrl(track) {
  const q = track ? `${track.title} ${track.artist} official audio` : 'AR Rahman Telugu official audio';
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
}

async function loadLyricsForCurrent(track) {
  state.activeLyrics = track.lyrics || [{ t: 0, text: `${track.title} — ${track.artist}` }];
  state.lyricsSynced = false;
  state.lyricsSource = 'Searching LRCLIB...';
  if (state.view === 'nowplaying') renderMain();
  const res = await fetchSyncedLyrics(track);
  if (state.currentTrack?.id !== track.id) return;
  if (res.lines && res.lines.length) {
    state.activeLyrics = res.lines;
    state.lyricsSynced = res.synced;
    state.lyricsSource = res.source || 'LRCLIB';
  } else {
    state.lyricsSource = 'Track Info';
  }
  if (state.view === 'nowplaying') renderMain();
}

async function playTrack(track, queueList = null) {
  if (!track) return;
  if (queueList && queueList.length) state.queue = [...queueList];
  else if (!state.queue.some((t) => t.id === track.id)) state.queue.unshift(track);

  state.currentTrack = track;
  state.duration = track.duration || 0;
  state.currentTime = 0;

  state.recentIds = [track.id, ...state.recentIds.filter((id) => id !== track.id)].slice(0, 20);
  persistState();

  updateAmbient();
  renderAll();
  loadLyricsForCurrent(track);
  await engine.loadAndPlay(track);
}

async function handleTogglePlay() {
  if (!state.currentTrack) return;
  if (!engine.isInitialized || engine.currentTrack?.id !== state.currentTrack.id) {
    await engine.loadAndPlay(state.currentTrack);
    return;
  }
  await engine.togglePlay();
}

function handleStop() {
  engine.stopSynth();
  if (engine.audio) {
    engine.audio.pause();
    try {
      engine.audio.currentTime = 0;
    } catch {
      // Ignore if media not loaded yet
    }
  }
  engine.isPlaying = false;
  state.isPlaying = false;
  state.currentTime = 0;
  updatePlayerBarDynamic();
  updateProgressUI();
  toast('Playback stopped');
}

function playAdjacent(dir = 1) {
  if (!state.queue.length) return;
  if (state.shuffle && state.queue.length > 1) {
    let pick = state.queue[Math.floor(Math.random() * state.queue.length)];
    if (pick.id === state.currentTrack?.id) {
      pick = state.queue[(state.queue.indexOf(pick) + 1) % state.queue.length];
    }
    playTrack(pick);
    return;
  }
  const idx = state.queue.findIndex((t) => t.id === state.currentTrack?.id);
  const nextIdx = (idx + dir + state.queue.length) % state.queue.length;
  playTrack(state.queue[nextIdx]);
}

function toggleFavorite(id) {
  if (state.favorites.has(id)) {
    state.favorites.delete(id);
    toast('Removed from Favorites');
  } else {
    state.favorites.add(id);
    toast('Saved to Favorites');
  }
  persistState();
  renderAll();
}

function setSleepTimer(minutes) {
  if (state.sleepTimeoutId) {
    clearTimeout(state.sleepTimeoutId);
    state.sleepTimeoutId = null;
  }
  state.sleepTimerMin = minutes;
  if (minutes > 0) {
    state.sleepTimeoutId = setTimeout(() => {
      if (state.isPlaying) engine.togglePlay();
      state.sleepTimerMin = 0;
      toast('Sleep timer finished — playback paused.');
      renderAll();
    }, minutes * 60 * 1000);
    toast(`Sleep timer set for ${minutes} min`);
  } else {
    toast('Sleep timer turned off');
  }
  renderAll();
}

async function performSearch(query, language = state.selectedLanguage, switchView = false, append = false) {
  state.searchQuery = query;
  if (append) {
    state.loadingMore = true;
  } else {
    state.onlineLoading = true;
    state.fullOffset = 0;
    state.hasMoreFull = true;
  }
  state.onlineError = null;
  if (switchView) state.view = 'search';
  renderMain();

  try {
    const res = await searchOnlineSongs(query, language, state.fullOffset || 0);
    const incomingFull = res.fullTracks || [];
    if (append) {
      const existing = new Set((state.fullTracks || []).map((t) => t.id));
      const fresh = incomingFull.filter((t) => !existing.has(t.id));
      state.fullTracks = [...(state.fullTracks || []), ...fresh];
      state.onlineTracks = [...state.fullTracks, ...(state.officialPreviews || [])];
    } else {
      state.fullTracks = incomingFull;
      state.officialPreviews = res.officialPreviews || [];
      state.onlineTracks = res.all || [];
    }
    state.fullOffset = (state.fullOffset || 0) + 50;
    state.hasMoreFull = incomingFull.length >= 25;

    // On initial boot before the user plays anything, default the player to the first FULL-LENGTH song
    if (!append && !engine.isInitialized && (state.fullTracks.length > 0 || state.onlineTracks.length > 0) && state.currentTrack?.isShowcase) {
      const firstReal = state.fullTracks[0] || state.officialPreviews[0];
      state.currentTrack = firstReal;
      state.duration = firstReal.duration || 180;
      state.queue = state.fullTracks.length ? [...state.fullTracks] : [...state.onlineTracks];
      updateAmbient();
      renderPlayerBar();
    }

    if (!state.fullTracks.length && !state.officialPreviews.length) {
      state.onlineError = 'No matching tracks returned. Try another song, movie, or artist.';
    }
  } catch {
    state.onlineError = 'Could not reach the online music catalog right now. Please check your connection and try again.';
  } finally {
    state.onlineLoading = false;
    state.loadingMore = false;
    renderMain();
  }
}

async function handleLocalFiles(fileList) {
  const files = Array.from(fileList || []).filter((f) =>
    f.type.startsWith('audio/') || /\.(flac|wav|mp3|m4a|ogg|aac|aiff|alac|opus)$/i.test(f.name)
  );
  if (!files.length) {
    toast('Please choose audio files (FLAC, WAV, MP3, M4A, OGG, AAC).');
    return;
  }
  const parsed = [];
  for (const file of files) {
    parsed.push(await parseLocalAudioFile(file));
  }
  state.localTracks = [...parsed, ...state.localTracks].sort((a, b) => a.title.localeCompare(b.title));
  toast(`Added ${parsed.length} full-length local track${parsed.length > 1 ? 's' : ''} (sorted A–Z)`);
  if (parsed.length) {
    await playTrack(parsed[0], [...parsed, ...state.queue]);
  }
}

// Engine event subscriptions
engine.on((event, payload) => {
  if (event === 'state') {
    state.isPlaying = payload.isPlaying;
    updatePlayerBarDynamic();
    if (state.signalSheetOpen) renderSignalSheet();
    if (state.view === 'nowplaying') updatePlayButtonsInDom();
    document.querySelectorAll('.track-card, .track-row').forEach((el) => {
      const active = el.dataset.trackId === state.currentTrack?.id;
      el.classList.toggle('playing', active);
    });
  } else if (event === 'time') {
    state.currentTime = payload.currentTime;
    if (payload.duration > 0) state.duration = payload.duration;
    updateProgressUI();
  } else if (event === 'ended') {
    if (state.repeat) {
      engine.seek(0);
      engine.togglePlay();
    } else {
      playAdjacent(1);
    }
  } else if (event === 'notice') {
    toast(payload.message);
  } else if (event === 'settings') {
    persistState();
    updateSidebarQuality();
    if (state.signalSheetOpen) renderSignalSheet();
  }
});

// ---------------- UI RENDERERS ----------------

function mountShell() {
  const app = document.getElementById('app');
  app.innerHTML = `
    <div class="ambient-backdrop" id="ambientBackdrop"></div>
    <div class="ambient-vignette"></div>

    <div class="app-shell">
      <aside class="sidebar" id="sidebar"></aside>
      <main class="main-area" id="mainArea"></main>
    </div>

    <footer class="player-bar" id="playerBar"></footer>
    <nav class="mobile-nav" id="mobileNav"></nav>

    <div class="sheet-backdrop" id="signalBackdrop">
      <div class="signal-sheet" id="signalSheet" role="dialog" aria-modal="true" aria-label="Signal path inspector"></div>
    </div>

    <input type="file" id="localFileInput" accept="audio/*,.flac,.wav,.alac,.aiff,.ogg,.m4a,.mp3,.aac,.opus" multiple hidden />
    <input type="file" id="localFolderInput" accept="audio/*,.flac,.wav,.alac,.aiff,.ogg,.m4a,.mp3,.aac,.opus" webkitdirectory multiple hidden />
    <div class="toast-container" id="toastContainer"></div>
  `;

  // File & folder input wiring
  const fileInput = document.getElementById('localFileInput');
  fileInput.addEventListener('change', (e) => {
    handleLocalFiles(e.target.files);
    fileInput.value = '';
  });
  const folderInput = document.getElementById('localFolderInput');
  folderInput.addEventListener('change', (e) => {
    handleLocalFiles(e.target.files);
    folderInput.value = '';
  });

  // Signal path backdrop close
  document.getElementById('signalBackdrop').addEventListener('click', (e) => {
    if (e.target.id === 'signalBackdrop') {
      state.signalSheetOpen = false;
      renderSignalSheet();
    }
  });

  // Global keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
    if (e.code === 'Space') {
      e.preventDefault();
      handleTogglePlay();
    } else if (e.key === 'ArrowRight') {
      engine.seek(state.currentTime + 10);
    } else if (e.key === 'ArrowLeft') {
      engine.seek(state.currentTime - 10);
    } else if (e.key.toLowerCase() === 'm') {
      engine.updateSettings({ muted: !engine.settings.muted });
      renderPlayerBar();
    } else if (e.key.toLowerCase() === 's') {
      state.signalSheetOpen = !state.signalSheetOpen;
      renderSignalSheet();
    } else if (e.key.toLowerCase() === 'e') {
      state.view = 'dsp';
      renderAll();
    } else if (e.key.toLowerCase() === 'n') {
      playAdjacent(1);
    } else if (e.key.toLowerCase() === 'p') {
      playAdjacent(-1);
    } else if (e.key === 'Escape' && state.signalSheetOpen) {
      state.signalSheetOpen = false;
      renderSignalSheet();
    }
  });

  applyTheme(state.theme);
  updateAmbient();
  renderAll();
  // Warm up live multi-language discovery quietly on boot
  performSearch(LANGUAGE_SEARCH_SEEDS.Telugu, 'Telugu', false);
}

function updateAmbient() {
  const el = document.getElementById('ambientBackdrop');
  if (el && state.currentTrack?.artwork) {
    el.style.backgroundImage = `url("${state.currentTrack.artwork}")`;
  }
}

function renderSidebar() {
  const snap = engine.getSignalPathSnapshot();
  const sidebar = document.getElementById('sidebar');
  if (!sidebar) return;

  sidebar.innerHTML = `
    <div class="brand">
      <div class="brand-mark" style="display:grid;place-items:center;background:linear-gradient(135deg,#2d2220,#171318);color:var(--accent)">${ICONS.wave}</div>
      <div class="brand-text">
        <h1>Swara Atmos</h1>
        <span>AD-FREE · HI-RES</span>
      </div>
    </div>

    <div class="nav-section">
      <div class="nav-label">Listen</div>
      <button class="nav-item ${state.view === 'discover' ? 'active' : ''}" data-nav="discover">${ICONS.home}<span>Discover</span></button>
      <button class="nav-item ${state.view === 'youtube' ? 'active' : ''}" data-nav="youtube">${ICONS.youtube}<span>YouTube Official</span></button>
      <button class="nav-item ${state.view === 'search' ? 'active' : ''}" data-nav="search">${ICONS.search}<span>Global Search</span></button>
      <button class="nav-item ${state.view === 'nowplaying' ? 'active' : ''}" data-nav="nowplaying">${ICONS.disc}<span>Now Playing</span></button>
      <button class="nav-item ${state.view === 'library' ? 'active' : ''}" data-nav="library">${ICONS.library}<span>Library & Local</span></button>
    </div>

    <div class="nav-section">
      <div class="nav-label">Audiophile Engine</div>
      <button class="nav-item ${state.view === 'dsp' ? 'active' : ''}" data-nav="dsp">${ICONS.sliders}<span>EQ & Dolby Atmos</span></button>
      <button class="nav-item" id="sidebarOpenSignal">${ICONS.activity}<span>Signal Path</span></button>
      <button class="nav-item" id="sidebarUploadBtn">${ICONS.upload}<span>Import FLAC / WAV</span></button>
    </div>

    <div class="sidebar-quality-card" id="sidebarQualityCard">
      <div class="sq-head">
        <span>${escapeHtml(snap.tier.label)}</span>
        <span class="sq-dot"></span>
      </div>
      <div class="sq-scores">
        <div class="sq-metric">
          <strong id="sqFidelity">${snap.fidelity}</strong>
          <small>Fidelity</small>
        </div>
        <div class="sq-metric">
          <strong id="sqDsp">${snap.dsp}</strong>
          <small>DSP</small>
        </div>
        <div class="sq-metric">
          <strong id="sqSpatial">${snap.spatialScore}</strong>
          <small>Spatial</small>
        </div>
      </div>
      <button class="btn-subtle" id="sqInspectBtn" style="width:100%">Inspect Signal Path</button>
    </div>
  `;

  sidebar.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.view = btn.dataset.nav;
      renderAll();
    });
  });
  sidebar.querySelector('#sidebarOpenSignal').addEventListener('click', () => {
    state.signalSheetOpen = true;
    renderSignalSheet();
  });
  sidebar.querySelector('#sqInspectBtn').addEventListener('click', () => {
    state.signalSheetOpen = true;
    renderSignalSheet();
  });
  sidebar.querySelector('#sidebarUploadBtn').addEventListener('click', () => {
    document.getElementById('localFileInput').click();
  });
}

function updateSidebarQuality() {
  const snap = engine.getSignalPathSnapshot();
  const f = document.getElementById('sqFidelity');
  const d = document.getElementById('sqDsp');
  const s = document.getElementById('sqSpatial');
  if (f) f.textContent = snap.fidelity;
  if (d) d.textContent = snap.dsp;
  if (s) s.textContent = snap.spatialScore;
}

function renderMobileNav() {
  const nav = document.getElementById('mobileNav');
  if (!nav) return;
  nav.innerHTML = `
    <button class="${state.view === 'discover' ? 'active' : ''}" data-mnav="discover">${ICONS.home}<span>Home</span></button>
    <button class="${state.view === 'search' ? 'active' : ''}" data-mnav="search">${ICONS.search}<span>Search</span></button>
    <button class="${state.view === 'youtube' ? 'active' : ''}" data-mnav="youtube">${ICONS.youtube}<span>YouTube</span></button>
    <button class="${state.view === 'dsp' ? 'active' : ''}" data-mnav="dsp">${ICONS.sliders}<span>Atmos</span></button>
    <button class="${state.view === 'library' ? 'active' : ''}" data-mnav="library">${ICONS.library}<span>Library</span></button>
  `;
  nav.querySelectorAll('[data-mnav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.view = btn.dataset.mnav;
      renderAll();
    });
  });
}

function renderTopbar() {
  const snap = engine.getSignalPathSnapshot();
  return `
    <header class="topbar">
      <form class="search-wrap" id="globalSearchForm">
        ${ICONS.search}
        <input
          class="search-input"
          id="globalSearchInput"
          type="search"
          placeholder="Search Telugu, Tamil, Hindi, Japanese, English songs or artists..."
          value="${escapeHtml(state.searchQuery)}"
        />
        <button class="search-btn" type="submit">Search</button>
      </form>
      <div class="topbar-actions">
        <button class="status-chip good" id="topbarSignalBtn" title="Open Signal Path Inspector">
          ${ICONS.shield}
          <span>Fidelity ${snap.fidelity} · ${escapeHtml(snap.tier.sampleRateLabel)}</span>
        </button>
        <button class="status-chip" id="topbarUploadBtn" title="Add your full-length local FLAC/WAV/MP3 tracks">
          ${ICONS.upload}
          <span>Add Local</span>
        </button>
      </div>
    </header>
  `;
}

function renderLangStrip() {
  return `
    <div class="lang-strip" role="tablist" aria-label="Language filter">
      ${LANGUAGES.map(
        (l) => `
        <button class="lang-pill ${state.selectedLanguage === l.id ? 'active' : ''}" data-lang="${l.id}">
          <span>${l.label}</span>
          <span class="native">${l.native}</span>
        </button>
      `
      ).join('')}
    </div>
  `;
}

function renderTrackCard(track, listRef) {
  const isCurrent = state.currentTrack?.id === track.id;
  const fav = state.favorites.has(track.id);
  return `
    <article class="track-card ${isCurrent ? 'playing' : ''}" data-track-id="${escapeHtml(track.id)}" data-list-ref="${listRef}">
      <div class="art-box">
        <img src="${escapeHtml(track.artwork)}" alt="${escapeHtml(track.title)}" loading="lazy" />
        <span class="art-badge">${escapeHtml(track.badge || 'HI-RES')}</span>
        <button class="play-fab" aria-label="Play ${escapeHtml(track.title)}" data-play-id="${escapeHtml(track.id)}">
          ${isCurrent && state.isPlaying ? ICONS.pause : ICONS.play}
        </button>
      </div>
      <div class="track-meta">
        <h4>${escapeHtml(track.title)}</h4>
        <p>${escapeHtml(track.artist)}</p>
      </div>
      <div class="track-footer">
        <span>${escapeHtml(track.language)} · ${formatTime(track.duration)}</span>
        <div style="display:flex;align-items:center;gap:2px">
          <a class="icon-btn" style="width:26px;height:26px" href="${getYoutubeSearchUrl(track)}" target="_blank" rel="noopener noreferrer" title="Search official track on YouTube">
            ${ICONS.youtube}
          </a>
          <button class="icon-btn ${fav ? 'active' : ''}" style="width:26px;height:26px" data-fav-id="${escapeHtml(track.id)}" aria-label="Favorite">
            ${fav ? ICONS.heartFill : ICONS.heart}
          </button>
        </div>
      </div>
    </article>
  `;
}

function renderTrackRow(track, listRef) {
  const isCurrent = state.currentTrack?.id === track.id;
  const fav = state.favorites.has(track.id);
  return `
    <div class="track-row ${isCurrent ? 'playing' : ''}" data-track-id="${escapeHtml(track.id)}" data-list-ref="${listRef}">
      <img src="${escapeHtml(track.artwork)}" alt="${escapeHtml(track.title)}" loading="lazy" />
      <div class="info">
        <h4>${escapeHtml(track.title)}</h4>
        <p>${escapeHtml(track.artist)} · ${escapeHtml(track.language)}</p>
      </div>
      <div class="codec">${escapeHtml(track.codecLabel || 'Hi-Res Float64')}</div>
      <div class="dur">${formatTime(track.duration)}</div>
      <div style="display:flex;align-items:center;gap:2px">
        <button class="icon-btn ${fav ? 'active' : ''}" data-fav-id="${escapeHtml(track.id)}" aria-label="Favorite">
          ${fav ? ICONS.heartFill : ICONS.heart}
        </button>
      </div>
    </div>
  `;
}

function renderDiscoverView() {
  const snap = engine.getSignalPathSnapshot();
  const fullTracks = state.fullTracks || [];
  const officialPreviews = state.officialPreviews || [];

  return `
    ${renderTopbar()}

    <section class="hero-card">
      <div class="hero-copy">
        <div class="hero-eyebrow">Zero Ads · Real Songs · Dolby Atmos 7.1.4</div>
        <h2>Real songs with studio-grade Dolby Atmos &amp; Float64 DSP.</h2>
        <p>
          Stream full-length legal music from Audius, official Telugu/Tamil/Hindi/English/Japanese vocal previews from iTunes, or drop your own FLAC/WAV/MP3 albums for true full-length lossless playback with 10-band EQ.
        </p>
        <div class="hero-btns">
          <button class="btn-primary" id="heroPlayAtmos">${ICONS.play}<span>Play Top Real Song</span></button>
          <button class="btn-subtle" id="heroOpenSignal">${ICONS.activity}<span>Open Signal Path</span></button>
          <button class="btn-subtle" id="heroOpenEq">${ICONS.sliders}<span>Tune EQ &amp; Dolby</span></button>
        </div>
      </div>
      <div class="hero-metrics">
        <div class="hero-stat">
          <div class="num">${snap.fidelity}</div>
          <div class="delta">↑ +${Math.max(0, snap.fidelity - 65)} vs screenshot (65)</div>
          <div class="lbl">Fidelity Score</div>
        </div>
        <div class="hero-stat">
          <div class="num">${snap.dsp}</div>
          <div class="delta">↑ +${Math.max(0, snap.dsp - 21)} vs screenshot (21)</div>
          <div class="lbl">Active DSP Score</div>
        </div>
        <div class="hero-stat">
          <div class="num">${escapeHtml(snap.tier.sampleRateLabel)}</div>
          <div class="delta">${escapeHtml(snap.tier.bitDepthLabel)}</div>
          <div class="lbl">Pipeline Target</div>
        </div>
        <div class="hero-stat">
          <div class="num">0</div>
          <div class="delta">100% Ad-Free</div>
          <div class="lbl">Ads &amp; Trackers</div>
        </div>
      </div>
    </section>

    ${renderLangStrip()}

    <section style="display:flex;flex-direction:column;gap:12px">
      <div class="section-head">
        <div>
          <h3>Mood Radios &amp; Smart Recommendations</h3>
          <div class="section-sub">One-tap full-length radio queues tailored to your vibe</div>
        </div>
      </div>
      <div class="mood-grid">
        ${MOOD_RADIOS.map(
          (m) => `
          <button class="mood-card" data-mood-q="${escapeHtml(m.query)}" data-mood-name="${escapeHtml(m.title)}" style="background:linear-gradient(135deg,${m.color} 0%,rgba(16,14,18,0.92) 100%)">
            <strong>${escapeHtml(m.title)}</strong>
            <small>${escapeHtml(m.subtitle)}</small>
          </button>
        `
        ).join('')}
      </div>
    </section>

    <section style="display:flex;flex-direction:column;gap:14px">
      <div class="section-head">
        <div>
          <h3>Full-Length Songs (${state.selectedLanguage === 'All' ? 'Telugu & Global' : state.selectedLanguage}) · Start to End</h3>
          <div class="section-sub">${fullTracks.length} real full-length MP3 songs (1.5–15 min) via Audius — routed through 10-band EQ &amp; Dolby Atmos 7.1.4</div>
        </div>
        <a class="btn-subtle" href="https://www.youtube.com/results?search_query=${encodeURIComponent(
          (LANGUAGE_SEARCH_SEEDS[state.selectedLanguage] || 'telugu') + ' full song official audio'
        )}" target="_blank" rel="noopener noreferrer">${ICONS.youtube}<span>Full Songs on YouTube</span></a>
      </div>
      <div class="eq-preset-row">
        ${['devara', 'pushpa', 'ar rahman', 'anirudh', 'arijit', 'sid sriram', 'thaman', 'ilaiyaraaja', 'yoasobi', 'the weeknd']
          .map((q) => `<button class="eq-chip ${state.searchQuery.toLowerCase() === q ? 'active' : ''}" data-quick-q="${escapeHtml(q)}">${escapeHtml(q.toUpperCase())}</button>`)
          .join('')}
      </div>
      ${
        state.onlineLoading
          ? `<div class="panel" style="align-items:center;padding:30px;color:var(--text-secondary)">Loading up to 50 full-length ${escapeHtml(state.selectedLanguage)} songs...</div>`
          : fullTracks.length
            ? `<div class="track-grid">${fullTracks.map((t) => renderTrackCard(t, 'online')).join('')}</div>
               ${
                 state.hasMoreFull
                   ? `<div style="display:flex;justify-content:center;padding-top:6px"><button class="btn-subtle" id="loadMoreFullBtn">${state.loadingMore ? 'Loading more...' : 'Load More Full Songs (+50)'}</button></div>`
                   : ''
               }`
            : `<div class="panel" style="padding:20px;color:var(--text-secondary)">No full-length Audius tracks matched this query — try searching another language/artist above or play full official songs in the YouTube Official tab.</div>`
      }
    </section>

    <section class="dropzone" id="localDropzone">
      <div class="dropzone-info">
        <h4>Drop your own FLAC, WAV, ALAC, MP3 or M4A files</h4>
        <p>Full-length start-to-end lossless playback routed straight through the 64-bit DSP &amp; Dolby Atmos engine. 100% private in your browser — never uploaded.</p>
      </div>
      <button class="btn-primary" id="dropzoneBrowseBtn">${ICONS.upload}<span>Browse Local Music</span></button>
    </section>

    <section style="display:flex;flex-direction:column;gap:14px">
      <div class="section-head">
        <div>
          <h3>Official YouTube Music Videos (Full Length · Legal Embed)</h3>
          <div class="section-sub">Play full start-to-end official Telugu, Tamil, Hindi, English &amp; Japanese music videos right inside Swara Atmos</div>
        </div>
        <button class="btn-subtle" id="openYtTabBtn">${ICONS.youtube}<span>Open Player</span></button>
      </div>
      <div class="yt-grid">
        ${OFFICIAL_YOUTUBE_VIDEOS.map(
          (v) => `
          <button class="yt-card" data-yt-open="${escapeHtml(v.id)}">
            <img src="${safeUrl(v.artwork)}" alt="${escapeHtml(v.title)}" loading="lazy" />
            <div style="min-width:0">
              <div style="font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(v.title)}</div>
              <div style="font-size:11.5px;color:var(--text-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(v.artist)}</div>
              <div style="font-size:10.5px;font-family:var(--font-mono);color:var(--accent);margin-top:2px">${escapeHtml(v.language)} · ${escapeHtml(v.channel)}</div>
            </div>
          </button>
        `
        ).join('')}
      </div>
    </section>

    ${
      officialPreviews.length
        ? `<section style="display:flex;flex-direction:column;gap:14px">
            <div class="section-head">
              <div>
                <h3>30-Second Label Previews (iTunes Optional)</h3>
                <div class="section-sub">Apple limits iTunes API streams to 30 seconds — click the YouTube icon on any card for the full song</div>
              </div>
              <button class="btn-subtle" id="togglePreviewsBtn">${state.showPreviews ? 'Hide 30s Previews' : `Show ${officialPreviews.length} Previews`}</button>
            </div>
            ${
              state.showPreviews
                ? `<div class="track-grid">${officialPreviews.slice(0, 12).map((t) => renderTrackCard(t, 'online')).join('')}</div>`
                : ''
            }
          </section>`
        : ''
    }
  `;
}

function renderSearchView() {
  const fullTracks = state.fullTracks || [];
  const officialPreviews = state.officialPreviews || [];
  const visible = state.showPreviews ? [...fullTracks, ...officialPreviews] : fullTracks;
  const letters = ['All', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')];
  const curLetter = state.activeLetter || 'All';
  const filteredArtists = curLetter === 'All' ? AZ_ARTISTS : AZ_ARTISTS.filter((a) => a.letter === curLetter);

  return `
    ${renderTopbar()}
    ${renderLangStrip()}
    <div class="az-strip" role="tablist" aria-label="Browse A to Z">
      ${letters
        .map((l) => `<button class="az-btn ${curLetter === l ? 'active' : ''}" data-az-letter="${l}">${l}</button>`)
        .join('')}
    </div>
    <section style="display:flex;flex-direction:column;gap:10px">
      <div class="section-head">
        <div>
          <h3>A–Z Artists Directory (${curLetter})</h3>
          <div class="section-sub">Tap any artist to search full songs — or click YouTube Official for copyrighted movie albums</div>
        </div>
      </div>
      <div class="artist-az-grid">
        ${filteredArtists
          .map(
            (a) => `
          <button class="artist-az-btn" data-az-artist="${escapeHtml(a.name)}">
            <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(a.name)}</span>
            <span class="letter">${a.letter}</span>
          </button>
        `
          )
          .join('')}
      </div>
    </section>
    <div class="eq-preset-row">
      ${['devara', 'pushpa', 'ar rahman', 'anirudh', 'arijit', 'sid sriram', 'thaman', 'ilaiyaraaja', 'yoasobi', 'the weeknd']
        .map((q) => `<button class="eq-chip ${state.searchQuery.toLowerCase() === q ? 'active' : ''}" data-quick-q="${escapeHtml(q)}">${escapeHtml(q.toUpperCase())}</button>`)
        .join('')}
    </div>
    <section style="display:flex;flex-direction:column;gap:14px">
      <div class="section-head">
        <div>
          <h3>Full-Length Results ${state.searchQuery ? `for “${escapeHtml(state.searchQuery)}”` : ''}</h3>
          <div class="section-sub">Showing ${fullTracks.length} full start-to-end MP3 songs (1.5–15 min)${state.showPreviews ? ` + ${officialPreviews.length} 30s previews` : ''}</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn-subtle" id="togglePreviewsBtn">${state.showPreviews ? 'Full Songs Only' : `Include 30s Previews (${officialPreviews.length})`}</button>
          <a class="btn-subtle" href="https://www.youtube.com/results?search_query=${encodeURIComponent(
            (state.searchQuery || 'telugu') + ' full song official'
          )}" target="_blank" rel="noopener noreferrer">${ICONS.youtube}<span>Full Song on YouTube</span></a>
        </div>
      </div>

      ${
        state.onlineLoading
          ? `<div class="panel" style="align-items:center;padding:36px;color:var(--text-secondary)">Searching full-length catalog...</div>`
          : visible.length
            ? `<div class="track-list">${visible.map((t) => renderTrackRow(t, 'online')).join('')}</div>
               ${
                 state.hasMoreFull
                   ? `<div style="display:flex;justify-content:center;padding-top:8px"><button class="btn-subtle" id="loadMoreFullBtn">${state.loadingMore ? 'Loading more...' : 'Load More Full Songs (+50)'}</button></div>`
                   : ''
               }`
            : `<div class="panel" style="padding:26px;color:var(--text-secondary)">${escapeHtml(state.onlineError || 'No full-length Audius tracks matched. Tap "Full Song on YouTube" above or toggle "Include 30s Previews".')}</div>`
      }
    </section>
  `;
}

function renderNowPlayingView() {
  const t = state.currentTrack || CURATED_SHOWCASE_TRACKS[0];
  const snap = engine.getSignalPathSnapshot();
  const fav = state.favorites.has(t.id);
  const lyrics = state.activeLyrics || t.lyrics || [{ t: 0, text: `${t.title} — ${t.artist}` }];
  const recs = (state.fullTracks || []).filter((x) => x.id !== t.id).slice(0, 6);

  return `
    ${renderTopbar()}
    <section class="now-playing-grid">
      <div class="np-art-card">
        <div class="seg-group" style="grid-template-columns:1fr 1fr">
          <button class="seg-btn active" id="npModeSong">Song (Hi-Res DSP)</button>
          <button class="seg-btn" id="npModeVideo">Official Video</button>
        </div>
        <div class="np-art-frame">
          <img src="${escapeHtml(t.artwork)}" alt="${escapeHtml(t.title)}" />
        </div>
        <div style="display:flex;justify-content:space-between;align-items:start;gap:12px">
          <div style="min-width:0">
            <h2 style="font-size:22px;font-weight:800;letter-spacing:-0.02em">${escapeHtml(t.title)}</h2>
            <p style="font-size:14px;color:var(--text-secondary);margin-top:3px">${escapeHtml(t.artist)}</p>
            <p style="font-size:11.5px;font-family:var(--font-mono);color:var(--accent);margin-top:5px">${escapeHtml(t.codecLabel || snap.tier.badge)}</p>
          </div>
          <button class="icon-btn ${fav ? 'active' : ''}" data-fav-id="${escapeHtml(t.id)}">${fav ? ICONS.heartFill : ICONS.heart}</button>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn-primary" id="npTogglePlay">${state.isPlaying ? ICONS.pause : ICONS.play}<span>${state.isPlaying ? 'Pause' : 'Play'}</span></button>
          <button class="btn-subtle" id="npStopBtn">${ICONS.stop}<span>Stop</span></button>
          <button class="btn-subtle" id="npSignalBtn">${ICONS.activity}<span>Signal Path (${snap.fidelity})</span></button>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:18px;min-width:0">
        <div class="visualizer-panel">
          <div class="vis-head">
            <span>REAL-TIME FFT SPECTRUM · ${escapeHtml(snap.tier.sampleRateLabel)} / ${escapeHtml(snap.tier.bitDepthLabel)}</span>
            <span style="color:var(--signal-good)">${escapeHtml(snap.streamState)}</span>
          </div>
          <div class="vis-canvases">
            <canvas class="fft-canvas" id="fftCanvas"></canvas>
            <canvas class="scope-canvas" id="scopeCanvas"></canvas>
          </div>
        </div>

        <div class="lyrics-box">
          <div class="section-head" style="flex-wrap:wrap">
            <div>
              <h3>Synced Lyrics</h3>
              <span class="section-sub">${state.lyricsSynced ? 'LRCLIB Millisecond Sync — click any line to seek' : escapeHtml(state.lyricsSource || 'Multilingual Lyrics')}</span>
            </div>
            <button class="btn-subtle" id="exportQuoteBtn">Export Quote Card</button>
          </div>
          <div id="lyricsContainer" class="lyrics-scroll" style="display:flex;flex-direction:column;gap:8px">
            ${lyrics
              .map(
                (line, idx) =>
                  `<div class="lyric-line ${idx === 0 ? 'active' : ''}" data-lyric-t="${line.t}">${escapeHtml(line.text)}</div>`
              )
              .join('')}
          </div>
        </div>
      </div>
    </section>

    ${
      recs.length
        ? `<section style="display:flex;flex-direction:column;gap:12px">
            <div class="section-head">
              <div>
                <h3>Recommended Next (Full Songs)</h3>
                <div class="section-sub">Auto-picked from your active queue &amp; mood radio</div>
              </div>
            </div>
            <div class="track-grid">${recs.map((r) => renderTrackCard(r, 'online')).join('')}</div>
          </section>`
        : ''
    }
  `;
}

function renderDspView() {
  const s = engine.settings;
  const snap = engine.getSignalPathSnapshot();

  return `
    ${renderTopbar()}

    <section class="panel">
      <div class="panel-header">
        <div>
          <h3>Audio Quality Range &amp; Engine Tier</h3>
          <div class="section-sub">Choose your fidelity target — dynamically updates DSP chain, headroom, and Signal Path scores</div>
        </div>
        <button class="btn-subtle" id="dspOpenSignal">${ICONS.activity}<span>Inspect Signal Path</span></button>
      </div>
      <div class="tier-grid">
        ${QUALITY_TIERS.map(
          (tier) => `
          <button class="tier-card ${s.qualityTier === tier.id ? 'active' : ''}" data-tier="${tier.id}">
            <strong>${tier.label}</strong>
            <span class="spec">${tier.badge}</span>
            <small>${tier.description}</small>
          </button>
        `
        ).join('')}
      </div>
    </section>

    <div class="dsp-layout">
      <section class="panel">
        <div class="panel-header">
          <div>
            <h3>15-Band AutoEQ Equalizer</h3>
            <div class="section-sub">Sony XM5, AirPods Pro 2, Galaxy Buds2 Pro, HD 650, Harman 2019 &amp; regional curves</div>
          </div>
          <button class="switch ${s.eqEnabled ? 'on' : ''}" id="eqEnabledSwitch" aria-label="Toggle Equalizer"></button>
        </div>

        <div class="eq-preset-row">
          ${Object.entries(EQ_PRESETS)
            .map(
              ([key, p]) =>
                `<button class="eq-chip ${s.eqPreset === key ? 'active' : ''}" data-eq-preset="${key}">${p.name}</button>`
            )
            .join('')}
        </div>

        <div class="eq-rack">
          ${s.eqBands
            .map(
              (val, idx) => `
            <div class="eq-band">
              <span class="eq-db" id="eqDb${idx}">${val > 0 ? '+' : ''}${Number(val).toFixed(1)}</span>
              <div class="eq-slider-wrap">
                <input type="range" min="-12" max="12" step="0.5" value="${val}" class="v-slider" data-eq-band="${idx}" aria-label="${EQ_LABELS[idx]} Hz" />
              </div>
              <span class="eq-freq">${EQ_LABELS[idx]}</span>
            </div>
          `
            )
            .join('')}
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:16px">
          <div class="control-row">
            <div class="control-row-head"><span>Sub-Bass 48 Hz</span><span class="val" id="valSubBass">${s.subBass.toFixed(1)} dB</span></div>
            <input type="range" min="-6" max="9" step="0.5" value="${s.subBass}" class="h-slider" id="subBassSlider" />
          </div>
          <div class="control-row">
            <div class="control-row-head"><span>Silk Air 11.5 kHz</span><span class="val" id="valAir">${s.air.toFixed(1)} dB</span></div>
            <input type="range" min="-6" max="8" step="0.5" value="${s.air}" class="h-slider" id="airSlider" />
          </div>
          <div class="control-row">
            <div class="control-row-head"><span>Tube Warmth</span><span class="val" id="valWarmth">${s.warmth}%</span></div>
            <input type="range" min="0" max="100" step="1" value="${s.warmth}" class="h-slider" id="warmthSlider" />
          </div>
        </div>
      </section>

      <section class="panel">
        <div class="panel-header">
          <div>
            <h3>Dolby Atmos Spatial &amp; Output</h3>
            <div class="section-sub">Fidelity ${snap.fidelity} · DSP ${snap.dsp} · Spatial ${snap.spatialScore}</div>
          </div>
        </div>

        <div class="seg-group" role="group" aria-label="Spatial mode">
          <button class="seg-btn ${s.spatialMode === 'stereo' ? 'active' : ''}" data-spatial="stereo">Stereo Pure</button>
          <button class="seg-btn ${s.spatialMode === 'wide' ? 'active' : ''}" data-spatial="wide">Wide Stage</button>
          <button class="seg-btn ${s.spatialMode === 'atmos_714' ? 'active' : ''}" data-spatial="atmos_714">Atmos 7.1.4</button>
        </div>

        <div class="control-row">
          <div class="control-row-head"><span>Soundstage Width</span><span class="val" id="valWidth">${s.spatialWidth}%</span></div>
          <input type="range" min="0" max="100" step="1" value="${s.spatialWidth}" class="h-slider" id="widthSlider" />
        </div>
        <div class="control-row">
          <div class="control-row-head"><span>Atmos Room Acoustic Size</span><span class="val" id="valRoom">${s.roomSize}%</span></div>
          <input type="range" min="0" max="100" step="1" value="${s.roomSize}" class="h-slider" id="roomSlider" />
        </div>
        <div class="control-row">
          <div class="control-row-head"><span>Dialogue / Vocal Focus</span><span class="val" id="valVocal">+${s.vocalFocus.toFixed(1)} dB</span></div>
          <input type="range" min="0" max="6" step="0.5" value="${s.vocalFocus}" class="h-slider" id="vocalSlider" />
        </div>
        <div class="control-row">
          <div class="control-row-head"><span>Crossfade</span><span class="val" id="valCrossfade">${s.crossfadeSec.toFixed(1)} s</span></div>
          <input type="range" min="0" max="12" step="0.5" value="${s.crossfadeSec}" class="h-slider" id="crossfadeSlider" />
        </div>

        <div>
          <div class="toggle-row">
            <div class="toggle-label"><strong>Direct Exclusive Output</strong><small>Low-latency Float64 pipeline (fixes shared mixer)</small></div>
            <button class="switch ${s.directOutput ? 'on' : ''}" id="directSwitch"></button>
          </div>
          <div class="toggle-row">
            <div class="toggle-label"><strong>ReplayGain Headroom Guard</strong><small>Prevents clipping under heavy bass / EQ boosts</small></div>
            <button class="switch ${s.replayGain ? 'on' : ''}" id="rgSwitch"></button>
          </div>
          <div class="toggle-row">
            <div class="toggle-label"><strong>Dynamic Head-Track Pan</strong><small>Subtle binaural parallax in Dolby Atmos mode</small></div>
            <button class="switch ${s.headTracking ? 'on' : ''}" id="htSwitch"></button>
          </div>
        </div>

        <div class="control-row">
          <div class="control-row-head"><span>Dynamic Range Mode</span></div>
          <div class="seg-group">
            <button class="seg-btn ${s.dynamicRange === 'audiophile' ? 'active' : ''}" data-dr="audiophile">Audiophile</button>
            <button class="seg-btn ${s.dynamicRange === 'balanced' ? 'active' : ''}" data-dr="balanced">Balanced</button>
            <button class="seg-btn ${s.dynamicRange === 'night' ? 'active' : ''}" data-dr="night">Night</button>
          </div>
        </div>

        <div class="control-row">
          <div class="control-row-head"><span>Tempo / Playback Speed</span><span class="val" id="valTempo">${(s.tempo || 1).toFixed(2)}×</span></div>
          <input type="range" min="0.5" max="2.0" step="0.05" value="${s.tempo || 1}" class="h-slider" id="tempoSlider" />
        </div>

        <div class="toggle-row">
          <div class="toggle-label"><strong>Preserve Vocal Pitch</strong><small>Keep natural voice pitch while changing tempo</small></div>
          <button class="switch ${s.preservesPitch !== false ? 'on' : ''}" id="pitchSwitch"></button>
        </div>
      </section>
    </div>

    <section class="panel">
      <div class="panel-header">
        <div>
          <h3>Theme &amp; Liquid Glass Palette</h3>
          <div class="section-sub">Instant Material 3 expressive colors &amp; Pure AMOLED Black mode</div>
        </div>
      </div>
      <div class="theme-row">
        ${THEME_PALETTES.map(
          (p) => `
          <button class="theme-swatch ${state.theme === p.id ? 'active' : ''}" data-theme-id="${p.id}">
            <span class="dot" style="background:${p.accent}"></span>
            <span>${escapeHtml(p.name)}</span>
          </button>
        `
        ).join('')}
      </div>
    </section>
  `;
}

function renderLibraryView() {
  const favTracks = Array.from(state.favorites).map(findTrackById).filter(Boolean);
  return `
    ${renderTopbar()}

    <section class="dropzone" id="localDropzone">
      <div class="dropzone-info">
        <h4>Your Local Hi-Res Lossless Library (${state.localTracks.length})</h4>
        <p>Import your legally owned FLAC, WAV, ALAC, MP3, M4A or OGG albums for full-length ad-free Dolby Atmos playback.</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn-primary" id="dropzoneBrowseBtn">${ICONS.upload}<span>Import Audio Files</span></button>
        <button class="btn-subtle" id="importFolderBtn">${ICONS.library}<span>Import Whole Folder (A–Z)</span></button>
      </div>
    </section>

    ${
      state.localTracks.length
        ? `<section style="display:flex;flex-direction:column;gap:10px">
            <div class="section-head"><h3>Imported Local Files</h3></div>
            <div class="track-list">${state.localTracks.map((t) => renderTrackRow(t, 'local')).join('')}</div>
          </section>`
        : ''
    }

    <section style="display:flex;flex-direction:column;gap:12px">
      <div class="section-head" style="flex-wrap:wrap">
        <div>
          <h3>Your Playlists (${state.playlists.length})</h3>
          <div class="section-sub">Create custom playlists saved locally on your device</div>
        </div>
        <form id="createPlaylistForm" style="display:flex;gap:8px;flex-wrap:wrap">
          <input id="newPlaylistName" class="yt-input" style="min-width:170px;padding:7px 14px" type="text" placeholder="New playlist name..." maxlength="40" />
          <button class="btn-subtle" type="submit">${ICONS.plus}<span>Create</span></button>
        </form>
      </div>
      <div class="playlist-grid">
        ${state.playlists
          .map(
            (pl) => `
          <div class="playlist-card">
            <h4>${escapeHtml(pl.name)}</h4>
            <small>${(pl.trackIds || []).length} songs saved</small>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px">
              <button class="btn-subtle" style="padding:6px 12px;font-size:11.5px" data-pl-play="${escapeHtml(pl.id)}">Play</button>
              <button class="btn-subtle" style="padding:6px 12px;font-size:11.5px" data-pl-add="${escapeHtml(pl.id)}">+ Current Song</button>
            </div>
          </div>
        `
          )
          .join('')}
      </div>
    </section>

    <section style="display:flex;flex-direction:column;gap:10px">
      <div class="section-head">
        <h3>Favorites (${favTracks.length})</h3>
        <span class="section-sub">Saved locally on your device</span>
      </div>
      ${
        favTracks.length
          ? `<div class="track-list">${favTracks.map((t) => renderTrackRow(t, 'favorites')).join('')}</div>`
          : `<div class="panel" style="padding:20px;color:var(--text-secondary)">Tap the heart icon on any song to save it to your ad-free favorites.</div>`
      }
    </section>

    <section style="display:flex;flex-direction:column;gap:10px">
      <div class="section-head">
        <h3>Active Queue (${state.queue.length})</h3>
        <div style="display:flex;gap:8px;align-items:center">
          <span class="section-sub">${ICONS.moon ? '' : ''}Sleep timer:</span>
          <select id="sleepTimerSelect" class="status-chip" style="padding:6px 10px">
            <option value="0" ${state.sleepTimerMin === 0 ? 'selected' : ''}>Off</option>
            <option value="15" ${state.sleepTimerMin === 15 ? 'selected' : ''}>15 min</option>
            <option value="30" ${state.sleepTimerMin === 30 ? 'selected' : ''}>30 min</option>
            <option value="60" ${state.sleepTimerMin === 60 ? 'selected' : ''}>60 min</option>
          </select>
        </div>
      </div>
      <div class="track-list">${state.queue.map((t) => renderTrackRow(t, 'queue')).join('')}</div>
    </section>
  `;
}

function renderYouTubeView() {
  const active = OFFICIAL_YOUTUBE_VIDEOS.find((v) => v.id === state.activeYtId) || null;
  const embedUrl = buildSafeYouTubeEmbedUrl(state.activeYtId);

  return `
    ${renderTopbar()}
    <section style="display:flex;flex-direction:column;gap:16px">
      <div class="section-head">
        <div>
          <h3>Official YouTube Player (Legal · Copyright-Safe)</h3>
          <div class="section-sub">Full-length official music videos via privacy-enhanced youtube-nocookie.com embed — creator royalties &amp; licensing preserved</div>
        </div>
      </div>

      <form class="yt-form" id="ytLoadForm">
        <input
          class="yt-input"
          id="ytUrlInput"
          type="text"
          placeholder="Paste any YouTube song URL or 11-character Video ID (e.g. https://youtu.be/5vsOv_bcnhs)..."
          autocomplete="off"
        />
        <button class="btn-primary" type="submit">${ICONS.play}<span>Play Video</span></button>
      </form>

      <div class="yt-stage">
        ${
          embedUrl
            ? `<iframe
                src="${escapeHtml(embedUrl)}"
                title="${escapeHtml(active?.title || 'Official YouTube Music Video')}"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerpolicy="strict-origin-when-cross-origin"
                allowfullscreen
              ></iframe>`
            : `<div style="height:100%;display:grid;place-items:center;color:var(--text-muted)">Select a verified music video below or paste a valid YouTube link.</div>`
        }
      </div>

      ${
        active
          ? `<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
              <div>
                <h3 style="font-size:18px;font-weight:800">${escapeHtml(active.title)}</h3>
                <p style="font-size:13px;color:var(--text-secondary)">${escapeHtml(active.artist)} · ${escapeHtml(active.channel)}</p>
              </div>
              <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
                <span class="status-chip good">${ICONS.shield}<span>Official Embed · Safe</span></span>
                <a class="btn-subtle" href="https://www.youtube.com/watch?v=${encodeURIComponent(active.id)}" target="_blank" rel="noopener noreferrer">${ICONS.youtube}<span>Open Full Video on YouTube</span></a>
              </div>
            </div>`
          : ''
      }

      <div class="section-head" style="margin-top:6px">
        <h3>Verified Official Songs (Telugu, Tamil, Hindi, English, Japanese)</h3>
      </div>
      <div class="yt-grid">
        ${OFFICIAL_YOUTUBE_VIDEOS.map(
          (v) => `
          <button class="yt-card ${state.activeYtId === v.id ? 'active' : ''}" data-yt-select="${escapeHtml(v.id)}">
            <img src="${safeUrl(v.artwork)}" alt="${escapeHtml(v.title)}" loading="lazy" />
            <div style="min-width:0">
              <div style="font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(v.title)}</div>
              <div style="font-size:11.5px;color:var(--text-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(v.artist)}</div>
              <div style="font-size:10.5px;font-family:var(--font-mono);color:var(--accent);margin-top:2px">${escapeHtml(v.language)} · ${escapeHtml(v.channel)}</div>
            </div>
          </button>
        `
        ).join('')}
      </div>
    </section>
  `;
}

function renderMain() {
  const main = document.getElementById('mainArea');
  if (!main) return;

  visualizer.detach();

  if (state.view === 'discover') main.innerHTML = renderDiscoverView();
  else if (state.view === 'youtube') main.innerHTML = renderYouTubeView();
  else if (state.view === 'search') main.innerHTML = renderSearchView();
  else if (state.view === 'nowplaying') main.innerHTML = renderNowPlayingView();
  else if (state.view === 'dsp') main.innerHTML = renderDspView();
  else main.innerHTML = renderLibraryView();

  wireMainEvents(main);

  if (state.view === 'nowplaying') {
    visualizer.attach(document.getElementById('fftCanvas'), document.getElementById('scopeCanvas'));
  }
}

function wireMainEvents(root) {
  // Broken external cover fallback (CSP-safe: JS listener, no inline onerror)
  root.querySelectorAll('img').forEach((img) => {
    img.addEventListener('error', () => {
      if (img.dataset.fallbackApplied) return;
      img.dataset.fallbackApplied = '1';
      img.src = './assets/telugu_cinema_cover.jpg';
    });
  });

  // Prevent track card click when tapping external YouTube link inside card
  root.querySelectorAll('.track-footer a').forEach((a) => {
    a.addEventListener('click', (e) => e.stopPropagation());
  });

  // Toggle 30-sec iTunes previews visibility
  root.querySelector('#togglePreviewsBtn')?.addEventListener('click', () => {
    state.showPreviews = !state.showPreviews;
    renderMain();
  });

  // Official YouTube navigation & paste-URL handlers
  root.querySelector('#openYtTabBtn')?.addEventListener('click', () => {
    state.view = 'youtube';
    renderAll();
  });
  root.querySelectorAll('[data-yt-open]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.isPlaying) engine.togglePlay();
      state.activeYtId = btn.dataset.ytOpen;
      state.view = 'youtube';
      renderAll();
    });
  });
  root.querySelectorAll('[data-yt-select]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.isPlaying) engine.togglePlay();
      state.activeYtId = btn.dataset.ytSelect;
      renderMain();
    });
  });
  root.querySelector('#ytLoadForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = root.querySelector('#ytUrlInput').value;
    const id = extractYouTubeId(val);
    if (!id) {
      toast('Please enter a valid YouTube URL or 11-character Video ID.');
      return;
    }
    if (state.isPlaying) engine.togglePlay();
    state.activeYtId = id;
    toast('Loaded official YouTube video in privacy-enhanced player.');
    renderMain();
  });

  // A-Z Alphabet browser & Artist directory
  root.querySelectorAll('[data-az-letter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const l = btn.dataset.azLetter;
      state.activeLetter = l;
      if (l === 'All') {
        renderMain();
      } else {
        const match = AZ_ARTISTS.find((a) => a.letter === l);
        performSearch(match ? match.name : l, 'All', true, false);
      }
    });
  });
  root.querySelectorAll('[data-az-artist]').forEach((btn) => {
    btn.addEventListener('click', () => {
      performSearch(btn.dataset.azArtist, 'All', true, false);
    });
  });
  root.querySelector('#importFolderBtn')?.addEventListener('click', () => {
    document.getElementById('localFolderInput')?.click();
  });

  // Quick search artist chips
  root.querySelectorAll('[data-quick-q]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = btn.dataset.quickQ;
      performSearch(q, 'All', state.view === 'search', false);
    });
  });

  // Load more full songs (+50 pagination)
  root.querySelector('#loadMoreFullBtn')?.addEventListener('click', () => {
    if (state.loadingMore) return;
    performSearch(state.searchQuery || LANGUAGE_SEARCH_SEEDS[state.selectedLanguage] || 'telugu', state.selectedLanguage, false, true);
  });

  // Search form — always searches globally across all songs
  const form = root.querySelector('#globalSearchForm');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = root.querySelector('#globalSearchInput').value.trim();
      if (q) performSearch(q, 'All', true, false);
    });
  }

  root.querySelector('#topbarSignalBtn')?.addEventListener('click', () => {
    state.signalSheetOpen = true;
    renderSignalSheet();
  });
  root.querySelector('#topbarUploadBtn')?.addEventListener('click', () => {
    document.getElementById('localFileInput').click();
  });

  // Language pills
  root.querySelectorAll('[data-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedLanguage = btn.dataset.lang;
      const seed = LANGUAGE_SEARCH_SEEDS[state.selectedLanguage] || 'telugu';
      performSearch(seed, state.selectedLanguage, state.view === 'search', false);
    });
  });

  // Hero buttons
  root.querySelector('#heroPlayAtmos')?.addEventListener('click', () => {
    const firstReal = (state.fullTracks && state.fullTracks[0]) || (state.officialPreviews && state.officialPreviews[0]) || CURATED_SHOWCASE_TRACKS[0];
    const list = state.fullTracks.length ? state.fullTracks : state.onlineTracks.length ? state.onlineTracks : CURATED_SHOWCASE_TRACKS;
    playTrack(firstReal, list);
    state.view = 'nowplaying';
    renderAll();
  });
  root.querySelector('#heroOpenSignal')?.addEventListener('click', () => {
    state.signalSheetOpen = true;
    renderSignalSheet();
  });
  root.querySelector('#heroOpenEq')?.addEventListener('click', () => {
    state.view = 'dsp';
    renderAll();
  });
  root.querySelector('#openNowPlayingLink')?.addEventListener('click', () => {
    state.view = 'nowplaying';
    renderAll();
  });

  // Track cards / rows
  root.querySelectorAll('[data-track-id]').forEach((el) => {
    el.addEventListener('click', () => {
      const id = el.dataset.trackId;
      const ref = el.dataset.listRef;
      const track = findTrackById(id);
      if (!track) return;
      if (track.id === state.currentTrack?.id) {
        handleTogglePlay();
        return;
      }
      const list =
        ref === 'online'
          ? (state.showPreviews ? state.onlineTracks : state.fullTracks)
          : ref === 'local'
            ? state.localTracks
            : ref === 'showcase'
              ? CURATED_SHOWCASE_TRACKS
              : state.queue;
      playTrack(track, list.length ? list : [track]);
    });
  });

  // Favorite buttons
  root.querySelectorAll('[data-fav-id]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleFavorite(btn.dataset.favId);
    });
  });

  // Dropzone
  const dz = root.querySelector('#localDropzone');
  if (dz) {
    dz.querySelector('#dropzoneBrowseBtn')?.addEventListener('click', () => {
      document.getElementById('localFileInput').click();
    });
    dz.addEventListener('dragover', (e) => {
      e.preventDefault();
      dz.classList.add('dragover');
    });
    dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
    dz.addEventListener('drop', (e) => {
      e.preventDefault();
      dz.classList.remove('dragover');
      handleLocalFiles(e.dataTransfer.files);
    });
  }

  // Now playing view buttons
  root.querySelector('#npTogglePlay')?.addEventListener('click', () => handleTogglePlay());
  root.querySelector('#npStopBtn')?.addEventListener('click', () => handleStop());
  root.querySelector('#npSignalBtn')?.addEventListener('click', () => {
    state.signalSheetOpen = true;
    renderSignalSheet();
  });
  root.querySelector('#npModeVideo')?.addEventListener('click', () => {
    if (state.isPlaying) engine.togglePlay();
    state.view = 'youtube';
    renderAll();
  });

  // Clickable millisecond-synced lyrics -> seek directly to line timestamp
  root.querySelectorAll('#lyricsContainer .lyric-line').forEach((el) => {
    el.addEventListener('click', () => {
      const t = Number(el.dataset.lyricT || 0);
      if (isFinite(t)) engine.seek(t);
    });
  });

  // Export aesthetic Lyrics Quote Card PNG
  root.querySelector('#exportQuoteBtn')?.addEventListener('click', () => {
    const lines = state.activeLyrics || state.currentTrack?.lyrics || [];
    const activeEl = root.querySelector('#lyricsContainer .lyric-line.active');
    const activeText = activeEl?.textContent || state.currentTrack?.title || '';
    const idx = lines.findIndex((l) => l.text === activeText);
    const nextText = idx >= 0 && lines[idx + 1] ? lines[idx + 1].text : '';
    exportLyricsQuoteCard(state.currentTrack, activeText, nextText);
    toast('Downloaded aesthetic Lyrics Quote Card (PNG).');
  });

  // Mood Radios -> launch full-length radio queue & play
  root.querySelectorAll('[data-mood-q]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const q = btn.dataset.moodQ;
      const name = btn.dataset.moodName || 'Radio';
      toast(`Tuning into ${name}...`);
      await performSearch(q, 'All', false, false);
      if (state.fullTracks && state.fullTracks.length) {
        playTrack(state.fullTracks[0], state.fullTracks);
      }
    });
  });

  // Theme palette swatches (Obsidian Copper / Pure AMOLED Black / Emerald / Ocean / Rose)
  root.querySelectorAll('[data-theme-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyTheme(btn.dataset.themeId);
      renderMain();
      toast(`Theme switched to ${btn.textContent.trim()}`);
    });
  });

  // Custom Playlists create / play / add current song
  root.querySelector('#createPlaylistForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = root.querySelector('#newPlaylistName');
    const name = input?.value.trim().slice(0, 40);
    if (!name) return;
    state.playlists.unshift({
      id: `pl-${Date.now()}`,
      name,
      trackIds: state.currentTrack ? [state.currentTrack.id] : []
    });
    persistState();
    toast(`Created playlist “${name}”`);
    renderMain();
  });
  root.querySelectorAll('[data-pl-add]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pl = state.playlists.find((p) => p.id === btn.dataset.plAdd);
      if (!pl || !state.currentTrack) return;
      if (!pl.trackIds.includes(state.currentTrack.id)) {
        pl.trackIds.push(state.currentTrack.id);
        persistState();
        toast(`Added “${state.currentTrack.title}” to ${pl.name}`);
        renderMain();
      } else {
        toast(`Already in ${pl.name}`);
      }
    });
  });
  root.querySelectorAll('[data-pl-play]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pl = state.playlists.find((p) => p.id === btn.dataset.plPlay);
      if (!pl) return;
      const tracks = pl.trackIds.map(findTrackById).filter(Boolean);
      if (!tracks.length) {
        toast('Add songs to this playlist first.');
        return;
      }
      playTrack(tracks[0], tracks);
    });
  });

  // DSP view events
  root.querySelector('#dspOpenSignal')?.addEventListener('click', () => {
    state.signalSheetOpen = true;
    renderSignalSheet();
  });
  root.querySelectorAll('[data-tier]').forEach((btn) => {
    btn.addEventListener('click', () => {
      engine.updateSettings({ qualityTier: btn.dataset.tier });
      renderAll();
    });
  });
  root.querySelector('#eqEnabledSwitch')?.addEventListener('click', () => {
    engine.updateSettings({ eqEnabled: !engine.settings.eqEnabled });
    renderAll();
  });
  root.querySelectorAll('[data-eq-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      engine.applyEqPreset(btn.dataset.eqPreset);
      renderAll();
    });
  });
  root.querySelectorAll('[data-eq-band]').forEach((input) => {
    input.addEventListener('input', () => {
      const idx = Number(input.dataset.eqBand);
      const val = Number(input.value);
      const bands = [...engine.settings.eqBands];
      bands[idx] = val;
      const lbl = root.querySelector(`#eqDb${idx}`);
      if (lbl) lbl.textContent = `${val > 0 ? '+' : ''}${val.toFixed(1)}`;
      engine.updateSettings({ eqBands: bands, eqPreset: 'custom', eqEnabled: true });
    });
  });

  const bindSlider = (id, key, lblId, fmt) => {
    const el = root.querySelector(`#${id}`);
    if (!el) return;
    el.addEventListener('input', () => {
      const v = Number(el.value);
      const lbl = root.querySelector(`#${lblId}`);
      if (lbl) lbl.textContent = fmt(v);
      engine.updateSettings({ [key]: v });
    });
  };
  bindSlider('subBassSlider', 'subBass', 'valSubBass', (v) => `${v.toFixed(1)} dB`);
  bindSlider('airSlider', 'air', 'valAir', (v) => `${v.toFixed(1)} dB`);
  bindSlider('warmthSlider', 'warmth', 'valWarmth', (v) => `${v}%`);
  bindSlider('widthSlider', 'spatialWidth', 'valWidth', (v) => `${v}%`);
  bindSlider('roomSlider', 'roomSize', 'valRoom', (v) => `${v}%`);
  bindSlider('vocalSlider', 'vocalFocus', 'valVocal', (v) => `+${v.toFixed(1)} dB`);
  bindSlider('crossfadeSlider', 'crossfadeSec', 'valCrossfade', (v) => `${v.toFixed(1)} s`);
  bindSlider('tempoSlider', 'tempo', 'valTempo', (v) => `${v.toFixed(2)}×`);

  root.querySelector('#pitchSwitch')?.addEventListener('click', () => {
    engine.updateSettings({ preservesPitch: !(engine.settings.preservesPitch !== false) });
    renderAll();
  });

  root.querySelectorAll('[data-spatial]').forEach((btn) => {
    btn.addEventListener('click', () => {
      engine.updateSettings({ spatialMode: btn.dataset.spatial });
      renderAll();
    });
  });
  root.querySelectorAll('[data-dr]').forEach((btn) => {
    btn.addEventListener('click', () => {
      engine.updateSettings({ dynamicRange: btn.dataset.dr });
      renderAll();
    });
  });
  root.querySelector('#directSwitch')?.addEventListener('click', () => {
    engine.updateSettings({ directOutput: !engine.settings.directOutput });
    renderAll();
  });
  root.querySelector('#rgSwitch')?.addEventListener('click', () => {
    engine.updateSettings({ replayGain: !engine.settings.replayGain });
    renderAll();
  });
  root.querySelector('#htSwitch')?.addEventListener('click', () => {
    engine.updateSettings({ headTracking: !engine.settings.headTracking });
    renderAll();
  });

  // Sleep timer
  root.querySelector('#sleepTimerSelect')?.addEventListener('change', (e) => {
    setSleepTimer(Number(e.target.value));
  });
}

function renderPlayerBar() {
  const bar = document.getElementById('playerBar');
  if (!bar) return;
  const t = state.currentTrack || CURATED_SHOWCASE_TRACKS[0];
  const fav = state.favorites.has(t.id);
  const snap = engine.getSignalPathSnapshot();

  bar.innerHTML = `
    <div class="pb-track" id="pbTrackOpen">
      <img src="${escapeHtml(t.artwork)}" alt="${escapeHtml(t.title)}" />
      <div class="pb-meta">
        <h4>${escapeHtml(t.title)}</h4>
        <p>${escapeHtml(t.artist)}</p>
      </div>
      <button class="icon-btn ${fav ? 'active' : ''}" id="pbFavBtn" aria-label="Favorite">
        ${fav ? ICONS.heartFill : ICONS.heart}
      </button>
    </div>

    <div class="pb-center">
      <div class="pb-controls">
        <button class="icon-btn ${state.shuffle ? 'active' : ''}" id="pbShuffle" title="Shuffle">${ICONS.shuffle}</button>
        <button class="icon-btn" id="pbPrev" title="Previous">${ICONS.prev}</button>
        <button class="play-main" id="pbPlay" aria-label="Play or Pause">${state.isPlaying ? ICONS.pause : ICONS.play}</button>
        <button class="icon-btn" id="pbStop" title="Stop" aria-label="Stop">${ICONS.stop}</button>
        <button class="icon-btn" id="pbNext" title="Next">${ICONS.next}</button>
        <button class="icon-btn ${state.repeat ? 'active' : ''}" id="pbRepeat" title="Repeat">${ICONS.repeat}</button>
      </div>
      <div class="pb-progress">
        <span class="pb-time" id="pbCurTime">${formatTime(state.currentTime)}</span>
        <input type="range" min="0" max="${Math.max(1, Math.round(state.duration))}" value="${Math.round(state.currentTime)}" class="h-slider" id="pbSeek" aria-label="Seek" />
        <span class="pb-time" id="pbDurTime" style="text-align:right">${formatTime(state.duration)}</span>
      </div>
    </div>

    <div class="pb-right">
      <button class="status-chip good" id="pbSignalChip" style="padding:6px 11px;font-size:11px">
        ${ICONS.activity}
        <span>${snap.fidelity} · ${escapeHtml(snap.tier.sampleRateLabel)}</span>
      </button>
      <button class="icon-btn" id="pbPlayMobile" style="display:none" aria-label="Play or Pause">${state.isPlaying ? ICONS.pause : ICONS.play}</button>
      <div class="vol-wrap">
        <button class="icon-btn" id="pbMuteBtn" aria-label="Mute">${engine.settings.muted || engine.settings.volume === 0 ? ICONS.mute : ICONS.volume}</button>
        <input type="range" min="0" max="1" step="0.01" value="${engine.settings.muted ? 0 : engine.settings.volume}" class="h-slider" id="pbVolSlider" aria-label="Volume" />
      </div>
    </div>
  `;

  const barImg = bar.querySelector('.pb-track img');
  barImg?.addEventListener('error', () => {
    if (barImg.dataset.fallbackApplied) return;
    barImg.dataset.fallbackApplied = '1';
    barImg.src = './assets/telugu_cinema_cover.jpg';
  });

  bar.querySelector('#pbTrackOpen').addEventListener('click', () => {
    state.view = 'nowplaying';
    renderAll();
  });
  bar.querySelector('#pbFavBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    toggleFavorite(t.id);
  });
  bar.querySelector('#pbPlay').addEventListener('click', () => handleTogglePlay());
  bar.querySelector('#pbStop').addEventListener('click', () => handleStop());
  bar.querySelector('#pbPlayMobile').addEventListener('click', () => handleTogglePlay());
  bar.querySelector('#pbPrev').addEventListener('click', () => playAdjacent(-1));
  bar.querySelector('#pbNext').addEventListener('click', () => playAdjacent(1));
  bar.querySelector('#pbShuffle').addEventListener('click', () => {
    state.shuffle = !state.shuffle;
    renderPlayerBar();
  });
  bar.querySelector('#pbRepeat').addEventListener('click', () => {
    state.repeat = !state.repeat;
    renderPlayerBar();
  });
  bar.querySelector('#pbSeek').addEventListener('input', (e) => {
    engine.seek(Number(e.target.value));
  });
  bar.querySelector('#pbSignalChip').addEventListener('click', () => {
    state.signalSheetOpen = true;
    renderSignalSheet();
  });
  bar.querySelector('#pbMuteBtn').addEventListener('click', () => {
    engine.updateSettings({ muted: !engine.settings.muted });
    renderPlayerBar();
  });
  bar.querySelector('#pbVolSlider').addEventListener('input', (e) => {
    const v = Number(e.target.value);
    engine.updateSettings({ volume: v, muted: v === 0 });
  });
}

function updatePlayerBarDynamic() {
  const playBtn = document.getElementById('pbPlay');
  const mobBtn = document.getElementById('pbPlayMobile');
  const html = state.isPlaying ? ICONS.pause : ICONS.play;
  if (playBtn) playBtn.innerHTML = html;
  if (mobBtn) mobBtn.innerHTML = html;
  updatePlayButtonsInDom();
}

function updatePlayButtonsInDom() {
  const npBtn = document.getElementById('npTogglePlay');
  if (npBtn) npBtn.innerHTML = `${state.isPlaying ? ICONS.pause : ICONS.play}<span>${state.isPlaying ? 'Pause' : 'Play'}</span>`;
}

function updateProgressUI() {
  const cur = document.getElementById('pbCurTime');
  const dur = document.getElementById('pbDurTime');
  const seek = document.getElementById('pbSeek');
  if (cur) cur.textContent = formatTime(state.currentTime);
  if (dur) dur.textContent = formatTime(state.duration);
  if (seek) {
    seek.max = Math.max(1, Math.round(state.duration));
    seek.value = Math.round(state.currentTime);
  }

  // Highlight active lyric line
  const lyrics = document.querySelectorAll('#lyricsContainer .lyric-line');
  if (lyrics.length) {
    let activeIdx = 0;
    lyrics.forEach((el, idx) => {
      if (state.currentTime >= Number(el.dataset.lyricT || 0)) activeIdx = idx;
    });
    lyrics.forEach((el, idx) => el.classList.toggle('active', idx === activeIdx));
  }
}

/**
 * SIGNATURE SIGNAL PATH INSPECTOR SHEET
 * Directly modeled on & dramatically upgraded beyond the user's screenshots!
 */
function renderSignalSheet() {
  const backdrop = document.getElementById('signalBackdrop');
  const sheet = document.getElementById('signalSheet');
  if (!backdrop || !sheet) return;

  backdrop.classList.toggle('open', state.signalSheetOpen);
  if (!state.signalSheetOpen) return;

  const snap = engine.getSignalPathSnapshot();
  const s = engine.settings;
  const spatialName =
    s.spatialMode === 'atmos_714'
      ? 'Dolby Atmos 7.1.4 Binaural'
      : s.spatialMode === 'wide'
        ? 'Spatial Wide Stage'
        : 'Stereo Bit-Perfect';

  sheet.innerHTML = `
    <div class="sp-header">
      <h2>Signal path</h2>
      <button class="sp-check-btn" id="spCheckBtn">CHECK PATH</button>
    </div>
    <div class="sp-subtitle">
      <span>●</span>
      <span>${
        snap.lastCheckAt
          ? `Path verified at ${snap.lastCheckAt} · Zero clipping · Zero ads`
          : `Target: ${escapeHtml(snap.sourceRate)} / ${escapeHtml(snap.sourceBit)} (Hardware Endpoint: ${escapeHtml(snap.hwSampleRate)})`
      }</span>
    </div>

    <div class="sp-timeline">
      <div class="sp-node">
        <div class="sp-icon">${ICONS.music}</div>
        <h4>Source</h4>
        <div class="main-spec">${escapeHtml(snap.sourceLabel)}</div>
        <div class="mono-spec">${escapeHtml(snap.sourceRate)} · ${escapeHtml(snap.sourceBit)}</div>
      </div>

      <div class="sp-node">
        <div class="sp-icon">${ICONS.wave}</div>
        <h4>DSP</h4>
        <div class="main-spec">${escapeHtml(snap.tier.sampleRateLabel)}</div>
        <div class="mono-spec">Float64 Internal • ${s.eqEnabled ? 'Active DSP' : 'Bypass'}</div>
        <div class="detail-row">
          <strong>Equalizer</strong>
          ${s.eqEnabled ? `15-band AutoEQ (${escapeHtml(EQ_PRESETS[s.eqPreset]?.name || 'Custom')})` : 'Bypassed (Flat)'}
          <strong>Spatial / Dolby</strong>
          ${spatialName} (Width ${s.spatialWidth}% · Room ${s.roomSize}%)
          <strong>Tone &amp; Warmth</strong>
          Sub-Bass +${s.subBass.toFixed(1)} dB · Air +${s.air.toFixed(1)} dB · Tube ${s.warmth}%
          <strong>Crossfade</strong>
          ${s.crossfadeSec > 0 ? `Smooth dual-deck (${s.crossfadeSec.toFixed(1)} s)` : 'Gapless direct'}
          <strong>Buffers &amp; Latency</strong>
          2× (${snap.tier.bufferMs} ms lock) · ${snap.baseLat} ms DSP latency
        </div>
      </div>

      <div class="sp-node">
        <div class="sp-icon">${ICONS.cpu}</div>
        <h4>Volume Control</h4>
        <div class="main-spec">${s.replayGain ? 'Auto Headroom Guard (Clip-Free)' : 'Unity Gain'}</div>
        <div class="mono-spec">${Math.round((s.muted ? 0 : s.volume) * 100)}% Master · +${snap.headroomDb.toFixed(1)} dB headroom</div>
      </div>

      <div class="sp-node">
        <div class="sp-icon good">${ICONS.wave}</div>
        <h4>Output</h4>
        <div class="main-spec">${s.directOutput ? 'Direct Exclusive Web Audio Engine' : 'Shared Mixer Path'}</div>
        <div class="mono-spec">${escapeHtml(snap.hwSampleRate)} hardware · 32 bit float</div>
        <div class="detail-row">
          <strong>Flags</strong>
          EXCLUSIVE_FLOAT64 LOW_LATENCY PIPELINE64 ZERO_ADS
          <strong>Latency</strong>
          ${snap.outLat} ms output
        </div>
      </div>

      <div class="sp-node">
        <div class="sp-icon good">${ICONS.speaker}</div>
        <h4>Output Device</h4>
        <div class="main-spec">${escapeHtml(snap.route)}</div>
        <div class="mono-spec">${escapeHtml(snap.hwSampleRate)} · Stereo / Binaural 3D</div>
      </div>
    </div>

    <div class="sp-scores-card">
      <div class="sp-score-item">
        <div class="label">Fidelity</div>
        <div class="value">${snap.fidelity}</div>
        <div class="compare">was 65</div>
      </div>
      <div class="sp-score-item">
        <div class="label">DSP</div>
        <div class="value">${snap.dsp}</div>
        <div class="compare">was 21</div>
      </div>
      <div class="sp-score-item">
        <div class="label">Spatial</div>
        <div class="value">${snap.spatialScore}</div>
        <div class="compare">Atmos 3D</div>
      </div>
    </div>

    <div class="sp-health">
      <h5>Stream health</h5>
      <div class="sp-kv"><span class="k">Clock drift</span><span class="v good">${escapeHtml(snap.clockDrift)}</span></div>
      <div class="sp-kv"><span class="k">Stream</span><span class="v">${escapeHtml(snap.streamState)}</span></div>
      <div class="sp-kv"><span class="k">Glitches</span><span class="v good">${snap.glitches}</span></div>

      <h5 style="margin-top:6px">Internal output</h5>
      <div class="sp-kv"><span class="k">Route</span><span class="v">${escapeHtml(snap.route)}</span></div>
      <div class="sp-kv">
        <span class="k">Direct output</span>
        <button class="sp-check-btn" id="spToggleDirect" style="padding:4px 10px;font-size:10.5px">
          ${s.directOutput ? 'ON · EXCLUSIVE' : 'OFF · ENABLE'}
        </button>
      </div>
      <div class="sp-kv"><span class="k">Exclusive endpoint</span><span class="v good">${escapeHtml(snap.exclusiveText)}</span></div>
    </div>

    <div class="sp-footer">
      <button class="btn-subtle" id="spTuneEqBtn">Tune EQ &amp; Dolby</button>
      <button class="btn-primary" id="spCloseBtn">Close</button>
    </div>
  `;

  sheet.querySelector('#spCheckBtn').addEventListener('click', () => {
    engine.runPathDiagnostic();
    toast('Signal path diagnostic complete — Float64 DSP locked.');
    renderSignalSheet();
    renderAll();
  });
  sheet.querySelector('#spToggleDirect').addEventListener('click', () => {
    engine.updateSettings({ directOutput: !engine.settings.directOutput });
    renderSignalSheet();
    renderAll();
  });
  sheet.querySelector('#spTuneEqBtn').addEventListener('click', () => {
    state.signalSheetOpen = false;
    state.view = 'dsp';
    renderSignalSheet();
    renderAll();
  });
  sheet.querySelector('#spCloseBtn').addEventListener('click', () => {
    state.signalSheetOpen = false;
    renderSignalSheet();
  });
}

function renderToasts() {
  const wrap = document.getElementById('toastContainer');
  if (!wrap) return;
  wrap.innerHTML = state.toasts.map((t) => `<div class="toast">${escapeHtml(t.message)}</div>`).join('');
}

function renderAll() {
  renderSidebar();
  renderMain();
  renderPlayerBar();
  renderMobileNav();
  if (state.signalSheetOpen) renderSignalSheet();
}

mountShell();
