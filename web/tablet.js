import { Verbindung, setze, esc, $, uhr, timerMs, farben, bildHtml, enthuellen, Zeichenflaeche, zahl } from './gemeinsam.js';
import { Karte } from './karte.js';
import { Ton } from './ton.js';

const team = new URLSearchParams(location.search).get('team') === 'B' ? 'B' : 'A';
document.body.classList.add('t' + team);
const kopf = $('#kopf'), inhalt = $('#inhalt'), ton = new Ton();
let s = null, karte = null, flaeche = null, ops = [], farbe = '#111111', breite = 0.006, wahl = null, pin = null;

const v = new Verbindung('tablet' + team, {
  sicht: (n) => { s = n; farben(n); zeige(); },
  zeichnung: ({ op }) => { if (op.op === 'leeren') ops = []; else ops.push(op); flaeche?.anwenden(op); },
  fehler: (m) => alert(m.text),
});

/** "1.234,5" und "1234.5" werden beide verstanden */
export function leseZahl(t) {
  let x = t.trim().replace(/\s/g, '');
  if (!x) return null;
  if (x.includes(',')) x = x.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(x)) x = x.replace(/\./g, '');
  return /^-?\d*\.?\d+$/.test(x) ? Number(x) : null;
}

$('#start').addEventListener('click', async () => {
  $('#start').hidden = true;
  await ton.wecken(); beschallung();
  document.documentElement.requestFullscreen?.().catch(() => {});
  const wach = () => navigator.wakeLock?.request('screen').catch(() => {});
  wach(); document.addEventListener('visibilitychange', () => { if (!document.hidden) wach(); });
});

function beschallung() { const b = s?.beschallung; if (!b) return; $('#still').hidden = !b.an; ton.rauschen(b.an, b.lautstaerke); }

const warten = () => `<h2>${s.spiel ? esc(s.spiel.titel) : esc(s.teams[team].name)}</h2><p class="leise">${s.spiel ? esc(s.spiel.beschreibung) : 'Gleich geht es weiter.'}</p>`;
const buzzerFeld = () => {
  if (!s.buzzer.software) return '';
  const st = s.buzzer.status[team];
  const text = { scharf: 'BUZZER', gewonnen: 'Du bist dran', gedrueckt: 'Gedrückt', blockiert: 'Zu spät', gesperrt: 'Gesperrt', ausgeschlossen: 'Pause', aus: 'Warten' }[st] ?? '';
  return `<button id="buzzer" data-st="${st}">${text}</button>`;
};
const farbwahl = () => `<div class="reihe">${['#111111', '#d62839', '#1d6fd1', '#2a9d4b', '#f2a900', '#8b5a2b', '#fffdf7'].map((f) => `<button class="farbe ${f === farbe ? 'an' : ''}" data-farbe="${f}" style="background:${f}" aria-label="${f === '#fffdf7' ? 'Radierer' : 'Farbe'}"></button>`).join('')}<button class="neben" data-breite>${breite > 0.01 ? 'Dick' : 'Dünn'}</button><button class="neben" data-op="zurueck">Rückgängig</button><button class="neben" data-op="leeren">Alles löschen</button></div>`;

function eingabe(a) {
  const art = s.spiel.opt.art, e = a.eingaben[team];
  const titel = a.frage ? `<div class="frage">${esc(a.frage)}</div>` : '';
  if (a.stufe) return `${titel}<p class="leise">Auflösung auf der Leinwand</p>`;
  if (e.abgegeben) return `${titel}<div class="fertig">Eingeloggt</div>${typeof e.wert === 'object' || e.wert == null ? '' : `<div class="frage">${esc(typeof e.wert === 'number' ? zahl(e.wert, 6) : e.wert)} ${esc(a.einheit ?? '')}</div>`}`;
  if (!a.offen) return a.gezeigt ? `${titel}<h2>Zeit abgelaufen</h2>` : warten();
  const bild = a.bild ? bildHtml(a, null) : '', los = (t = 'Einloggen') => `<button class="gross" data-abgeben>${t}</button>`;
  if (art === 'zahl') return `${titel}${bild}<div class="reihe"><input class="wert" inputmode="decimal" autocomplete="off" placeholder="Zahl" id="wert">${a.einheit ? `<span class="frage">${esc(a.einheit)}</span>` : ''}</div><p class="leise" id="echo">&nbsp;</p>${los()}`;
  if (art === 'text') return `${titel}${bild}<input class="wert" autocomplete="off" autocapitalize="sentences" maxlength="200" placeholder="Antwort" id="wert">${los()}`;
  if (art === 'auswahl') return `${titel}${bild}<div class="wahl">${a.optionen.map((o, i) => `<button data-wahl="${i}" class="${wahl === o ? 'an' : ''}">${esc(o)}</button>`).join('')}</div>${los()}`;
  if (art === 'karte') return `${titel}<div class="karteplatz"><div id="kartenfeld" style="height:100%"></div><div class="zoom"><button class="neben" data-zoom="1.6">+</button><button class="neben" data-zoom="0.625">−</button></div></div><div class="reihe"><button class="neben" data-pinweg>Zurücksetzen</button>${los()}</div>`;
  return `${titel}<div class="malen"><canvas></canvas></div>${farbwahl()}${los('Abgeben')}`;
}

