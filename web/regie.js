import { Verbindung, setze, esc, $, uhr, timerMs, farben, zahl, TEAMS, Zeichenflaeche } from './gemeinsam.js';
import { anleitungHtml } from './text.js';

let s = null, tafel = null, geraete = null, meldungZeit;
const v = new Verbindung('regie', {
  sicht: (n) => { const erst = !s; s = n; farben(n); if (erst) tafel = n.phase === 'vorbereitung' ? 'spiele' : 'show'; zeige(); },
  fehler: (m) => melde(m.text),
  geraete: (m) => { geraete = m; zeigeGeraete(); },
});
const cmd = (o) => v.sende({ t: 'cmd', ...o });
function melde(t) { const m = $('#meldung'); m.textContent = t; m.hidden = false; clearTimeout(meldungZeit); meldungZeit = setTimeout(() => { m.hidden = true; }, 5000); }

/** Knopf, der beim Klick einen Befehl schickt */
const K = (text, befehl, { art = '', aus = false, frage = '', titel = '' } = {}) => `<button class="${art}" data-cmd="${esc(JSON.stringify(befehl))}" ${aus ? 'disabled' : ''} ${frage ? `data-frage="${esc(frage)}"` : ''} ${titel ? `title="${esc(titel)}"` : ''}>${text}</button>`;
const T = (t) => esc(s.teams[t].name);
const wertText = (w) => (w == null ? '–' : typeof w === 'number' ? zahl(w, 6) : typeof w === 'object' ? `${w.lat.toFixed(2)}, ${w.lon.toFixed(2)}` : esc(w));

function zeige() {
  setze($('#kopf'), `<h1>Schlag den Gegner</h1>${[['show', 'Show'], ['spiele', 'Spiele'], ['teams', 'Teams'], ['geraete', 'Geräte']].map(([k, t]) => `<button data-tafel="${k}" class="${tafel === k ? 'an' : ''}">${t}</button>`).join('')}
    <div class="rechts">${[['beamer', 'Beamer'], ['tabletA', 'Tablet A'], ['tabletB', 'Tablet B'], ['moderator', 'Moderator']].map(([r, t]) => `<span class="punkt ${s.verbunden[r] ? 'da' : ''}">${t}</span>`).join('')}<span class="punkt ${s.buzzer.hardware ? 'da' : ''}">Buzzer</span><button data-beamer>Beamer-Fenster öffnen</button></div>`);
  for (const k of ['show', 'spiele', 'teams', 'geraete']) $('#t-' + k).hidden = tafel !== k;
  if (tafel === 'show') zeigeShow();
  if (tafel === 'spiele') zeigeSpiele();
  if (tafel === 'teams') zeigeTeams();
  if (tafel === 'geraete') { if (!geraete) v.sende({ t: 'geraete' }); zeigeGeraete(); }
}

