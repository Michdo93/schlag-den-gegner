// Spielt eine Beispielshow im Browser durch und legt Bildschirmfotos für Doku und Bücher ab.
// Dient zugleich als Probelauf der kompletten Oberfläche.
// Aufruf: npm install --no-save playwright && npx playwright install chromium
//         node werkzeuge/bildschirmfotos.mjs docs/bilder
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { starte } from '../server/index.js';
const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright');

const ziel = path.resolve(process.argv[2] ?? 'docs/bilder');
fs.mkdirSync(ziel, { recursive: true });
let keim = 20261231; // fester Startwert: Jeder Lauf zeigt dieselbe Show
const zufall = (n) => { keim = (Math.imul(keim, 1664525) + 1013904223) >>> 0; return Math.floor((keim / 2 ** 32) * n); };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sdg-fotos-'));
const s = await starte({ port: 0, adresse: '192.168.1.20', datenPfad: tmp, medienPfad: process.env.MEDIEN ?? path.join(tmp, 'medien'), buzzer: { quelle: 'software' }, zufall }, () => {});
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const fehler = [];
async function seite(pfad, w, h, touch = false) {
  const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, locale: 'de-DE' });
  const p = await c.newPage();
  p.on('pageerror', (e) => fehler.push(`${pfad}: ${e.stack}`)); p.on('console', (m) => m.type() === 'error' && fehler.push(`${pfad}: ${m.text()}`));
  p.on('dialog', (d) => d.accept());
  await p.goto(`http://127.0.0.1:${s.port}${pfad}`); return p;
}
const regie = await seite('/regie', 1600, 900), beamer = await seite('/beamer', 1920, 1080);
const tA = await seite(`/tablet?team=A&k=${s.keys.tabletA}`, 1180, 820, true), tB = await seite(`/tablet?team=B&k=${s.keys.tabletB}`, 1180, 820, true);
const mod = await seite(`/moderator?k=${s.keys.moderator}`, 820, 1180);
await tA.click('#start'); await tB.click('#start');
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
let nr = 0;
const foto = async (p, name) => { await warte(350); await p.screenshot({ path: path.join(ziel, `${String(++nr).padStart(2, '0')}-${name}.png`) }); };
const c = (cmd, m = {}) => { s.show.befehl({ cmd, ...m }); };
const leer = async () => { await warte(330); await regie.keyboard.press('Space'); await warte(120); };
const spiel = async (id) => {
  const i = s.show.z.ablauf.findIndex((e) => !e.ergebnis), j = s.show.z.ablauf.findIndex((e) => e.spielId === id);
  const l = s.show.z.ablauf; if (j < 0) l[i] = { spielId: id, ergebnis: null, spieler: null }; else [l[i], l[j]] = [l[j], l[i]];
  c('spiel.waehlen', { index: i });
};

// Vorbereitung über die Oberfläche
await regie.click('text=Teams');
await regie.fill('[data-team=A][data-feld=name]', 'Die Füchse'); await regie.fill('[data-team=A][data-feld=mitglieder]', 'Anna\nBen\nClara\nDavid');
await regie.fill('[data-team=B][data-feld=name]', 'Die Eulen'); await regie.fill('[data-team=B][data-feld=mitglieder]', 'Emil\nFrida\nGreta\nHannes');
await regie.keyboard.press('Tab'); await foto(regie, 'regie-teams');
await foto(beamer, 'beamer-titel');
await regie.click('[data-tafel=geraete]'); await regie.waitForSelector('.geraete svg'); await foto(regie, 'regie-geraete');
await regie.click('[data-tafel=spiele]'); await foto(regie, 'regie-spieleliste');
await regie.uncheck('[data-pool=darts], [data-pool=memory]'); await regie.click('.haupt'); await warte(150);
assert.equal(s.show.z.ablauf.length, 15); assert.ok(!s.show.z.ablauf.some((e) => e.spielId === 'memory'));
await regie.click('[data-tafel=show]'); await leer(); await foto(regie, 'regie-ausgelost'); await foto(beamer, 'beamer-spieleliste');

// 1 Blamieren oder Kassieren, komplett mit Tastatur
await spiel('blamieren-oder-kassieren'); await warte(3800); await foto(beamer, 'beamer-ansage'); await foto(mod, 'moderator-anleitung');
await leer(); await leer(); await leer();
await regie.keyboard.press('a'); await warte(200);
assert.equal(s.buzzer.sieger, 'A'); await foto(beamer, 'beamer-gebuzzert'); await foto(regie, 'regie-gebuzzert'); await foto(tB, 'tablet-zu-spaet'); await foto(mod, 'moderator-frage');
await regie.keyboard.press('r'); await foto(beamer, 'beamer-richtig'); assert.equal(s.show.z.spiel.punkte.A, 1);
c('spiel.beenden', { sieger: 'A' }); await foto(beamer, 'beamer-punktestand');

// 2 Flaggen: Tablet-Buzzer, langsam scharf werdendes Bild
await spiel('flaggen'); await leer(); await leer(); await leer(); await warte(5000); await foto(beamer, 'beamer-flagge-verpixelt'); await foto(tA, 'tablet-buzzer');
await tB.dispatchEvent('#buzzer', 'pointerdown'); await warte(200); assert.equal(s.buzzer.sieger, 'B');
await regie.keyboard.press('f'); await warte(150); assert.deepEqual(s.buzzer.ausgeschlossen, ['B']); await foto(tB, 'tablet-pause');
await regie.keyboard.press('a'); await warte(200); await regie.keyboard.press('r'); await foto(beamer, 'beamer-flagge-geloest'); c('spiel.beenden', { sieger: 'B' });

