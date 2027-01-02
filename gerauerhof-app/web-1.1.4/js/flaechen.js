import { esc, heute, dat, zahl, summe, neuId, lies, MON } from './basis.js';
import { db, akt, zu, B, ausgeben } from './kontext.js'; import { lage, pdfAblegen, pdfAdresse } from './speicher.js';
import { formular, fenster, meldung, frage, knopf, $ } from './ui.js';
const ARTEN = [['Eigenbewirtschaftung', '#2f7a45'], ['Verpachtet', '#c2185b'], ['Gepachtet', '#1f6f8b']], farbe = f => /^#[0-9a-f]{6}$/i.test(f.farbe || '') ? f.farbe : ARTEN.find(a => a[0] === f.art)?.[1] || '#5c4a50';
const alle = () => db.all('flaeche').sort((a, b) => (a.name || a.flur || '').localeCompare(b.name || b.flur || '', 'de', { numeric: true }));
let karte, lagen, zeichnen = null;
export function flaechen() {
  const l = alle();
  return `<div class="zeile"><h1>Flächen</h1>${l.length ? knopf('exportFlaechen', 'Excel') : ''}${knopf('flaecheNeu', 'Fläche anlegen', '', 'haupt')}</div>
<div id="karte_leiste" style="margin:12px 0 8px"></div><div class="karte" id="karte"></div>
<div class="zeile" style="margin:12px 0">${ARTEN.map(([a, c]) => `<span class="zeile" style="gap:6px"><span class="pkt" style="--c:${c}"></span>${a} <b>${zahl(summe(l.filter(f => f.art === a), f => f.ha), 2)} ha</b></span>`).join('')}</div>
<div class="scroll"><table class="stack"><thead><tr><th>Name</th><th>Flur-Nr.</th><th>Gemarkung</th><th class="z">Größe ha</th><th>Nutzung</th><th>Pächter oder Verpächter</th><th></th></tr></thead><tbody>${l.map(f => `<tr><td class="voll"><b>${esc(f.name || 'Ohne Namen')}</b>${f.beschreibung ? `<div class="klein">${esc(f.beschreibung)}</div>` : ''}</td><td data-l="Flur-Nr.">${esc(f.flur || '–')}</td><td data-l="Gemarkung">${esc(f.gemarkung || '–')}</td><td class="z" data-l="Größe ha">${zahl(f.ha, 4)}</td><td data-l="Nutzung">${esc(f.art)}</td><td data-l="Partner">${esc(f.pacht?.partner || '–')}</td><td>${knopf('flaeche', 'Öffnen', f.id)}</td></tr>`).join('') || '<tr><td colspan="7" class="voll">Noch keine Fläche angelegt.</td></tr>'}</tbody></table></div>`;
}
// Die Karte bleibt beim Neuzeichnen der Seite erhalten
export function karteEin() {
  const platz = $('#karte'); if (!platz || !window.L) return;
  if (karte) platz.replaceWith(karte.getContainer());
  else {
    let v; try { v = JSON.parse(localStorage.getItem('hof_karte')); } catch { /* egal */ }
    karte = L.map(platz, { zoomControl: true, attributionControl: true }).setView(v?.m || [48.9, 11.5], v?.z || 8); karte.attributionControl.setPrefix('');
    if (lage.art !== 'claude') {
      const q = '© <a href="https://geodaten.bayern.de">Bayerische Vermessungsverwaltung</a>, CC BY 4.0', wms = (p, layers, o = {}) => L.tileLayer.wms('https://geoservices.bayern.de/od/wms/' + p, { layers, format: 'image/png', version: '1.1.1', maxZoom: 21, attribution: q, ...o });
      const luft = wms('dop/v1/dop20', 'by_dop20c', { format: 'image/jpeg' }), parz = wms('alkis/v1/parzellarkarte', 'by_alkis_parzellarkarte_farbe'), umr = wms('alkis/v1/parzellarkarte', 'by_alkis_parzellarkarte_umr_gelb', { transparent: true, minZoom: 15 });
      const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap-Mitwirkende', referrerPolicy: 'origin' });
      const ein = v?.g ? { 'Straßenkarte': osm, Luftbild: luft, Flurkarte: parz }[v.g] || osm : osm; ein.addTo(karte); umr.addTo(karte);
      L.control.layers({ 'Straßenkarte': osm, Luftbild: luft, Flurkarte: parz }, { Flurgrenzen: umr }).addTo(karte); karte.grund = v?.g; karte.on('baselayerchange', e => { karte.grund = e.name; merken(); });
    }
    const merken = () => { try { localStorage.setItem('hof_karte', JSON.stringify({ m: karte.getCenter(), z: karte.getZoom(), g: karte.grund })); } catch { /* egal */ } };
    karte.on('moveend', merken); lagen = L.layerGroup().addTo(karte);
    karte.on('click', e => { if (zeichnen) { zeichnen.p.push([e.latlng.lat, e.latlng.lng]); malen(); } });
    if (!v) { const b = alle().flatMap(f => f.poly || []); if (b.length) karte.fitBounds(b, { padding: [20, 20] }); }
  }
  setTimeout(() => karte.invalidateSize(), 0); malen();
}
const gross = p => { const R = 6378137, k = Math.PI / 180; let s = 0; for (let i = 0; i < p.length; i++) { const [a, b] = p[i], [c, d] = p[(i + 1) % p.length]; s += (d - b) * k * (2 + Math.sin(a * k) + Math.sin(c * k)); } return Math.abs(s * R * R / 2) / 1e4; };
function malen() {
  if (!karte) return; lagen.clearLayers();
  for (const f of alle()) if (f.poly?.length > 2 && f.id !== zeichnen?.id) { const n = document.createElement('span'); n.textContent = `${f.name || f.flur}, ${zahl(f.ha, 2)} ha`; L.polygon(f.poly, { color: farbe(f), weight: 2.5, fillOpacity: .38 }).bindTooltip(n).on('click', e => { if (!zeichnen) { L.DomEvent.stop(e); akt.flaeche(f.id); } }).addTo(lagen); }
  const le = $('#karte_leiste'); if (!le) return;
  if (zeichnen) {
    const f = db.get(zeichnen.id); L.polygon(zeichnen.p, { color: farbe(f), weight: 3, dashArray: '6 5' }).addTo(lagen); zeichnen.p.forEach(p => L.circleMarker(p, { radius: 6, color: '#2b1a20', fillColor: '#ffd21f', fillOpacity: 1 }).addTo(lagen));
    le.innerHTML = `<div class="warn zeile"><span style="margin-right:auto">Ecken von <b>${esc(f.name || f.flur)}</b> der Reihe nach antippen. ${zeichnen.p.length > 2 ? `Gezeichnet: ${zahl(gross(zeichnen.p), 2)} ha` : ''}</span>${knopf('zeichneZurueck', 'Punkt zurück')}${knopf('zeichneEnde', 'Abbrechen', '')}${knopf('zeichneEnde', 'Fertig', '1', 'haupt')}</div>`;
  } else le.innerHTML = lage.art === 'claude' ? '<p class="hilfe">In der Testversion fehlt das Kartenbild. In der fertigen App liegen hier Luftbild und Flurkarte der Bayerischen Vermessungsverwaltung.</p>' : '';
}
akt.zeichneZurueck = () => { zeichnen.p.pop(); malen(); };
akt.zeichneEnde = x => { if (x) { if (zeichnen.p.length < 3) return meldung('Eine Fläche braucht mindestens drei Ecken.', true); const { id, p } = zeichnen, g = gross(p); zeichnen = null; db.put({ id, poly: p.map(q => q.map(n => Math.round(n * 1e7) / 1e7)), ...(db.get(id).ha ? {} : { ha: Math.round(g * 1e4) / 1e4 }) }); } else zeichnen = null; malen(); };
akt.zeichne = id => { document.querySelectorAll('dialog').forEach(d => d.close()); zeichnen = { id, p: (db.get(id).poly || []).map(p => [...p]) }; if (zeichnen.p.length) karte?.fitBounds(zeichnen.p, { padding: [30, 30] }); malen(); $('#karte_leiste').scrollIntoView({ block: 'start' }); };
const faelligLesen = s => (s || '').split(/\n/).map(z => z.trim()).filter(Boolean).map(z => { const m = /^(\d{1,2})\.(\d{1,2})\.?\s*(?:[:;,]?\s*([\d.,]+)\s*(?:€|EUR)?)?$/i.exec(z); if (!m || +m[2] < 1 || +m[2] > 12 || +m[1] < 1 || +m[1] > new Date(2024, +m[2], 0).getDate()) throw new Error(`Fälligkeit „${z}“ verstehe ich nicht. Beispiel: 01.10. 1.250,00`); return { tag: +m[1], monat: +m[2], betrag: lies(m[3]) }; });
const maske = f => { const p = f.pacht || {}, pa = w => w.art !== 'Eigenbewirtschaftung';
  formular({ titel: f.id ? 'Fläche bearbeiten' : 'Fläche anlegen', felder: [{ k: 'name', l: 'Name', wert: f.name }, { k: 'flur', l: 'Flur-Nr.', wert: f.flur, pflicht: true }, { k: 'gemarkung', l: 'Gemarkung', wert: f.gemarkung, liste: [...new Set(alle().map(x => x.gemarkung).filter(Boolean))] }, { k: 'ha', l: 'Größe in ha', typ: 'zahl', wert: f.ha, hilfe: 'Leer lassen, dann wird die gezeichnete Größe übernommen.' }, { k: 'beschreibung', l: 'Beschreibung', typ: 'lang', wert: f.beschreibung }, { k: 'art', l: 'Nutzung', typ: 'wahl', wert: f.art, opt: ARTEN.map(a => [a[0], a[0]]) },
    { k: 'partner', l: 'Pächter oder Verpächter', wert: p.partner, zeig: pa }, { k: 'beginn', l: 'Beginn der Pacht', typ: 'datum', wert: p.beginn, zeig: pa }, { k: 'dauer', l: 'Pachtdauer in Jahren', typ: 'zahl', ganz: true, min: 1, wert: p.dauer, zeig: pa }, { k: 'faellig', l: 'Jährliche Fälligkeiten', typ: 'lang', zeig: pa, wert: (p.faellig || []).map(x => `${String(x.tag).padStart(2, '0')}.${String(x.monat).padStart(2, '0')}.${x.betrag ? ' ' + zahl(x.betrag, 2) : ''}`).join('\n'), hilfe: 'Je Zeile Tag, Monat und Betrag, zum Beispiel: 01.10. 1.250,00. Daraus entsteht jedes Jahr eine Aufgabe im Kalender.' }, { k: 'pdf', l: p.pdf ? `Pachtvertrag ersetzen (${p.pdf.name})` : 'Pachtvertrag als PDF', typ: 'pdf', zeig: pa }],
    ok: async w => { const id = f.id || neuId('fl'), { partner, beginn, dauer, faellig, pdf, ...r } = w, fl = faelligLesen(faellig); if (fl.length && !beginn) throw new Error('Für die Fälligkeiten fehlt der Beginn der Pacht.'); let d = p.pdf || null; if (pdf) d = await pdfAblegen(pdf);
      db.put({ id, t: 'flaeche', ...r, pacht: pa(w) ? { partner, beginn, dauer, faellig: fl, pdf: d, ab: p.ab || heute() } : null }); if (!f.id) { meldung('Fläche angelegt. Jetzt auf der Karte einzeichnen.'); setTimeout(() => akt.zeichne(id), 0); } } }); };
