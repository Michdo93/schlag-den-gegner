import { Verbindung, setze, esc, $, uhr, timerMs, farben, zahl } from './gemeinsam.js';
import { anleitungHtml } from './text.js';
let s = null;
const v = new Verbindung('moderator', { sicht: (n) => { s = n; farben(n); zeige(); } });
const T = (t) => esc(s.teams[t].name);
function zeige() {
  const sp = s.spiel, a = sp?.aufgabe, p = sp?.status === 'laeuft' ? sp.punkte : s.punkte;
  setze($('#kopf'), `<span class="tA">${T('A')} ${p.A}</span><span data-zeit class="zahl"></span><span class="tB">${p.B} ${T('B')}</span>`);
  const teile = [];
  if (s.buzzer.sieger && !a?.aufgeloest) teile.push(`<div class="dran t${s.buzzer.sieger}">Antwort: ${T(s.buzzer.sieger)}${s.buzzer.treffer[0]?.ms != null ? ` (${uhr(s.buzzer.treffer[0].ms, true)} s)` : ''}</div>`);
  if (sp?.zug?.laeuft) teile.push(`<div class="dran t${sp.zug.team}">Am Zug: ${T(sp.zug.team)}, ${sp.zug.richtig} richtig</div>`);
  if (sp?.isolierung && sp.status !== 'entschieden' && !sp.zuege.length) teile.push('<section class="warn">Das wartende Team setzt Kopfhörer und Maske auf, bevor es losgeht.</section>');
  if (!sp) teile.push(`<section><h3>Als Nächstes</h3><h2>${esc(s.ablauf.find((e) => !e.ergebnis)?.titel ?? 'Siegerehrung')}</h2></section>`);
  else teile.push(`<section><h3>Spiel ${sp.nr}, ${sp.nr} ${sp.nr === 1 ? 'Punkt' : 'Punkte'}${sp.siegpunkte ? `, gespielt bis ${sp.siegpunkte}` : ''}</h3><h2>${esc(sp.titel)}</h2>${sp.spieler?.A.length || sp.spieler?.B.length ? `<div>${esc(sp.spieler.A.join(', ') || s.teams.A.name)} gegen ${esc(sp.spieler.B.join(', ') || s.teams.B.name)}</div>` : ''}</section>`);
  if (a) teile.push(`<section><h3>Aufgabe ${a.nr}${a.kategorie ? `, ${esc(a.kategorie)}` : ''}</h3>${a.frage ? `<div class="frage">${esc(a.frage)}</div>` : ''}${a.bild ? `<img src="${esc(a.bild)}" alt="">` : ''}${a.optionen ? `<ul>${a.optionen.map((o) => `<li>${esc(o)}</li>`).join('')}</ul>` : ''}${a.verboten?.length ? `<div>Verboten: ${a.verboten.map(esc).join(', ')}</div>` : ''}${a.antwort != null ? `<div class="antwort">${esc(typeof a.antwort === 'number' ? zahl(a.antwort) : a.antwort)} ${esc(a.einheit ?? '')}</div>` : ''}${a.info ? `<div class="leise">${esc(a.info)}</div>` : ''}${a.hinweise?.length ? `<h3>Hinweise</h3><ul>${a.hinweise.map((h, i) => `<li class="${i < a.hinweiseGezeigt ? '' : 'leise'}">${esc(h)}</li>`).join('')}</ul>` : ''}</section>`);
  if (s.vorschau && sp?.status === 'laeuft') teile.push(`<section class="leise"><h3>Danach</h3>${esc(s.vorschau.frage ?? '')} ${s.vorschau.antwort != null ? `→ ${esc(s.vorschau.antwort)}` : ''}</section>`);
  if (sp) teile.push(`<section>${s.material?.length ? `<h3>Material</h3><p>${s.material.map(esc).join(', ')}</p>` : ''}${anleitungHtml(s.anleitung)}</section>`);
  setze($('#inhalt'), teile.join(''));
}
setInterval(() => { const z = $('[data-zeit]'); if (!s || !z) return; const ms = timerMs(s.timer, v.jetzt()); z.textContent = ms == null ? '' : uhr(ms); }, 200);
