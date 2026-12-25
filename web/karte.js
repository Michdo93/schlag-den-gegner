const speicher = {};
const my = (lat) => Math.log(Math.tan(Math.PI / 4 + (Math.min(85, Math.max(-85, lat)) * Math.PI) / 360)) * (180 / Math.PI);
const ry = (y) => (Math.atan(Math.exp((y * Math.PI) / 180)) * 360) / Math.PI - 90;

/** Stumme Offline-Karte (Mercator) auf Canvas mit Verschieben, Zoomen und Stecknadeln. */
export class Karte {
  constructor(el, region, { beiPin = null } = {}) {
    this.el = el; this.beiPin = beiPin; this.nadeln = []; this.ziel = null; this.k = 1; this.cx = 0; this.cy = 0; this.finger = new Map();
    this.c = el.appendChild(document.createElement('canvas')); this.c.className = 'karte'; this.x = this.c.getContext('2d');
    this.beobachter = new ResizeObserver(() => { this.#groesse(); if (!this.bewegt) this.einpassen(); this.malen(); });
    this.beobachter.observe(el);
    (speicher[region] ??= fetch(`/karten/${region}.json`).then((r) => r.json()).then((d) => {
      const pfad = (ringe, zu) => { const p = new Path2D(); for (const r of ringe) { for (let i = 0; i < r.length; i += 2) p[i ? 'lineTo' : 'moveTo'](r[i], -my(r[i + 1])); if (zu) p.closePath(); } return p; };
      return { rahmen: d.rahmen, land: pfad(d.flaechen, true), grenzen: pfad(d.grenzen, true), umriss: pfad(d.umriss ?? [], true), fluesse: pfad(d.fluesse, false) };
    })).then((d) => { this.d = d; this.#groesse(); this.einpassen(); this.malen(); });
    if (beiPin) this.#bedienung();
  }
  #groesse() { const r = window.devicePixelRatio || 1; this.w = this.el.clientWidth; this.h = this.el.clientHeight; this.c.width = this.w * r; this.c.height = this.h * r; }
  einpassen(box = this.d?.rahmen, rand = 0.02) {
    if (!box || !this.w) return;
    const [w, s, o, n] = box, bx = Math.max(o - w, 0.5), by = Math.max(my(n) - my(s), 0.5);
    this.k = Math.min(this.w / bx, this.h / by) * (1 - 2 * rand); this.cx = (w + o) / 2; this.cy = -(my(n) + my(s)) / 2;
    this.kMin = Math.min(this.kMin ?? Infinity, this.k);
  }
  /** Ausschnitt um alle Nadeln und das Ziel */
  aufPunkte() {
    const p = [...this.nadeln, ...(this.ziel ? [this.ziel] : [])];
    if (p.length < 2) return;
    const lo = p.map((q) => q.lon), la = p.map((q) => q.lat);
    this.einpassen([Math.min(...lo) - 1, Math.min(...la) - 0.7, Math.max(...lo) + 1, Math.max(...la) + 0.7], 0.16); this.bewegt = true; this.malen();
  }
  zu(p) { return [(p.lon - this.cx) * this.k + this.w / 2, (-my(p.lat) - this.cy) * this.k + this.h / 2]; }
  von(px, py) { return { lon: Math.max(-180, Math.min(180, (px - this.w / 2) / this.k + this.cx)), lat: ry(-((py - this.h / 2) / this.k + this.cy)) }; }
  setzen(nadeln, ziel) { this.nadeln = nadeln; this.ziel = ziel; this.malen(); }
  malen() {
    const { x, d } = this, r = window.devicePixelRatio || 1;
    x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#16324a'; x.fillRect(0, 0, this.c.width, this.c.height);
    if (!d || !this.w) return;
    x.setTransform(this.k * r, 0, 0, this.k * r, (this.w / 2 - this.cx * this.k) * r, (this.h / 2 - this.cy * this.k) * r);
    x.fillStyle = '#e9e2cf'; x.fill(d.land, 'evenodd'); x.strokeStyle = '#8d8570'; x.lineWidth = 1.1 / this.k; x.stroke(d.land);
    x.fillStyle = '#fbf7ea'; x.fill(d.umriss, 'evenodd'); x.strokeStyle = '#b3a98f'; x.lineWidth = 0.9 / this.k; x.stroke(d.grenzen); x.strokeStyle = '#5b9cc9'; x.lineWidth = 1.6 / this.k; x.stroke(d.fluesse); x.strokeStyle = '#4d4632'; x.lineWidth = 2.2 / this.k; x.stroke(d.umriss);
    x.setTransform(r, 0, 0, r, 0, 0);
    if (this.ziel) for (const n of this.nadeln) { const [ax, ay] = this.zu(n), [bx, by] = this.zu(this.ziel); x.strokeStyle = n.farbe; x.lineWidth = 3; x.setLineDash([9, 6]); x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx, by); x.stroke(); x.setLineDash([]); }
    for (const n of this.nadeln) this.#nadel(...this.zu(n), n.farbe, n.text);
    if (this.ziel) { const [zx, zy] = this.zu(this.ziel); for (const [rad, f] of [[13, '#12131f'], [10, '#fff'], [6, '#d62839']]) { x.fillStyle = f; x.beginPath(); x.arc(zx, zy, rad, 0, 7); x.fill(); } if (this.ziel.text) this.#schild(zx, zy + 34, this.ziel.text, '#fff', '#12131f'); }
  }
  #nadel(px, py, farbe, text) {
    const { x } = this, g = Math.max(15, Math.min(24, this.h / 28));
    x.fillStyle = farbe; x.strokeStyle = '#12131f'; x.lineWidth = 2.5;
    x.beginPath(); x.moveTo(px, py); x.bezierCurveTo(px - g * 0.3, py - g, px - g, py - g * 1.3, px - g, py - g * 2); x.arc(px, py - g * 2, g, Math.PI, 0); x.bezierCurveTo(px + g, py - g * 1.3, px + g * 0.3, py - g, px, py); x.fill(); x.stroke();
    x.fillStyle = '#12131f'; x.beginPath(); x.arc(px, py - g * 2, g * 0.38, 0, 7); x.fill();
    if (text) this.#schild(px, py - g * 3.7, text, farbe, '#12131f');
  }
  #schild(px, py, text, grund, schrift) {
    const { x } = this, g = Math.max(14, Math.min(26, this.h / 30));
    x.font = `600 ${g}px Barlow, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    const b = x.measureText(text).width + g; const mx = Math.max(b / 2 + 4, Math.min(this.w - b / 2 - 4, px));
    x.fillStyle = grund; x.beginPath(); x.roundRect(mx - b / 2, py - g * 0.75, b, g * 1.5, 5); x.fill(); x.fillStyle = schrift; x.fillText(text, mx, py + 1);
  }
  #bedienung() {
    const { c, finger } = this; c.style.touchAction = 'none';
    const ort = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const zoom = (px, py, f) => { const p = this.von(px, py); this.k = Math.max(this.kMin * 0.9, Math.min(this.kMin * 60, this.k * f)); const [nx, ny] = this.zu(p); this.cx += (nx - px) / this.k; this.cy += (ny - py) / this.k; this.bewegt = true; this.malen(); };
    this.zoom = (f) => zoom(this.w / 2, this.h / 2, f);
    c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); finger.set(e.pointerId, ort(e)); if (finger.size === 1) this.tipp = { p: ort(e), weg: 0 }; else this.tipp = null; });
    c.addEventListener('pointermove', (e) => {
      if (!finger.has(e.pointerId)) return;
      const alt = finger.get(e.pointerId), neu = ort(e), andere = [...finger].find(([i]) => i !== e.pointerId)?.[1];
      if (andere) { const d0 = Math.hypot(alt[0] - andere[0], alt[1] - andere[1]), d1 = Math.hypot(neu[0] - andere[0], neu[1] - andere[1]); if (d0 > 5) zoom((neu[0] + andere[0]) / 2, (neu[1] + andere[1]) / 2, d1 / d0); }
      else { if (this.tipp) this.tipp.weg += Math.hypot(neu[0] - alt[0], neu[1] - alt[1]); if (!this.tipp || this.tipp.weg > 8) { this.cx -= (neu[0] - alt[0]) / this.k; this.cy -= (neu[1] - alt[1]) / this.k; this.bewegt = true; this.malen(); } }
      finger.set(e.pointerId, neu);
    });
    const hoch = (e) => { if (e.type === 'pointerup' && this.tipp && this.tipp.weg <= 8 && finger.size === 1) this.beiPin(this.von(...ort(e))); finger.delete(e.pointerId); if (!finger.size) this.tipp = null; };
    c.addEventListener('pointerup', hoch); c.addEventListener('pointercancel', hoch);
    c.addEventListener('wheel', (e) => { e.preventDefault(); zoom(...ort(e), Math.exp(-e.deltaY / 400)); }, { passive: false });
  }
  weg() { this.beobachter.disconnect(); this.el.replaceChildren(); }
}
