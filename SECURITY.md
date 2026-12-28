# Security & Copyright Compliance — Swara Atmos

## 1. Web Application Security Measures

- **Content Security Policy (CSP)** enforced via both [`index.html`](index.html) and HTTP headers ([`public/_headers`](public/_headers), [`vercel.json`](vercel.json)):
  - `script-src 'self'` — zero inline JavaScript execution allowed (no inline `onclick` / `onerror` handlers).
  - `object-src 'none'`, `base-uri 'self'`, `form-action 'self'` — blocks plugin injection, base-tag hijacking, and malicious form posts.
  - `frame-src` restricted strictly to `https://www.youtube-nocookie.com` and `https://www.youtube.com`.
  - `X-Frame-Options: DENY` & `frame-ancestors 'none'` — prevents clickjacking.
  - `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` locking down camera/mic/location/payment, and `Strict-Transport-Security`.
- **XSS & URL Injection Defense (`src/utils/security.js`)**:
  - Every field returned by external APIs (Audius, iTunes) passes through `sanitizeTrack()` (length limits, ID regex filtering, `https:`/`http:`/`blob:` URL allow-listing).
  - All user/API text rendered into HTML passes through `escapeHtml()`.
  - YouTube embeds strictly validate 11-character video IDs against `/^[A-Za-z0-9_-]{11}$/` and hostnames against YouTube domains before loading `youtube-nocookie.com/embed/...`.
  - External links use `rel="noopener noreferrer"`.
- **Privacy & Zero Secrets**:
  - Zero API keys or tokens hardcoded in the repository.
  - Zero tracking pixels, zero analytics, zero third-party ad networks.
  - Local FLAC / WAV / MP3 files play via in-memory `blob:` URLs inside your browser and are never uploaded anywhere.

## 2. Copyright & Licensing Safety

- **No Pirated MP3s / No Ripping**: Swara Atmos does **not** download, rip, proxy, or host copyrighted music, and does **not** strip ads from YouTube.
- **Official YouTube Embeds**: Full copyrighted music videos play directly through YouTube's official privacy-enhanced embedded player (`youtube-nocookie.com`), keeping views, licensing, and creator royalties intact.
- **Open Streaming & Official Previews**: Full-length indie/open tracks stream legally via the **Audius Open Music API**; mainstream Telugu/Tamil/Hindi/English/Japanese vocal previews come from Apple's public **iTunes Search API**.
- **Personal Library**: Users may play their own legally purchased/owned FLAC, WAV, ALAC, and MP3 files locally in full length through the 10-band EQ & Dolby Atmos 7.1.4 engine.
