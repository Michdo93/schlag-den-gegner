import { Verbindung, setze, esc, $, uhr, timerMs, farben, bildHtml, enthuellen, Zeichenflaeche, zahl, TEAMS } from './gemeinsam.js';
import { Karte } from './karte.js';
import { Ton } from './ton.js';

const vorschau = new URLSearchParams(location.search).has('vorschau');
const buehne = $('#buehne'), leiste = $('#leiste'), video = $('#video'), ton = new Ton();
let s = null, karte = null, flaeche = null, letzterBefehl = null, strichPuffer = [], trommel = null;

const v = new Verbindung('beamer', {
  sicht: (n) => { s = n; farben(n); zeige(); medien(); },
  ton: (m) => { if (!vorschau) ton.klang(m.name); },
  zeichnung: ({ op }) => {
    if (op.op === 'leeren') strichPuffer = []; else strichPuffer.push(op);
    flaeche?.anwenden(op);
  },
});
if (!vorschau) {
  const knopf = $('#ton');
  ton.wecken(); setTimeout(() => { knopf.hidden = ton.wach; }, 400);
  document.addEventListener('click', async () => { await ton.wecken(); knopf.hidden = true; document.documentElement.requestFullscreen?.().catch(() => {}); });
}

const T = (t) => esc(s.teams[t].name);
const lang = (x, n = 90) => (String(x ?? '').length > n ? ' lang' : '');

const ansichten = {
  start: () => `<h1>Schlag den Gegner</h1><div class="duell"><span class="tA">${T('A')}</span><small>gegen</small><span class="tB">${T('B')}</span></div>`,
  ablauf: () => `<div class="kacheln ${s.ablauf.length > 20 ? 'viele' : ''}">${s.ablauf.map((e) => `<div class="kachel ${e.ergebnis ?? ''} ${e.titel ? '' : 'zu'} ${s.spiel?.nr === e.nr ? 'jetzt' : ''}"><b class="zahl">${e.nr}</b><span>${esc(e.titel ?? '?')}</span></div>`).join('')}</div>`,
  stand: () => {
    const ziel = (s.punkte.A + s.punkte.B + s.offen) || 1;
    const ruf = s.uneinholbar ? `Nicht mehr einzuholen: ${T(s.uneinholbar)}` : s.matchball.length === 1 ? `Matchball für ${T(s.matchball[0])}` : s.matchball.length ? 'Matchball für beide' : '';
    return `<div class="stand">${TEAMS.map((t) => `<div class="t${t}"><h2>${T(t)}</h2><div class="gross">${s.punkte[t]}</div></div>`).join('')}</div>
      <div class="balken"><i class="tA" style="width:${(s.punkte.A / ziel) * 100}%"></i><i class="tB" style="width:${(s.punkte.B / ziel) * 100}%"></i></div>${ruf ? `<div class="ruf">${ruf}</div>` : ''}`;
  },
  torte: () => {
    const g = s.punkte.A + s.punkte.B + s.offen || 1, u = 2 * Math.PI * 70;
    const bogen = (n, vor, f) => `<circle r="70" cx="100" cy="100" fill="none" stroke="${f}" stroke-width="56" stroke-dasharray="${(n / g) * u} ${u}" stroke-dashoffset="${-(vor / g) * u}" transform="rotate(-90 100 100)"/>`;
    return `<div class="torte"><svg viewBox="0 0 200 200">${bogen(g, 0, '#292c44')}${bogen(s.punkte.A, 0, 'var(--a)')}${bogen(s.punkte.B, g - s.punkte.B, 'var(--b)')}</svg>
      <div class="legende"><div class="tA"><b class="zahl">${s.punkte.A}</b>${T('A')}</div><div class="tB"><b class="zahl">${s.punkte.B}</b>${T('B')}</div><div><b class="zahl">${s.offen}</b>noch zu vergeben</div></div></div>`;
  },
  sieger: () => (s.gesamtsieger ? `<div class="sieger t${s.gesamtsieger}"><p class="rolle">Der Abend geht an</p><h1>${T(s.gesamtsieger)}</h1><h2 class="zahl">${s.punkte.A} : ${s.punkte.B}</h2></div>` : ansichten.stand()),
  schwarz: () => '',
  spiel: () => (!s.spiel ? ansichten.stand() : s.spiel.status === 'intro' ? intro() : (spiele[s.spiel.typ] ?? spiele.manuell)()),
};

