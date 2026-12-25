import { TEAMS } from './show.js';
import { KATEGORIEN } from './spiele.js';
import { PFLICHTSPIEL } from './losen.js';

/**
 * Baut für jede Rolle genau das Bild, das sie sehen darf. Geheimes wird hier weggelassen
 * und nicht erst im Browser versteckt: Beamer und Tablets bekommen es gar nicht geschickt.
 */
export function sicht(show, rolle, medienUrl) {
  const leitung = rolle === 'regie' || rolle === 'moderator';
  const team = rolle === 'tabletA' ? 'A' : rolle === 'tabletB' ? 'B' : null;
  const z = show.z, s = z.spiel, d = show.def, bz = show.buzzer.bild();
  const verdeckteZeit = d?.typ === 'stoppuhr' && s?.opt.verdeckt && !s.lauf?.ende;

  const bild = {
    rolle, phase: z.phase, ansicht: z.ansicht,
    teams: Object.fromEntries(TEAMS.map((t) => [t, { name: z.teams[t].name, farbe: z.teams[t].farbe }])),
    punkte: show.punkte(), offen: show.offenePunkte(), matchball: show.matchball(), uneinholbar: show.uneinholbar(),
    gesamtsieger: z.gesamtsieger, timer: z.timer, medium: z.medium,
    ablauf: z.ablauf.map((e, i) => {
      const bekannt = leitung || !z.verdeckt || !!e.ergebnis || s?.index === i;
      const sp = show.spiele.get(e.spielId);
      return { nr: i + 1, ergebnis: e.ergebnis, stand: e.stand, titel: bekannt ? sp?.titel ?? e.spielId : null, ...(leitung ? { id: e.spielId, spieler: e.spieler, material: sp?.material } : {}) };
    }),
    buzzer: {
      scharf: bz.scharf, sieger: bz.sieger, abgelaufen: bz.abgelaufen, modus: bz.modus, dauerMs: bz.dauerMs, software: bz.software,
      t0: verdeckteZeit && !leitung ? null : bz.t0,
      treffer: verdeckteZeit && !leitung ? bz.treffer.map((t) => ({ team: t.team })) : bz.treffer, status: bz.status,
    },
    spiel: null,
  };
  if (leitung) bild.buzzer = { ...bild.buzzer, gesperrt: bz.gesperrt, ignoriert: bz.ignoriert, hardware: bz.hardware, knoten: bz.knoten, quelle: show.buzzer.quelle };
  if (team) bild.beschallung = z.beschallung[team];
  if (rolle === 'beamer') bild.lostrommel = z.ansicht === 'spiel' && s?.status === 'intro' ? [...show.spiele.values()].filter((x) => show.istAktiv(x.id)).map((x) => x.titel) : null;

  if (s && d) {
    bild.spiel = {
      id: s.id, nr: s.index + 1, titel: d.titel, beschreibung: d.beschreibung, typ: d.typ, kategorie: KATEGORIEN[d.kategorie], status: s.status,
      punkte: s.punkte, siegpunkte: s.opt.siegpunkte, sieger: s.sieger, spieler: z.ablauf[s.index].spieler, spielerProTeam: d.spielerProTeam,
      opt: s.opt, isolierung: d.isolierung,
      aufgabe: s.aufgabe && aufgabeBild(show, s, d, leitung, team, medienUrl),
      lauf: s.lauf && {
        ...s.lauf, zeiten: verdeckteZeit && !leitung ? { A: null, B: null } : s.lauf.zeiten,
        ergebnis: s.lauf.ende ? show.laufErgebnis() : null,
      },
      zug: s.zug && { team: s.zug.team, laeuft: s.zug.laeuft, richtig: s.zug.log.filter((l) => l.ok).length, gesamt: s.zug.log.length },
      zuege: s.zuege.map((x) => ({ team: x.team, richtig: x.log.filter((l) => l.ok).length, ms: x.ms })), zugEnde: !!s.zugEnde, erstes: s.erstes ?? null,
    };
  }
  if (leitung) {
    bild.anleitung = d?.anleitung ?? null;
    bild.material = d?.material ?? [];
    bild.beschallung = z.beschallung;
    bild.naechster = show.naechster();
  }
  if (rolle === 'moderator' && s?.liste) {
    const n = s.liste.findIndex((l) => l.status === 'offen');
    const nd = n >= 0 ? show.aufgabeDef(n) : null;
    bild.vorschau = nd && { frage: nd.frage, antwort: nd.antwort };
  }
  if (rolle === 'regie') {
    bild.teams = z.teams;
    bild.einstellung = { anzahl: z.anzahl, verdeckt: z.verdeckt, vorzeitigesEnde: z.vorzeitigesEnde };
    bild.kategorien = KATEGORIEN;
    bild.liste = s?.liste?.map((l) => { const x = d?.aufgaben[l.i]; return { status: l.status, frage: x?.frage ?? x?.antwort ?? '', antwort: x?.antwort ?? '' }; }) ?? [];
    bild.pool = [...show.spiele.values()].map((x) => ({
      id: x.id, titel: x.titel, typ: x.typ, kategorie: x.kategorie, beschreibung: x.beschreibung, material: x.material, bereit: x.bereit, hinweis: x.hinweis,
      aufgaben: x.aufgaben.length, aktiv: show.istAktiv(x.id), pflicht: x.id === PFLICHTSPIEL,
      siegpunkte: z.anpassung[x.id]?.siegpunkte ?? x.optionen.siegpunkte, zeitSek: z.anpassung[x.id]?.zeitSek ?? x.optionen.zeitSek, angepasst: Object.keys(z.anpassung[x.id] ?? {}),
    }));
  }
  return bild;
}