function nacheinander() {
  const z = s.spiel.zug, a = s.spiel.aufgabe;
  if (!z?.laeuft) return warten();
  if (z.team !== team) return `<h2>Am Zug: ${esc(s.teams[z.team].name)}</h2>`;
  if (!a?.frage) return warten();
  const verboten = a.verboten?.length ? `<p class="verboten">Nicht sagen: ${a.verboten.map(esc).join(', ')}</p>` : '';
  if (s.spiel.opt.darstellung === 'zeichnen') return `<div class="malt"><div class="begriff">${esc(a.frage)}</div></div><div class="malen"><canvas></canvas></div>${farbwahl()}`;
  return `<div class="begriff">${esc(a.frage)}</div>${verboten}`;
}

function bauen() {
  const sp = s.spiel;
  if (!sp || sp.status !== 'laeuft') return s.buzzer.scharf ? buzzerFeld() || warten() : warten();
  const a = sp.aufgabe;
  if (sp.typ === 'eingabe') return a ? eingabe(a) : warten();
  if (sp.typ === 'nacheinander') return nacheinander();
  if (sp.typ === 'stoppuhr') return buzzerFeld() || warten();
  if (sp.typ === 'buzzer') {
    const oben = a?.frage || a?.bild ? `${a.frage ? `<div class="frage">${esc(a.frage)}</div>` : ''}${a.bild ? bildHtml(a, sp.opt.bildeffekt) : ''}${a.hinweise?.length ? `<div>${a.hinweise.map((h) => `<div class="frage">${esc(h)}</div>`).join('')}</div>` : ''}` : '';
    return (oben + buzzerFeld()) || warten();
  }
  return s.buzzer.scharf ? buzzerFeld() || warten() : warten();
}

let letzter = null;
function zeige() {
  const a = s.spiel?.aufgabe, k = a?.schluessel ?? null;
  if (k !== letzter) { letzter = k; pin = a?.eingaben?.[team]?.wert?.lat != null ? a.eingaben[team].wert : null; wahl = typeof a?.eingaben?.[team]?.wert === 'string' ? a.eingaben[team].wert : null; inhalt.__html = null; }
  setze(kopf, `<span>${esc(s.teams[team].name)}</span><span class="zeit" data-zeit></span>`);
  if (setze(inhalt, bauen())) {
    karte?.weg(); karte = null; flaeche = null;
    const kf = $('#kartenfeld');
    if (kf) { karte = new Karte(kf, s.spiel.opt.region, { beiPin: (p) => { pin = p; nadel(); v.sende({ t: 'entwurf', wert: p }); } }); nadel(); }
    const c = $('.malen canvas');
    if (c) { flaeche = new Zeichenflaeche(c); for (const o of ops) flaeche.anwenden(o); stift(c); }
    const w = $('#wert'), alt = a?.eingaben?.[team]?.wert;
    if (w) { if (alt != null) w.value = typeof alt === 'number' ? String(alt).replace('.', ',') : alt; w.focus({ preventScroll: true }); }
  }
  beschallung(); knopf();
}
const nadel = () => { karte?.setzen(pin ? [{ ...pin, farbe: s.teams[team].farbe }] : [], null); knopf(); };
function knopf() {
  const b = $('[data-abgeben]'); if (!b) return;
  const art = s.spiel.opt.art, w = $('#wert')?.value ?? '';
  b.disabled = art === 'zahl' ? leseZahl(w) == null : art === 'text' ? !w.trim() : art === 'auswahl' ? wahl == null : art === 'karte' ? !pin : false;
}

