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
  Hindi: 'arijit singh',
  English: 'the weeknd',
  Japanese: 'yoasobi',
  Malayalam: 'malayalam',
  Kannada: 'kannada',
  Korean: 'newjeans'
};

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
