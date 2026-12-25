import { EventEmitter } from 'node:events';

const TEAMS = ['A', 'B'];
const andere = (t) => (t === 'A' ? 'B' : 'A');

/**
 * Buzzer-Zentrale. Führt den Zustand für Regie und Beamer und kennt zwei Quellen:
 *  - Hardware: der Controller entscheidet selbst, wer zuerst war. Sein Ergebnis gilt.
 *  - Software: Tablet-Flächen und Tasten. Drücke werden `FENSTER_MS` lang gesammelt und
 *    nach dem Zeitpunkt des Drückens verglichen, nicht nach dem Eintreffen.
 * Jede Freigabe hat eine eigene, steigende Rundennummer. Alte Meldungen fallen damit heraus.
 */
export class BuzzerZentrale extends EventEmitter {
  static FENSTER_MS = 80;

  constructor({ quelle = 'auto', jetzt = Date.now } = {}) {
    super();
    this.quelle = quelle;
    this.jetzt = jetzt;
    this.leitung = null;
    this.knoten = {};
    this.runde = Math.floor(jetzt() / 1000) % 1_000_000_000; // nach einem Neustart höher als zuvor
    this.gesperrt = { A: false, B: false };
    this.ignoriert = { A: 0, B: 0 };
    this.#leeren();
  }

