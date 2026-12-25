import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TYPEN } from '../server/spiele.js';
import { BuzzerZentrale } from '../server/buzzer.js';
import { Show } from '../server/show.js';

export const warte = (ms) => new Promise((r) => setTimeout(r, ms));
export function spiel(id, typ, optionen = {}, aufgaben = [], mehr = {}) {
  return { id, titel: id, typ, kategorie: 'quiz', beschreibung: '', spielerProTeam: 1, material: [], isolierung: false, standardAktiv: true, bereit: true, hinweis: '', anleitung: '', optionen: { ...TYPEN[typ], reihenfolge: 'fest', ...optionen }, aufgaben: aufgaben.map((a) => ({ dateien: {}, ...a })), ...mehr };
}
export function baue(...spiele) {
  const alle = [spiel('blamieren-oder-kassieren', 'manuell'), ...spiele];
  const buzzer = new BuzzerZentrale({ quelle: 'software' });
  const show = new Show({ spiele: new Map(alle.map((s) => [s.id, s])), buzzer });
  const c = (cmd, mehr = {}) => show.befehl({ cmd, ...mehr });
  /** Startet eine Show, in der `id` als erstes Spiel läuft */
  const beginne = (id) => {
    c('einstellung', { anzahl: alle.length }); c('auslosen');
    show.z.ablauf.sort((a, b) => (b.spielId === id) - (a.spielId === id));
    c('show.starten'); c('spiel.waehlen', { index: 0 }); c('spiel.starten');
  };
  return { show, buzzer, c, beginne };
}
/** Legt ein Verzeichnis mit Spieleliste an */
export function verzeichnis(spiele) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sdg-'));
  for (const s of spiele) {
    fs.mkdirSync(path.join(d, s.id), { recursive: true });
    const { aufgaben, ...rest } = s;
    fs.writeFileSync(path.join(d, s.id, 'spiel.json'), JSON.stringify({ kategorie: 'quiz', titel: s.id, anleitung: 'a.md', ...rest }));
    fs.writeFileSync(path.join(d, s.id, 'a.md'), '## Regeln');
    if (aufgaben) fs.writeFileSync(path.join(d, s.id, 'inhalt.json'), JSON.stringify(aufgaben));
  }
  fs.writeFileSync(path.join(d, 'spiele.json'), JSON.stringify({ spiele: spiele.map((s) => ({ id: s.id, pfad: `${s.id}/spiel.json` })) }));
  return d;
}
