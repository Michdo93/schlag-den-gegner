// Baut die Offline-Karten aus Natural Earth (gemeinfrei, naturalearthdata.com).
// Aufruf: node werkzeuge/karten-bauen.mjs <Ordner mit ne_*.json> web/karten
import fs from 'node:fs';
import path from 'node:path';
const [, , quelle, ziel] = process.argv;
const lies = (n) => JSON.parse(fs.readFileSync(path.join(quelle, `${n}.json`), 'utf8')).features;

function vereinfachen(p, eps) { // Douglas-Peucker, iterativ
  if (p.length < 5) return p;
  const n = p.length, behalten = new Uint8Array(n); behalten[0] = behalten[n - 1] = 1;
  const mitte = n >> 1; behalten[mitte] = 1;
  const stapel = [[0, mitte], [mitte, n - 1]];
  while (stapel.length) {
    const [a, b] = stapel.pop(); let max = 0, idx = -1;
    const [ax, ay] = p[a], dx = p[b][0] - ax, dy = p[b][1] - ay, l = Math.hypot(dx, dy);
    for (let i = a + 1; i < b; i++) {
      const d = l ? Math.abs(dy * (p[i][0] - ax) - dx * (p[i][1] - ay)) / l : Math.hypot(p[i][0] - ax, p[i][1] - ay);
      if (d > max) { max = d; idx = i; }
    }
    if (max > eps) { behalten[idx] = 1; stapel.push([a, idx], [idx, b]); }
  }
  return p.filter((_, i) => behalten[i]);
}
const polygone = (g) => (!g ? [] : g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []);
const linien = (g) => (!g ? [] : g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []);
const rund = (st) => (r) => { const f = 10 ** st; return r.flatMap(([x, y]) => [Math.round(x * f) / f, Math.round(y * f) / f]); };
const ragtRein = (r, [w, s, o, n]) => { let a = 999, b = 999, c = -999, d = -999; for (const [x, y] of r) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, y); d = Math.max(d, y); } return c > w && a < o && d > s && b < n; };
const ringe = (features, eps, st, box) => features.flatMap((f) => polygone(f.geometry).flat()).filter((r) => !box || ragtRein(r, box)).map((r) => vereinfachen(r, eps)).filter((r) => r.length > 3).map(rund(st));

const laender50 = lies('ne_50m_admin_0_countries'), laender10 = lies('ne_10m_admin_0_countries');
const schreibe = (n, o) => { const f = path.join(ziel, `${n}.json`); fs.writeFileSync(f, JSON.stringify(o)); console.log(n, Math.round(fs.statSync(f).size / 1024) + ' KB'); };
schreibe('welt', { rahmen: [-170, -56, 180, 78], flaechen: ringe(laender50.filter((f) => f.properties.NAME !== 'Antarctica'), 0.06, 2), grenzen: [], fluesse: [] });
const eu = [-30, 30, 50, 73];
schreibe('europa', { rahmen: [-12, 34.5, 42, 70], flaechen: ringe(laender10, 0.02, 2, eu), grenzen: [], fluesse: [] });
const de = [2, 45, 19, 57];
const bl = lies('ne_10m_admin_1_states_provinces').filter((f) => f.properties.iso_a2 === 'DE');
const namen = new Set(['Rhine', 'Rhein', 'Elbe', 'Danube', 'Donau', 'Main', 'Weser', 'Oder', 'Mosel', 'Moselle', 'Neckar', 'Ems', 'Saale', 'Isar', 'Inn', 'Spree', 'Havel', 'Werra', 'Fulda', 'Lech']);
const fl = lies('ne_10m_rivers_lake_centerlines').filter((f) => namen.has(f.properties.name) || namen.has(f.properties.name_de));
schreibe('deutschland', {
  rahmen: [5.4, 47.1, 15.6, 55.2], flaechen: ringe(laender10.filter((f) => f.properties.ADMIN !== 'Germany'), 0.02, 2, [-12, 36, 42, 66]), umriss: ringe(laender10.filter((f) => f.properties.ADMIN === 'Germany'), 0.006, 3), grenzen: ringe(bl, 0.006, 3),
  fluesse: fl.flatMap((f) => linien(f.geometry)).filter((l) => ragtRein(l, de)).map((l) => vereinfachen(l, 0.006)).map(rund(3)),
});
