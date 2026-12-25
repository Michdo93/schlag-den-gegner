export const TEAMS = ['A', 'B'];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const $ = (s, e = document) => e.querySelector(s);
export const zahl = (n, st = 2) => Number(n).toLocaleString('de-DE', { maximumFractionDigits: st });

/** Setzt HTML nur, wenn es sich geändert hat – laufende Animationen und Eingaben bleiben erhalten. */
export function setze(el, html) { if (el.__html !== html) { el.__html = html; el.innerHTML = html; return true; } return false; }

export function uhr(ms, genau = false) {
  const v = Math.max(0, ms);
  if (genau) { const m = Math.floor(v / 60000), s = (Math.floor((v % 60000) / 10) / 100).toFixed(2).replace('.', ','); return m ? `${m}:${s.padStart(5, '0')}` : `${s}`; }
  const s = Math.ceil(v / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Verbindung zum Server mit Wiederverbinden und Uhrenabgleich. */
export class Verbindung {
  constructor(rolle, an = {}) {
    this.rolle = rolle; this.an = an; this.versatz = 0; this.proben = [];
    this.balken = Object.assign(document.createElement('div'), { id: 'getrennt', hidden: true, textContent: 'Verbindung unterbrochen – es wird neu verbunden …' });
    document.body.append(this.balken);
    this.#auf();
    setInterval(() => this.#ping(), 4000);
  }
  #auf() {
    const q = new URLSearchParams(location.search), u = new URL('/ws', location.href);
    u.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    u.searchParams.set('rolle', this.rolle);
    if (q.get('k')) u.searchParams.set('k', q.get('k'));
    if (q.has('vorschau')) u.searchParams.set('vorschau', '1');
    const ws = (this.ws = new WebSocket(u));
    ws.onopen = () => { this.balken.hidden = true; this.proben = []; for (let i = 0; i < 5; i++) setTimeout(() => this.#ping(), i * 120); };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.t === 'pong') {
        const jetzt = Date.now(), rtt = jetzt - m.c;
        this.proben = [...this.proben, { rtt, v: m.s + rtt / 2 - jetzt }].slice(-20);
        this.versatz = this.proben.reduce((a, b) => (b.rtt < a.rtt ? b : a)).v; // die schnellste Antwort ist die genaueste
      } else if (m.t === 'sicht') this.an.sicht?.(m.s);
      else this.an[m.t]?.(m);
    };
    ws.onclose = (e) => {
      this.balken.hidden = false;
      if (e.code === 4001) { this.balken.textContent = 'Kein Zugang: Bitte den QR-Code aus der Regie scannen.'; return; }
      setTimeout(() => this.#auf(), 1000);
    };
  }
  #ping() { this.sende({ t: 'ping', c: Date.now() }); }
  sende(o) { if (this.ws.readyState === 1) { this.ws.send(JSON.stringify(o)); return true; } return false; }
  /** Aktuelle Serverzeit in Millisekunden */
  jetzt() { return Date.now() + this.versatz; }
}

/** Restzeit bzw. verstrichene Zeit eines Timers */
export function timerMs(t, jetzt) {
  if (!t) return null;
  if (t.richtung === 'auf') return t.vergangenMs + (t.seit ? jetzt - t.seit : 0);
  return Math.max(0, t.endet ? t.endet - jetzt : t.restMs);
}

export function farben(s) {
  document.documentElement.style.setProperty('--a', s.teams.A.farbe);
  document.documentElement.style.setProperty('--b', s.teams.B.farbe);
}

/** Bild, das sich mit der Buzzer-Zeit langsam enthüllt */
export const bildHtml = (a, effekt) => `<div class="bild" data-effekt="${esc(effekt ?? '')}" style="--fx:${(a.fokus?.[0] ?? 0.5) * 100}%;--fy:${(a.fokus?.[1] ?? 0.5) * 100}%"><img src="${esc(a.bild)}" alt=""><canvas hidden></canvas></div>`;
export function enthuellen(el, s, jetzt) {
  const box = $('.bild[data-effekt]:not([data-effekt=""])', el), a = s.spiel?.aufgabe;
  if (!box || !a) return;
  const ms = a.gesamtMs + (s.buzzer.scharf && s.buzzer.t0 ? jetzt - s.buzzer.t0 : 0);
  const f = a.aufgeloest ? 1 : Math.min(1, ms / (s.spiel.opt.enthuellSek * 1000));
  const img = $('img', box), c = $('canvas', box), art = box.dataset.effekt;
  if (art === 'unscharf') img.style.filter = f >= 1 ? '' : `blur(${(1 - f) ** 1.6 * 6}vmin)`;
  if (art === 'zoom') img.style.transform = `scale(${1 + 11 * (1 - f) ** 2})`;
  if (art === 'pixel') {
    const fertig = f >= 1; img.style.visibility = fertig ? '' : 'hidden'; c.hidden = fertig;
    if (!fertig && img.naturalWidth) {
      const n = Math.round(6 + 90 * f ** 2);
      if (c.__n !== n) { c.__n = n; c.width = n; c.height = Math.max(1, Math.round((n * img.naturalHeight) / img.naturalWidth)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); }
    }
  }
}

/** Zeichenfläche; Koordinaten liegen zwischen 0 und 1, das Seitenverhältnis ist überall 4:3. */
export class Zeichenflaeche {
  constructor(canvas) { this.c = canvas; this.x = canvas.getContext('2d'); this.striche = []; new ResizeObserver(() => this.neu()).observe(canvas); this.neu(); }
  neu() {
    const b = this.c.clientWidth * (window.devicePixelRatio || 1) || 800;
    if (Math.abs(this.c.width - b) > 1) { this.c.width = b; this.c.height = b * 0.75; }
    this.x.fillStyle = '#fffdf7'; this.x.fillRect(0, 0, this.c.width, this.c.height);
    for (const s of this.striche) this.#strich(s, 0);
  }
  #strich(s, ab) {
    const { x } = this, w = this.c.width, h = this.c.height, p = s.p;
    x.strokeStyle = x.fillStyle = s.f; x.lineWidth = s.b * w; x.lineCap = x.lineJoin = 'round';
    if (p.length === 2) { x.beginPath(); x.arc(p[0] * w, p[1] * h, (s.b * w) / 2, 0, 7); x.fill(); return; }
    x.beginPath(); const von = Math.max(0, ab - 2); x.moveTo(p[von] * w, p[von + 1] * h);
    for (let i = von + 2; i < p.length; i += 2) x.lineTo(p[i] * w, p[i + 1] * h);
    x.stroke();
  }
  anwenden(op) {
    if (op.op === 'start') { const s = { f: op.f, b: op.b, p: [...op.p] }; this.striche.push(s); this.#strich(s, 0); }
    else if (op.op === 'punkte') { const s = this.striche.at(-1); if (!s) return; const ab = s.p.length; s.p.push(...op.p); this.#strich(s, ab); }
    else if (op.op === 'zurueck') { this.striche.pop(); this.neu(); }
    else if (op.op === 'leeren') { this.striche = []; this.neu(); }
    else if (op.op === 'alles') { this.striche = structuredClone(op.striche); this.neu(); }
  }
}