function aufgabeBild(show, s, d, leitung, team, medienUrl) {
  const a = s.aufgabe, x = show.aufgabeDef();
  if (!x) return null;
  const b = { nr: a.nr, pos: a.pos, schluessel: `${s.index}-${a.pos}-${a.nr}`, gezeigt: a.gezeigt, stufe: a.stufe, aufgeloest: a.aufgeloest, offen: a.offen, wertung: a.wertung, falsch: a.falsch, buzz: a.buzz, gesamtMs: a.gesamtMs, original: !!a.original };

  // Wer darf die Aufgabe selbst lesen?
  let lesen = leitung || a.aufgeloest || a.gezeigt;
  if (!leitung && !a.aufgeloest) {
    if (d.typ === 'nacheinander' && s.opt.aufgabeFuer === 'spieler') lesen = team === s.zug?.team && s.zug.laeuft;
    else if (d.typ === 'nacheinander' && team) lesen = s.zug?.laeuft && (team === s.zug.team || !d.isolierung);
    else if (d.typ === 'buzzer' && s.opt.frageAufBeamer !== 'sofort') lesen = false;
    else if (d.typ === 'buzzer' && team && !s.opt.aufTablet) lesen = false;
  }
  if (!leitung && a.aufgeloest && d.typ === 'buzzer' && s.opt.frageAufBeamer === 'nie') lesen = false;
  if (lesen) {
    Object.assign(b, { frage: x.frage, kategorie: x.kategorie, einheit: x.einheit, optionen: x.optionen, fokus: x.fokus, hinweise: (x.hinweise ?? []).slice(0, leitung ? undefined : a.hinweise), hinweiseGezeigt: a.hinweise, hinweiseGesamt: x.hinweise?.length ?? 0, verboten: d.typ === 'nacheinander' ? x.verboten : undefined });
    if (x.dateien.bild) b.bild = medienUrl(x.dateien.bild);
  }
  // Ton und Video laufen nur über den Beamer-Rechner
  if (!team) {
    if (x.dateien.audio) b.audio = medienUrl(x.dateien.audio);
    if (x.dateien.video) b.video = medienUrl(x.dateien.video);
    b.ab = x.ab ?? 0;
  }
  if (leitung || a.aufgeloest) Object.assign(b, { antwort: x.antwort, info: x.info, nachweis: x.nachweis, ...(s.opt.art === 'karte' && d.typ === 'eingabe' ? { ziel: { lat: x.lat, lon: x.lon } } : {}) });
  if (d.typ === 'eingabe') {
    const offenlegen = a.stufe >= 1;
    b.eingaben = Object.fromEntries(TEAMS.map((t) => {
      const e = a.eingaben[t], darf = offenlegen || team === t || leitung;
      return [t, { abgegeben: e.abgegeben, ...(darf ? { wert: e.wert } : {}), ...(offenlegen && s.opt.art === 'zeichnen' ? { striche: show.zeichnung[t] } : {}) }];
    }));
    if (a.stufe === 2 || leitung) b.ergebnis = a.ergebnis;
  }
  return b;
}
