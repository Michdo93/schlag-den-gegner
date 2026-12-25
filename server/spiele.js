import fs from 'node:fs';
import path from 'node:path';

/** Voreinstellungen je Spieltyp. Jedes Spiel kann sie in "optionen" überschreiben. */
export const TYPEN = {
  manuell: { siegpunkte: 5, zeitSek: 0, uhr: 'ab' },
  buzzer: {
    siegpunkte: 5, zeitSek: 0, falsch: 'nachfragen', frageAufBeamer: 'sofort', aufTablet: true,
    bildeffekt: null, enthuellSek: 20, toneffekt: null, reihenfolge: 'zufall',
  },
  eingabe: {
    siegpunkte: 5, zeitSek: 60, art: 'zahl', auswertung: 'naechster', beiAblauf: 'entwurf',
    region: 'welt', reihenfolge: 'zufall',
  },
  stoppuhr: { siegpunkte: 1, zeitSek: 0, start: 'gemeinsam', wertung: 'schnellste', zielSek: 0, verdeckt: false },
  nacheinander: {
    siegpunkte: 0, zeitSek: 90, durchgaenge: 1, aufgabeFuer: 'alle', darstellung: 'text',
    gleicheAufgaben: false, aufgabenProTeam: 0, reihenfolge: 'zufall',
  },
};

const ERLAUBT = {
  falsch: ['gegner', 'nachfragen', 'nichts'],
  frageAufBeamer: ['sofort', 'aufloesung', 'nie'],
  bildeffekt: [null, 'unscharf', 'zoom', 'pixel'],
  toneffekt: [null, 'rueckwaerts', 'langsam', 'schnell', 'dumpf', 'telefon'],
  reihenfolge: ['zufall', 'fest'],
  art: ['zahl', 'text', 'auswahl', 'zeichnen', 'karte'],
  auswertung: ['naechster', 'richtig', 'manuell'],
  beiAblauf: ['entwurf', 'leer'],
  region: ['welt', 'europa', 'deutschland'],
  start: ['gemeinsam', 'nacheinander'],
  wertung: ['schnellste', 'laengste', 'ziel'],
  aufgabeFuer: ['alle', 'spieler'],
  darstellung: ['text', 'zeichnen'],
  uhr: ['ab', 'auf'],
};
export const KATEGORIEN = {
  quiz: 'Quiz & Buzzer', tablet: 'Tablet', darstellen: 'Darstellen & Erklären', tisch: 'Tischspiele',
  geschick: 'Geschicklichkeit', sport: 'Sport & Parcours', sinne: 'Sinne & Köpfchen',
};
export const SPIELER = [1, 2, 'team'];
const BRAUCHT_INHALT = (typ) => ['buzzer', 'eingabe', 'nacheinander'].includes(typ);
const DATEIFELDER = ['bild', 'audio', 'video'];

const liesJson = (datei) => JSON.parse(fs.readFileSync(datei, 'utf8').replace(/^\uFEFF/, ''));

/** Löst `rel` unterhalb von `wurzel` auf. Pfade, die hinausführen, sind ein Fehler. */
export function sichererPfad(wurzel, rel) {
  const ziel = path.resolve(wurzel, rel);
  const abstand = path.relative(path.resolve(wurzel), ziel);
  if (abstand.startsWith('..') || path.isAbsolute(abstand)) throw new Error(`Pfad verlässt den Spielordner: ${rel}`);
  return ziel;
}

function pruefeAufgabe(a, typ, opt, fehler, wo) {
  if (typeof a !== 'object' || !a) return fehler.push(`${wo}: muss ein Objekt sein`);
  if (!a.frage && !DATEIFELDER.some((f) => a[f])) fehler.push(`${wo}: braucht "frage", "bild", "audio" oder "video"`);
  if (typ === 'buzzer' && !a.antwort) fehler.push(`${wo}: "antwort" fehlt`);
  if (typ === 'eingabe') {
    if (opt.art === 'zahl' && typeof a.antwort !== 'number') fehler.push(`${wo}: "antwort" muss eine Zahl sein`);
    if (opt.art === 'karte' && !(Math.abs(a.lat) <= 90 && Math.abs(a.lon) <= 180)) fehler.push(`${wo}: "lat"/"lon" fehlen oder sind ungültig`);
    if (opt.art === 'auswahl') {
      if (!Array.isArray(a.optionen) || a.optionen.length < 2) fehler.push(`${wo}: "optionen" braucht mindestens zwei Einträge`);
      else if (!a.optionen.includes(a.antwort)) fehler.push(`${wo}: "antwort" steht nicht in "optionen"`);
    }
  }
}

function ladeInhalt(datei, spiel, fehler) {
  const wurzel = path.dirname(datei);
  const roh = liesJson(datei);
  const liste = Array.isArray(roh) ? roh : roh.aufgaben;
  if (!Array.isArray(liste)) throw new Error(`${path.basename(datei)}: erwartet eine Liste oder {"aufgaben": [...]}`);
  return liste.flatMap((a, i) => {
    const wo = `${path.basename(datei)} Nr. ${i + 1}`;
    const vorher = fehler.length;
    pruefeAufgabe(a, spiel.typ, spiel.optionen, fehler, wo);
    const dateien = {};
    for (const feld of DATEIFELDER) {
      if (!a?.[feld]) continue;
      try {
        const p = sichererPfad(wurzel, a[feld]);
        if (fs.existsSync(p)) dateien[feld] = p;
        else fehler.push(`${wo}: Datei fehlt: ${a[feld]}`);
      } catch (e) { fehler.push(`${wo}: ${e.message}`); }
    }
    return fehler.length > vorher ? [] : [{ ...a, dateien }];
  });
}

