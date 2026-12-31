// Gebäudeplan nach der Skizze aus der Beschreibung
import { esc } from './basis.js';
export const FL = {
  1: '280,468 397,390 417,418 299,498', 2: '299,498 417,418 434,443 317,523', 3: '409,385 439,364 474,417 444,437', 4: '439,364 477,335 496,362 456,389', 5: '456,389 496,362 515,391 474,417',
  6: '398,288 423,273 543,192 576,244 434,340', 7: '412,256 532,177 543,192 423,273', 8: '295,229 328,209 363,261 330,283', 9: '328,209 483,104 518,156 363,261',
  10: '202,138 237,116 260,151 225,173', 11: '232,184 269,161 292,197 257,221', 12: '237,116 266,97 289,132 260,151', 13: '269,161 296,143 320,179 292,197', 14: '266,97 297,77 320,112 289,132', 15: '296,143 327,123 351,158 320,179',
};
const HAUS = ['173,311 295,229 330,283 208,363', '337,304 375,279 385,291 390,295 398,288 434,340 385,373', '385,373 428,346 434,358 392,386', '365,380 384,369 397,389 377,402', '397,390 409,385 444,437 434,443 417,418', '225,173 320,112 327,123 232,184', '86,218 148,178 201,258 140,298', '104,366 154,333 171,359 122,392', '126,398 149,382 176,423 154,438', '81,458 111,437 125,459 97,477'];
const GRUND = 'M33 238 300 62Q345 30 390 14L440 0 480 18 565 195 632 285V310L390 544H110L0 380 45 370 96 338Z', WOHN = '136,452 180,422 215,474 172,504', RUND = [[441, 48, 42], [381, 105, 35], [74, 249, 17], [397, 272, 14], [528, 330, 23], [578, 304, 24], [390, 509, 24]];
const mitte = p => { const l = p.split(' ').map(q => q.split(',').map(Number)); return [0, 1].map(i => l.reduce((s, q) => s + q[i], 0) / l.length); };
// info(stall) liefert { klasse, unten } für die Einfärbung und die zweite Zeile
// punkte: [{ x, y, t, an, id }], zum Beispiel Köderstellen
export function plan(staelle, info, aktion, punkte = []) {
  return `<svg class="hofplan" viewBox="30 0 602 544" role="group" aria-label="Gebäudeplan">
<path class="hofgrund" d="${GRUND}"/>
${RUND.map(c => `<circle class="rund" cx="${c[0]}" cy="${c[1]}" r="${c[2]}"/>`).join('')}
${HAUS.map(p => `<polygon class="haus" points="${p}"/>`).join('')}<polygon class="wohn" points="${WOHN}"/>
${staelle.filter(s => FL[s.nr]).map(s => { const [x, y] = mitte(FL[s.nr]), i = info(s); return `<g class="stall ${i.klasse || ''}" tabindex="0" role="button" data-a="${aktion}" data-x="${esc(s.id)}" aria-label="Stall ${esc(s.nr)} ${esc(s.name)}${i.unten ? ', ' + esc(i.unten) : ''}"><polygon points="${FL[s.nr]}"/><text x="${x}" y="${y + (i.unten ? 0 : 5)}">${esc(s.nr)}</text>${i.unten ? `<text class="u" x="${x}" y="${y + 13}">${esc(i.unten)}</text>` : ''}</g>`; }).join('')}${punkte.map(p => `<g class="koep${p.an ? ' an' : ''}" data-k="${esc(p.id)}"><circle cx="${p.x}" cy="${p.y}" r="12"/><text x="${p.x}" y="${p.y + 5.5}">${esc(p.t)}</text></g>`).join('')}</svg>`;
}
// Derselbe Plan als PNG für Excel, immer in den hellen Farben
export async function planBild(staelle, info) {
  const c = document.createElement('canvas'), k = 2; c.width = 602 * k; c.height = 544 * k; const g = c.getContext('2d'); g.scale(k, k); g.translate(-30, 0); g.lineJoin = 'round';
  const form = (d, f, s, b = 1) => { const p = new Path2D(d); g.fillStyle = f; g.fill(p); if (s) { g.strokeStyle = s; g.lineWidth = b; g.stroke(p); } }, eck = p => `M${p.replace(/,/g, ' ').replace(/ /g, ' ')}Z`;
  form(GRUND, '#fff3c4'); for (const [x, y, r] of RUND) { g.beginPath(); g.arc(x, y, r, 0, 7); g.strokeStyle = '#e9cfa6'; g.lineWidth = 1.2; g.stroke(); }
  for (const p of HAUS) form(eck(p), '#e4e0dc', '#b5aeaa'); form(eck(WOHN), '#7b7674', '#7b7674'); g.textAlign = 'center';
  for (const s of staelle) if (FL[s.nr]) { const [x, y] = mitte(FL[s.nr]), i = info(s); form(eck(FL[s.nr]), i.klasse ? '#f4a9bd' : '#ffffff', '#5c2a3a', 1.6); g.fillStyle = '#2b1a20'; g.font = '700 17px Arial, sans-serif'; g.fillText(s.nr, x, y + (i.unten ? 0 : 5)); if (i.unten) { g.font = '12px Arial, sans-serif'; g.fillText(i.unten, x, y + 13); } }
  const b = await new Promise(f => c.toBlob(f, 'image/png')); return { png: new Uint8Array(await b.arrayBuffer()), b: 602, h: 544 };
}