  #leeren() {
    clearTimeout(this.ablauf); clearTimeout(this.fenster);
    this.kandidaten = [];
    this.modus = 'FIRST_WIN'; this.scharf = false; this.t0 = null; this.dauerMs = 0;
    this.sieger = null; this.treffer = []; this.ausgeschlossen = []; this.abgelaufen = false;
    this.rundenQuelle = 'software';
  }

  get hardwareDa() { return !!this.leitung && this.quelle !== 'software'; }
  get softwareGilt() { return this.quelle !== 'hardware' && (!this.scharf ? !this.hardwareDa : this.rundenQuelle === 'software'); }

  freigeben({ modus = 'FIRST_WIN', dauerMs = 0, ausgeschlossen = [] } = {}) {
    this.#leeren();
    Object.assign(this, { modus, dauerMs, ausgeschlossen: [...ausgeschlossen], scharf: true, t0: this.jetzt() });
    this.runde++;
    this.rundenQuelle = this.hardwareDa ? 'hardware' : 'software';
    this.#senden({ type: 'ARM', round: this.runde, mode: modus, duration_ms: dauerMs, exclude: this.ausgeschlossen, muted: TEAMS.filter((t) => this.gesperrt[t]) });
    if (dauerMs) this.ablauf = setTimeout(() => this.#zeitAblauf(), dauerMs + (this.rundenQuelle === 'hardware' ? 120 : BuzzerZentrale.FENSTER_MS + 20));
    this.emit('aenderung');
  }

  #zeitAblauf() {
    if (!this.scharf) return;
    this.scharf = false; this.abgelaufen = true;
    this.emit('abgelaufen'); this.emit('aenderung');
  }

  zuruecksetzen() {
    this.#leeren();
    this.runde++;
    this.#senden({ type: 'RESET', round: this.runde });
    this.emit('aenderung');
  }

  /** Harte Sperre durch den Spielleiter: Drücken bewirkt nichts, auch über mehrere Runden. */
  sperren(team, an) {
    this.gesperrt[team] = !!an;
    this.#senden({ type: 'SET_MUTE', round: this.runde, team, muted: !!an });
    this.emit('aenderung');
  }

  /** Spielleiter legt fest: Dieses Team hat (jetzt) gebuzzert. */
  uebersteuern(team) {
    const ms = this.treffer.find((t) => t.team === team)?.ms ?? (this.t0 ? this.jetzt() - this.t0 : null);
    if (this.modus === 'SPLIT_LAP' && this.scharf) return this.#treffer(team, ms);
    clearTimeout(this.ablauf); clearTimeout(this.fenster); this.kandidaten = [];
    this.sieger = team; this.scharf = false; this.abgelaufen = false;
    this.treffer = [{ team, ms }];
    this.#senden({ type: 'OVERRIDE', round: this.runde, team });
    this.emit('treffer', { team, ms }); this.emit('aenderung');
  }

  /** Druck aus Tablet oder Tastatur; `zeit` in Serverzeit. */
  druck(team, zeit = this.jetzt()) {
    if (!TEAMS.includes(team)) return;
    const nun = this.jetzt();
    if (!this.softwareGilt || !this.scharf || this.gesperrt[team] || this.ausgeschlossen.includes(team)) {
      this.ignoriert[team] = nun; this.emit('aenderung'); return;
    }
    // Uhrenabgleich darf höchstens 300 ms zurückdatieren
    const z = Math.max(this.t0, Math.min(nun, Math.max(zeit, nun - 300)));
    const ms = z - this.t0;
    if (this.dauerMs && ms > this.dauerMs) return;
    if (this.modus === 'SPLIT_LAP') return this.#treffer(team, ms);
    if (this.kandidaten.some((k) => k.team === team)) return;
    this.kandidaten.push({ team, ms });
    if (this.kandidaten.length === 1) this.fenster = setTimeout(() => this.#entscheiden(), BuzzerZentrale.FENSTER_MS);
    else { clearTimeout(this.fenster); this.#entscheiden(); }
  }

  #entscheiden() {
    const [erster, zweiter] = this.kandidaten.sort((a, b) => a.ms - b.ms);
    this.kandidaten = [];
    if (erster && this.scharf) this.#treffer(erster.team, erster.ms, zweiter);
  }

  #treffer(team, ms, zweiter) {
    if (!this.scharf || this.treffer.some((t) => t.team === team)) return;
    this.treffer.push({ team, ms });
    if (this.modus === 'FIRST_WIN') {
      this.sieger = team; this.scharf = false;
      if (zweiter) this.treffer.push(zweiter);
    } else if (TEAMS.every((t) => this.ausgeschlossen.includes(t) || this.treffer.some((x) => x.team === t))) this.scharf = false;
    if (!this.scharf) clearTimeout(this.ablauf);
    this.emit('treffer', { team, ms }); this.emit('aenderung');
  }

  /* ---------- Hardware ---------- */
  verbinden(leitung) {
    if (this.leitung && this.leitung !== leitung) this.leitung.schliessen?.();
    this.leitung = leitung;
    this.knoten = {};
    for (const t of TEAMS) this.#senden({ type: 'SET_MUTE', round: this.runde, team: t, muted: this.gesperrt[t] });
    this.#senden({ type: 'STATE_REQ' });
    this.emit('aenderung');
  }

  trennen(leitung) {
    if (this.leitung !== leitung) return;
    this.leitung = null; this.knoten = {};
    if (this.scharf) this.rundenQuelle = 'software'; // laufende Runde bleibt mit Tablet/Taste spielbar
    this.emit('aenderung');
  }

  #senden(o) { if (this.hardwareDa) this.leitung.senden(JSON.stringify(o)); }

  nachricht(zeile) {
    let m;
    try { m = JSON.parse(zeile); } catch { return; } // Boot-Ausgaben des Controllers
    if (!m || typeof m !== 'object') return;
    // Runde 0 heißt: Der Controller ist neu gestartet und kennt die laufende Freigabe nicht mehr
    if (m.type === 'STATE' && m.round === 0 && this.scharf && this.rundenQuelle === 'hardware') { this.rundenQuelle = 'software'; this.emit('aenderung'); }
    if (m.type === 'STATE' && m.nodes) { this.knoten = m.nodes; return void this.emit('aenderung'); }
    if (m.type === 'NODE' && TEAMS.includes(m.team)) { this.knoten[m.team] = { online: !!m.online, battery_mv: m.battery_mv }; return void this.emit('aenderung'); }
    if (m.type === 'IGNORED' && TEAMS.includes(m.team)) { this.ignoriert[m.team] = this.jetzt(); return void this.emit('aenderung'); }
    if (m.type === 'BUZZ' && m.round === this.runde && this.rundenQuelle === 'hardware' && TEAMS.includes(m.team) && m.elapsed_ms >= 0) {
      this.#treffer(m.team, m.elapsed_ms);
    }
    if (m.type === 'BUZZ_LATE' && m.round === this.runde && this.sieger === andere(m.team) && !this.treffer.some((t) => t.team === m.team)) {
      this.treffer.push({ team: m.team, ms: this.treffer[0].ms + m.delta_ms });
      this.emit('aenderung');
    }
  }

  status(team) {
    if (this.hardwareDa && this.knoten[team] && !this.knoten[team].online) return 'offline';
    if (this.gesperrt[team]) return 'gesperrt';
    if (this.sieger === team) return 'gewonnen';
    if (this.treffer.some((t) => t.team === team)) return 'gedrueckt';
    if (this.ausgeschlossen.includes(team)) return 'ausgeschlossen';
    if (this.scharf) return 'scharf';
    return this.sieger ? 'blockiert' : 'aus';
  }

  bild() {
    return {
      modus: this.modus, scharf: this.scharf, t0: this.t0, dauerMs: this.dauerMs, sieger: this.sieger,
      treffer: this.treffer, abgelaufen: this.abgelaufen, gesperrt: { ...this.gesperrt }, ignoriert: { ...this.ignoriert },
      status: { A: this.status('A'), B: this.status('B') }, hardware: this.hardwareDa, software: this.softwareGilt, knoten: this.knoten,
    };
  }
}

