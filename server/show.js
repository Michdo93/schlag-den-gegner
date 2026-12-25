import { EventEmitter } from 'node:events';
import { randomInt } from 'node:crypto';
import { losen, mischen, PFLICHTSPIEL } from './losen.js';
import { distanzKm } from './geo.js';

export const TEAMS = ['A', 'B'];
export const gegner = (t) => (t === 'A' ? 'B' : 'A');
export const ANSICHTEN = ['start', 'ablauf', 'stand', 'torte', 'spiel', 'sieger', 'schwarz'];
const istTeam = (t) => TEAMS.includes(t);
const MAX_PUNKTE = 60000; // Stützpunkte je Zeichnung

const leererZustand = () => ({
  phase: 'vorbereitung', ansicht: 'start', anzahl: 15, verdeckt: true, vorzeitigesEnde: true,
  teams: { A: { name: 'Team A', farbe: '#ff9d2e', mitglieder: [] }, B: { name: 'Team B', farbe: '#2ec4f1', mitglieder: [] } },
  pool: {}, anpassung: {}, ablauf: [], aktuell: -1, spiel: null, gesamtsieger: null,
  timer: null, medium: { spielt: false, lautstaerke: 0.8, befehl: 0, art: 'pause' },
  beschallung: { A: { an: false, lautstaerke: 0.4 }, B: { an: false, lautstaerke: 0.4 } },
});

/** Die komplette Spielleitung. Alle Änderungen laufen über `befehl()`, Eingaben der Tablets über eigene Methoden. */
export class Show extends EventEmitter {
  constructor({ spiele, buzzer, zustand, verlauf = {}, zufall = randomInt, jetzt = Date.now }) {
    super();
    Object.assign(this, { spiele, buzzer, verlauf, zufall, jetzt });
    this.z = { ...leererZustand(), ...zustand };
    this.zeichnung = { A: [], B: [] };
    if (zustand) {
      this.zeichnung = this.z.zeichnung ?? this.zeichnung;
      delete this.z.zeichnung;
      if (this.z.timer?.endet) { this.z.timer.restMs = Math.max(0, this.z.timer.endet - (this.z.gespeichert ?? jetzt())); this.z.timer.endet = null; }
      if (this.z.timer?.seit) { this.z.timer.vergangenMs += Math.max(0, (this.z.gespeichert ?? jetzt()) - this.z.timer.seit); this.z.timer.seit = null; }
      this.z.medium.spielt = false; this.z.medium.art = 'pause';
      for (const t of TEAMS) this.z.beschallung[t].an = false;
    }
    buzzer.on('treffer', (t) => this.#beiTreffer(t));
    buzzer.on('abgelaufen', () => this.#beiBuzzerEnde());
    buzzer.on('aenderung', () => this.melden());
  }

  melden() { this.emit('aenderung'); }
  ton(name) { this.emit('ton', name); }
  fuerSpeicher() { return { ...this.z, zeichnung: this.zeichnung, gespeichert: this.jetzt() }; }

  /* ---------- Ableitungen ---------- */
  get def() { return this.z.spiel ? this.spiele.get(this.z.spiel.id) : null; }
  get opt() { return this.z.spiel?.opt; }
  istAktiv(id) { return id === PFLICHTSPIEL || (this.z.pool[id] ?? this.spiele.get(id)?.standardAktiv ?? false); }
  punkte() {
    const p = { A: 0, B: 0 };
    this.z.ablauf.forEach((e, i) => { if (istTeam(e.ergebnis)) p[e.ergebnis] += i + 1; });
    return p;
  }
  offenePunkte() { return this.z.ablauf.reduce((s, e, i) => s + (e.ergebnis ? 0 : i + 1), 0); }
  /** Team, das nicht mehr eingeholt werden kann, sonst null. */
  uneinholbar() {
    const p = this.punkte(), rest = this.offenePunkte();
    if (!this.z.ablauf.length) return null;
    if (p.A > p.B + rest) return 'A';
    return p.B > p.A + rest ? 'B' : null;
  }
  /** Teams, die mit dem nächsten Spiel gewinnen würden. */
  matchball() {
    const n = this.z.spiel?.index ?? this.naechsterIndex();
    if (n < 0 || this.uneinholbar()) return [];
    const p = this.punkte(), rest = this.offenePunkte() - (n + 1);
    return TEAMS.filter((t) => p[t] + n + 1 > p[gegner(t)] + rest);
  }
  naechsterIndex() { return this.z.ablauf.findIndex((e) => !e.ergebnis); }
  aufgabeDef(pos = this.z.spiel?.aufgabe?.pos) {
    const i = this.z.spiel?.liste?.[pos]?.i;
    return i === undefined ? null : this.def?.aufgaben[i] ?? null;
  }

  /* ---------- Zeit ---------- */
  #timerWecker() {
    clearTimeout(this.wecker);
    const t = this.z.timer;
    if (t?.endet) this.wecker = setTimeout(() => {
      if (this.z.timer !== t || !t.endet) return;
      t.endet = null; t.restMs = 0; t.ende = true;
      this.ton('ende'); this.#beiTimerEnde(); this.melden();
    }, Math.max(0, t.endet - this.jetzt()));
  }
  timerSetzen(ms, starten = true) {
    this.z.timer = { richtung: 'ab', dauerMs: ms, restMs: ms, endet: starten ? this.jetzt() + ms : null, ende: false };
    this.#timerWecker();
  }
  stoppuhrSetzen() { this.z.timer = { richtung: 'auf', vergangenMs: 0, seit: this.jetzt() }; this.#timerWecker(); }
  timerAnhalten() {
    const t = this.z.timer;
    if (t?.endet) { t.restMs = Math.max(0, t.endet - this.jetzt()); t.endet = null; }
    if (t?.seit) { t.vergangenMs += this.jetzt() - t.seit; t.seit = null; }
    clearTimeout(this.wecker);
  }
  timerAus() { this.z.timer = null; clearTimeout(this.wecker); }

  /* ---------- Ereignisse ---------- */
  #beiTreffer({ team, ms }) {
    const s = this.z.spiel;
    this.ton('buzz' + team);
    if (!s || s.status !== 'laeuft') return;
    if (this.def.typ === 'buzzer' && s.aufgabe) {
      if (!s.aufgabe.buzz) s.aufgabe.gesamtMs += ms ?? 0; // wie weit ein Bild schon enthüllt ist
      s.aufgabe.buzz = { team, ms };
      this.#mediumPause();
    }
    if (this.def.typ === 'stoppuhr' && s.lauf && !s.lauf.fertig[team]) {
      s.lauf.zeiten[team] = Math.round(ms);
      s.lauf.fertig[team] = true;
      this.#laufPruefen();
    }
  }
  #beiBuzzerEnde() {
    const s = this.z.spiel;
    this.ton('ende');
    if (!s || s.status !== 'laeuft') return;
    if (this.def.typ === 'buzzer') { this.#mediumPause(); if (s.aufgabe) s.aufgabe.gesamtMs += this.buzzer.dauerMs; }
    if (this.def.typ === 'stoppuhr' && s.lauf) {
      for (const t of TEAMS) if (!s.lauf.fertig[t] && (this.opt.start === 'gemeinsam' || s.lauf.dran === t)) s.lauf.fertig[t] = true;
      this.#laufPruefen();
    }
  }
  #beiTimerEnde() {
    const s = this.z.spiel;
    if (!s || s.status !== 'laeuft') return;
    if (this.def.typ === 'eingabe' && s.aufgabe?.offen) this.#eingabeSchliessen();
    if (this.def.typ === 'nacheinander' && s.zug?.laeuft) this.#zugEnde();
  }
  #mediumPause() { if (this.z.medium.spielt) this.#medium('pause'); }
  #medium(art) { const m = this.z.medium; m.art = art; m.spielt = art === 'play' || art === 'neustart'; m.befehl++; }