// 3 Karte
await spiel('naeher-dran-deutschland'); await leer(); await leer(); await leer(); await tA.waitForSelector('#kartenfeld canvas'); await warte(600);
await tA.mouse.click(500, 350); await tB.mouse.click(620, 480); await foto(tA, 'tablet-karte'); await foto(beamer, 'beamer-karte-verdeckt');
await tA.click('[data-abgeben]'); await tB.click('[data-abgeben]'); await foto(tB, 'tablet-eingeloggt'); await leer(); await leer(); await warte(600); await foto(beamer, 'beamer-karte-aufloesung'); await foto(regie, 'regie-karte');
assert.ok(['A', 'B'].includes(s.show.z.spiel.aufgabe.wertung)); c('spiel.beenden', { sieger: 'A' });

// 4 Schätzen mit deutscher Zahleneingabe
await spiel('schaetzen'); await leer(); await leer(); await leer();
await tA.fill('#wert', '1.234,5'); await tB.fill('#wert', '300'); await foto(tA, 'tablet-zahl'); assert.equal(s.show.z.spiel.aufgabe.eingaben.A.wert, 1234.5);
await foto(beamer, 'beamer-schaetzen-offen'); await tA.click('[data-abgeben]'); await tB.click('[data-abgeben]'); await leer(); await leer(); await foto(beamer, 'beamer-schaetzen-geloest'); c('spiel.beenden', { sieger: 'B' });

// 5 Malduell
const strich = async (p, pts) => { const r = await p.locator('.malen canvas').boundingBox(); await p.mouse.move(r.x + pts[0][0] * r.width, r.y + pts[0][1] * r.height); await p.mouse.down(); for (const q of pts.slice(1)) await p.mouse.move(r.x + q[0] * r.width, r.y + q[1] * r.height, { steps: 6 }); await p.mouse.up(); };
const kreis = (x, y, r) => Array.from({ length: 25 }, (_, i) => [x + r * 0.75 * Math.cos(i / 24 * 6.283), y + r * Math.sin(i / 24 * 6.283)]);
await spiel('malduell'); await leer(); await leer(); await leer(); await tA.waitForSelector('.malen canvas');
await strich(tA, kreis(0.3, 0.6, 0.2)); await strich(tA, kreis(0.7, 0.6, 0.2)); await strich(tA, [[0.3, 0.6], [0.45, 0.35], [0.7, 0.6], [0.5, 0.6], [0.45, 0.35]]);
await strich(tB, kreis(0.5, 0.4, 0.25)); await foto(tA, 'tablet-zeichnen');
await tA.click('[data-abgeben]'); await tB.click('[data-abgeben]'); await leer(); await foto(beamer, 'beamer-malduell'); await leer(); await regie.click('text=Punkt: Die Füchse'); await warte(100); assert.equal(s.show.z.spiel.punkte.A, 1); c('spiel.beenden', { sieger: 'A' });

// 6 Montagsmaler live
await spiel('montagsmaler'); await leer(); c('zug.beginnt', { team: 'B' }); await leer(); await tB.waitForSelector('.malen canvas'); await strich(tB, kreis(0.5, 0.5, 0.3)); await strich(tB, [[0.4, 0.4], [0.6, 0.6]]); await foto(beamer, 'beamer-montagsmaler'); await foto(tB, 'tablet-montagsmaler');
assert.ok(!(await beamer.content()).includes(s.show.aufgabeDef().frage)); await regie.keyboard.press('r'); await warte(100); await regie.click('text=Runde beenden'); await leer(); await regie.click('text=Runde beenden'); await warte(100); assert.equal(s.show.z.spiel.sieger, 'B'); await leer();

// 7 Stoppuhr
await spiel('hindernisparcours'); await leer(); await leer(); const dran = s.show.z.spiel.lauf.dran; await warte(1500); await foto(beamer, 'beamer-stoppuhr'); await regie.keyboard.press(dran === 'A' ? 'a' : 'l'); await leer(); await warte(900); await regie.keyboard.press(dran === 'A' ? 'l' : 'a'); await warte(100); await leer(); await foto(beamer, 'beamer-stoppuhr-ergebnis'); await foto(regie, 'regie-stoppuhr'); await leer();

// 8 Isolierung
await spiel('allein-im-kopf'); await leer(); c('zug.beginnt', { team: 'A' }); await leer(); await foto(tB, 'tablet-beschallung'); await foto(beamer, 'beamer-dieselben-fragen'); c('spiel.beenden', { sieger: 'A' });
// Tischspiel, Sperre, Torte, Sieg
await spiel('tischkicker'); await leer(); await regie.click('#spiel .tA button:has-text("+")'); await warte(80); assert.equal(s.show.z.spiel.punkte.A, 1); c('spiel.beenden', { sieger: 'B' });
c('ansicht', { name: 'torte' }); await warte(900); await foto(beamer, 'beamer-torte');
c('buzzer.sperren', { team: 'A', an: true }); c('buzzer.freigeben'); await regie.keyboard.press('a'); await warte(150); assert.equal(s.buzzer.sieger, null); await foto(regie, 'regie-buzzer-gesperrt'); c('buzzer.sperren', { team: 'A', an: false }); c('buzzer.zuruecksetzen');
while (!s.show.uneinholbar()) { const i = s.show.naechsterIndex(); c('ergebnis.setzen', { index: i, sieger: 'A' }); }
await leer(); await foto(beamer, 'beamer-sieger'); await foto(regie, 'regie-ende');

await b.close(); await s.stoppen(); fs.rmSync(tmp, { recursive: true, force: true });
if (fehler.length) { console.error(fehler.join('\n')); process.exit(1); }
console.log(`${nr} Bildschirmfotos in ${ziel}, keine Browserfehler`);