akt.flaecheNeu = () => maske({});
akt.flaeche = id => { const inhalt = () => { const f = db.get(id); if (!f) return ''; const p = f.pacht; return `<p><b>${zahl(f.ha, 4)} ha</b>, Flur-Nr. ${esc(f.flur)}${f.gemarkung ? `, Gemarkung ${esc(f.gemarkung)}` : ''}</p><p>${esc(f.art)}</p>${f.beschreibung ? `<p class="hilfe">${esc(f.beschreibung)}</p>` : ''}${p ? `<h3 class="abst">Pacht</h3><p>${esc(p.partner || 'Ohne Namen')}${p.beginn ? `, ab ${dat(p.beginn)}` : ''}${p.dauer ? `, ${p.dauer} Jahre` : ''}</p>${(p.faellig || []).length ? `<ul class="liste" style="margin-top:8px">${p.faellig.map(x => `<li>Jedes Jahr am ${esc(x.tag)}. ${MON[x.monat - 1]}${x.betrag ? `, ${zahl(x.betrag, 2)} €` : ''}</li>`).join('')}</ul>` : ''}` : ''}<div class="zeile" style="margin-top:16px">${p?.pdf ? knopf('pdf', 'Pachtvertrag öffnen', id) : ''}${knopf('zeichne', f.poly ? 'Umriss ändern' : 'Auf der Karte einzeichnen', id)}${knopf('flaecheBearb', 'Bearbeiten', id)}${knopf('flaecheWeg', 'Löschen', id, 'gefahr')}</div>`; };
  fenster({ titel: db.get(id).name || db.get(id).flur, inhalt: () => `<div data-live="s">${inhalt()}</div>`, live: () => ({ s: inhalt() }) }); };
