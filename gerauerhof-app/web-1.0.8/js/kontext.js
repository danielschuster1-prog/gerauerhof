// Gemeinsames für alle Ansichten
import { db, sichern, dateiAblegen, pdfAdresse } from './speicher.js'; import { fach } from './fach.js'; import { aktionen } from './aktionen.js';
import { xlsx, csv } from './excel.js'; import { neuId, heute } from './basis.js'; import { meldung, fenster } from './ui.js'; import { esc } from './basis.js';
export { db };
export const F = fach(db), A = aktionen(db, F);
export const akt = {}; // Klick-Aktionen: data-a="name" data-x="wert"
export const zu = { tag: heute(), monat: heute().slice(0, 7), bestand: 'staelle', gruppe: null, zyklus: null, wahl: new Set(), kat: '', von: '', bis: '', suche: '' };
export const B = { zeichne: () => {} };
export async function ausgeben(name, blaetter, art = 'xlsx', genau) {
  const n = genau ? name : `${name}_${heute()}`.replace(/[^\wäöüÄÖÜß-]+/g, '_');
  try { if (art === 'csv') await sichern(n + '.csv', csv(blaetter[0]), 'text/csv;charset=utf-8'); else await sichern(n + '.xlsx', art === 'mappe' ? blaetter : xlsx(blaetter), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); }
  catch (e) { if (!/declin|cancel|abort/i.test(`${e?.code} ${e?.message}`)) meldung(e?.message || 'Die Datei konnte nicht gespeichert werden.', true); }
}
// Partner aus der Auswahlliste oder neu angelegt
export function partner(w) {
  if (w.partnerId !== '+') return w.partnerId || null;
  if (!w.pName) throw new Error('Name fehlt.'); const id = neuId('p'); db.put({ id, t: 'partner', name: w.pName, vvvo: w.pVvvo || '', ueber: w.ueber || '' }); return id;
}
// Lieferschein: Feld fürs Formular, Ablegen beim Speichern, Ansehen
export const scheinFeld = (zeig, wert) => ({ k: 'schein', l: 'Lieferschein', typ: 'datei', zeig, wert });
// Name und Logo der App, änderbar unter Einstellungen, Betrieb. Gemerkt für die Anmeldeseite
const merk = () => { try { return JSON.parse(localStorage.getItem('hof_marke')) || {}; } catch { return {}; } };
export const appName = () => db.get('betrieb')?.appname || merk().name || 'Gerauerhof';
export const logoStil = l => l?.bild ? `--logo:url(${l.bild});--form:${l.form}` : ''; let markeAlt = '';
export const marke = () => { const alt = merk(), l = db.get('logo') || alt.logo, name = appName(), neu = JSON.stringify({ name, logo: l && { bild: l.bild, form: l.form } }); if (neu === markeAlt) return; markeAlt = neu; const s = document.documentElement.style; if (l?.bild) { s.setProperty('--logo', `url(${l.bild})`); s.setProperty('--form', l.form); } else { s.removeProperty('--logo'); s.removeProperty('--form'); } document.documentElement.classList.toggle('ohnelogo', l?.bild === ''); try { localStorage.setItem('hof_marke', neu); } catch { /* nur Merkhilfe */ } };
export const logo = k => `<span class="logo ${k}" aria-hidden="true"></span>`;
export const scheine = async w => { if (!w) return undefined; const l = [...w.alt]; for (const d of w.neu) l.push(await dateiAblegen(d)); return l.length ? l : null; };
akt.schein = async x => { const l = JSON.parse(x), u = await Promise.all(l.map(pdfAdresse)); fenster({ titel: 'Lieferschein', breit: true, inhalt: () => l.map((d, i) => `<figure style="margin:0 0 18px">${d.typ === 'bild' ? `<img src="${esc(u[i])}" alt="${esc(d.name)}" style="max-width:100%;display:block;border-radius:7px">` : ''}<figcaption style="margin-top:6px"><a href="${esc(u[i])}" target="_blank" rel="noopener">${esc(d.name)} öffnen</a></figcaption></figure>`).join('') }); };
akt.scheinZeile = ids => akt.schein(JSON.stringify(ids.split(' ').flatMap(i => db.get(i)?.schein || [])));
export const stallOpt = (leer = 'Bitte wählen') => [['', leer], ...F.staelle().map(s => [s.id, `${s.nr} ${s.name}`])];
export const buchtOpt = id => [['', 'keine Angabe'], ...(db.get(id)?.buchten || []).map(b => [b, b])];
export const buchtFeld = (stallFeld = 'stall', wert) => ({ k: 'bucht', l: 'Bucht', typ: 'wahl', wert, opt: w => buchtOpt(w[stallFeld]), zeig: w => (db.get(w[stallFeld])?.buchten || []).length > 0 });
