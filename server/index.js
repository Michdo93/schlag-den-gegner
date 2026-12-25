import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import QRCode from 'qrcode';
import { ladeSpiele } from './spiele.js';
import { BuzzerZentrale, seriellVerbinden } from './buzzer.js';
import { Show } from './show.js';
import { sicht } from './sichten.js';

const HEIM = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(HEIM, 'web');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.opus': 'audio/ogg', '.m4a': 'audio/mp4', '.wav': 'audio/wav', '.flac': 'audio/flac', '.mp4': 'video/mp4', '.webm': 'video/webm',
};
const SEITEN = { '/': 'index.html', '/regie': 'regie.html', '/beamer': 'beamer.html', '/tablet': 'tablet.html', '/moderator': 'moderator.html' };
const ROLLEN = ['regie', 'beamer', 'tabletA', 'tabletB', 'moderator', 'buzzer'];

function schreibeJson(datei, daten) {
  const tmp = `${datei}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(daten, null, 1));
  fs.renameSync(tmp, datei); // nie eine halbe Datei, auch bei Stromausfall
}
function liesJson(datei, ersatz) {
  try { return JSON.parse(fs.readFileSync(datei, 'utf8')); }
  catch (e) {
    if (e.code !== 'ENOENT') { fs.renameSync(datei, `${datei}.defekt`); console.error(`${datei} war beschädigt und liegt jetzt als .defekt daneben.`); }
    return ersatz;
  }
}

export function starte(konfiguration = {}, log = console.log) {
  const vorgabe = JSON.parse(fs.readFileSync(path.join(HEIM, 'konfiguration.beispiel.json'), 'utf8'));
  const k = { ...vorgabe, ...konfiguration, buzzer: { ...vorgabe.buzzer, ...konfiguration.buzzer } };
  const pfad = (p) => path.resolve(HEIM, p);
  const daten = pfad(k.datenPfad), medien = pfad(k.medienPfad);
  fs.mkdirSync(daten, { recursive: true });
  fs.mkdirSync(medien, { recursive: true });

  const listen = k.spieleListen.map(pfad);
  const { spiele, meldungen } = ladeSpiele(listen.filter((l, i) => i === 0 || fs.existsSync(l)), medien);
  let warnungen = meldungen;

  const buzzer = new BuzzerZentrale({ quelle: k.buzzer.quelle });
  const D = { show: path.join(daten, 'show.json'), verlauf: path.join(daten, 'verlauf.json'), keys: path.join(daten, 'schluessel.json') };
  const verlauf = liesJson(D.verlauf, {});
  const show = new Show({ spiele, buzzer, zustand: liesJson(D.show, undefined), verlauf, ...(k.zufall ? { zufall: k.zufall } : {}) });
  if (show.z.spiel && !show.def) show.z.spiel = null;

  // Jede Rolle hat einen eigenen Schlüssel, damit niemand vom Handy aus Lösungen liest oder mitbuzzert
  const keys = liesJson(D.keys, {});
  for (const r of ROLLEN) keys[r] ??= randomBytes(6).toString('base64url');
  schreibeJson(D.keys, keys);

  /* ---------- Medien unter zufälligen Adressen: Dateinamen verraten oft die Lösung ---------- */
  const zuMarke = new Map(), vonMarke = new Map();
  const medienUrl = (datei) => {
    if (!zuMarke.has(datei)) { const m = randomBytes(9).toString('base64url'); zuMarke.set(datei, m); vonMarke.set(m, datei); }
    return `/medium/${zuMarke.get(datei)}`;
  };

  function sende(req, res, datei, cache = 'no-cache') {
    fs.stat(datei, (e, st) => {
      if (e || !st.isFile()) { res.writeHead(404); return res.end('Nicht gefunden'); }
      const kopf = { 'Content-Type': MIME[path.extname(datei).toLowerCase()] ?? 'application/octet-stream', 'Cache-Control': cache, 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff' };
      if (path.extname(datei).toLowerCase() === '.svg') kopf['Content-Security-Policy'] = "default-src 'none'; style-src 'unsafe-inline'; img-src data:";
      const b = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
      let von = 0, bis = st.size - 1, status = 200;
      if (b && (b[1] || b[2])) {
        von = b[1] ? +b[1] : Math.max(0, st.size - +b[2]);
        if (b[1] && b[2]) bis = Math.min(bis, +b[2]);
        if (von > bis) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
        status = 206; kopf['Content-Range'] = `bytes ${von}-${bis}/${st.size}`;
      }
      kopf['Content-Length'] = st.size ? bis - von + 1 : 0;
      res.writeHead(status, kopf);
      if (req.method === 'HEAD' || !st.size) return res.end();
      fs.createReadStream(datei, { start: von, end: bis }).on('error', () => res.destroy()).pipe(res);
    });
  }

  const server = http.createServer((req, res) => {
    let p;
    try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400); return res.end(); }
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); return res.end(); }
    if (p.startsWith('/medium/')) {
      const d = vonMarke.get(p.slice(8));
      if (!d) { res.writeHead(404); return res.end(); }
      return sende(req, res, d, 'private, max-age=86400');
    }
    const datei = path.join(WEB, SEITEN[p] ?? path.normalize(p));
    if (!datei.startsWith(WEB + path.sep)) { res.writeHead(404); return res.end(); }
    sende(req, res, datei);
  });

  /* ---------- WebSocket ---------- */
  const wss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });
  const lokal = (req) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
  const gleich = (a, b) => { const x = Buffer.from(String(a ?? '')), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

  server.on('upgrade', (req, socket, kopf) => {
    const u = new URL(req.url, 'http://x');
    const rolle = u.searchParams.get('rolle');
    const nein = (code) => { socket.end(`HTTP/1.1 ${code}\r\nConnection: close\r\n\r\n`); };
    // Fremde Webseiten im Browser des Laptops dürfen die Regie nicht fernsteuern
    if (req.headers.origin) { try { if (new URL(req.headers.origin).host !== req.headers.host) return nein('403 Forbidden'); } catch { return nein('403 Forbidden'); } }
    if (u.pathname !== '/ws' || !ROLLEN.includes(rolle)) return nein('404 Not Found');
    const ok = gleich(u.searchParams.get('k'), keys[rolle]) || (['regie', 'beamer'].includes(rolle) && lokal(req));
    wss.handleUpgrade(req, socket, kopf, (ws) => {
      if (!ok) return ws.close(4001, 'Schluessel');
      ws.rolle = rolle; ws.vorschau = u.searchParams.has('vorschau');
      wss.emit('connection', ws, req);
    });
  });

  const alle = (rollen, o) => { const t = JSON.stringify(o); for (const c of wss.clients) if (rollen.includes(c.rolle) && c.readyState === 1) c.send(t); };
  const verbunden = () => { const n = {}; for (const c of wss.clients) if (c.rolle && !c.vorschau) n[c.rolle] = (n[c.rolle] ?? 0) + 1; return n; };

  let geplant = false, speichern = null;
  function verteilen() {
    if (geplant) return;
    geplant = true;
    setImmediate(() => {
      geplant = false;
      const text = {};
      for (const c of wss.clients) {
        if (c.readyState !== 1 || !c.rolle || c.rolle === 'buzzer') continue;
        text[c.rolle] ??= JSON.stringify({ t: 'sicht', s: { ...sicht(show, c.rolle, medienUrl), ...(c.rolle === 'regie' ? { verbunden: verbunden(), warnungen, tasten: k.buzzer.tasten } : {}) } });
        if (c.letzte !== text[c.rolle]) { c.letzte = text[c.rolle]; c.send(text[c.rolle]); }
      }
    });
    speichern ??= setTimeout(sichern, 250);
  }
  function sichern() { clearTimeout(speichern); speichern = null; schreibeJson(D.show, show.fuerSpeicher()); }

  show.on('aenderung', verteilen);
  show.on('ton', (name) => alle(['beamer', 'regie'], { t: 'ton', name }));
  show.on('verlauf', () => schreibeJson(D.verlauf, verlauf));
  show.on('zeichnungNeu', () => alle(['beamer', 'regie', 'tabletA', 'tabletB'], { t: 'zeichnung', op: { op: 'leeren' } }));

  const adressen = () => (k.adresse ? [k.adresse] : Object.values(os.networkInterfaces()).flat().filter((i) => i.family === 'IPv4' && !i.internal).map((i) => i.address));
  async function geraete(wahl) {
    const liste = adressen(), host = liste.includes(wahl) ? wahl : liste[0] ?? 'localhost', port = server.address().port;
    const url = (p, r) => `http://${host}:${port}${p}${p.includes('?') ? '&' : '?'}k=${keys[r]}`;
    const g = [['tabletA', 'Tablet Team A', '/tablet?team=A'], ['tabletB', 'Tablet Team B', '/tablet?team=B'], ['moderator', 'Moderator', '/moderator'], ['regie', 'Regie auf anderem Gerät', '/regie']];
    return { t: 'geraete', adressen: liste, host, liste: await Promise.all(g.map(async ([rolle, text, p]) => ({ rolle, text, url: url(p, rolle), qr: await QRCode.toString(url(p, rolle), { type: 'svg', margin: 1 }) }))), buzzer: `ws://${host}:${port}/ws?rolle=buzzer&k=${keys.buzzer}` };
  }

  wss.on('connection', (ws) => {
    const { rolle } = ws, team = rolle === 'tabletA' ? 'A' : rolle === 'tabletB' ? 'B' : null;
    ws.lebt = true;
    ws.on('pong', () => { ws.lebt = true; });
    ws.on('error', () => {});
    if (rolle === 'buzzer') {
      const leitung = { senden: (s) => ws.readyState === 1 && ws.send(s), schliessen: () => ws.close() };
      buzzer.verbinden(leitung);
      ws.on('message', (d) => { for (const z of d.toString().split('\n')) if (z) buzzer.nachricht(z); });
      ws.on('close', () => { buzzer.trennen(leitung); verteilen(); });
      return verteilen();
    }
    ws.on('close', verteilen);
    ws.on('message', async (roh) => {
      let m;
      try { m = JSON.parse(roh); } catch { return; }
      try {
        if (m.t === 'ping') return ws.send(JSON.stringify({ t: 'pong', c: m.c, s: Date.now() }));
        if (rolle === 'regie') {
          if (m.t === 'cmd') show.befehl(m);
          else if (m.t === 'buzz') buzzer.druck(m.team, m.zeit);
          else if (m.t === 'geraete') ws.send(JSON.stringify(await geraete(m.adresse)));
          else if (m.t === 'neuladen') {
            if (show.z.phase !== 'vorbereitung') throw new Error('Spiele lassen sich nur vor dem Start neu einlesen.');
            const neu = ladeSpiele(listen.filter((l, i) => i === 0 || fs.existsSync(l)), medien);
            spiele.clear(); for (const [i, s] of neu.spiele) spiele.set(i, s);
            show.z.ablauf = show.z.ablauf.every((e) => spiele.get(e.spielId)?.bereit) ? show.z.ablauf : [];
            warnungen = neu.meldungen; verteilen();
          }
        } else if (team) {
          if (m.t === 'entwurf') show.entwurf(team, m.wert);
          else if (m.t === 'abgeben') show.abgeben(team);
          else if (m.t === 'buzz') buzzer.druck(team, m.zeit);
          else if (m.t === 'zeichnung') {
            const op = show.zeichnen(team, m.op ?? {});
            if (op && show.zeichnungLive()) alle(['beamer', 'regie'], { t: 'zeichnung', op });
          }
        }
      } catch (e) { if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'fehler', text: e.message })); }
    });
    // Nach einem Neuladen die bisherige Zeichnung wiederherstellen
    const z = team ? show.zeichnung[team] : show.zeichnungLive() ? show.zeichnung[show.z.spiel.zug?.team ?? 'A'] : null;
    if (z?.length) ws.send(JSON.stringify({ t: 'zeichnung', op: { op: 'alles', striche: z } }));
    verteilen();
  });

  const puls = setInterval(() => { for (const c of wss.clients) { if (!c.lebt) { c.terminate(); continue; } c.lebt = false; c.ping(); } }, 5000);

  if (k.buzzer.seriell) seriellVerbinden(buzzer, k.buzzer.seriell, k.buzzer.baud, log);

  return new Promise((fertig, fehler) => {
    server.once('error', fehler);
    server.listen(k.port, () => {
      const port = server.address().port;
      fertig({
        port, show, buzzer, keys, spiele, meldungen,
        stoppen: () => new Promise((r) => { clearInterval(puls); if (speichern) sichern(); show.timerAus(); buzzer.zuruecksetzen(); for (const c of wss.clients) c.terminate(); clearTimeout(speichern); speichern = 1; server.close(r); server.closeAllConnections(); }),
      });
    });
  });
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const datei = path.join(HEIM, 'konfiguration.json');
  let k = {};
  if (fs.existsSync(datei)) { try { k = JSON.parse(fs.readFileSync(datei, 'utf8')); } catch (e) { console.error(`konfiguration.json ist kein gültiges JSON: ${e.message}`); process.exit(1); } }
  starte(k).then((s) => {
    for (const m of s.meldungen) console.log(`  ! ${m}`);
    console.log(`\n  Schlag den Gegner – ${[...s.spiele.values()].filter((x) => x.bereit).length} von ${s.spiele.size} Spielen bereit\n  Regie:  http://localhost:${s.port}/regie\n  Beenden mit Strg+C\n`);
    for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => s.stoppen().then(() => process.exit(0)));
  }).catch((e) => { console.error(e.code === 'EADDRINUSE' ? 'Der Port ist belegt – läuft das Programm schon?' : e); process.exit(1); });
}
