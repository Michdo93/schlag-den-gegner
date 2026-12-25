import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { losen, PFLICHTSPIEL } from '../server/losen.js';
import { distanzKm } from '../server/geo.js';
import { ladeSpiele, sichererPfad } from '../server/spiele.js';
import { BuzzerZentrale } from '../server/buzzer.js';
import { verzeichnis, warte } from './hilfe.js';

test('Losen: Pflichtspiel ist immer genau einmal dabei, kein Spiel doppelt, jeder Platz kommt vor', () => {
  const ids = [PFLICHTSPIEL, ...Array.from({ length: 40 }, (_, i) => `s${i}`)];
  const plaetze = new Array(15).fill(0);
  for (let i = 0; i < 6000; i++) {
    const l = losen(ids, 15);
    assert.equal(new Set(l).size, 15);
    plaetze[l.indexOf(PFLICHTSPIEL)]++;
  }
  // erwartet je 400; weit außerhalb davon wäre die Ziehung schief
  for (const p of plaetze) assert.ok(p > 300 && p < 500, `Verteilung ${plaetze}`);
});
test('Losen: zu wenige aktive Spiele oder fehlendes Pflichtspiel ist ein Fehler', () => {
  assert.throws(() => losen([PFLICHTSPIEL, 'a'], 3), /nur 2 aktiv/);
  assert.throws(() => losen(['a', 'b', 'c'], 2), /Pflichtspiel/);
});
test('Entfernung Berlin–München liegt bei rund 504 km', () => {
  assert.ok(Math.abs(distanzKm({ lat: 52.52, lon: 13.405 }, { lat: 48.137, lon: 11.575 }) - 504) < 2);
});
test('Lader: Formfehler sperren das Spiel, fehlende Medien machen es nur nicht spielbereit', () => {
  const d = verzeichnis([
    { id: 'gut', typ: 'buzzer', inhalte: ['inhalt.json'], aufgaben: [{ frage: 'x', antwort: 'y' }] },
    { id: 'tippfehler', typ: 'buzzer', inhalte: ['inhalt.json'], aufgaben: [{ frage: 'x', antwort: 'y' }], optionen: { siegpunkt: 3 } },
    { id: 'ohne-antwort', typ: 'buzzer', inhalte: ['inhalt.json'], aufgaben: [{ frage: 'x' }] },
    { id: 'medien', typ: 'buzzer', medien: true, mindestInhalte: 5 },
    { id: 'ausbruch', typ: 'buzzer', inhalte: ['../../geheim.json'] },
  ]);
  const { spiele } = ladeSpiele([path.join(d, 'spiele.json')], null);
  assert.equal(spiele.get('gut').bereit, true);
  assert.match(spiele.get('tippfehler').hinweis, /siegpunkt/);
  assert.equal(spiele.get('ohne-antwort').bereit, false);
  assert.equal(spiele.get('medien').bereit, false);
  assert.deepEqual(spiele.get('medien').fehler, []);
  assert.match(spiele.get('ausbruch').hinweis, /verlässt/);
  assert.throws(() => sichererPfad('/a/b', '../c'));
});

test('Buzzer: der frühere Druck gewinnt, auch wenn er später ankommt', async () => {
  const b = new BuzzerZentrale({ quelle: 'software' });
  b.freigeben(); await warte(150);
  const jetzt = Date.now();
  b.druck('B', jetzt - 10);
  b.druck('A', jetzt - 45); // verspätetes Paket
  assert.equal(b.sieger, 'A');
  assert.equal(b.status('B'), 'gedrueckt');
});
test('Buzzer: gesperrt, ausgeschlossen oder nicht freigegeben bewirkt nichts', async () => {
  const b = new BuzzerZentrale({ quelle: 'software' });
  b.druck('A'); assert.equal(b.sieger, null);
  b.sperren('A', true); b.freigeben({ ausgeschlossen: ['B'] });
  b.druck('A'); b.druck('B'); await warte(120);
  assert.equal(b.sieger, null); assert.equal(b.scharf, true);
  b.sperren('A', false); b.druck('A'); await warte(120);
  assert.equal(b.sieger, 'A');
});
test('Buzzer: mit Zeitlimit läuft die Runde ab', async () => {
  const b = new BuzzerZentrale({ quelle: 'software' });
  b.freigeben({ dauerMs: 60 }); await warte(220);
  assert.equal(b.scharf, false); assert.equal(b.abgelaufen, true);
});
test('Buzzer-Hardware: Controller entscheidet, alte Runden und Tablets zählen nicht', () => {
  const b = new BuzzerZentrale(); const raus = [];
  const leitung = { senden: (s) => raus.push(JSON.parse(s)) };
  b.verbinden(leitung); b.freigeben({ dauerMs: 5000, ausgeschlossen: [] });
  const arm = raus.at(-1);
  assert.deepEqual([arm.type, arm.mode, arm.duration_ms], ['ARM', 'FIRST_WIN', 5000]);
  b.nachricht(JSON.stringify({ type: 'BUZZ', round: arm.round - 1, team: 'B', elapsed_ms: 5 }));
  b.druck('B'); assert.equal(b.sieger, null);
  b.nachricht('ets Jun 8 2016 boot…');
  b.nachricht(JSON.stringify({ type: 'BUZZ', round: arm.round, team: 'A', elapsed_ms: 842 }));
  b.nachricht(JSON.stringify({ type: 'BUZZ_LATE', round: arm.round, team: 'B', delta_ms: 18 }));
  assert.equal(b.sieger, 'A');
  assert.deepEqual(b.treffer, [{ team: 'A', ms: 842 }, { team: 'B', ms: 860 }]);
});
test('Buzzer-Hardware: reißt die Verbindung in der Runde ab, übernehmen Tablet und Tasten', async () => {
  const b = new BuzzerZentrale(); const l = { senden() {} };
  b.verbinden(l); b.freigeben(); b.trennen(l);
  b.druck('B'); await warte(120);
  assert.equal(b.sieger, 'B');
});
test('Buzzer-Hardware: startet der Controller in der Runde neu, übernehmen Tablet und Tasten', async () => {
  const b = new BuzzerZentrale(); b.verbinden({ senden() {} }); b.freigeben();
  b.nachricht(JSON.stringify({ type: 'STATE', round: 0, armed: false }));
  b.druck('A'); await warte(120); assert.equal(b.sieger, 'A');
});
