import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { WebSocket } from 'ws';
import { starte } from '../server/index.js';
import { verzeichnis, warte } from './hilfe.js';

const klient = (port, rolle, k, opt) => new Promise((r) => {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?rolle=${rolle}&k=${k ?? ''}`, opt); const c = { ws, sicht: null, code: null, m: [] };
  ws.on('message', (d) => { const m = JSON.parse(d); if (m.t === 'sicht') c.sicht = m.s; else c.m.push(m); });
  ws.on('error', () => { c.code ??= 'fehler'; r(c); }); ws.on('close', (x) => { c.code ??= x; r(c); }); ws.on('open', () => setTimeout(() => r(c), 80));
});
async function umgebung() {
  const d = verzeichnis([{ id: 'blamieren-oder-kassieren', typ: 'buzzer', inhalte: ['inhalt.json'], aufgaben: [{ frage: 'F', bild: 'angela.svg', antwort: 'A' }] }]);
  fs.writeFileSync(path.join(d, 'blamieren-oder-kassieren', 'angela.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  return starte({ port: 0, spieleListen: [path.join(d, 'spiele.json')], datenPfad: path.join(d, 'daten'), medienPfad: path.join(d, 'medien') }, () => {});
}
test('Server: Schlüssel, Herkunft, Medienadressen und Rollenrechte', async () => {
  const s = await umgebung();
  try {
    assert.equal((await klient(s.port, 'tabletA', 'falsch')).code, 4001);
    assert.equal((await klient(s.port, 'moderator')).code, 4001);
    assert.equal((await klient(s.port, 'regie', '', { headers: { origin: 'http://boese.example' } })).code, 'fehler');
    const regie = await klient(s.port, 'regie'), a = await klient(s.port, 'tabletA', s.keys.tabletA), beamer = await klient(s.port, 'beamer');
    assert.ok(regie.sicht && a.sicht);
    a.ws.send(JSON.stringify({ t: 'cmd', cmd: 'einstellung', anzahl: 1 })); await warte(60);
    assert.equal(s.show.z.anzahl, 15); // Tablets dürfen keine Regiebefehle
    const c = (cmd, x = {}) => regie.ws.send(JSON.stringify({ t: 'cmd', cmd, ...x }));
    c('einstellung', { anzahl: 1 }); c('auslosen'); c('show.starten'); c('spiel.waehlen', { index: 0 }); c('spiel.starten'); c('aufgabe.weiter'); c('buzzer.freigeben'); await warte(100);
    const bild = beamer.sicht.spiel.aufgabe.bild;
    assert.match(bild, /^\/medium\//); assert.doesNotMatch(JSON.stringify(beamer.sicht), /angela/);
    const hole = (p, o) => fetch(`http://127.0.0.1:${s.port}${p}`, o);
    assert.equal((await hole(bild)).headers.get('content-type'), 'image/svg+xml');
    const teil = await hole(bild, { headers: { range: 'bytes=0-3' } }); assert.equal(teil.status, 206); assert.equal(await teil.text(), '<svg');
    for (const p of ['/..%2fserver%2findex.js', '/../package.json', '/daten/schluessel.json', '/medium/x']) assert.equal((await hole(p)).status, 404);
    a.ws.send(JSON.stringify({ t: 'buzz', zeit: Date.now() })); await warte(200);
    assert.equal(regie.sicht.buzzer.sieger, 'A');
    c('gibtsnicht'); await warte(50); assert.match(regie.m.at(-1).text, /Unbekannter Befehl/);
    // Hardware über WLAN
    const hw = new WebSocket(`ws://127.0.0.1:${s.port}/ws?rolle=buzzer&k=${s.keys.buzzer}`); const an = []; hw.on('message', (d) => an.push(JSON.parse(d))); await warte(120);
    assert.ok(an.some((m) => m.type === 'STATE_REQ')); assert.equal(regie.sicht.buzzer.hardware, true);
    hw.close(); await warte(80); assert.equal(regie.sicht.buzzer.hardware, false);
  } finally { await s.stoppen(); }
});
