# Swara Atmos — Ad-Free Hi-Res Spatial Music Player

A smooth, ad-free, multi-language audiophile music player inspired by modern Signal Path inspectors and upgraded far beyond the reference screenshots (`Fidelity 65 / DSP 21` → **up to `100 / 99` + Atmos Spatial `99`**).

## Highlights

- **Real-Time Web Audio DSP Engine (`src/audio/engine.js`)**
  - Quality tiers: **Hi-Res Master (192 kHz / 32-bit Float target)**, **Studio Master (96 kHz / 24-bit)**, **Dolby Atmos 7.1.4 Spatial Virtualizer**, **CD Lossless (44.1 kHz / 16-bit)**, **Balanced Stream (AAC 320 kbps)**
  - **10-Band Graphic Equalizer** (`32 Hz` – `16 kHz`) with real `BiquadFilterNode` chains and 9 presets (*Flat*, *Dolby Atmos Cinema*, *Telugu / Tamil Vocal*, *Studio Mastering*, *Deep Sub-Bass*, *Japanese Crisp Air*, *Acoustic Classical*, *Late Night Velvet*, *EDM Punch*)
  - **Dolby Atmos 7.1.4 Virtualizer**: Mid/Side stereo widener, procedural studio impulse-response convolution reverb, vocal center focus, and optional dynamic head-tracking panner
  - **Analog Tube Warmth** (`WaveShaperNode` 4× oversampled soft saturation) + Sub-Bass `48 Hz` & Silk Air `11.5 kHz` shelves
  - **Auto-Headroom Guard (ReplayGain)** + 3 Dynamic Range modes (*Audiophile*, *Balanced*, *Night*)
  - **Live Signal Path Inspector Sheet** with `CHECK PATH` diagnostics, live Fidelity / DSP / Spatial scores, clock drift, latency, buffer lock, and interactive **Direct Exclusive Output** toggle
- **Multi-Language Discovery (Zero Ads)**
  - Curated showcase masters for **Telugu (తెలుగు)**, **Tamil (தமிழ்)**, **Hindi (हिन्दी)**, **English**, **Japanese (日本語)**, **Malayalam (മലയാളം)**, **Kannada (ಕನ್ನಡ)**, and **Korean (한국어)** with native-script lyrics and instant studio spatial playback
  - Live worldwide search powered by the public **iTunes Search API** (no API key, CORS-friendly, ad-free previews)
  - Clean **YouTube Official** launch links on every track so you can open full official videos/audio safely
- **Full-Length Local Hi-Res Library**
  - Drag & drop your own **FLAC, WAV, ALAC, AIFF, MP3, M4A, OGG, AAC** files for full-length, 100% private playback with automatic header sample-rate inspection (`FLAC STREAMINFO` / `WAV RIFF`)
- **Real-Time Canvas Visualizer**
  - 60fps FFT spectrum analyzer with peak-hold indicators and L/R stereo **Phase Vectorscope** (goniometer)
- **PWA-Ready & Ad-Free**
  - `manifest.json` included for installable mobile/desktop experience, zero ads, zero trackers, `localStorage` persistence for favorites, EQ, and spatial settings.

## Running Locally

```bash
npm install
npm run dev      # Development server at http://localhost:5173
npm run build    # Production bundle in ./dist
npm run preview  # Preview production build at http://localhost:4173
```

## Notes on Audio Fidelity & Copyright

- **Hardware Transparency**: Web browsers execute Web Audio at the OS/device output rate (usually `48 kHz` or `44.1 kHz`, 32-bit float). The Signal Path Inspector clearly displays both your selected **Pipeline Target** (up to `192 kHz / 32-bit Float`) and your device's **Actual Hardware Endpoint**.
- **Copyright & YouTube**: This app intentionally does not pirate copyrighted songs or rip/strip ads from YouTube. Full-length copyrighted tracks open via official YouTube search links, while your own legally owned local FLAC/WAV files play in full directly through the Swara DSP engine with zero ads.