function besetzung() {
  const p = s.spiel.spieler ?? { A: [], B: [] };
  const n = (t) => esc(p[t].join(' & ') || s.teams[t].name);
  return `<div class="duell"><span class="tA">${n('A')}</span><small>gegen</small><span class="tB">${n('B')}</span></div>`;
}
const intro = () => `<div class="nr">Spiel ${s.spiel.nr}</div><div class="trommel"><h1 id="los">&nbsp;</h1></div><p class="beschr erscheint">${esc(s.spiel.beschreibung)}</p><div class="erscheint">${besetzung()}</div>`;
function lostrommel() {
  const el = $('#los'), titel = s.spiel.titel, marke = `${s.spiel.nr}-${s.spiel.id}`;
  if (!el || trommel === marke) { if (el) { el.textContent = titel; el.style.setProperty('--n', Math.max(14, titel.length * 0.62)); } return; }
  trommel = marke;
  const liste = s.lostrommel?.length ? s.lostrommel : [titel];
  let i = 0;
  const dreh = () => {
    if (!el.isConnected) return;
    const ende = i >= 24, t = ende ? titel : liste[Math.floor(Math.random() * liste.length)];
    el.textContent = t; el.style.setProperty('--n', Math.max(14, t.length * 0.62));
    if (!ende) setTimeout(dreh, 45 + 1.15 ** i++ * 8);
  };
  dreh();
}