/** Lädt ein einzelnes Spiel. Formfehler landen in `fehler`, fehlende Medien in `hinweis`. */
export function ladeSpiel(datei, medienPfad) {
  const ordner = path.dirname(datei);
  const fehler = [];
  const j = liesJson(datei);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(j.id ?? '')) fehler.push('"id" fehlt oder enthält andere Zeichen als a-z, 0-9 und -');
  if (!j.titel) fehler.push('"titel" fehlt');
  if (!TYPEN[j.typ]) fehler.push(`"typ" muss einer von ${Object.keys(TYPEN).join(', ')} sein`);
  if (!KATEGORIEN[j.kategorie]) fehler.push(`"kategorie" muss eine von ${Object.keys(KATEGORIEN).join(', ')} sein`);
  if (!SPIELER.includes(j.spielerProTeam ?? 1)) fehler.push('"spielerProTeam" muss 1, 2 oder "team" sein');
  const vorgabe = TYPEN[j.typ] ?? {};
  for (const [k, w] of Object.entries(j.optionen ?? {})) {
    if (!(k in vorgabe)) fehler.push(`Option "${k}" gibt es beim Typ ${j.typ} nicht`);
    else if (ERLAUBT[k] && !ERLAUBT[k].includes(w)) fehler.push(`Option "${k}": ${JSON.stringify(w)} ist nicht erlaubt (${ERLAUBT[k].join(', ')})`);
    else if (typeof vorgabe[k] === 'number' && !(typeof w === 'number' && w >= 0)) fehler.push(`Option "${k}" muss eine Zahl ab 0 sein`);
  }
  const spiel = {
    id: j.id, titel: j.titel, typ: j.typ, kategorie: j.kategorie, beschreibung: j.beschreibung ?? '',
    spielerProTeam: j.spielerProTeam ?? 1, material: j.material ?? [], isolierung: !!j.isolierung,
    standardAktiv: j.standardAktiv !== false, autor: j.autor ?? '', lizenz: j.lizenz ?? '',
    optionen: { ...vorgabe, ...j.optionen }, anleitung: '', aufgaben: [], mindestens: j.mindestInhalte ?? 1,
  };
  if (j.anleitung) {
    try { spiel.anleitung = fs.readFileSync(sichererPfad(ordner, j.anleitung), 'utf8'); }
    catch { fehler.push(`Anleitung nicht lesbar: ${j.anleitung}`); }
  } else fehler.push('"anleitung" fehlt');

  let hinweis = '';
  if (BRAUCHT_INHALT(j.typ)) {
    for (const rel of j.inhalte ?? []) {
      try { spiel.aufgaben.push(...ladeInhalt(sichererPfad(ordner, rel), spiel, fehler)); }
      catch (e) { fehler.push(`Inhalt ${rel}: ${e.message}`); }
    }
    // Eigene, nicht mitgelieferte Inhalte: medien/<spiel-id>/inhalte.json
    const lokal = medienPfad && j.id ? path.join(medienPfad, j.id, 'inhalte.json') : null;
    if (lokal && fs.existsSync(lokal)) {
      const lf = [];
      try { spiel.aufgaben.push(...ladeInhalt(lokal, spiel, lf)); } catch (e) { lf.push(e.message); }
      if (lf.length) hinweis = `Eigene Medien: ${lf.length} fehlerhafte Einträge, z. B. ${lf[0]}`;
    }
    if (!j.inhalte?.length && !j.medien) fehler.push('"inhalte" fehlt (oder "medien": true für eigene Dateien)');
  }
  const bereit = !fehler.length && (!BRAUCHT_INHALT(j.typ) || spiel.aufgaben.length >= spiel.mindestens);
  if (!bereit && !fehler.length) hinweis ||= `${spiel.aufgaben.length} von mindestens ${spiel.mindestens} Aufgaben vorhanden – eigene Dateien nach medien/${j.id}/ legen`;
  return { ...spiel, fehler, hinweis, bereit, quelle: datei };
}

/** Liest alle Spielelisten (spiele.json). Fehlende optionale Listen werden übersprungen. */
export function ladeSpiele(listen, medienPfad) {
  const spiele = new Map();
  const meldungen = [];
  for (const liste of listen) {
    if (!fs.existsSync(liste)) { meldungen.push(`Spieleliste nicht gefunden: ${liste}`); continue; }
    let eintraege;
    try { eintraege = liesJson(liste).spiele; if (!Array.isArray(eintraege)) throw new Error('"spiele" fehlt'); }
    catch (e) { meldungen.push(`${liste}: ${e.message}`); continue; }
    for (const e of eintraege) {
      try {
        const s = ladeSpiel(sichererPfad(path.dirname(liste), e.pfad), medienPfad);
        if (s.id !== e.id) s.fehler.push(`id in der Liste (${e.id}) und in spiel.json (${s.id}) sind verschieden`);
        if (spiele.has(s.id)) { meldungen.push(`Spiel "${s.id}" ist doppelt, der zweite Eintrag wird ignoriert`); continue; }
        if (s.fehler.length) { s.bereit = false; s.hinweis = s.fehler[0]; meldungen.push(...s.fehler.map((f) => `${s.id}: ${f}`)); }
        spiele.set(s.id, s);
      } catch (err) { meldungen.push(`${e?.id ?? '?'}: ${err.message}`); }
    }
  }
  return { spiele, meldungen };
}