/* ---------- Show ---------- */
function zeigeShow() {
  const sp = s.spiel;
  setze($('#ablauf'), `<div class="summe">${TEAMS.map((t) => `<div class="t${t}"><small>${T(t)}</small>${s.punkte[t]}</div>`).join('')}</div>${s.uneinholbar ? `<p class="hinweis">Nicht mehr einzuholen: ${T(s.uneinholbar)}</p>` : s.matchball.length ? `<p class="hinweis">Matchball: ${s.matchball.map(T).join(' und ')}</p>` : ''}
    ${s.ablauf.map((e, i) => `<div class="sp ${e.ergebnis ?? ''} ${sp?.nr === e.nr ? 'jetzt' : ''}"><b class="zahl">${e.nr}</b><span>${esc(e.titel)}</span>${sp?.nr === e.nr ? '' : `<span class="reihe">${!e.ergebnis && e.id !== 'blamieren-oder-kassieren' ? K('↻', { cmd: 'ablauf.ersetzen', index: i }, { art: 'klein', titel: 'Durch ein anderes Spiel ersetzen' }) : ''}<select data-ergebnis="${i}" aria-label="Ergebnis Spiel ${e.nr}"><option value="">offen</option>${[['A', s.teams.A.name], ['B', s.teams.B.name], ['U', 'Unentsch.']].map(([w, n]) => `<option value="${w}" ${e.ergebnis === w ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></span>`}</div>`).join('') || '<p class="leise">Noch nicht ausgelost.</p>'}`);

  const n = s.naechster;
  setze($('#weiter'), n.cmd ? `<button data-weiter>${esc(n.text)}<kbd>Leertaste</kbd></button>` : `<button disabled>${esc(n.text)}</button>`);
  if (setze($('#spiel'), sp ? spielHtml(sp) : leerHtml())) for (const c of document.querySelectorAll('#spiel canvas')) new Zeichenflaeche(c).anwenden({ op: 'alles', striche: sp.aufgabe.eingaben[c.dataset.bild].striche ?? [] });
  setze($('#liste'), sp?.status === 'laeuft' && s.liste.length ? listeHtml(sp) : '');

  setze($('#ansichten'), `<h3>Auf dem Beamer</h3><div class="reihe">${[['start', 'Titel'], ['ablauf', 'Spieleliste'], ['stand', 'Punktestand'], ['torte', 'Torte'], ['spiel', 'Spiel'], ['schwarz', 'Schwarz']].map(([k, t]) => K(t, { cmd: 'ansicht', name: k }, { art: s.ansicht === k ? 'an' : '' })).join('')}</div>`);
  const b = s.buzzer, st = { scharf: 'Scharf', gewonnen: 'War zuerst', gedrueckt: 'Gedrückt', blockiert: 'Blockiert', gesperrt: 'Von dir gesperrt', ausgeschlossen: 'Diese Runde raus', aus: 'Nicht freigegeben', offline: 'Keine Verbindung' };
  const probe = !sp || sp.status !== 'laeuft';
  setze($('#buzzer'), `<h3>Buzzer ${b.hardware ? '(Hardware)' : b.quelle === 'hardware' ? '(Hardware fehlt)' : `(Tablet oder Tasten ${esc(s.tasten.A.toUpperCase())} und ${esc(s.tasten.B.toUpperCase())})`}</h3>
    ${TEAMS.map((t) => { const tr = b.treffer.find((x) => x.team === t), kn = b.knoten?.[t]; return `<div class="bz t${t}"><div class="reihe"><b>${T(t)}</b><span class="marke ${b.status[t]}">${st[b.status[t]]}</span>${tr?.ms != null ? `<span class="zahl">${uhr(tr.ms, true)} s</span>` : ''}${kn?.battery_mv ? `<span class="leise">${(kn.battery_mv / 1000).toFixed(2).replace('.', ',')} V</span>` : ''}<span class="leise" data-ignoriert="${t}"></span></div>
      <div class="reihe">${K(b.gesperrt[t] ? 'Entsperren' : 'Sperren', { cmd: 'buzzer.sperren', team: t, an: !b.gesperrt[t] }, { art: b.gesperrt[t] ? 'an' : '' })}${K(b.modus === 'SPLIT_LAP' && b.scharf ? 'Zeit jetzt stoppen' : 'Zählt als zuerst', { cmd: 'buzzer.uebersteuern', team: t })}</div></div>`; }).join('')}
    <div class="reihe">${K(probe ? 'Buzzer testen' : 'Freigeben', { cmd: 'buzzer.freigeben' }, { art: b.scharf ? 'an' : '', aus: b.scharf })}${K('Zurücksetzen', { cmd: 'buzzer.zuruecksetzen' })}<select data-quelle aria-label="Buzzer-Quelle">${[['auto', 'Automatisch'], ['hardware', 'Nur Hardware'], ['software', 'Nur Tablet/Tasten']].map(([k, t]) => `<option value="${k}" ${b.quelle === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>`);
  setze($('#zeit'), `<h3>Zeit</h3><div class="reihe"><span class="uhrzeit" data-zeit>–:––</span>${s.timer && (s.timer.endet || s.timer.seit) ? K('Pause', { cmd: 'timer.pause' }) : K('Start', { cmd: 'timer.start' })}${K('+10', { cmd: 'timer.plus', sek: 10 })}${K('−10', { cmd: 'timer.plus', sek: -10 })}${K('Aus', { cmd: 'timer.aus' })}</div><div class="reihe" style="margin-top:.4rem">${[30, 60, 120, 300].map((x) => K(x < 60 ? `${x} s` : `${x / 60} min`, { cmd: 'timer.start', sek: x }, { art: 'klein' })).join('')}${K('Stoppuhr', { cmd: 'timer.start', auf: true }, { art: 'klein' })}</div>`);
  const a = sp?.aufgabe, m = s.medium;
  setze($('#medium'), a?.audio || a?.video ? `<h3>${a.video ? 'Video' : 'Musik'}</h3><div class="reihe">${m.spielt ? K('Pause', { cmd: 'medium', art: 'pause' }) : K('Abspielen', { cmd: 'medium', art: 'play' })}${K('Von vorn', { cmd: 'medium', art: 'neustart' })}${sp.opt.toneffekt ? K('Original spielen', { cmd: 'medium.original' }) : ''}</div><label class="reihe" style="margin-top:.4rem">Lautstärke <input type="range" min="0" max="1" step="0.05" value="${m.lautstaerke}" data-laut></label>` : '');
  setze($('#beschallung'), `<h3>Beschallung am Tablet</h3>${TEAMS.map((t) => `<div class="reihe" style="margin-bottom:.3rem">${K(`${T(t)} ${s.beschallung[t].an ? 'aus' : 'an'}`, { cmd: 'beschallen', team: t, an: !s.beschallung[t].an }, { art: s.beschallung[t].an ? 'an' : '' })}<input type="range" min="0" max="1" step="0.05" value="${s.beschallung[t].lautstaerke}" data-beschallung="${t}" aria-label="Lautstärke ${T(t)}"></div>`).join('')}`);
}

const leerHtml = () => `<div class="karte-r"><div class="reihe">${s.phase === 'beendet' ? K('Zurück in die laufende Show', { cmd: 'show.weiter' }) : ''}${s.phase === 'laeuft' ? TEAMS.map((t) => K(`Siegerehrung ${T(t)}`, { cmd: 'show.beenden', team: t }, { frage: `Die Show mit ${s.teams[t].name} als Sieger beenden?` })).join('') : ''}${K('Neue Show', { cmd: 'show.neu' }, { frage: 'Ablauf und Punktestand löschen? Teams und Spielauswahl bleiben erhalten.' })}</div></div>`;

function spielHtml(sp) {
  const kopf = `<div class="reihe"><h2>${sp.nr}. ${esc(sp.titel)}</h2><span class="leise">${esc(sp.kategorie)}</span></div>${sp.isolierung && !sp.zuege.length ? '<div class="hinweis">Das wartende Team braucht Kopfhörer und Maske. Die Beschallung startet mit dem ersten Team.</div>' : ''}`;
  const sieg = `<div class="reihe"><span class="leise">Spiel beenden:</span>${TEAMS.map((t) => K(`Sieg ${T(t)}`, { cmd: 'spiel.beenden', sieger: t }, { art: `team t${t}`, frage: sp.sieger === t ? '' : `Spiel ${sp.nr} an ${s.teams[t].name} geben?` })).join('')}${K('Unentschieden', { cmd: 'spiel.beenden', sieger: 'U' }, { frage: 'Unentschieden werten? Dann bekommt niemand die Punkte.' })}${K('Abbrechen', { cmd: 'spiel.abbrechen' }, { frage: 'Spiel ohne Wertung abbrechen? Es kann später neu angesagt werden.' })}</div>`;
  const hilfe = `<details ${sp.status === 'intro' ? 'open' : ''} class="karte-r"><summary>Anleitung und Material</summary>${s.material.length ? `<h3>Material</h3>${s.material.map(esc).join(', ')}` : ''}${anleitungHtml(s.anleitung)}</details>`;
  if (sp.status === 'intro') return `${kopf}<div class="duo">${TEAMS.map((t) => `<div class="t${t}"><h3>${T(t)}</h3>${s.teams[t].mitglieder.length && sp.spielerProTeam !== 'team' ? `<input data-spieler="${t}" value="${esc(sp.spieler[t].join(', '))}" aria-label="Spieler ${T(t)}">` : `<span class="leise">${sp.spielerProTeam === 'team' ? 'Ganzes Team' : `${sp.spielerProTeam} pro Team`}</span>`}</div>`).join('')}</div><div class="reihe">${sp.spielerProTeam !== 'team' && TEAMS.some((t) => s.teams[t].mitglieder.length) ? K('Spieler neu losen', { cmd: 'spieler.losen' }) : ''}${K('Zurück', { cmd: 'spiel.abbrechen' })}</div>${hilfe}`;
  const punkte = `<div class="duo">${TEAMS.map((t) => `<div class="t${t}"><div class="reihe"><span class="gross zahl">${sp.punkte[t]}</span><span>${T(t)}</span>${K('−', { cmd: 'punkt', team: t, delta: -1 }, { art: 'klein' })}${K('+', { cmd: 'punkt', team: t, delta: 1 }, { art: 'klein' })}</div>${eingabeHtml(sp, t)}${laufHtml(sp, t)}</div>`).join('')}</div>`;
  return `${kopf}${steuerung[sp.typ]?.(sp) ?? ''}${aufgabeHtml(sp)}${punkte}${sieg}${hilfe}`;
}
const richtigFalsch = (aus, f = 'Falsch') => `<div class="reihe">${K('Richtig (R)', { cmd: 'antwort', richtig: true }, { art: 'gut', aus })}${K(`${f} (F)`, { cmd: 'antwort', richtig: false }, { art: 'schlecht', aus })}</div>`;
const steuerung = {
  buzzer: (sp) => { const a = sp.aufgabe; return !a ? '' : `<div class="reihe">${richtigFalsch(!s.buzzer.sieger || a.aufgeloest)}${a.hinweiseGesamt > a.hinweiseGezeigt && !a.aufgeloest ? K(`Hinweis ${a.hinweiseGezeigt + 1} von ${a.hinweiseGesamt}`, { cmd: 'hinweis' }) : ''}${a.gezeigt ? '' : K('Auf Beamer zeigen', { cmd: 'aufgabe.zeigen' }, { aus: sp.opt.frageAufBeamer !== 'sofort' })}${a.aufgeloest ? '' : K('Auflösen ohne Punkt', { cmd: 'aufloesen' })}${K('Überspringen', { cmd: 'aufgabe.ueberspringen' })}</div>`; },
  eingabe: (sp) => { const a = sp.aufgabe; return !a ? '' : `<div class="reihe">${a.offen ? K('Eingabe jetzt schließen', { cmd: 'eingabe.schliessen' }) : ''}${a.stufe === 2 ? [['A', T('A')], ['B', T('B')], ['beide', 'Beide'], ['niemand', 'Niemand']].map(([w, t]) => K(`Punkt: ${t}`, { cmd: 'wertung', fuer: w }, { art: a.wertung === w ? 'an' : '' })).join('') : K('Überspringen', { cmd: 'aufgabe.ueberspringen' })}</div>`; },
  nacheinander: (sp) => (sp.zug?.laeuft ? `<div class="reihe">${richtigFalsch(false, 'Falsch / weiter')}${K('Runde beenden', { cmd: 'zug.beenden' })}</div>` : !sp.zuege.length ? `<div class="reihe"><span class="leise">Es beginnt:</span>${TEAMS.map((t) => K(T(t), { cmd: 'zug.beginnt', team: t }, { art: sp.erstes === t ? 'an' : '' })).join('')}<span class="leise">${sp.erstes ? '' : 'sonst entscheidet das Los'}</span></div>` : ''),
  stoppuhr: () => (s.buzzer.scharf || s.spiel.lauf?.ende ? `<div class="reihe">${s.spiel.lauf.gewertet ? '' : K('Lauf wiederholen', { cmd: 'lauf.neu' }, { frage: 'Diesen Lauf verwerfen und neu starten?' })}</div>` : ''),
};
function eingabeHtml(sp, t) {
  const a = sp.aufgabe, e = a?.eingaben?.[t]; if (!e) return '';
  const d = a.ergebnis?.abstand?.[t];
  return `<div>${e.abgegeben ? '<b style="color:var(--gut)">Eingeloggt</b>' : '<span class="leise">Noch offen</span>'}: ${sp.opt.art === 'zeichnen' ? 'Zeichnung' : wertText(e.wert)}${d != null ? ` <span class="leise">(${zahl(d, 1)} ${sp.opt.art === 'karte' ? 'km' : ''} daneben)</span>` : ''}</div>${e.striche ? `<canvas data-bild="${t}"></canvas>` : ''}${a.stufe === 0 && a.gezeigt && (e.abgegeben || !a.offen) ? K('Noch einmal öffnen', { cmd: 'eingabe.oeffnen', team: t }, { art: 'klein' }) : ''}`;
}
function laufHtml(sp, t) {
  const l = sp.lauf; if (!l) return '';
  const dran = s.buzzer.scharf && !l.fertig[t] && (sp.opt.start === 'gemeinsam' || l.dran === t);
  return `<div class="uhrzeit" ${dran ? 'data-laeuft' : ''}>${l.zeiten[t] != null ? uhr(l.zeiten[t], true) : l.fertig[t] ? 'ohne Zeit' : '–'}</div>${l.strafe[t] ? `<div>+ ${l.strafe[t]} s Strafe</div>` : ''}<div class="reihe">${l.gewertet || sp.opt.wertung === 'ziel' ? '' : `${K('+5 s', { cmd: 'lauf.strafe', team: t, sek: 5 }, { art: 'klein' })}${K('−5 s', { cmd: 'lauf.strafe', team: t, sek: -5 }, { art: 'klein' })}`}${dran ? K('Aufgegeben', { cmd: 'lauf.aufgeben', team: t }, { art: 'klein' }) : ''}</div>`;
}
function aufgabeHtml(sp) {
  const a = sp.aufgabe; if (!a) return '';
  return `<div class="karte-r"><h3>Aufgabe ${a.nr}${a.kategorie ? `, ${esc(a.kategorie)}` : ''}</h3>${a.frage ? `<div class="frage">${esc(a.frage)}</div>` : ''}${a.bild ? `<img src="${esc(a.bild)}" alt="">` : ''}${a.optionen ? `<div class="leise">${a.optionen.map(esc).join(' / ')}</div>` : ''}${a.verboten?.length ? `<div>Verboten: ${a.verboten.map(esc).join(', ')}</div>` : ''}${a.antwort != null ? `<div class="antwort">${esc(typeof a.antwort === 'number' ? zahl(a.antwort) : a.antwort)} ${esc(a.einheit ?? '')}</div>` : ''}${a.info ? `<div class="leise">${esc(a.info)}</div>` : ''}${a.hinweise?.length ? `<ul>${a.hinweise.map((h, i) => `<li class="${i < a.hinweiseGezeigt ? '' : 'leise'}">${esc(h)}</li>`).join('')}</ul>` : ''}</div>`;
}
function listeHtml(sp) {
  const offen = s.liste.map((l, i) => (l.status === 'offen' ? i : -1)).filter((i) => i >= 0);
  const springen = sp.typ !== 'nacheinander';
  return `<details class="karte-r"><summary>Reihenfolge der Aufgaben (${offen.length} offen)</summary><div class="reihe" style="margin:.5rem 0">${K('Offene neu mischen', { cmd: 'liste.mischen' })}</div>${s.liste.map((l, i) => {
    const o = offen.indexOf(i);
    return `<div class="li ${l.status} ${sp.aufgabe?.pos === i ? 'jetzt' : ''}"><span>${esc(l.frage)}${l.antwort !== '' && l.antwort !== l.frage ? ` <em>${esc(l.antwort)}</em>` : ''}</span><span class="reihe">${l.status === 'offen' ? `${K('↑', { cmd: 'liste.verschieben', von: i, nach: offen[o - 1] }, { art: 'klein', aus: o < 1 })}${K('↓', { cmd: 'liste.verschieben', von: i, nach: offen[o + 1] }, { art: 'klein', aus: o === offen.length - 1 })}` : ''}${l.status !== 'gespielt' ? K(l.status === 'offen' ? 'Streichen' : 'Zurückholen', { cmd: 'liste.streichen', pos: i }, { art: 'klein' }) : ''}${springen ? K(l.status === 'gespielt' ? 'Noch einmal' : 'Jetzt', { cmd: 'aufgabe.laden', pos: i }, { art: 'klein' }) : ''}</span></div>`;
  }).join('')}</details>`;
}

/* ---------- Vorbereitung ---------- */
function zeigeSpiele() {
  const vor = s.phase === 'vorbereitung', aktiv = s.pool.filter((p) => p.bereit && p.aktiv).length, e = s.einstellung;
  setze($('#losen'), `${vor ? `<label>Anzahl Spiele <input type="number" min="1" max="30" value="${e.anzahl}" data-einst="anzahl" style="width:4.5rem"></label>` : ''}
    <label><input type="checkbox" data-einst="verdeckt" ${e.verdeckt ? 'checked' : ''}> Kommende Spiele auf dem Beamer verbergen</label><label><input type="checkbox" data-einst="vorzeitigesEnde" ${e.vorzeitigesEnde ? 'checked' : ''}> Schluss, sobald ein Team uneinholbar ist</label>
    ${vor ? `${K(s.ablauf.length ? 'Neu auslosen' : 'Spiele auslosen', { cmd: 'auslosen' }, { art: 'haupt', aus: aktiv < e.anzahl })}<button data-neuladen>Spiele neu einlesen</button>` : ''}<span class="leise">${aktiv} Spiele aktiv${aktiv < e.anzahl ? `, ${e.anzahl - aktiv} fehlen noch` : ''}${s.ablauf.length && vor ? '. Ausgelost: weiter unter „Show“' : ''}</span>`);
  if ($('#pool').contains(document.activeElement) && document.activeElement.type === 'number') return; // Eingabe nicht unterbrechen
  setze($('#pool'), `${s.warnungen.length ? `<details class="karte-r"><summary>${s.warnungen.length} Hinweise beim Einlesen</summary>${s.warnungen.map((w) => `<div>${esc(w)}</div>`).join('')}</details>` : ''}<table>${Object.entries(s.kategorien).map(([k, name]) => {
    const l = s.pool.filter((p) => p.kategorie === k); if (!l.length) return '';
    const ids = l.filter((p) => !p.pflicht && p.bereit).map((p) => p.id);
    return `<tr><th colspan="2">${esc(name)}</th><th colspan="3">${K('Alle an', { cmd: 'pool.setzen', ids, aktiv: true }, { art: 'klein' })} ${K('Alle aus', { cmd: 'pool.setzen', ids, aktiv: false }, { art: 'klein' })}</th></tr>${l.map((p) => `<tr class="${p.aktiv && p.bereit ? '' : 'aus'}"><td><input type="checkbox" data-pool="${p.id}" ${p.aktiv && p.bereit ? 'checked' : ''} ${p.pflicht || !p.bereit ? 'disabled' : ''} aria-label="${esc(p.titel)} aktiv"></td><td><b>${esc(p.titel)}</b>${p.pflicht ? ' (immer dabei)' : ''}<br><span class="leise">${esc(p.bereit ? p.beschreibung : p.hinweis)}</span></td><td class="leise">${p.material.map(esc).join(', ')}</td><td>${p.siegpunkte || p.angepasst.includes('siegpunkte') ? `bis <input type="number" min="0" value="${p.siegpunkte}" data-anp="siegpunkte" data-id="${p.id}" aria-label="Siegpunkte">` : ''}</td><td><input type="number" min="0" value="${p.zeitSek}" data-anp="zeitSek" data-id="${p.id}" aria-label="Zeit in Sekunden"> s</td></tr>`).join('')}`;
  }).join('')}</table>`);
}
function zeigeTeams() {
  if ($('#t-teams').contains(document.activeElement) && document.activeElement.tagName !== 'BUTTON') return;
  setze($('#t-teams'), `<p class="leise">Sind Namen eingetragen, lost das Programm für jedes Spiel aus, wer antritt. Wer selten dran war, kommt zuerst.</p><div class="duo">${TEAMS.map((t) => `<div class="t${t}"><label>Name</label><input data-team="${t}" data-feld="name" value="${esc(s.teams[t].name)}" maxlength="30"><label>Farbe</label><input type="color" data-team="${t}" data-feld="farbe" value="${s.teams[t].farbe}"><label>Mitglieder, eines pro Zeile</label><textarea data-team="${t}" data-feld="mitglieder">${esc(s.teams[t].mitglieder.join('\n'))}</textarea></div>`).join('')}</div>`);
}
function zeigeGeraete() {
  const g = geraete;
  setze($('#t-geraete'), !g ? '' : `<p>Alle Geräte müssen im selben WLAN sein. Kamera auf den QR-Code richten und den Link öffnen.</p>${g.adressen.length > 1 ? `<label>Adresse dieses Laptops <select data-adresse>${g.adressen.map((a) => `<option ${a === g.host ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select></label>` : ''}${g.adressen.length ? '' : '<p class="hinweis">Dieser Laptop ist mit keinem Netzwerk verbunden.</p>'}
    <div class="geraete">${g.liste.map((x) => `<div class="karte-r"><h3>${esc(x.text)}</h3>${x.qr}<code>${esc(x.url)}</code></div>`).join('')}</div><p class="leise">Adresse für einen Buzzer-Controller im WLAN: <code>${esc(g.buzzer)}</code></p>`);
}

/* ---------- Bedienung ---------- */
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.cmd) { if (!b.dataset.frage || confirm(b.dataset.frage)) cmd(JSON.parse(b.dataset.cmd)); }
  else if ('weiter' in b.dataset) weiter();
  else if (b.dataset.tafel) { tafel = b.dataset.tafel; if (tafel === 'geraete') geraete = null; zeige(); }
  else if ('neuladen' in b.dataset) v.sende({ t: 'neuladen' });
  else if ('beamer' in b.dataset) {
    let lage = 'width=1280,height=720';
    try { const d = await window.getScreenDetails?.(); const x = d?.screens.find((q) => q !== d.currentScreen); if (x) lage = `left=${x.availLeft},top=${x.availTop},width=${x.availWidth},height=${x.availHeight}`; } catch { /* ohne Freigabe von Hand auf den Beamer ziehen */ }
    window.open('/beamer' + location.search, 'beamer', lage);
  }
  b.blur(); // sonst löst die Leertaste den zuletzt geklickten Knopf erneut aus
});
document.addEventListener('change', (e) => {
  const d = e.target.dataset, w = e.target.value;
  if (d.ergebnis) cmd({ cmd: 'ergebnis.setzen', index: +d.ergebnis, sieger: w || null });
  else if ('quelle' in d) cmd({ cmd: 'buzzer.quelle', quelle: w });
  else if (d.pool) cmd({ cmd: 'pool.setzen', id: d.pool, aktiv: e.target.checked });
  else if (d.anp) cmd({ cmd: 'spiel.anpassen', id: d.id, [d.anp]: w });
  else if (d.einst) cmd({ cmd: 'einstellung', [d.einst]: e.target.type === 'checkbox' ? e.target.checked : +w });
  else if (d.team) cmd({ cmd: 'team.setzen', team: d.team, [d.feld]: d.feld === 'mitglieder' ? w.split('\n') : w });
  else if (d.spieler) cmd({ cmd: 'spieler.setzen', team: d.spieler, namen: w.split(',').map((x) => x.trim()).filter(Boolean) });
  else if ('adresse' in d) v.sende({ t: 'geraete', adresse: w });
  if (e.target.tagName === 'SELECT') e.target.blur();
});
document.addEventListener('input', (e) => {
  if ('laut' in e.target.dataset) cmd({ cmd: 'medium.lautstaerke', wert: +e.target.value });
  if (e.target.dataset.beschallung) cmd({ cmd: 'beschallen', team: e.target.dataset.beschallung, lautstaerke: +e.target.value });
});
let zuletzt = 0;
function weiter() { if (Date.now() - zuletzt < 300) return; zuletzt = Date.now(); if (s?.naechster.cmd) cmd(s.naechster.cmd); } // Doppeltipp-Schutz
document.addEventListener('keydown', (e) => {
  if (!s || e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.target.closest('input:not([type=checkbox]):not([type=range]), textarea, select'))) return;
  const t = e.key.toLowerCase();
  if (t === s.tasten.A || t === s.tasten.B) { e.preventDefault(); return void v.sende({ t: 'buzz', team: t === s.tasten.A ? 'A' : 'B', zeit: v.jetzt() }); }
  if (tafel !== 'show') return;
  if (t === ' ') { e.preventDefault(); weiter(); }
  const kann = $('[data-cmd*=\'"cmd":"antwort"\']:not(:disabled)');
  if (t === 'r' && kann) cmd({ cmd: 'antwort', richtig: true });
  if (t === 'f' && kann) cmd({ cmd: 'antwort', richtig: false });
});
setInterval(() => {
  if (!s || tafel !== 'show') return;
  const jetzt = v.jetzt(), ms = timerMs(s.timer, jetzt), z = $('[data-zeit]'); if (z) z.textContent = ms == null ? '–:––' : uhr(ms);
  for (const l of document.querySelectorAll('[data-laeuft]')) l.textContent = uhr(jetzt - s.buzzer.t0, true);
  for (const i of document.querySelectorAll('[data-ignoriert]')) i.textContent = jetzt - s.buzzer.ignoriert[i.dataset.ignoriert] < 1500 ? 'gedrückt, zählt nicht' : '';
}, 60);
