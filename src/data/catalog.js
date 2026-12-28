/**
 * Multi-Language Catalog Config + Verified Official YouTube Music Video Embeds
 * All YouTube entries stream legally via privacy-enhanced youtube-nocookie.com embeds
 * (respecting creator rights & copyright — no ripping or scraping).
 */

export const LANGUAGES = [
  { id: 'All', label: 'All', native: 'Global' },
  { id: 'Telugu', label: 'Telugu', native: 'తెలుగు' },
  { id: 'Tamil', label: 'Tamil', native: 'தமிழ்' },
  { id: 'Hindi', label: 'Hindi', native: 'हिन्दी' },
  { id: 'English', label: 'English', native: 'EN' },
  { id: 'Japanese', label: 'Japanese', native: '日本語' },
  { id: 'Malayalam', label: 'Malayalam', native: 'മലയാളം' },
  { id: 'Kannada', label: 'Kannada', native: 'ಕನ್ನಡ' },
  { id: 'Korean', label: 'Korean', native: '한국어' }
];

export const LANGUAGE_SEARCH_SEEDS = {
  All: 'telugu',
  Telugu: 'telugu',
  Tamil: 'tamil',
  Hindi: 'bollywood',
  English: 'english pop',
  Japanese: 'japanese',
  Malayalam: 'malayalam',
  Kannada: 'kannada',
  Korean: 'kpop'
};

export const MOOD_RADIOS = [
  { id: 'rad-te-hits', title: 'Telugu Energy', subtitle: 'Mass & Cinema Full Songs', query: 'telugu', color: '#3b241d' },
  { id: 'rad-ta-chill', title: 'Tamil Melody', subtitle: 'Coastal Acoustic & Film', query: 'tamil', color: '#1b2b36' },
  { id: 'rad-hi-mix', title: 'Bollywood Radio', subtitle: 'Full Hindi Hits & Classics', query: 'bollywood', color: '#362619' },
  { id: 'rad-night', title: 'Late Night Lo-Fi', subtitle: 'Chill Rain & Midnight Beats', query: 'lofi chill', color: '#1e2130' },
  { id: 'rad-workout', title: 'Workout Bass', subtitle: 'High-Energy Sub-Bass Mix', query: 'trap workout', color: '#2b1c24' },
  { id: 'rad-jp', title: 'Tokyo Vibes', subtitle: 'Japanese Pop & Anime', query: 'japanese', color: '#23202d' },
  { id: 'rad-classical', title: 'Classical Calm', subtitle: 'Sitar, Piano & Strings', query: 'classical piano', color: '#26231a' },
  { id: 'rad-trending', title: 'Trending Global', subtitle: 'Top Full Tracks Right Now', query: '', color: '#192a25' }
];

export const THEME_PALETTES = [
  { id: 'copper', name: 'Obsidian Copper', bg: '#0f0d10', accent: '#e5b89e', strong: '#f0ccb7', soft: 'rgba(229, 184, 158, 0.14)' },
  { id: 'amoled', name: 'Pure AMOLED Black', bg: '#000000', accent: '#e5b89e', strong: '#f7dfd0', soft: 'rgba(229, 184, 158, 0.16)' },
  { id: 'emerald', name: 'Emerald Studio', bg: '#0b100e', accent: '#7bd6a8', strong: '#a6e8c6', soft: 'rgba(123, 214, 168, 0.14)' },
  { id: 'ocean', name: 'Ocean Hi-Fi', bg: '#0a0f14', accent: '#82c4f5', strong: '#b5dcf9', soft: 'rgba(130, 196, 245, 0.14)' },
  { id: 'rose', name: 'Rose Silk', bg: '#120d10', accent: '#eba6bc', strong: '#f5ccd9', soft: 'rgba(235, 166, 188, 0.14)' }
];

