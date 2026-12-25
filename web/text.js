import { esc } from './gemeinsam.js';
/** Kleiner Teil von Markdown für Spielanleitungen: Überschriften, Listen, fett. */
export function anleitungHtml(md) {
  const zeile = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  let html = '', liste = '';
  const zu = () => { if (liste) { html += `</${liste}>`; liste = ''; } };
  for (const z of String(md ?? '').split(/\r?\n/)) {
    let m;
    if ((m = /^#{1,6}\s+(.*)/.exec(z))) { zu(); html += `<h3>${zeile(m[1])}</h3>`; }
    else if ((m = /^\s*(?:[-*]|(\d+)\.)\s+(.*)/.exec(z))) { const t = m[1] ? 'ol' : 'ul'; if (liste !== t) { zu(); html += `<${t}>`; liste = t; } html += `<li>${zeile(m[2])}</li>`; }
    else if (z.trim()) { zu(); html += `<p>${zeile(z)}</p>`; }
  }
  zu(); return html;
}
