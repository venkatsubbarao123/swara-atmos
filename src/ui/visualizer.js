/**
 * Real-time 60fps Canvas FFT Spectrum Analyzer + Stereo Phase Vectorscope
 * Driven directly from Web Audio AnalyserNode telemetry.
 */

export class AudioVisualizer {
  constructor(engine) {
    this.engine = engine;
    this.raf = null;
    this.fftCanvas = null;
    this.scopeCanvas = null;
    this.freqBuf = new Uint8Array(1024);
    this.peaks = new Float32Array(64);
    this.leftBuf = new Uint8Array(512);
    this.rightBuf = new Uint8Array(512);
    this.idlePhase = 0;
  }

  attach(fftCanvas, scopeCanvas) {
    this.fftCanvas = fftCanvas;
    this.scopeCanvas = scopeCanvas;
    if (!this.raf) this.loop();
  }

  detach() {
    this.fftCanvas = null;
    this.scopeCanvas = null;
    if (this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = null;
    }
  }

  drawFFT(canvas) {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || 320;
    const h = canvas.clientHeight || 118;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const hasLive = this.engine.isPlaying && this.engine.getFrequencyData(this.freqBuf);
    const bars = 48;
    const gap = 3;
    const barW = Math.max(2, (w - gap * (bars - 1)) / bars);

    for (let i = 0; i < bars; i++) {
      let norm = 0;
      if (hasLive) {
        // Log-ish mapping so bass, mids, and air shimmer look balanced
        const idx = Math.floor(Math.pow(i / bars, 1.55) * (this.freqBuf.length * 0.55));
        norm = this.freqBuf[Math.min(this.freqBuf.length - 1, idx)] / 255;
      } else {
        norm = 0.08 + 0.06 * Math.sin(this.idlePhase * 1.4 + i * 0.28);
      }

      if (norm > this.peaks[i]) this.peaks[i] = norm;
      else this.peaks[i] = Math.max(norm, this.peaks[i] - 0.012);

      const barH = Math.max(4, norm * (h - 14));
      const x = i * (barW + gap);
      const y = h - barH - 2;

      const grad = ctx.createLinearGradient(0, h, 0, 0);
      grad.addColorStop(0, 'rgba(184, 124, 93, 0.55)');
      grad.addColorStop(0.65, 'rgba(229, 184, 158, 0.88)');
      grad.addColorStop(1, 'rgba(247, 224, 206, 0.96)');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(x, y, barW, barH, [3, 3, 1, 1]);
      ctx.fill();

      // Peak-hold hairline
      const peakY = Math.max(3, h - this.peaks[i] * (h - 14) - 5);
      ctx.fillStyle = 'rgba(123, 214, 168, 0.78)';
      ctx.fillRect(x, peakY, barW, 2);
    }
  }

  drawScope(canvas) {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || 140;
    const h = canvas.clientHeight || 118;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * 0.42;

    // Crosshair reference
    ctx.strokeStyle = 'rgba(255, 232, 214, 0.1)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.moveTo(cx - r, cy);
    ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx, cy + r);
    ctx.stroke();

    const hasLive = this.engine.isPlaying && this.engine.getStereoTimeData(this.leftBuf, this.rightBuf);
    ctx.strokeStyle = hasLive ? 'rgba(229, 184, 158, 0.85)' : 'rgba(229, 184, 158, 0.25)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();

    const n = 128;
    for (let i = 0; i < n; i++) {
      let l = 0;
      let ri = 0;
      if (hasLive) {
        l = (this.leftBuf[i * 2] - 128) / 128;
        ri = (this.rightBuf[i * 2] - 128) / 128;
      } else {
        const a = (i / n) * Math.PI * 2 + this.idlePhase;
        l = Math.sin(a) * 0.18;
        ri = Math.cos(a * 2) * 0.12;
      }
      // Rotate 45 deg for standard M/S goniometer
      const x = cx + (l - ri) * r * 1.15;
      const y = cy - (l + ri) * r * 1.15;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.fillStyle = 'rgba(185, 174, 176, 0.65)';
    ctx.font = '10px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('L/R PHASE', cx, h - 6);
  }

  loop() {
    this.idlePhase += 0.025;
    if (this.fftCanvas) this.drawFFT(this.fftCanvas);
    if (this.scopeCanvas) this.drawScope(this.scopeCanvas);
    this.raf = requestAnimationFrame(() => this.loop());
  }
}