export const OFFICIAL_YOUTUBE_VIDEOS = [
  {
    id: '5vsOv_bcnhs',
    title: 'Chuttamalle (Devara Part 1)',
    artist: 'Anirudh Ravichander · Shilpa Rao · NTR',
    language: 'Telugu',
    channel: 'Official Label Video',
    artwork: './assets/telugu_cinema_cover.jpg'
  },
  {
    id: '4_eEgJhsBMo',
    title: 'Naatu Naatu Full Video (RRR)',
    artist: 'M.M. Keeravaani · Rahul Sipligunj · Kaala Bhairava',
    language: 'Telugu',
    channel: 'T-Series Telugu Official',
    artwork: './assets/telugu_cinema_cover.jpg'
  },
  {
    id: 'KUN5Uf9mObQ',
    title: 'Arabic Kuthu — Halamithi Habibo (Beast)',
    artist: 'Anirudh Ravichander · Jonita Gandhi · Vijay',
    language: 'Tamil',
    channel: 'Sun TV Official',
    artwork: './assets/tamil_atmos_cover.jpg'
  },
  {
    id: 'BddP6PYo2gs',
    title: 'Kesariya (Brahmāstra)',
    artist: 'Arijit Singh · Pritam · Ranbir & Alia',
    language: 'Hindi',
    channel: 'Sony Music India Official',
    artwork: './assets/hindi_classical_cover.jpg'
  },
  {
    id: '4NRXx6U8ABQ',
    title: 'Blinding Lights (Official Video)',
    artist: 'The Weeknd',
    language: 'English',
    channel: 'The Weeknd Official',
    artwork: './assets/english_studio_cover.jpg'
  },
  {
    id: 'ZRtdQ81jPUQ',
    title: 'Idol (「アイドル」 Official Music Video)',
    artist: 'YOASOBI',
    language: 'Japanese',
    channel: 'YOASOBI Official',
    artwork: './assets/japanese_lofi_cover.jpg'
  }
];

export const AZ_ARTISTS = [
  { letter: 'A', name: 'A.R. Rahman', lang: 'Telugu/Tamil/Hindi' },
  { letter: 'A', name: 'Anirudh Ravichander', lang: 'Telugu/Tamil' },
  { letter: 'A', name: 'Arijit Singh', lang: 'Hindi' },
  { letter: 'B', name: 'Billie Eilish', lang: 'English' },
  { letter: 'C', name: 'Coldplay', lang: 'English' },
  { letter: 'D', name: 'Devi Sri Prasad', lang: 'Telugu' },
  { letter: 'E', name: 'Ed Sheeran', lang: 'English' },
  { letter: 'G', name: 'Ghantasala', lang: 'Telugu' },
  { letter: 'H', name: 'Hans Zimmer', lang: 'English' },
  { letter: 'I', name: 'Ilaiyaraaja', lang: 'Telugu/Tamil' },
  { letter: 'J', name: 'Joe Hisaishi', lang: 'Japanese' },
  { letter: 'K', name: 'K.S. Chithra', lang: 'Telugu/Malayalam' },
  { letter: 'L', name: 'Lata Mangeshkar', lang: 'Hindi' },
  { letter: 'M', name: 'M.M. Keeravani', lang: 'Telugu' },
  { letter: 'N', name: 'Neha Kakkar', lang: 'Hindi' },
  { letter: 'P', name: 'Pritam', lang: 'Hindi' },
  { letter: 'R', name: 'Radwimps', lang: 'Japanese' },
  { letter: 'S', name: 'S.P. Balasubrahmanyam', lang: 'Telugu/Tamil' },
  { letter: 'S', name: 'Sid Sriram', lang: 'Telugu/Tamil' },
  { letter: 'S', name: 'Shreya Ghoshal', lang: 'Hindi/Telugu' },
  { letter: 'T', name: 'S.S. Thaman', lang: 'Telugu' },
  { letter: 'U', name: 'Udit Narayan', lang: 'Hindi' },
  { letter: 'V', name: 'Vidyasagar', lang: 'Tamil/Malayalam' },
  { letter: 'W', name: 'The Weeknd', lang: 'English' },
  { letter: 'Y', name: 'YOASOBI', lang: 'Japanese' },
  { letter: 'Y', name: 'Yuvan Shankar Raja', lang: 'Tamil/Telugu' },
  { letter: 'Z', name: 'Zayn', lang: 'English' }
];

// Kept only for explicit DSP speaker calibration button inside EQ & Dolby Atmos studio (never listed as songs)
export const CURATED_SHOWCASE_TRACKS = [
  {
    id: 'swara-cal-1',
    title: 'DSP Reference Calibration Tone',
    artist: 'Swara Acoustic Labs (Test Only)',
    album: 'Speaker / Headphone Check',
    language: 'English',
    duration: 180,
    artwork: './assets/dolby_spatial_hero.jpg',
    codecLabel: 'Float64 Stereo Calibration',
    badge: 'TEST TONE',
    isShowcase: true,
    lyrics: [
      { t: 0, text: 'Instrumental speaker/headphone calibration tone for testing EQ & Dolby Atmos width.' },
      { t: 10, text: 'Switch to Discover or Official YouTube tab to listen to real full-length vocal songs.' }
    ]
  }
];
