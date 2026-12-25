import { randomInt } from 'node:crypto';

/** Dieses Spiel kommt in jeder Show vor und lässt sich nicht abschalten. */
export const PFLICHTSPIEL = 'blamieren-oder-kassieren';

/** Fisher-Yates. `zufall(n)` liefert eine Ganzzahl von 0 bis n-1. */
export function mischen(liste, zufall = randomInt) {
  const l = [...liste];
  for (let i = l.length - 1; i > 0; i--) {
    const j = zufall(i + 1);
    [l[i], l[j]] = [l[j], l[i]];
  }
  return l;
}

/**
 * Zieht `anzahl` verschiedene Spiele und legt zugleich ihre Reihenfolge fest.
 * Das Pflichtspiel ist immer dabei; sein Platz ist genauso zufällig wie jeder andere.
 */
export function losen(ids, anzahl, zufall = randomInt) {
  const alle = [...new Set(ids)];
  if (!alle.includes(PFLICHTSPIEL)) throw new Error(`Das Pflichtspiel "${PFLICHTSPIEL}" fehlt oder ist nicht spielbereit.`);
  const rest = alle.filter((i) => i !== PFLICHTSPIEL);
  if (rest.length < anzahl - 1) {
    throw new Error(`Für ${anzahl} Spiele sind nur ${rest.length + 1} aktiv. Bitte weitere Spiele aktivieren oder die Anzahl senken.`);
  }
  return mischen([PFLICHTSPIEL, ...mischen(rest, zufall).slice(0, anzahl - 1)], zufall);
}