/* ---------- Bedienung ---------- */
inhalt.addEventListener('input', (e) => {
  if (e.target.id !== 'wert') return;
  if (s.spiel.opt.art === 'zahl') { const n = leseZahl(e.target.value); $('#echo').textContent = n == null ? (e.target.value ? 'Bitte nur eine Zahl eingeben' : '\u00a0') : `= ${zahl(n, 6)}`; v.sende({ t: 'entwurf', wert: n }); }
  else v.sende({ t: 'entwurf', wert: e.target.value });
  knopf();
});
inhalt.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if ('abgeben' in b.dataset) { stiftSenden(); v.sende({ t: 'abgeben' }); }
  else if (b.dataset.wahl) { wahl = s.spiel.aufgabe.optionen[+b.dataset.wahl]; v.sende({ t: 'entwurf', wert: wahl }); zeige(); }
  else if (b.dataset.zoom) karte.zoom(+b.dataset.zoom);
  else if ('pinweg' in b.dataset) { pin = null; nadel(); v.sende({ t: 'entwurf', wert: null }); karte.bewegt = false; karte.einpassen(); karte.malen(); }
  else if (b.dataset.farbe) { farbe = b.dataset.farbe; for (const x of inhalt.querySelectorAll('.farbe')) x.classList.toggle('an', x === b); }
  else if ('breite' in b.dataset) { breite = breite > 0.01 ? 0.006 : 0.022; b.textContent = breite > 0.01 ? 'Dick' : 'Dünn'; }
  else if (b.dataset.op) { stiftSenden(); const op = { op: b.dataset.op }; anwenden(op); v.sende({ t: 'zeichnung', op }); }
});
// Buzzer reagiert beim Berühren, nicht erst beim Loslassen
inhalt.addEventListener('pointerdown', (e) => { if (e.target.id === 'buzzer') { v.sende({ t: 'buzz', zeit: v.jetzt() }); navigator.vibrate?.(60); } });
document.addEventListener('contextmenu', (e) => e.preventDefault());

let puffer = [];
const anwenden = (op) => { if (op.op === 'leeren') ops = []; else ops.push(op); flaeche?.anwenden(op); };
function stiftSenden() { if (puffer.length) { v.sende({ t: 'zeichnung', op: { op: 'punkte', p: puffer } }); puffer = []; } }
setInterval(stiftSenden, 60);
function stift(c) {
  let aktiv = null;
  const ort = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height].map((n) => Math.round(Math.min(1, Math.max(0, n)) * 1e4) / 1e4); };
  c.addEventListener('pointerdown', (e) => {
    if (aktiv !== null) return; aktiv = e.pointerId; c.setPointerCapture(e.pointerId); stiftSenden();
    const op = { op: 'start', f: farbe, b: farbe === '#fffdf7' ? 0.04 : breite, p: ort(e) }; anwenden(op); v.sende({ t: 'zeichnung', op });
  });
  c.addEventListener('pointermove', (e) => { if (e.pointerId !== aktiv) return; const l = e.getCoalescedEvents?.() ?? []; const p = (l.length ? l : [e]).flatMap(ort); anwenden({ op: 'punkte', p }); puffer.push(...p); });
  const ende = (e) => { if (e.pointerId === aktiv) { aktiv = null; stiftSenden(); } };
  c.addEventListener('pointerup', ende); c.addEventListener('pointercancel', ende);
}

(function bild() {
  requestAnimationFrame(bild);
  if (!s) return;
  const jetzt = v.jetzt(), z = $('[data-zeit]', kopf), b = s.buzzer;
  const ms = !s.timer && b.scharf && b.dauerMs && b.t0 ? b.t0 + b.dauerMs - jetzt : timerMs(s.timer, jetzt);
  if (z) { z.textContent = ms == null ? '' : s.timer?.richtung === 'auf' ? uhr(Math.floor(ms / 1000) * 1000) : uhr(ms); z.classList.toggle('eilig', ms != null && s.timer?.richtung !== 'auf' && ms < 10000); }
  enthuellen(inhalt, s, jetzt);
})();
