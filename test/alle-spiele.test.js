// Spielt jedes Spiel der Sammlung nur über den vorgeschlagenen nächsten Schritt bis zum Ende.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ladeSpiele } from '../server/spiele.js';
import { BuzzerZentrale } from '../server/buzzer.js';
import { Show } from '../server/show.js';
import { sicht } from '../server/sichten.js';

const liste = path.resolve(import.meta.dirname, '../../schlag-den-gegner-spiele/spiele.json');
test('Jedes mitgelieferte Spiel lässt sich zu Ende spielen', { skip: !fs.existsSync(liste) && 'Spielesammlung liegt nicht daneben' }, () => {
  const { spiele, meldungen } = ladeSpiele([liste], null);
  assert.deepEqual(meldungen, []);
  for (const d of [...spiele.values()].filter((x) => x.bereit)) {
    const buzzer = new BuzzerZentrale({ quelle: 'software' });
    const show = new Show({ spiele, buzzer });
    const c = (cmd, m = {}) => show.befehl({ cmd, ...m });
    show.z.ablauf = [{ spielId: d.id, ergebnis: null, spieler: null }]; show.z.phase = 'laeuft';
    let i = 0, runde = 0;
    while (!show.z.ablauf[0].ergebnis) {
      assert.ok(++i < 3000, `${d.id} endet nicht: ${show.naechster().text}`);
      for (const r of ['regie', 'beamer', 'tabletA', 'tabletB', 'moderator']) if (i < 40) JSON.stringify(sicht(show, r, () => '/m'));
      const n = show.naechster(), s = show.z.spiel, a = s?.aufgabe, t = runde % 3 ? 'A' : 'B';
      if (n.cmd) { c(n.cmd.cmd, n.cmd); continue; }
      runde++;
      if (d.typ === 'manuell') s.opt.siegpunkte ? c('punkt', { team: t, delta: 1 }) : c('spiel.beenden', { sieger: 'A' });
      else if (d.typ === 'buzzer') buzzer.sieger ? c('antwort', { richtig: runde % 4 !== 0 }) : c('buzzer.uebersteuern', { team: t });
      else if (d.typ === 'stoppuhr') { for (const x of ['A', 'B']) if (!buzzer.ausgeschlossen.includes(x) && buzzer.scharf) buzzer.nachricht && c('buzzer.uebersteuern', { team: x }); if (s.lauf.zeiten[t] != null) s.lauf.zeiten[t] += 5; }
      else if (d.typ === 'nacheinander') s.zugEnde ? c('spiel.beenden', { sieger: 'B' }) : s.zug.log.length > 4 && !s.opt.aufgabenProTeam ? c('zug.beenden') : c('antwort', { richtig: s.zug.team === 'A' || runde % 2 === 0 });
      else if (a.offen) for (const x of ['A', 'B']) { if (s.opt.art === 'zeichnen') show.zeichnen(x, { op: 'start', p: [0.5, 0.5] }); else show.entwurf(x, { zahl: x === t ? 5 : 7, text: 'x', auswahl: show.aufgabeDef().optionen?.[x === t ? 0 : 1], karte: { lat: x === t ? 50 : 40, lon: 10 } }[s.opt.art]); show.abgeben(x); }
      else if (a.stufe === 2) c('wertung', { fuer: t });
      else c('spiel.beenden', { sieger: 'A' }); // alle Aufgaben verbraucht
    }
    show.timerAus(); buzzer.zuruecksetzen();
    assert.deepEqual(Object.values(show.z.beschallung).map((b) => b.an), [false, false]);
  }
});
test('Zufällige Befehle bringen die Spielleitung nicht in einen ungültigen Zustand', { skip: !fs.existsSync(liste) }, () => {
  const { spiele } = ladeSpiele([liste], null);
  let k = 42; const z = (n) => { k = (Math.imul(k, 1664525) + 1013904223) >>> 0; return Math.floor((k / 2 ** 32) * n); };
  const wahl = (l) => l[z(l.length)];
  const namen = ['aufgabe.weiter', 'aufgabe.laden', 'aufgabe.ueberspringen', 'aufloesen', 'antwort', 'wertung', 'buzzer.freigeben', 'buzzer.uebersteuern', 'buzzer.zuruecksetzen', 'eingabe.starten', 'eingabe.oeffnen', 'lauf.neu', 'lauf.start', 'lauf.werten', 'lauf.aufgeben', 'zug.starten', 'zug.beenden', 'liste.mischen', 'liste.verschieben', 'liste.streichen', 'timer.start', 'timer.pause', 'timer.plus', 'medium', 'spiel.beenden', 'spiel.abbrechen', 'spiel.waehlen', 'spiel.starten', 'ergebnis.setzen', 'ansicht', 'punkt', 'hinweis', 'medium.original', 'spieler.losen'];
  const buzzer = new BuzzerZentrale({ quelle: 'software' }), show = new Show({ spiele, buzzer, zufall: z });
  show.befehl({ cmd: 'auslosen' }); show.befehl({ cmd: 'show.starten' });
  for (let i = 0; i < 20000; i++) {
    const n = show.naechster(), m = n.cmd && z(3) ? n.cmd : { cmd: wahl(namen), team: wahl(['A', 'B', undefined]), index: z(16), pos: z(20), von: z(20), nach: z(20), richtig: !z(2), fuer: wahl(['A', 'B', 'beide', 'niemand']), sieger: wahl(['A', 'B', 'U', null]), name: wahl(['spiel', 'stand', 'x']), art: wahl(['play', 'pause', 'x']), delta: wahl([1, -1]), sek: z(9) };
    try { show.befehl(m); } catch (e) { assert.equal(e.constructor, Error, `${m.cmd}: ${e.stack}`); }
    show.entwurf(wahl(['A', 'B']), wahl([null, 5, 'x', { lat: 1, lon: 2 }, { lat: 'a' }]));
    if (i % 5 === 0) for (const r of ['regie', 'beamer', 'tabletA', 'moderator']) sicht(show, r, () => '');
    const s = show.z.spiel; if (s) assert.ok(s.punkte.A >= 0 && s.punkte.B >= 0);
  }
  show.timerAus(); buzzer.zuruecksetzen();
});
