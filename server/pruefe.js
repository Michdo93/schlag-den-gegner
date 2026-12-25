// Prüft eine Spieleliste: npm run pruefe -- ../schlag-den-gegner-spiele/spiele.json
import fs from 'node:fs';
import path from 'node:path';
import { ladeSpiele } from './spiele.js';
import { PFLICHTSPIEL } from './losen.js';

const listen = process.argv.slice(2);
if (!listen.length) { console.error('Aufruf: npm run pruefe -- <spiele.json> [...]'); process.exit(2); }
const { spiele, meldungen } = ladeSpiele(listen.map((l) => path.resolve(l)), null);
for (const l of listen) {
  // Ordner, die niemand in die Liste eingetragen hat
  const wurzel = path.join(path.dirname(path.resolve(l)), 'spiele');
  if (!fs.existsSync(wurzel)) continue;
  for (const o of fs.readdirSync(wurzel)) {
    if (fs.existsSync(path.join(wurzel, o, 'spiel.json')) && !spiele.has(o)) meldungen.push(`Ordner "${o}" steht nicht in ${path.basename(l)}`);
  }
}
for (const s of spiele.values()) {
  console.log(`${s.fehler.length ? '✗' : s.bereit ? '✓' : '○'} ${s.id.padEnd(30)} ${s.typ.padEnd(13)} ${s.aufgaben.length ? s.aufgaben.length + ' Aufgaben' : s.hinweis}`);
}
console.log(`\n${spiele.size} Spiele, davon ${[...spiele.values()].filter((s) => s.bereit).length} sofort spielbereit (○ = eigene Medien nötig)`);
if (!spiele.has(PFLICHTSPIEL)) console.log(`Hinweis: Pflichtspiel "${PFLICHTSPIEL}" ist in dieser Liste nicht enthalten.`);
if (meldungen.length) { console.error('\nFehler:\n- ' + meldungen.join('\n- ')); process.exit(1); }