/** Serielle Leitung mit automatischem Wiederverbinden. */
export async function seriellVerbinden(zentrale, pfad, baud, log) {
  let SerialPort;
  try { ({ SerialPort } = await import('serialport')); }
  catch { log('Das Paket "serialport" ist nicht installiert – Buzzer per USB nicht möglich.'); return; }
  const suchen = async () => {
    if (pfad !== 'auto') return pfad;
    const l = await SerialPort.list();
    return l.find((p) => /10c4|1a86|303a|2341|0403/i.test(p.vendorId ?? ''))?.path; // CP210x, CH340, Espressif, Arduino, FTDI
  };
  let gemeldet = false;
  const oeffnen = async () => {
    const p = await suchen().catch(() => null);
    if (!p) return void setTimeout(oeffnen, 3000);
    const port = new SerialPort({ path: p, baudRate: baud, autoOpen: false });
    const leitung = { senden: (s) => port.write(s + '\n'), schliessen: () => port.close(() => {}) };
    let puffer = '';
    port.on('data', (d) => {
      puffer += d.toString('utf8');
      let i;
      while ((i = puffer.indexOf('\n')) >= 0) {
        const zeile = puffer.slice(0, i); puffer = puffer.slice(i + 1);
        // Erst die HELLO-Zeile beweist, dass dort wirklich ein Buzzer-Controller hängt
        if (zentrale.leitung !== leitung) { if (/"type"\s*:\s*"HELLO"/.test(zeile)) { log(`Buzzer-Controller an ${p}`); gemeldet = false; zentrale.verbinden(leitung); } }
        else if (/"type"\s*:\s*"HELLO"/.test(zeile)) zentrale.verbinden(leitung);
        else zentrale.nachricht(zeile);
      }
      if (puffer.length > 4096) puffer = '';
    });
    port.on('close', () => { zentrale.trennen(leitung); setTimeout(oeffnen, 2000); });
    port.on('error', () => {});
    port.open((e) => {
      if (e) { if (!gemeldet) log(`Buzzer an ${p} nicht erreichbar: ${e.message}`); gemeldet = true; return void setTimeout(oeffnen, 3000); }
      // Controller ohne Neustart beim Öffnen fragen, wer er ist
      setTimeout(() => port.isOpen && port.write('{"type":"HELLO_REQ"}\n'), 1500);
    });
  };
  oeffnen();
}