  /* ---------- Spielablauf ---------- */
  #spielLaden(index) {
    const e = this.z.ablauf[index];
    if (!e) throw new Error('Dieses Spiel gibt es im Ablauf nicht.');
    const d = this.spiele.get(e.spielId);
    if (!d) throw new Error(`Spiel "${e.spielId}" ist nicht mehr vorhanden.`);
    this.#aufraeumen();
    const gespielt = new Set(this.verlauf[d.id] ?? []);
    const indizes = d.aufgaben.map((_, i) => i);
    // Noch nie gespielte Aufgaben zuerst, damit Wiederholungsabende frisch bleiben
    const liste = d.optionen.reihenfolge === 'fest' ? indizes
      : [...mischen(indizes.filter((i) => !gespielt.has(schluessel(d.aufgaben[i]))), this.zufall),
         ...mischen(indizes.filter((i) => gespielt.has(schluessel(d.aufgaben[i]))), this.zufall)];
    this.z.aktuell = index;
    this.z.spiel = {
      id: d.id, index, status: 'intro', opt: { ...d.optionen, ...this.z.anpassung[d.id] }, punkte: { A: 0, B: 0 },
      liste: liste.map((i) => ({ i, status: 'offen' })), aufgabe: null, lauf: null, laufNr: 0, zug: null, zuege: [], sieger: null,
    };
    if (!e.spieler) this.#spielerLosen(index);
    this.z.ansicht = 'spiel';
    this.ton('intro');
  }
  #aufraeumen() {
    this.timerAus(); this.buzzer.zuruecksetzen(); this.#medium('stopp');
    this.zeichnung = { A: [], B: [] };
    for (const t of TEAMS) this.z.beschallung[t].an = false;
    this.emit('zeichnungNeu');
  }
  #spielerLosen(index) {
    const e = this.z.ablauf[index], n = this.spiele.get(e.spielId)?.spielerProTeam;
    e.spieler = { A: [], B: [] };
    if (n === 'team') return;
    for (const t of TEAMS) {
      const zahl = {};
      this.z.ablauf.forEach((x, i) => { if (i !== index) for (const m of x.spieler?.[t] ?? []) zahl[m] = (zahl[m] ?? 0) + 1; });
      // Wer am seltensten dran war, kommt zuerst; bei Gleichstand entscheidet das Los
      e.spieler[t] = mischen(this.z.teams[t].mitglieder, this.zufall).sort((a, b) => (zahl[a] ?? 0) - (zahl[b] ?? 0)).slice(0, n);
    }
  }
  #punkt(team, delta) {
    const s = this.z.spiel;
    s.punkte[team] = Math.max(0, s.punkte[team] + delta);
    this.#entscheidungPruefen();
  }
  #entscheidungPruefen() {
    const s = this.z.spiel, z = s.opt.siegpunkte;
    s.sieger = null;
    if (z > 0 && Math.max(s.punkte.A, s.punkte.B) >= z && s.punkte.A !== s.punkte.B) s.sieger = s.punkte.A > s.punkte.B ? 'A' : 'B';
  }
  #aufgabeLaden(pos) {
    const s = this.z.spiel;
    const p = pos ?? s.liste.findIndex((l) => l.status === 'offen');
    if (p < 0 || !s.liste[p]) throw new Error('Keine Aufgaben mehr übrig.');
    this.buzzer.zuruecksetzen(); this.#medium('stopp'); this.timerAus();
    this.zeichnung = { A: [], B: [] };
    s.liste[p].status = 'gespielt';
    s.aufgabe = {
      pos: p, nr: s.liste.filter((l) => l.status === 'gespielt').length, gezeigt: false, hinweise: 0, stufe: 0, aufgeloest: false,
      buzz: null, falsch: [], wertung: null, offen: false, ergebnis: null, gesamtMs: 0,
      eingaben: { A: { wert: null, abgegeben: false }, B: { wert: null, abgegeben: false } },
    };
    const d = this.aufgabeDef(p);
    (this.verlauf[s.id] ??= []).push(schluessel(d));
    this.verlauf[s.id] = [...new Set(this.verlauf[s.id])];
    this.emit('verlauf'); this.emit('zeichnungNeu');
  }
  #aufloesen(wertung = null) {
    const a = this.z.spiel.aufgabe;
    a.gezeigt = true; a.aufgeloest = true; a.stufe = 2; a.offen = false; a.wertung = wertung;
    if (this.buzzer.scharf) this.buzzer.zuruecksetzen();
    this.timerAus();
  }
  #eingabeSchliessen() {
    const a = this.z.spiel.aufgabe;
    a.offen = false;
    for (const t of TEAMS) if (!a.eingaben[t].abgegeben && this.opt.beiAblauf === 'leer') { a.eingaben[t].wert = null; this.zeichnung[t] = []; }
    this.timerAus(); this.buzzer.zuruecksetzen();
  }
  /** Rechnet Zahlen-, Auswahl- und Kartenaufgaben aus. Textantworten und Zeichnungen wertet der Spielleiter. */
  #eingabeWerten() {
    const s = this.z.spiel, a = s.aufgabe, d = this.aufgabeDef(), art = s.opt.art;
    const wert = (t) => a.eingaben[t].wert;
    if (art === 'karte' || art === 'zahl') {
      const abstand = (t) => (wert(t) == null ? null : art === 'karte' ? distanzKm(wert(t), d) : Math.abs(wert(t) - d.antwort));
      const e = { A: abstand('A'), B: abstand('B') };
      let w = 'niemand';
      if (e.A != null || e.B != null) {
        const x = e.A ?? Infinity, y = e.B ?? Infinity;
        w = Math.abs(x - y) < 1e-9 ? 'beide' : x < y ? 'A' : 'B';
      }
      return { abstand: e, wertung: w };
    }
    if (art === 'auswahl') {
      const ok = TEAMS.filter((t) => wert(t) === d.antwort);
      return { abstand: null, wertung: ok.length === 2 ? 'beide' : ok[0] ?? 'niemand' };
    }
    return null;
  }
  #werten(w) {
    const s = this.z.spiel, a = s.aufgabe;
    // Erneutes Werten nimmt das alte Ergebnis zurück
    const zahl = (x) => ({ A: x === 'A' || x === 'beide' ? 1 : 0, B: x === 'B' || x === 'beide' ? 1 : 0 });
    const alt = zahl(a.wertung), neu = zahl(w);
    for (const t of TEAMS) s.punkte[t] = Math.max(0, s.punkte[t] - alt[t] + neu[t]);
    a.wertung = w;
    this.#entscheidungPruefen();
    if (w !== 'niemand') this.ton('richtig');
  }

  /* Stoppuhr */
  #laufPruefen() {
    const l = this.z.spiel.lauf;
    if (this.opt.start === 'nacheinander' && !l.fertig[gegner(l.dran)]) { l.dran = gegner(l.dran); l.wartet = true; this.buzzer.zuruecksetzen(); }
    else if (l.fertig.A && l.fertig.B) { l.wartet = false; l.ende = true; if (this.buzzer.scharf) this.buzzer.zuruecksetzen(); }
  }
  laufErgebnis() {
    const s = this.z.spiel, l = s.lauf;
    const w = (t) => {
      if (l.zeiten[t] == null) return null;
      const ms = l.zeiten[t] + l.strafe[t] * 1000;
      return s.opt.wertung === 'ziel' ? Math.abs(l.zeiten[t] - s.opt.zielSek * 1000) : ms;
    };
    const a = w('A'), b = w('B');
    if (a == null && b == null) return 'niemand';
    if (a == null || b == null) return a == null ? 'B' : 'A';
    if (a === b) return 'niemand';
    return (s.opt.wertung === 'laengste' ? a > b : a < b) ? 'A' : 'B';
  }

  /* Nacheinander */
  #zugStarten() {
    const s = this.z.spiel;
    const n = s.zuege.length;
    if (n === 0) s.erstes ??= this.zufall(2) ? 'A' : 'B';
    // Bei mehreren Durchgängen beginnt abwechselnd das andere Team
    const runde = Math.floor(n / 2), beginnt = runde % 2 ? gegner(s.erstes) : s.erstes;
    const team = n % 2 ? gegner(beginnt) : beginnt;
    s.zug = { team, laeuft: true, log: [], start: this.jetzt(), nr: n + 1 };
    if (s.opt.zeitSek) this.timerSetzen(s.opt.zeitSek * 1000); else this.stoppuhrSetzen();
    if (this.def.isolierung) this.z.beschallung[gegner(team)].an = n % 2 === 0;
    this.z.beschallung[team].an = false;
    this.#zugAufgabe();
  }
  #zugAufgabe() {
    const s = this.z.spiel, z = s.zug;
    const vorlage = s.opt.gleicheAufgaben && s.zuege.length % 2 === 1 ? s.zuege.at(-1).log.map((l) => l.pos) : null;
    if (s.opt.aufgabenProTeam && z.log.length >= s.opt.aufgabenProTeam) return this.#zugEnde();
    let pos = vorlage?.[z.log.length];
    if (pos === undefined) pos = s.liste.findIndex((l) => l.status === 'offen');
    if (pos < 0) return this.#zugEnde();
    const { timer } = this.z;
    this.z.timer = null; // Aufgabenwechsel darf die laufende Zeit nicht löschen
    this.#aufgabeLaden(pos);
    this.z.timer = timer; this.#timerWecker();
    s.aufgabe.gezeigt = true;
  }
  #zugEnde() {
    const s = this.z.spiel, z = s.zug;
    if (!z?.laeuft) return;
    this.timerAnhalten();
    z.laeuft = false; z.ms = this.jetzt() - z.start;
    s.zuege.push(z);
    s.aufgabe = null; this.timerAus();
    for (const t of TEAMS) this.z.beschallung[t].an = false;
    this.ton('ende');
    if (s.zuege.length >= 2 * s.opt.durchgaenge) {
      const { A, B } = s.punkte;
      if (A !== B) s.sieger = A > B ? 'A' : 'B';
      else if (!s.opt.zeitSek) { // ohne Zeitlimit entscheidet bei Gleichstand die kürzere Gesamtzeit
        const ms = (t) => s.zuege.filter((x) => x.team === t).reduce((n, x) => n + x.ms, 0);
        if (ms('A') !== ms('B')) s.sieger = ms('A') < ms('B') ? 'A' : 'B';
      }
      s.zugEnde = true;
    }
  }

  /** Der eine sinnvolle nächste Schritt für die große Taste der Regie. */
  naechster() {
    const z = this.z, s = z.spiel, name = (t) => z.teams[t].name;
    const w = (text) => ({ text, cmd: null });
    const c = (text, cmd, mehr = {}) => ({ text, cmd: { cmd, ...mehr } });
    if (z.phase === 'vorbereitung') return z.ablauf.length ? c('Show starten', 'show.starten') : c('Spiele auslosen', 'auslosen');
    if (z.phase === 'beendet') return w('Show beendet');
    if (!s) {
      const n = this.naechsterIndex();
      if (n < 0 || (z.vorzeitigesEnde && this.uneinholbar())) {
        const p = this.punkte();
        return p.A === p.B ? w('Gleichstand – Stechen spielen, dann Sieger wählen') : c('Siegerehrung', 'show.beenden', { team: p.A > p.B ? 'A' : 'B' });
      }
      return c(`Spiel ${n + 1} ansagen`, 'spiel.waehlen', { index: n });
    }
    if (s.status === 'intro') return c('Spiel starten', 'spiel.starten');
    if (s.sieger && (!s.aufgabe || s.aufgabe.aufgeloest)) return c(`Spiel an ${name(s.sieger)} geben`, 'spiel.beenden', { sieger: s.sieger });
    const a = s.aufgabe, rest = s.liste.some((l) => l.status === 'offen');
    const weiter = (text) => (rest ? c(text, 'aufgabe.weiter') : w('Keine Aufgaben mehr – Sieger wählen'));
    switch (this.def?.typ) {
      case 'buzzer':
        if (!a) return weiter('Erste Aufgabe laden');
        if (a.aufgeloest) return weiter('Nächste Aufgabe');
        if (this.buzzer.sieger) return w(`${name(this.buzzer.sieger)}: richtig oder falsch?`);
        if (this.buzzer.scharf) return w('Buzzer sind frei');
        if (this.buzzer.abgelaufen) return c('Auflösen', 'aufloesen');
        return c('Buzzer freigeben', 'buzzer.freigeben');
      case 'eingabe':
        if (!a) return weiter('Erste Aufgabe laden');
        if (a.stufe === 2) return a.wertung ? weiter('Nächste Aufgabe') : w('Wer bekommt den Punkt?');
        if (a.offen) return w('Teams geben ein');
        if (!a.gezeigt) return c('Eingabe starten', 'eingabe.starten');
        return a.stufe === 0 ? c('Eingaben zeigen', 'aufloesen') : c('Lösung zeigen', 'aufloesen');
      case 'stoppuhr': {
        const l = s.lauf;
        if (!l) return c('Lauf vorbereiten', 'lauf.neu');
        if (l.gewertet) return c('Nächster Lauf', 'lauf.neu');
        if (l.ende) return c('Lauf werten', 'lauf.werten');
        if (this.buzzer.scharf) return w('Zeit läuft');
        return c(s.opt.start === 'nacheinander' ? `Start ${name(l.dran)}` : 'Start', 'lauf.start');
      }
      case 'nacheinander':
        if (s.zug?.laeuft) return w('Richtig oder weiter?');
        if (s.zugEnde) return w('Gleichstand – Sieger wählen');
        return c(s.zuege.length ? 'Nächstes Team starten' : 'Erstes Team starten', 'zug.starten');
      default: return w('Punkte vergeben oder Sieger wählen');
    }
  }

  /* ---------- Befehle der Regie ---------- */
  befehl(m) {
    const z = this.z, s = z.spiel, a = s?.aufgabe;
    const team = () => { if (!istTeam(m.team)) throw new Error('Team fehlt.'); return m.team; };
    const laeuft = () => { if (s?.status !== 'laeuft') throw new Error('Es läuft gerade kein Spiel.'); };
    const vorher = () => { if (z.phase !== 'vorbereitung') throw new Error('Das geht nur vor dem Start der Show.'); };
    const aufgabe = () => { laeuft(); if (!a) throw new Error('Es ist keine Aufgabe geladen.'); };
    const klemme = (x, min, max) => Math.min(max, Math.max(min, Number(x) || 0));

    const befehle = {
      /* Vorbereitung */
      'team.setzen': () => {
        const t = z.teams[team()];
        if (typeof m.name === 'string') t.name = m.name.trim().slice(0, 30) || `Team ${m.team}`;
        if (/^#[0-9a-f]{6}$/i.test(m.farbe ?? '')) t.farbe = m.farbe;
        if (Array.isArray(m.mitglieder)) t.mitglieder = [...new Set(m.mitglieder.map((n) => String(n).trim().slice(0, 30)).filter(Boolean))].slice(0, 60);
      },
      'pool.setzen': () => {
        for (const id of m.ids ?? [m.id]) if (this.spiele.has(id) && id !== PFLICHTSPIEL) z.pool[id] = !!m.aktiv;
      },
      'spiel.anpassen': () => {
        if (!this.spiele.has(m.id)) throw new Error('Unbekanntes Spiel.');
        const x = (z.anpassung[m.id] ??= {});
        for (const k of ['siegpunkte', 'zeitSek']) if (k in m) { if (m[k] === null || m[k] === '') delete x[k]; else x[k] = Math.round(klemme(m[k], 0, 3600)); }
        if (s?.id === m.id) { Object.assign(s.opt, this.def.optionen, x); this.#entscheidungPruefen(); }
      },
      'einstellung': () => {
        if ('anzahl' in m) { vorher(); z.anzahl = klemme(m.anzahl, 1, 30); }
        if ('verdeckt' in m) z.verdeckt = !!m.verdeckt;
        if ('vorzeitigesEnde' in m) z.vorzeitigesEnde = !!m.vorzeitigesEnde;
      },
      'auslosen': () => {
        vorher();
        const ids = [...this.spiele.values()].filter((x) => x.bereit && this.istAktiv(x.id)).map((x) => x.id);
        z.ablauf = losen(ids, z.anzahl, this.zufall).map((spielId) => ({ spielId, ergebnis: null, spieler: null }));
      },
      'ablauf.ersetzen': () => {
        const e = z.ablauf[m.index];
        if (!e || e.ergebnis || s?.index === m.index) throw new Error('Nur noch nicht gespielte Spiele lassen sich ersetzen.');
        if (e.spielId === PFLICHTSPIEL) throw new Error('Blamieren oder Kassieren ist immer dabei.');
        const drin = new Set(z.ablauf.map((x) => x.spielId));
        const frei = [...this.spiele.values()].filter((x) => x.bereit && this.istAktiv(x.id) && !drin.has(x.id));
        if (!frei.length) throw new Error('Kein weiteres aktives Spiel übrig.');
        z.ablauf[m.index] = { spielId: frei[this.zufall(frei.length)].id, ergebnis: null, spieler: null };
      },
      'show.starten': () => { vorher(); if (!z.ablauf.length) throw new Error('Erst die Spiele auslosen.'); z.phase = 'laeuft'; z.ansicht = 'ablauf'; },
      'show.beenden': () => { z.gesamtsieger = team(); this.#aufraeumen(); z.spiel = null; z.phase = 'beendet'; z.ansicht = 'sieger'; this.ton('sieg'); },
      'show.weiter': () => { z.phase = 'laeuft'; z.gesamtsieger = null; z.ansicht = 'stand'; },
      'show.neu': () => {
        this.#aufraeumen();
        const { teams, pool, anpassung, anzahl, verdeckt, vorzeitigesEnde } = z;
        this.z = { ...leererZustand(), teams, pool, anpassung, anzahl, verdeckt, vorzeitigesEnde };
      },
      'ansicht': () => { if (!ANSICHTEN.includes(m.name)) throw new Error('Unbekannte Ansicht.'); z.ansicht = m.name; },
      'ergebnis.setzen': () => {
        const e = z.ablauf[m.index];
        if (!e) throw new Error('Dieses Spiel gibt es nicht.');
        if (s?.index === m.index) throw new Error('Dieses Spiel läuft gerade.');
        e.ergebnis = ['A', 'B', 'U'].includes(m.sieger) ? m.sieger : null;
      },

      /* Spiel */
      'spiel.waehlen': () => {
        if (z.phase !== 'laeuft') throw new Error('Die Show läuft noch nicht.');
        if (s?.status === 'laeuft') throw new Error('Erst das laufende Spiel beenden oder abbrechen.');
        if (z.ablauf[m.index]?.ergebnis) throw new Error('Dieses Spiel ist schon gewertet.');
        this.#spielLaden(m.index);
      },
      'spiel.starten': () => { if (s?.status !== 'intro') throw new Error('Kein Spiel angesagt.'); s.status = 'laeuft'; z.ansicht = 'spiel'; if (this.def.typ === 'stoppuhr') befehle['lauf.neu'](); },
      'spiel.abbrechen': () => { this.#aufraeumen(); z.spiel = null; z.ansicht = 'stand'; },
      'spiel.beenden': () => {
        laeuft();
        if (!['A', 'B', 'U'].includes(m.sieger)) throw new Error('Sieger fehlt.');
        z.ablauf[s.index].ergebnis = m.sieger;
        z.ablauf[s.index].stand = { ...s.punkte };
        this.#aufraeumen(); z.spiel = null; z.ansicht = 'stand'; this.ton('sieg');
      },
      'spieler.losen': () => { if (!s) throw new Error('Kein Spiel gewählt.'); this.#spielerLosen(s.index); },
      'spieler.setzen': () => { if (!s) throw new Error('Kein Spiel gewählt.'); z.ablauf[s.index].spieler[team()] = (m.namen ?? []).map((n) => String(n).slice(0, 30)).slice(0, 60); },
      'punkt': () => { laeuft(); this.#punkt(team(), Math.sign(m.delta)); },

      /* Aufgaben und Liste */
      'aufgabe.weiter': () => { laeuft(); this.#aufgabeLaden(); },
      'aufgabe.laden': () => { laeuft(); if (this.def.typ === 'nacheinander') throw new Error('Hier folgt die Reihenfolge der Liste.'); this.#aufgabeLaden(m.pos); },
      'aufgabe.ueberspringen': () => {
        aufgabe();
        s.liste[a.pos].status = 'uebersprungen';
        if (this.def.typ === 'nacheinander') this.#zugAufgabe(); else this.#aufgabeLaden();
      },
      'aufgabe.zeigen': () => { aufgabe(); a.gezeigt = true; },
      'hinweis': () => { aufgabe(); a.hinweise = Math.min(this.aufgabeDef().hinweise?.length ?? 0, a.hinweise + 1); a.gezeigt = true; },
      'liste.verschieben': () => {
        laeuft();
        const { von, nach } = m;
        if (s.liste[von]?.status !== 'offen' || s.liste[nach]?.status !== 'offen') throw new Error('Nur offene Aufgaben lassen sich verschieben.');
        s.liste.splice(nach, 0, s.liste.splice(von, 1)[0]);
      },
      'liste.streichen': () => { laeuft(); const l = s.liste[m.pos]; if (l && l.status !== 'gespielt') l.status = l.status === 'offen' ? 'uebersprungen' : 'offen'; },
      'liste.mischen': () => {
        laeuft();
        const offen = mischen(s.liste.filter((l) => l.status === 'offen'), this.zufall);
        s.liste = s.liste.map((l) => (l.status === 'offen' ? offen.shift() : l));
      },

      /* Buzzer-Runden */
      'buzzer.freigeben': () => {
        if (!s || s.status !== 'laeuft') return this.buzzer.freigeben(); // Probelauf ohne Spiel
        if (this.def.typ === 'stoppuhr') return befehle['lauf.start']();
        if (this.def.typ === 'buzzer') {
          aufgabe();
          if (a.aufgeloest) throw new Error('Die Aufgabe ist schon aufgelöst.');
          if (s.opt.frageAufBeamer === 'sofort') a.gezeigt = true;
          a.buzz = null;
          const d = this.aufgabeDef();
          if (d.audio || d.video) this.#medium('play');
        }
        this.buzzer.freigeben({ dauerMs: this.def.typ === 'buzzer' ? s.opt.zeitSek * 1000 : 0, ausgeschlossen: a?.falsch ?? [] });
      },
      'buzzer.zuruecksetzen': () => { this.buzzer.zuruecksetzen(); if (a) a.buzz = null; },
      'buzzer.sperren': () => this.buzzer.sperren(team(), m.an),
      'buzzer.uebersteuern': () => {
        if (this.def?.typ === 'buzzer' && a?.aufgeloest) throw new Error('Die Aufgabe ist schon aufgelöst.');
        this.buzzer.uebersteuern(team());
      },
      'buzzer.quelle': () => { if (!['auto', 'hardware', 'software'].includes(m.quelle)) throw new Error('Unbekannte Quelle.'); this.buzzer.zuruecksetzen(); this.buzzer.quelle = m.quelle; },
      'antwort': () => {
        laeuft();
        if (this.def.typ === 'nacheinander') {
          if (!s.zug?.laeuft) throw new Error('Gerade ist kein Team am Zug.');
          s.zug.log.push({ pos: a.pos, ok: !!m.richtig });
          if (m.richtig) s.punkte[s.zug.team]++;
          this.ton(m.richtig ? 'richtig' : 'falsch');
          return this.#zugAufgabe();
        }
        const t = this.buzzer.sieger;
        if (!a || !t || a.aufgeloest) throw new Error('Es wartet keine Antwort auf Wertung.');
        this.ton(m.richtig ? 'richtig' : 'falsch');
        if (m.richtig) { this.#aufloesen(t); return this.#punkt(t, 1); }
        if (s.opt.falsch === 'gegner') { this.#aufloesen(gegner(t)); return this.#punkt(gegner(t), 1); }
        a.falsch.push(t);
        if (s.opt.falsch === 'nichts' || a.falsch.length === 2) return this.#aufloesen('niemand');
        this.buzzer.freigeben({ dauerMs: s.opt.zeitSek * 1000, ausgeschlossen: a.falsch });
        const d = this.aufgabeDef();
        if (d.audio || d.video) this.#medium('play');
        a.buzz = null;
      },

      /* Eingaben */
      'eingabe.starten': () => {
        aufgabe();
        if (a.aufgeloest) throw new Error('Die Aufgabe ist schon aufgelöst.');
        a.gezeigt = true; a.offen = true;
        const d = this.aufgabeDef();
        if (d.audio || d.video) this.#medium('play');
        if (s.opt.zeitSek) this.timerSetzen(s.opt.zeitSek * 1000);
      },
      'eingabe.schliessen': () => { aufgabe(); this.#eingabeSchliessen(); },
      'eingabe.oeffnen': () => { aufgabe(); if (a.stufe) throw new Error('Die Eingaben sind schon gezeigt.'); a.eingaben[team()].abgegeben = false; a.offen = true; },
      'aufloesen': () => {
        aufgabe();
        if (this.def.typ !== 'eingabe') { this.#mediumPause(); return this.#aufloesen('niemand'); }
        if (a.offen) this.#eingabeSchliessen();
        a.gezeigt = true;
        a.stufe = Math.min(2, a.stufe + 1);
        if (a.stufe < 2 || a.wertung) return;
        a.aufgeloest = true;
        const e = s.opt.auswertung === 'manuell' ? null : this.#eingabeWerten();
        if (e) { a.ergebnis = e; this.#werten(e.wertung); }
      },
      'wertung': () => { aufgabe(); if (a.stufe !== 2 || !['A', 'B', 'beide', 'niemand'].includes(m.fuer)) throw new Error('Erst auflösen, dann werten.'); this.#werten(m.fuer); },

      /* Stoppuhr */
      'lauf.neu': () => {
        laeuft();
        if (this.def.typ !== 'stoppuhr') throw new Error('Nur bei Stoppuhr-Spielen.');
        this.buzzer.zuruecksetzen();
        s.laufNr += s.lauf && !s.lauf.gewertet ? 0 : 1;
        const beginnt = this.zufall(2) ? 'A' : 'B';
        s.lauf = { nr: s.laufNr, dran: beginnt, zeiten: { A: null, B: null }, strafe: { A: 0, B: 0 }, fertig: { A: false, B: false }, ende: false, gewertet: null };
      },
      'lauf.start': () => {
        laeuft();
        const l = s.lauf;
        if (!l || l.ende || this.buzzer.scharf) throw new Error('Gerade kann kein Lauf starten.');
        l.wartet = false;
        this.buzzer.freigeben({ modus: 'SPLIT_LAP', dauerMs: s.opt.zeitSek * 1000, ausgeschlossen: s.opt.start === 'nacheinander' ? [gegner(l.dran)] : [] });
        this.ton('start');
      },
      'lauf.aufgeben': () => {
        laeuft();
        const t = team();
        if (!s.lauf || !this.buzzer.scharf || s.lauf.fertig[t] || this.buzzer.ausgeschlossen.includes(t)) throw new Error('Für dieses Team läuft keine Zeit.');
        s.lauf.fertig[t] = true;
        this.#laufPruefen();
      },
      'lauf.strafe': () => { laeuft(); const t = team(); if (!s.lauf || s.lauf.gewertet) throw new Error('Kein offener Lauf.'); s.lauf.strafe[t] = klemme(s.lauf.strafe[t] + Number(m.sek), 0, 600); },
      'lauf.werten': () => {
        laeuft();
        if (!s.lauf?.ende || s.lauf.gewertet) throw new Error('Der Lauf ist noch nicht zu Ende.');
        s.lauf.gewertet = this.laufErgebnis();
        if (istTeam(s.lauf.gewertet)) { this.ton('richtig'); this.#punkt(s.lauf.gewertet, 1); }
      },

      /* Nacheinander */
      'zug.beginnt': () => { laeuft(); if (s.zuege.length || s.zug) throw new Error('Das Spiel hat schon begonnen.'); s.erstes = team(); },
      'zug.starten': () => { laeuft(); if (this.def.typ !== 'nacheinander' || s.zug?.laeuft || s.zugEnde) throw new Error('Gerade kann kein Team starten.'); this.#zugStarten(); },
      'zug.beenden': () => { laeuft(); this.#zugEnde(); },

      /* Zeit, Medien, Beschallung */
      'timer.start': () => {
        if (m.auf) return this.stoppuhrSetzen();
        const t = z.timer;
        if (!m.sek && t?.richtung === 'auf') { t.seit ??= this.jetzt(); return; }
        if (!m.sek && t && !t.ende) { t.endet ??= this.jetzt() + t.restMs; return this.#timerWecker(); }
        const sek = klemme(m.sek || s?.opt.zeitSek || 60, 1, 7200);
        this.timerSetzen(sek * 1000);
      },
      'timer.pause': () => this.timerAnhalten(),
      'timer.plus': () => {
        const t = z.timer;
        if (t?.richtung !== 'ab' || t.ende) throw new Error('Es läuft kein Countdown.');
        const d = Number(m.sek) * 1000;
        if (t.endet) t.endet += d; else t.restMs = Math.max(0, t.restMs + d);
        t.dauerMs = Math.max(t.dauerMs + d, 1000);
        this.#timerWecker();
      },
      'timer.aus': () => this.timerAus(),
      'medium': () => { if (!['play', 'pause', 'neustart', 'stopp'].includes(m.art)) throw new Error('Unbekannter Medienbefehl.'); if (a) a.gezeigt ||= m.art !== 'stopp' && s.opt.frageAufBeamer !== 'aufloesung'; this.#medium(m.art); },
      'medium.lautstaerke': () => { z.medium.lautstaerke = klemme(m.wert, 0, 1); },
      'medium.original': () => { aufgabe(); a.original = true; this.#medium('neustart'); },
      'beschallen': () => { const b = z.beschallung[team()]; if ('an' in m) b.an = !!m.an; if ('lautstaerke' in m) b.lautstaerke = klemme(m.lautstaerke, 0, 1); },
      'ton': () => { if (['richtig', 'falsch', 'intro', 'sieg', 'ende', 'start'].includes(m.name)) this.ton(m.name); },
    };
    const f = Object.hasOwn(befehle, m.cmd) ? befehle[m.cmd] : null;
    if (!f) throw new Error(`Unbekannter Befehl: ${m.cmd}`);
    f();
    this.melden();
  }

  /* ---------- Tablets ---------- */
  #eingabeOffen(team) {
    const s = this.z.spiel, a = s?.aufgabe;
    return s?.status === 'laeuft' && this.def.typ === 'eingabe' && a?.offen && !a.eingaben[team].abgegeben ? a : null;
  }
  darfZeichnen(team) {
    const s = this.z.spiel;
    if (this.def?.typ === 'nacheinander') return s.opt.darstellung === 'zeichnen' && !!s.zug?.laeuft && s.zug.team === team;
    return !!this.#eingabeOffen(team) && s.opt.art === 'zeichnen';
  }
  zeichnungLive() { return this.def?.typ === 'nacheinander' && this.opt.darstellung === 'zeichnen'; }

  entwurf(team, wert) {
    const a = this.#eingabeOffen(team);
    if (!a) return false;
    const art = this.opt.art, d = this.aufgabeDef();
    let w = null;
    if (art === 'zahl') { w = typeof wert === 'number' && Number.isFinite(wert) ? wert : null; }
    else if (art === 'text') w = String(wert ?? '').slice(0, 200) || null;
    else if (art === 'auswahl') w = d.optionen.includes(wert) ? wert : null;
    else if (art === 'karte') w = wert && Math.abs(wert.lat) <= 90 && Math.abs(wert.lon) <= 180 ? { lat: +wert.lat, lon: +wert.lon } : null;
    a.eingaben[team].wert = w;
    this.melden();
    return true;
  }
  abgeben(team) {
    const a = this.#eingabeOffen(team);
    if (!a) return;
    if (this.opt.art !== 'zeichnen' && a.eingaben[team].wert == null) throw new Error('Es ist noch nichts eingegeben.');
    a.eingaben[team].abgegeben = true;
    this.ton('abgabe');
    if (TEAMS.every((t) => a.eingaben[t].abgegeben)) this.#eingabeSchliessen();
    this.melden();
  }
  /** op: {op:'start',f,b,p:[x,y]} | {op:'punkte',p:[x,y,...]} | {op:'zurueck'} | {op:'leeren'} – Koordinaten 0..1 */
  zeichnen(team, op) {
    if (!this.darfZeichnen(team)) return null;
    const z = this.zeichnung[team];
    const p = Array.isArray(op.p) ? op.p.slice(0, 2000).map((n) => Math.min(1, Math.max(0, Math.round(Number(n) * 1e4) / 1e4 || 0))) : [];
    if (p.length % 2) p.pop();
    if (op.op === 'start') {
      const strich = { f: /^#[0-9a-f]{6}$/i.test(op.f) ? op.f : '#111111', b: Math.min(0.1, Math.max(0.002, Number(op.b) || 0.006)), p };
      z.push(strich);
      return { op: 'start', ...strich };
    }
    if (op.op === 'punkte' && z.length) {
      if (z.reduce((n, s) => n + s.p.length, 0) > MAX_PUNKTE) return null;
      z.at(-1).p.push(...p);
      return { op: 'punkte', p };
    }
    if (op.op === 'zurueck') { z.pop(); return { op: 'zurueck' }; }
    if (op.op === 'leeren') { z.length = 0; return { op: 'leeren' }; }
    return null;
  }
}

export const schluessel = (a) => String(a.id ?? a.antwort ?? a.frage).slice(0, 120) + '|' + String(a.frage ?? a.bild ?? a.audio ?? a.video ?? '').slice(0, 120);