const zeitFeld = (gross = false) => `<div class="zeit ${gross ? 'riesig' : ''}" data-zeit></div>`;
const ruft = (t, ms) => `<div class="ruft t${t}">${T(t)}${ms != null ? `<small class="zahl">nach ${uhr(ms, true)} s</small>` : ''}</div>`;
const frage = (a) => (a.frage ? `<div class="frage${lang(a.frage)}">${esc(a.frage)}</div>` : '');
const hinweise = (a) => (a.hinweise?.length ? `<ul class="hinweise">${a.hinweise.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : '');
const loesung = (a) => (a.aufgeloest && a.antwort != null ? `<div class="antwort${lang(a.antwort, 40)}">${esc(typeof a.antwort === 'number' ? zahl(a.antwort) : a.antwort)}${a.einheit ? ` ${esc(a.einheit)}` : ''}</div>${a.info ? `<p class="info">${esc(a.info)}</p>` : ''}${a.nachweis ? `<p class="info">${esc(a.nachweis)}</p>` : ''}` : '');

const spiele = {
  manuell: () => `<h1>${esc(s.spiel.titel)}</h1>${besetzung()}${s.timer ? zeitFeld(true) : ''}`,
  buzzer: () => {
    const a = s.spiel.aufgabe, b = s.buzzer;
    if (!a) return `<h1>${esc(s.spiel.titel)}</h1>${besetzung()}`;
    const teile = [frage(a), a.bild ? bildHtml(a, s.spiel.opt.bildeffekt) : '', hinweise(a)];
    if (!teile.some(Boolean) && !a.video) teile.push(`<h2>${esc(s.spiel.titel)}</h2><p class="rolle">Frage ${a.nr}</p>`);
    if (b.sieger && !a.aufgeloest) teile.push(ruft(b.sieger, b.treffer[0]?.ms));
    else if (b.scharf && b.dauerMs) teile.push(zeitFeld());
    if (a.aufgeloest) {
      teile.push(loesung(a));
      teile.push(a.wertung && a.wertung !== 'niemand' ? `<div class="ruf t${a.wertung}" style="background:var(--t)">Punkt für ${T(a.wertung)}</div>` : '<p class="rolle">Kein Punkt</p>');
    }
    return teile.join('');
  },
  eingabe: () => {
    const a = s.spiel.aufgabe, art = s.spiel.opt.art;
    if (!a) return `<h1>${esc(s.spiel.titel)}</h1>${besetzung()}`;
    if (!a.gezeigt) return `<h2>${esc(s.spiel.titel)}</h2><p class="rolle">Aufgabe ${a.nr}</p>`;
    const drin = `<div class="paar">${TEAMS.map((t) => `<div class="feld t${t}"><h3>${T(t)}</h3><div class="${a.eingaben[t].abgegeben ? 'drin' : 'fehlt'}">${a.eingaben[t].abgegeben ? 'Eingeloggt' : a.offen ? 'überlegt …' : 'Zeit abgelaufen'}</div></div>`).join('')}</div>`;
    const zeile = (t) => `<span class="t${t}">${T(t)}<small class="${a.eingaben[t].abgegeben ? 'ein' : ''}">${a.eingaben[t].abgegeben ? 'eingeloggt' : a.offen ? 'überlegt …' : 'Zeit abgelaufen'}</small></span>`;
    if (art === 'karte') return `${frage(a)}<div class="kartenfeld"></div>${a.stufe ? '' : `<div class="zeile">${zeile('A')}${a.offen ? zeitFeld() : ''}${zeile('B')}</div>`}${a.stufe === 2 && a.info ? `<p class="info">${esc(a.info)}</p>` : ''}`;
    const wahl = art === 'auswahl' ? `<div class="optionen">${a.optionen.map((o) => `<div class="${a.aufgeloest && o === a.antwort ? 'ja' : ''}">${esc(o)}</div>`).join('')}</div>` : '';
    const punkt = (t) => a.wertung === t || a.wertung === 'beide';
    const werte = `<div class="paar">${TEAMS.map((t) => {
      const w = a.eingaben[t].wert, d = a.ergebnis?.abstand?.[t];
      const inhalt = art === 'zeichnen' ? `<canvas data-bild="${t}"></canvas>` : `<div class="wert${lang(w, 16)}">${w == null ? '–' : esc(typeof w === 'number' ? zahl(w) : w)}</div>`;
      return `<div class="feld t${t} ${punkt(t) ? 'punkt' : ''}"><h3>${T(t)}</h3>${inhalt}${d != null ? `<div class="ab">${d === 0 ? 'genau richtig' : `${zahl(d)} daneben`}</div>` : ''}</div>`;
    }).join('')}</div>`;
    return `${frage(a)}${a.bild ? bildHtml(a, null) : ''}${wahl}${a.stufe ? werte : drin}${art === 'auswahl' && a.aufgeloest ? (a.info ? `<p class="info">${esc(a.info)}</p>` : '') : loesung(a)}${a.offen ? zeitFeld() : ''}`;
  },
  stoppuhr: () => {
    const l = s.spiel.lauf, o = s.spiel.opt;
    if (!l) return spiele.manuell();
    const zeit = (t) => {
      if (l.zeiten[t] != null) {
        const extra = l.strafe[t] ? `<div class="ab">+ ${l.strafe[t]} s Strafe = ${uhr(l.zeiten[t] + l.strafe[t] * 1000, true)}</div>` : '';
        const rest = o.zeitSek ? `<div class="ab">noch ${uhr(o.zeitSek * 1000 - l.zeiten[t], true)} s übrig</div>` : '';
        const ziel = o.wertung === 'ziel' ? `<div class="ab">${uhr(Math.abs(l.zeiten[t] - o.zielSek * 1000), true)} s daneben</div>` : '';
        return `<div class="wert zahl">${uhr(l.zeiten[t], true)}${l.zeiten[t] < 60000 ? ' s' : ''}</div>${extra}${rest}${ziel}`;
      }
      if (l.fertig[t]) return `<div class="wert">${o.verdeckt && !l.ende ? 'Gedrückt' : 'Ohne Zeit'}</div>`;
      const dran = s.buzzer.scharf && (o.start === 'gemeinsam' || l.dran === t);
      return `<div class="wert zahl" ${dran && !o.verdeckt ? `data-lauf="${t}"` : ''}>${dran && o.verdeckt ? '?' : '–'}</div>`;
    };
    return `<h2>${esc(s.spiel.titel)}</h2>${o.siegpunkte > 1 ? `<p class="rolle">Lauf ${l.nr}</p>` : ''}${o.wertung === 'ziel' ? `<div class="frage">Ziel: ${zahl(o.zielSek)} Sekunden</div>` : ''}
      <div class="paar">${TEAMS.map((t) => `<div class="feld t${t} ${l.ergebnis === t && l.gewertet ? 'punkt' : ''}"><h3>${T(t)}</h3>${zeit(t)}</div>`).join('')}</div>`;
  },
  nacheinander: () => {
    const z = s.spiel.zug, a = s.spiel.aufgabe;
    if (!z?.laeuft) return `<h2>${esc(s.spiel.titel)}</h2>${s.spiel.zuege.length ? `<div class="paar">${TEAMS.map((t) => `<div class="feld t${t} ${s.spiel.sieger === t ? 'punkt' : ''}"><h3>${T(t)}</h3><div class="wert zahl">${s.spiel.punkte[t]}</div></div>`).join('')}</div>` : besetzung()}`;
    const mitte = s.spiel.opt.darstellung === 'zeichnen' ? '<div class="leinwand"><canvas></canvas></div>' : a?.frage || a?.bild ? `${frage(a)}${a.bild ? bildHtml(a, null) : ''}` : `<h1>${esc(s.spiel.titel)}</h1>`;
    return `<div class="duell"><span class="t${z.team}">${T(z.team)}</span><span class="zahl">${z.richtig}</span></div>${mitte}${zeitFeld()}`;
  },
};

function zeige() {
  const jetztDran = s.ansicht === 'spiel' ? (s.buzzer.sieger && !s.spiel?.aufgabe?.aufgeloest ? s.buzzer.sieger : s.spiel?.zug?.laeuft ? s.spiel.zug.team : '') : s.ansicht === 'sieger' ? s.gesamtsieger ?? '' : '';
  document.body.dataset.dran = jetztDran;
  $('#schwarz').hidden = s.ansicht !== 'schwarz';
  const neu = setze(buehne, (ansichten[s.ansicht] ?? ansichten.start)());
  if (neu) { karte?.weg(); karte = null; flaeche = null; }
  if (s.ansicht === 'spiel' && s.spiel?.status === 'intro') lostrommel();

  const sp = s.spiel, imSpiel = s.ansicht === 'spiel' && sp && sp.status !== 'intro';
  const p = imSpiel ? sp.punkte : s.punkte;
  setze(leiste, ['start', 'sieger', 'stand', 'torte'].includes(s.ansicht) || s.phase === 'vorbereitung' ? '' :
    `${['A', 'B'].map((t) => `<div class="lt t${t}"><b class="zahl">${p[t]}</b><span>${T(t)}</span>${imSpiel ? `<small>gesamt ${s.punkte[t]}</small>` : ''}</div>`).join(`<div class="lm">${sp ? `Spiel ${sp.nr}<b>${sp.status === 'intro' ? '' : esc(sp.titel)}</b>${imSpiel && sp.siegpunkte ? `bis ${sp.siegpunkte}` : ''}` : 'Gesamtstand'}</div>`)}`);

  const a = imSpiel ? sp.aufgabe : null;
  const kf = $('.kartenfeld', buehne);
  if (kf && a) {
    karte ??= new Karte(kf, sp.opt.region);
    const n = a.stufe ? TEAMS.filter((t) => a.eingaben[t].wert).map((t) => ({ ...a.eingaben[t].wert, farbe: s.teams[t].farbe, text: s.teams[t].name + (a.ergebnis ? ` ${zahl(a.ergebnis.abstand[t], 0)} km` : '') })) : [];
    karte.setzen(n, a.ziel ? { ...a.ziel, text: a.frage } : null);
    if (a.stufe === 2) { karte.aufPunkte(); setTimeout(() => karte?.aufPunkte(), 300); }
  }
  for (const c of buehne.querySelectorAll('canvas[data-bild]')) if (neu) new Zeichenflaeche(c).anwenden({ op: 'alles', striche: a.eingaben[c.dataset.bild].striche ?? [] });
  const lw = $('.leinwand canvas', buehne);
  if (lw && !flaeche) { flaeche = new Zeichenflaeche(lw); for (const op of strichPuffer) flaeche.anwenden(op); }
}

function medien() {
  const a = s.spiel?.aufgabe, m = s.medium;
  ton.lautstaerke(m.lautstaerke); video.volume = m.lautstaerke; video.muted = vorschau;
  const zeigeVideo = !!a?.video && s.ansicht === 'spiel' && (a.gezeigt || a.aufgeloest) && !(a.aufgeloest && !m.spielt) && !s.buzzer.sieger;
  video.hidden = !zeigeVideo;
  if (video.dataset.url !== (a?.video ?? '')) { video.dataset.url = a?.video ?? ''; if (a?.video) { video.src = a.video; video.currentTime = a.ab || 0; } else { video.pause(); video.removeAttribute('src'); } }
  if (letzterBefehl === null) { letzterBefehl = m.befehl; return; } // beim Laden nichts von allein abspielen
  if (letzterBefehl === m.befehl) return;
  letzterBefehl = m.befehl;
  if (a?.video) {
    if (m.art === 'neustart' || m.art === 'stopp') video.currentTime = a.ab || 0;
    if (m.spielt) video.play().catch(() => {}); else video.pause();
  }
  if (vorschau) return;
  if (m.art === 'stopp') ton.stopp();
  else if (m.art === 'pause') ton.pause();
  else if (a?.audio) ton.spiele(a.audio, { effekt: a.original ? null : s.spiel.opt.toneffekt, ab: a.ab, neu: m.art === 'neustart' }).catch(() => {});
}

(function bild() {
  requestAnimationFrame(bild);
  if (!s) return;
  const jetzt = v.jetzt(), b = s.buzzer;
  const el = $('[data-zeit]', buehne);
  if (el) {
    const vomBuzzer = !s.timer && b.scharf && b.dauerMs;
    const ms = vomBuzzer ? Math.max(0, b.t0 + b.dauerMs - jetzt) : timerMs(s.timer, jetzt);
    el.textContent = ms == null ? '' : s.timer?.richtung === 'auf' ? uhr(Math.floor(ms / 1000) * 1000) : uhr(ms);
    el.classList.toggle('eilig', ms != null && s.timer?.richtung !== 'auf' && ms < 10000);
  }
  for (const l of buehne.querySelectorAll('[data-lauf]')) {
    const ms = b.t0 ? jetzt - b.t0 : 0;
    l.textContent = b.dauerMs ? uhr(b.dauerMs - ms, true) : uhr(ms, true);
  }
  enthuellen(buehne, s, jetzt);
})();
