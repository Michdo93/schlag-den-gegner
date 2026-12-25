import test from 'node:test';
import assert from 'node:assert/strict';
import { sicht } from '../server/sichten.js';
import { baue, spiel, warte } from './hilfe.js';

const url = (d) => `/medium/${d}`;
const FRAGEN = [1, 2, 3, 4, 5, 6].map((i) => ({ frage: `F${i}`, antwort: `GEHEIM${i}`, hinweise: ['h1', 'h2'] }));

test('Punkte: Spiel n zählt n Punkte, Korrektur wirkt sofort, uneinholbar ab mehr als der Hälfte', () => {
  const { show, c } = baue(...Array.from({ length: 14 }, (_, i) => spiel(`s${i}`, 'manuell')));
  c('auslosen'); c('show.starten');
  for (let i = 0; i < 11; i++) c('ergebnis.setzen', { index: i, sieger: i === 10 ? 'B' : 'A' });
  assert.deepEqual(show.punkte(), { A: 55, B: 11 });
  assert.equal(show.uneinholbar(), null);
  assert.deepEqual(show.matchball(), ['A']);
  c('ergebnis.setzen', { index: 11, sieger: 'A' });
  assert.equal(show.uneinholbar(), 'A');
  assert.equal(show.naechster().cmd.cmd, 'show.beenden');
  c('ergebnis.setzen', { index: 11, sieger: 'B' });
  assert.deepEqual(show.punkte(), { A: 55, B: 23 });
});
test('Pflichtspiel lässt sich weder abschalten noch ersetzen', () => {
  const { show, c } = baue(spiel('x', 'manuell'), spiel('y', 'manuell'));
  c('pool.setzen', { id: 'blamieren-oder-kassieren', aktiv: false });
  assert.equal(show.istAktiv('blamieren-oder-kassieren'), true);
  c('einstellung', { anzahl: 2 }); c('auslosen');
  assert.throws(() => c('ablauf.ersetzen', { index: show.z.ablauf.findIndex((e) => e.spielId === 'blamieren-oder-kassieren') }), /immer dabei/);
});
test('Blamieren oder Kassieren: falsche Antwort gibt dem Gegner den Punkt', async () => {
  const { show, buzzer, c, beginne } = baue(spiel('q', 'buzzer', { falsch: 'gegner', siegpunkte: 2 }, FRAGEN));
  beginne('q');
  c('aufgabe.weiter'); c('buzzer.freigeben'); buzzer.druck('A'); await warte(120);
  c('antwort', { richtig: false });
  assert.deepEqual(show.z.spiel.punkte, { A: 0, B: 1 });
  c('aufgabe.weiter'); c('buzzer.freigeben'); buzzer.druck('B'); await warte(120);
  c('antwort', { richtig: true });
  assert.equal(show.z.spiel.sieger, 'B');
  c(show.naechster().cmd.cmd, show.naechster().cmd);
  assert.equal(show.z.ablauf[0].ergebnis, 'B');
});
test('Nachfragen: nach falscher Antwort darf nur noch der Gegner', async () => {
  const { show, buzzer, c, beginne } = baue(spiel('q', 'buzzer', {}, FRAGEN));
  beginne('q'); c('aufgabe.weiter'); c('buzzer.freigeben'); buzzer.druck('A'); await warte(120);
  c('antwort', { richtig: false });
  assert.deepEqual(buzzer.ausgeschlossen, ['A']);
  buzzer.druck('A'); await warte(120); assert.equal(buzzer.sieger, null);
  buzzer.druck('B'); await warte(120); c('antwort', { richtig: false });
  assert.equal(show.z.spiel.aufgabe.wertung, 'niemand');
  assert.deepEqual(show.z.spiel.punkte, { A: 0, B: 0 });
});
test('Geheimhaltung: Lösung und Gegner-Eingabe verlassen den Server nicht vor der Auflösung', () => {
  const { show, c, beginne } = baue(spiel('z', 'eingabe', { zeitSek: 60 }, [{ frage: 'Wie hoch?', antwort: 987654 }, { frage: 'n', antwort: 111222 }]));
  beginne('z'); c('aufgabe.weiter');
  assert.doesNotMatch(JSON.stringify(sicht(show, 'beamer', url)), /Wie hoch/);
  c('eingabe.starten');
  show.entwurf('A', 424242); show.abgeben('A'); show.entwurf('B', 535353);
  const text = (r) => JSON.stringify(sicht(show, r, url));
  for (const r of ['beamer', 'tabletA', 'tabletB']) assert.doesNotMatch(text(r), /987654|111222/);
  assert.doesNotMatch(text('beamer'), /424242|535353/);
  assert.match(text('tabletA'), /424242/); assert.doesNotMatch(text('tabletA'), /535353/);
  assert.match(text('tabletB'), /535353/); assert.doesNotMatch(text('tabletB'), /424242/);
  assert.match(text('beamer'), /"abgegeben":true/);
  show.abgeben('B');
  c('aufloesen'); assert.match(text('beamer'), /424242/); assert.doesNotMatch(text('beamer'), /987654/);
  c('aufloesen'); assert.match(text('beamer'), /987654/);
  assert.equal(show.z.spiel.aufgabe.wertung, 'B');
});
test('Nach dem Einloggen oder nach Ablauf lässt sich nichts mehr ändern, der Entwurf zählt', async () => {
  const { show, c, beginne } = baue(spiel('z', 'eingabe', {}, [{ frage: 'x', antwort: 100 }]));
  beginne('z'); c('aufgabe.weiter'); c('eingabe.starten');
  show.entwurf('A', 5); show.abgeben('A'); assert.equal(show.entwurf('A', 99), false);
  show.entwurf('B', 90); c('timer.start', { sek: 1 }); await warte(1100);
  assert.equal(show.z.spiel.aufgabe.offen, false);
  assert.equal(show.entwurf('B', 100), false);
  c('aufloesen'); c('aufloesen');
  assert.deepEqual(show.z.spiel.aufgabe.ergebnis.abstand, { A: 95, B: 10 });
  c('wertung', { fuer: 'A' }); // Korrektur tauscht den Punkt, statt einen zweiten zu vergeben
  assert.deepEqual(show.z.spiel.punkte, { A: 1, B: 0 });
});
test('Karte: näherer Tipp gewinnt, Ziel bleibt bis zur Auflösung geheim', () => {
  const { show, c, beginne } = baue(spiel('k', 'eingabe', { art: 'karte' }, [{ frage: 'Berlin', lat: 52.5251, lon: 13.3691 }]));
  beginne('k'); c('aufgabe.weiter'); c('eingabe.starten');
  show.entwurf('A', { lat: 48.1, lon: 11.5 }); show.entwurf('B', { lat: 53.5, lon: 10 });
  show.abgeben('A'); show.abgeben('B'); c('aufloesen');
  for (const r of ['beamer', 'tabletA']) assert.doesNotMatch(JSON.stringify(sicht(show, r, url)), /52\.5251/);
  c('aufloesen');
  assert.equal(show.z.spiel.aufgabe.wertung, 'B');
});
test('Pantomime: den Begriff sieht nur das Tablet des Teams am Zug', () => {
  const { show, c, beginne } = baue(spiel('p', 'nacheinander', { aufgabeFuer: 'spieler', zeitSek: 30 }, [{ frage: 'TERM1' }, { frage: 'TERM2' }, { frage: 'TERM3' }]));
  beginne('p'); c('zug.beginnt', { team: 'A' }); c('zug.starten');
  const hat = (r) => /TERM/.test(JSON.stringify(sicht(show, r, url)));
  assert.deepEqual(['regie', 'moderator', 'tabletA', 'tabletB', 'beamer'].map(hat), [true, true, true, false, false]);
  c('antwort', { richtig: true }); c('zug.beenden'); c('zug.starten'); assert.equal(hat('tabletB'), true); assert.equal(hat('tabletA'), false);
  c('zug.beenden'); assert.equal(show.z.spiel.sieger, 'A');
});
test('Dieselben Fragen: zweites Team bekommt dieselbe Folge, das wartende Team wird beschallt', () => {
  const { show, c, beginne } = baue(spiel('d', 'nacheinander', { gleicheAufgaben: true, aufgabenProTeam: 3, zeitSek: 0 }, FRAGEN, { isolierung: true }));
  beginne('d'); c('zug.beginnt', { team: 'A' }); c('zug.starten');
  assert.equal(show.z.beschallung.B.an, true); assert.equal(show.z.beschallung.A.an, false);
  assert.doesNotMatch(JSON.stringify(sicht(show, 'tabletB', url)), /"F1"/);
  const folge = [[], []];
  for (const runde of [0, 1]) { if (runde) { assert.equal(show.z.beschallung.B.an, false); c('zug.starten'); } for (let i = 0; i < 3; i++) { folge[runde].push(show.aufgabeDef().frage); c('antwort', { richtig: runde === 1 || i === 0 }); } }
  assert.deepEqual(folge[0], folge[1]);
  assert.deepEqual(show.z.spiel.punkte, { A: 1, B: 3 }); assert.equal(show.z.spiel.sieger, 'B');
});
test('Stoppuhr: beide Zeiten zählen einzeln, Strafsekunden drehen das Ergebnis', async () => {
  const { show, buzzer, c, beginne } = baue(spiel('l', 'stoppuhr'));
  beginne('l'); c('lauf.start'); await warte(30); buzzer.druck('A'); await warte(40);
  assert.equal(buzzer.scharf, true); buzzer.druck('B');
  assert.equal(show.z.spiel.lauf.ende, true); assert.equal(show.laufErgebnis(), 'A');
  c('lauf.strafe', { team: 'A', sek: 5 }); c('lauf.werten');
  assert.equal(show.z.spiel.sieger, 'B');
});
test('Stoppuhr nacheinander: nur das Team am Zug kann stoppen', async () => {
  const { show, buzzer, c, beginne } = baue(spiel('l', 'stoppuhr', { start: 'nacheinander' }));
  beginne('l'); const l = show.z.spiel.lauf, erst = l.dran, zweit = erst === 'A' ? 'B' : 'A';
  c('lauf.start'); buzzer.druck(zweit); assert.equal(l.zeiten[zweit], null); await warte(20); buzzer.druck(erst);
  assert.equal(l.dran, zweit); assert.equal(buzzer.scharf, false);
  c('lauf.start'); await warte(5); buzzer.druck(zweit); assert.equal(l.ende, true); assert.equal(show.laufErgebnis(), zweit);
});
test('Zeitgefühl: laufende Zeit bleibt für Beamer und Tablets verborgen', async () => {
  const { show, buzzer, c, beginne } = baue(spiel('t', 'stoppuhr', { wertung: 'ziel', zielSek: 0.05, verdeckt: true }));
  beginne('t'); c('lauf.start'); await warte(50); buzzer.druck('A');
  const s = sicht(show, 'beamer', url);
  assert.equal(s.buzzer.t0, null); assert.deepEqual(s.spiel.lauf.zeiten, { A: null, B: null }); assert.equal(s.buzzer.treffer[0].ms, undefined);
  await warte(80); buzzer.druck('B'); assert.equal(show.laufErgebnis(), 'A');
});
test('Neustart: Zwischenstand bleibt erhalten, laufende Zeit wird angehalten', () => {
  const { show, c, beginne } = baue(spiel('m', 'manuell'));
  beginne('m'); c('punkt', { team: 'A', delta: 1 }); c('timer.start', { sek: 60 });
  const kopie = JSON.parse(JSON.stringify(show.fuerSpeicher())); show.timerAus();
  const neu = new show.constructor({ spiele: show.spiele, buzzer: show.buzzer, zustand: kopie });
  assert.equal(neu.z.spiel.punkte.A, 1); assert.equal(neu.z.timer.endet, null); assert.ok(neu.z.timer.restMs > 59000);
});
test('Spieler: wer selten dran war, wird zuerst gelost', () => {
  const { show, c } = baue(...Array.from({ length: 5 }, (_, i) => spiel(`s${i}`, 'manuell')));
  c('team.setzen', { team: 'A', mitglieder: ['x', 'y', 'z'] }); c('einstellung', { anzahl: 6 }); c('auslosen'); c('show.starten');
  const n = {};
  for (let i = 0; i < 6; i++) { c('spiel.waehlen', { index: i }); const p = show.z.ablauf[i].spieler.A[0]; n[p] = (n[p] ?? 0) + 1; c('spiel.starten'); c('spiel.beenden', { sieger: 'A' }); }
  assert.deepEqual(n, { x: 2, y: 2, z: 2 });
});