akt.flaecheBearb = id => maske(db.get(id));
akt.flaecheWeg = id => frage('Fläche löschen?', `${db.get(id).name || db.get(id).flur} mit Umriss und Pachtdaten wird entfernt.`, 'Löschen', () => { db.del(id); document.querySelectorAll('dialog').forEach(d => d.close()); });
akt.pdf = async id => { const p = db.get(id).pacht.pdf, u = await pdfAdresse(p); fenster({ titel: p.name, inhalt: () => `<p><a href="${esc(u)}" target="_blank" rel="noopener">${esc(p.name)} öffnen</a></p>` }); };
akt.exportFlaechen = () => ausgeben('Flaechen', [{ name: 'Flächen', kopf: ['Name', 'Flur-Nr.', 'Gemarkung', 'Größe ha', 'Nutzung', 'Pächter/Verpächter', 'Pachtbeginn', 'Pachtdauer Jahre', 'Fälligkeiten', 'Beschreibung'], zeilen: alle().map(f => [f.name, f.flur, f.gemarkung, f.ha, f.art, f.pacht?.partner, f.pacht?.beginn, f.pacht?.dauer, (f.pacht?.faellig || []).map(x => `${x.tag}.${x.monat}.${x.betrag ? ` ${zahl(x.betrag, 2)} €` : ''}`).join('; '), f.beschreibung]) }]);
