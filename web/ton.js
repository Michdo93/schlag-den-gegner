/** Klänge und Musik. Effekte (rückwärts, langsam, dumpf …) entstehen live, Dateien müssen nicht vorbereitet werden. */
export class Ton {
  constructor() { this.x = null; this.puffer = new Map(); this.pos = 0; }
  async wecken() { this.x ??= new AudioContext(); if (this.x.state !== 'running') await this.x.resume().catch(() => {}); return this.x.state === 'running'; }
  get wach() { return this.x?.state === 'running'; }

  #piep(f, ab, dauer, art = 'triangle', laut = 0.25, fEnde = f) {
    const o = this.x.createOscillator(), g = this.x.createGain(), t = this.x.currentTime + ab;
    o.type = art; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(fEnde, t + dauer);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(laut, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + dauer);
    o.connect(g).connect(this.x.destination); o.start(t); o.stop(t + dauer + 0.05);
  }
  klang(name) {
    if (!this.wach) return;
    const p = (...a) => this.#piep(...a);
    ({
      buzzA: () => { p(196, 0, 0.5, 'sawtooth', 0.3, 185); p(294, 0, 0.5, 'square', 0.12); },
      buzzB: () => { p(330, 0, 0.5, 'sawtooth', 0.3, 311); p(494, 0, 0.5, 'square', 0.12); },
      richtig: () => [523, 659, 784, 1047].forEach((f, i) => p(f, i * 0.09, 0.35)),
      falsch: () => { p(180, 0, 0.35, 'sawtooth', 0.25, 150); p(140, 0.25, 0.6, 'sawtooth', 0.25, 105); },
      ende: () => { for (let i = 0; i < 3; i++) p(880, i * 0.18, 0.14, 'square', 0.18); p(440, 0.54, 0.7, 'square', 0.18); },
      start: () => { p(660, 0, 0.12); p(990, 0.14, 0.4); },
      abgabe: () => p(740, 0, 0.18, 'sine', 0.2, 988),
      intro: () => [131, 196, 262, 392].forEach((f, i) => p(f, i * 0.14, 0.9, 'sawtooth', 0.12)),
      sieg: () => [392, 523, 659, 784, 659, 784, 1047].forEach((f, i) => p(f, i * 0.13, i === 6 ? 1.2 : 0.3, 'triangle', 0.3)),
    })[name]?.();
  }

  /* ---------- Musik ---------- */
  async #lade(url, rueck) {
    const k = url + (rueck ? '#r' : '');
    if (!this.puffer.has(k)) {
      if (this.puffer.size > 6) this.puffer.delete(this.puffer.keys().next().value); // Speicher klein halten
      this.puffer.set(k, (async () => {
        const r = await fetch(url); if (!r.ok) throw new Error('Datei nicht gefunden');
        const b = await this.x.decodeAudioData(await r.arrayBuffer());
        if (rueck) for (let i = 0; i < b.numberOfChannels; i++) b.getChannelData(i).reverse();
        return b;
      })());
    }
    return this.puffer.get(k);
  }
  halt() { if (!this.quelle) return; this.pos += (this.x.currentTime - this.seit) * this.quelle.playbackRate.value; this.quelle.onended = null; try { this.quelle.stop(); } catch { /* schon zu Ende */ } this.quelle = null; }
  stopp() { this.auftrag = null; this.halt(); this.pos = 0; }
  pause() { this.auftrag = null; this.halt(); }
  async spiele(url, { effekt = null, ab = 0, neu = false } = {}) {
    if (!(await this.wecken())) return;
    const marke = `${url}|${effekt}`, auftrag = (this.auftrag = {});
    this.halt();
    if (neu || this.marke !== marke) { this.pos = 0; this.marke = marke; }
    const b = await this.#lade(url, effekt === 'rueckwaerts');
    if (this.auftrag !== auftrag) return; // inzwischen wurde pausiert oder gewechselt
    const q = this.x.createBufferSource(); q.buffer = b;
    q.playbackRate.value = { langsam: 0.55, schnell: 1.9 }[effekt] ?? 1;
    let aus = q;
    const filter = (type, f, Q = 1) => { const n = this.x.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = Q; aus = aus.connect(n); };
    if (effekt === 'dumpf') { filter('lowpass', 260); filter('lowpass', 260); }
    if (effekt === 'telefon') { filter('highpass', 900); filter('lowpass', 1900); const v = this.x.createWaveShaper(); v.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh(((i - 128) / 128) * 9)); aus = aus.connect(v); }
    this.regler ??= this.x.createGain(); this.regler.gain.value = this.laut ?? 0.8;
    aus.connect(this.regler).connect(this.x.destination);
    // "ab" zählt ab Songanfang; rückwärts läuft das Stück von dort zum Anfang hin
    if (!this.pos && ab) this.pos = effekt === 'rueckwaerts' ? Math.max(0, b.duration - ab) : ab;
    if (this.pos >= b.duration) this.pos = 0;
    q.start(0, this.pos); this.quelle = q; this.seit = this.x.currentTime;
    q.onended = () => { this.quelle = null; this.pos = 0; };
  }
  lautstaerke(v) { this.laut = v; if (this.regler) this.regler.gain.value = v; }

  /** Gleichmäßiges Rauschen für das Team, das nichts mitbekommen soll */
  rauschen(an, laut = 0.4) {
    if (!an) { this.r?.q.stop(); this.r = null; return; }
    if (!this.wach) return;
    if (!this.r) {
      const n = this.x.sampleRate * 8, b = this.x.createBuffer(1, n, this.x.sampleRate), d = b.getChannelData(0); let l = 0;
      for (let i = 0; i < n; i++) { l = 0.97 * l + 0.03 * (Math.random() * 2 - 1); d[i] = l * 5 + (Math.random() * 2 - 1) * 0.12; }
      const q = this.x.createBufferSource(), g = this.x.createGain(); q.buffer = b; q.loop = true; q.connect(g).connect(this.x.destination); g.gain.value = 0; q.start(); this.r = { q, g };
    }
    this.r.g.gain.linearRampToValueAtTime(laut * 0.6, this.x.currentTime + 0.6); // sanft einblenden und nie voll aufdrehen
  }
}
