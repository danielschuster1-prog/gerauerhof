// Datenhaltung: sofort lokal gespeichert, danach abgeglichen.
// Drei Wege: eigener Server mit Anmeldung, Testversion als Claude-Seite, notfalls nur dieser Browser.
import { GRUND_DATEN } from './basis.js';
const grund = new Map(GRUND_DATEN.map(r => [r.id, r]));
const basis = new Map(); let ops = [], sicht = new Map(grund), v = 0, seit = 0, letzte = 0;
const hoerer = new Set(); export const beiAenderung = f => hoerer.add(f);
let gemeldet = false; const melde = () => { v++; if (!gemeldet) { gemeldet = true; queueMicrotask(() => { gemeldet = false; hoerer.forEach(f => f()); }); } };
export const lage = { art: 'lokal', ich: null, netz: navigator.onLine !== false, fehler: '', einrichten: false, offen: () => ops.length };

const gespeichert = id => { let r = basis.get(id); for (const o of ops) if (o.id === id) r = o.del ? { id, t: o.t, del: 1 } : { ...(r?.del ? {} : r), ...o.patch, id, t: o.t }; return r; };
const neuSehen = id => { const r = gespeichert(id), g = grund.get(id); if (!r) g ? sicht.set(id, g) : sicht.delete(id); else if (r.del) sicht.delete(id); else sicht.set(id, { ...g, ...r }); };
const nachTyp = { v: -1, m: new Map() };
export const db = {
  get: id => sicht.get(id),
  all: t => { if (nachTyp.v !== v) { nachTyp.v = v; nachTyp.m = new Map(); for (const r of sicht.values()) nachTyp.m.has(r.t) ? nachTyp.m.get(r.t).push(r) : nachTyp.m.set(r.t, [r]); } return (nachTyp.m.get(t) || []).slice(); },
  version: () => v,
  put: r => {
    if (lage.ich?.lesen) throw new Error('Dieser Zugang darf nur lesen.');
    const alt = sicht.get(r.id), t = r.t || alt?.t, patch = {};
    for (const [k, w] of Object.entries(r)) if (k !== 'id' && k !== 't' && w !== undefined && JSON.stringify(w) !== JSON.stringify(alt?.[k])) patch[k] = w;
    if (!alt) { if (lage.ich) patch.wer = lage.ich.name; if (db.beispiel) patch.bsp = true; } else if (!Object.keys(patch).length) return;
    schreibe({ id: r.id, t, patch });
  },
  del: id => { if (lage.ich?.lesen) throw new Error('Dieser Zugang darf nur lesen.'); const r = sicht.get(id); if (r) schreibe({ id, t: r.t, del: 1 }); },
  beispiel: false,
};
function schreibe(o) { o.ts = letzte = Math.max(Date.now(), letzte + 1); ops.push(o); neuSehen(o.id); melde(); if (lage.art === 'claude') claudeSchreiben(o.id); else { idb('ops', 'readwrite', s => s.put(o, o.ts)).catch(() => { lage.fehler = 'Dieses Gerät kann nichts zwischenspeichern.'; }); planen(300); } }

// ---- IndexedDB
let idbP; const auf = () => idbP ||= new Promise((ok, nein) => { const r = indexedDB.open('gerauerhof', 1); r.onupgradeneeded = () => ['recs', 'ops', 'meta', 'blob'].forEach(n => r.result.createObjectStore(n)); r.onsuccess = () => ok(r.result); r.onerror = () => nein(r.error); });
const idb = async (n, modus, f) => { const d = await auf(); return new Promise((ok, nein) => { const t = d.transaction(n, modus), r = f(t.objectStore(n)); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => nein(t.error); }); };
async function ladeLokal() {
  try { for (const r of await idb('recs', 'readonly', s => s.getAll())) basis.set(r.id, r); ops = [...await idb('ops', 'readonly', s => s.getAll()), ...ops]; letzte = ops.at(-1)?.ts || 0; seit = await idb('meta', 'readonly', s => s.get('seit')) || 0; } catch { /* z. B. privates Fenster */ }
  new Set([...basis.keys(), ...ops.map(o => o.id)]).forEach(neuSehen); melde();
}
const vergesse = async mitOps => { basis.clear(); seit = 0; await idb('recs', 'readwrite', s => s.clear()); await idb('meta', 'readwrite', s => s.clear()); if (mitOps) { ops = []; await idb('ops', 'readwrite', s => s.clear()); await idb('blob', 'readwrite', s => s.clear()); } sicht = new Map(grund); ops.forEach(o => neuSehen(o.id)); melde(); };

// ---- Eigener Server
// Manche Webhoster sperren PATCH und PUT, deshalb steht die Methode in X-Methode
export async function api(weg, body, methode) {
  const r = await fetch('api/' + weg, { method: body ? 'POST' : 'GET', headers: { 'X-Hof': '1', ...(methode ? { 'X-Methode': methode } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body), cache: 'no-store' });
  const d = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(d.fehler || 'Der Server antwortet nicht richtig.'), { status: r.status }); return d;
}
let uhr, laeuft = false; const planen = ms => { if (lage.art !== 'server') return; clearTimeout(uhr); uhr = setTimeout(abgleichen, ms); };
export async function abgleichen() {
  if (laeuft || lage.art !== 'server' || !lage.ich) return; laeuft = true; let naechste = 2e4;
  try {
    if (!lage.ich.lesen) {
      for (const k of await idb('blob', 'readonly', s => s.getAllKeys())) { const b = await idb('blob', 'readonly', s => s.get(k)); if (b.hoch) continue; const hoch = method => fetch('api/datei/' + k, { method, headers: { 'X-Hof': '1', 'X-Methode': 'PUT', 'X-Name': encodeURIComponent(b.name) }, body: b.blob }); let r = await hoch('PUT'); if ([403, 404, 405, 501].includes(r.status)) r = await hoch('POST'); if (r.status === 401) throw Object.assign(new Error(), { status: 401 }); if (r.ok) await idb('blob', 'readwrite', s => s.put({ ...b, hoch: 1 }, k)); }
    }
    const teil = lage.ich.lesen ? [] : ops.slice(0, 500), r = await api('abgleich', { seit, jetzt: Date.now(), ops: teil });
    const weg = new Set(teil), ids = new Set(teil.map(o => o.id)); ops = ops.filter(o => !weg.has(o));
    for (const x of r.recs) { basis.set(x.id, { ...x.d, id: x.id, t: x.t, ...(x.del ? { del: 1 } : {}) }); ids.add(x.id); }
    seit = r.rev; ids.forEach(neuSehen);
    await idb('recs', 'readwrite', s => { for (const x of r.recs) s.put(basis.get(x.id), x.id); }); await idb('meta', 'readwrite', s => s.put(seit, 'seit')); if (teil.length) await idb('ops', 'readwrite', s => teil.forEach(o => s.delete(o.ts)));
    const vorher = lage.netz && !lage.fehler; lage.netz = true; lage.fehler = ''; if (ids.size || !vorher) melde(); if (r.mehr || ops.length) naechste = 50;
  } catch (e) {
    if (e.status === 401) { lage.ich = null; localStorage.removeItem('hof_ich'); await vergesse(false).catch(() => {}); }
    else if (e.status) lage.fehler = e.message; else lage.netz = false; melde();
  }
  laeuft = false; planen(naechste);
}
export async function angemeldet(ich) { lage.ich = ich; lage.einrichten = false; localStorage.setItem('hof_ich', JSON.stringify(ich)); melde(); await abgleichen(); }
export async function abmelden() { await api('abmelden', {}); lage.ich = null; localStorage.removeItem('hof_ich'); await vergesse(true); }

// ---- Testversion als Claude-Seite
let cdb, cassets, cdown, aktiv = 0; const schlange = new Map(), wartend = [];
// Höchstens vier Schreibvorgänge gleichzeitig, sonst bremst der Speicher
async function frei(f) { if (aktiv >= 4) await new Promise(w => wartend.push(w)); aktiv++; try { return await f(); } finally { aktiv--; wartend.shift()?.(); } }
function claudeSchreiben(id) {
  const lauf = (schlange.get(id) || Promise.resolve()).then(() => frei(async () => {
    const mein = ops.filter(o => o.id === id); if (!mein.length) return; const r = gespeichert(id), ref = cdb.doc('daten/' + id);
    for (let i = 0; ; i++) try { r.del ? await ref.delete() : await ref.set(JSON.parse(JSON.stringify(r))); break; } catch (e) { if (i > 9 || !['unavailable', 'resource_exhausted'].includes(e.code)) { lage.fehler = 'Eine Eingabe konnte nicht gespeichert werden.'; melde(); return; } await new Promise(f => setTimeout(f, 800 * 2 ** Math.min(i, 4) * (1 + Math.random()))); }
    r.del ? basis.delete(id) : basis.set(id, r); ops = ops.filter(o => !mein.includes(o)); neuSehen(id); melde();
  })); schlange.set(id, lauf);
}
async function startClaude() {
  [cdb, cassets, cdown] = await Promise.all(['db', 'assets', 'downloads'].map(n => window.claude.use(n).catch(() => null)));
  if (!cdb) return false; lage.art = 'claude';
  return new Promise(ok => {
    const t = setTimeout(() => { lage.fehler = 'Die Daten sind gerade nicht erreichbar.'; melde(); ok(true); }, 1e4);
    cdb.collection('daten').onSnapshot(s => { const neu = new Map(s.docs.map(d => [d.id, d.data()])), ids = new Set([...basis.keys(), ...neu.keys()]); basis.clear(); neu.forEach((r, id) => basis.set(id, { ...r })); ids.forEach(neuSehen); if (!s.metadata.fromCache) { clearTimeout(t); if (lage.fehler.startsWith('Die Daten')) lage.fehler = ''; ok(true); } melde(); },
      () => { clearTimeout(t); lage.fehler = 'Die Verbindung zu den Daten ist abgebrochen. Bitte neu laden.'; melde(); ok(true); });
  });
}

export async function starte() {
  if (window.claude?.use) { if (await startClaude()) return; await ladeLokal(); return; }
  await ladeLokal();
  try { const r = await api('ich'); if (r.hof) { lage.art = 'server'; lage.ich = r.ich; lage.einrichten = r.einrichten; if (r.ich) localStorage.setItem('hof_ich', JSON.stringify(r.ich)); else { localStorage.removeItem('hof_ich'); await vergesse(false).catch(() => {}); } } }
  catch { const i = localStorage.getItem('hof_ich'); lage.art = 'server'; lage.netz = false; if (i) lage.ich = JSON.parse(i); }
  addEventListener('online', () => planen(0)); addEventListener('offline', () => { lage.netz = false; melde(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) planen(0); });
  navigator.storage?.persist?.(); planen(0);
}

// ---- Dateien
export async function pdfAblegen(datei) {
  if (datei.size > 24e6) throw new Error('Die PDF ist größer als 24 MB.');
  if (new TextDecoder().decode(await datei.slice(0, 5).arrayBuffer()) !== '%PDF-') throw new Error('Das ist keine PDF-Datei.');
  if (lage.art === 'claude') { if (!cassets) throw new Error('In dieser Ansicht lassen sich keine Dateien hochladen.'); const a = await cassets.upload(datei.type ? datei : new Blob([datei], { type: 'application/pdf' })); return { id: a.id, name: datei.name }; }
  const id = 'd_' + crypto.getRandomValues(new Uint32Array(3)).join(''); await idb('blob', 'readwrite', s => s.put({ blob: datei, name: datei.name }, id)); planen(0); return { id, name: datei.name };
}
// Lieferscheine: Fotos werden verkleinert und als JPG abgelegt (dabei fallen auch Aufnahmeort und Geräteangaben weg)
export async function dateiAblegen(datei) {
  if (datei.type === 'application/pdf' || /\.pdf$/i.test(datei.name)) return { ...await pdfAblegen(datei), typ: 'pdf' };
  let b; try { b = await createImageBitmap(datei); } catch { throw new Error('Diese Datei lässt sich nicht lesen. Bitte ein Foto oder eine PDF nehmen.'); }
  const k = Math.min(1, 2200 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height); b.close();
  const blob = await new Promise((ok, nein) => c.toBlob(o => o ? ok(o) : nein(new Error('Das Foto konnte nicht verarbeitet werden.')), 'image/jpeg', .82)), name = datei.name.replace(/\.\w+$/, '') + '.jpg';
  if (lage.art === 'claude') { if (!cassets) throw new Error('In dieser Ansicht lassen sich keine Dateien hochladen.'); return { id: (await cassets.upload(blob)).id, name, typ: 'bild' }; }
  const id = 'd_' + crypto.getRandomValues(new Uint32Array(3)).join(''); await idb('blob', 'readwrite', s => s.put({ blob, name }, id)); planen(0); return { id, name, typ: 'bild' };
}
export async function pdfAdresse(p) { if (lage.art === 'claude') return '/_blob/' + p.id; const b = await idb('blob', 'readonly', s => s.get(p.id)).catch(() => null); return b ? URL.createObjectURL(b.blob) : 'api/datei/' + p.id; }
export async function sichern(name, daten, typ) {
  const blob = new Blob([daten], { type: typ });
  if (window.claude?.use) { cdown ||= await window.claude.use('downloads').catch(() => null); if (!cdown) throw new Error('Herunterladen ist in dieser Ansicht nicht möglich.'); await cdown.save({ filename: name, data: blob }); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
}
export const alleDaten = () => [...new Set([...basis.keys(), ...ops.map(o => o.id)])].map(gespeichert).filter(r => r && !r.del);
// Sicherung einlesen: Hofbestand ersetzen. Typen, die in der Datei vorkommen, werden vollständig durch die Datei ersetzt.
// Anmeldungen und Sitzungen liegen nicht in diesen Einträgen und bleiben.
export function hofErsetzen(daten) {
  const ids = new Set(daten.map(r => r.id)), typen = new Set(daten.map(r => r.t));
  for (const r of alleDaten()) if (ids.has(r.id) || (typen.has(r.t) && !grund.has(r.id))) db.del(r.id);
  for (const r of daten) db.put(r);
}
// Hofbestand löschen: Gruppen, Sauen, Bestandsregister. Dateien (Lieferscheine, Verträge) auf dem Gerät und auf dem Server.
// Anmeldungen und Sitzungen liegen in anderen Tabellen und bleiben.
export const HOF_LOESCHEN = ['gruppe', 'zyklus', 'sau', 'wurf', 'bewegung', 'tiergruppe', 'versetzt', 'planerl'];
export async function hofLeeren() {
  for (const r of alleDaten()) if (HOF_LOESCHEN.includes(r.t)) db.del(r.id);
  for (const r of alleDaten()) {
    if (r.schein) db.put({ id: r.id, schein: null });
    if (r.t === 'flaeche' && r.pacht?.pdf) db.put({ id: r.id, pacht: { ...r.pacht, pdf: null } });
  }
  try { await idb('blob', 'readwrite', s => s.clear()); } catch { /* z. B. privates Fenster */ }
  if (lage.art === 'server' && lage.ich && !lage.ich.lesen) await api('dateien-leeren', {});
}

// Logo: Hintergrund wegnehmen, Rand abschneiden. Übrig bleibt nur die Form, eingefärbt wird sie in der Oberfläche
export async function logoBereiten(datei) {
  const adr = await new Promise((ok, nein) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = nein; r.readAsDataURL(datei); }), b = new Image(); b.src = adr; try { await b.decode(); } catch { throw new Error('Diese Datei lässt sich nicht lesen. Bitte PNG, JPG oder SVG nehmen.'); }
  const bw = b.naturalWidth || 800, bh = b.naturalHeight || 800, k = Math.min(1, 1600 / Math.max(bw, bh)), malen = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
  const [c, x] = malen(Math.round(bw * k), Math.round(bh * k)); x.drawImage(b, 0, 0, c.width, c.height); const W = c.width, H = c.height, bild = x.getImageData(0, 0, W, H), p = bild.data, hell = i => .3 * p[i] + .59 * p[i + 1] + .11 * p[i + 2];
  const ecken = [0, W - 1, W * (H - 1), W * H - 1].map(i => i * 4), frei = ecken.some(i => p[i + 3] < 30), grund = ecken.map(hell).sort((m, n) => m - n)[2], dunkel = !frei && grund < 128; let l = W, o = H, r = -1, u = -1;
  for (let i = 0, n = 0; i < p.length; i += 4, n++) { const a = frei ? p[i + 3] : Math.max(0, Math.min(255, ((dunkel ? hell(i) - grund : grund - hell(i)) - 16) * 255 / ((dunkel ? 255 - grund : grund) - 56))); p[i] = p[i + 1] = p[i + 2] = 255; p[i + 3] = a; if (a > 40) { const X = n % W, Y = n / W | 0; l = Math.min(l, X); r = Math.max(r, X); o = Math.min(o, Y); u = Math.max(u, Y); } }
  if (r < l) throw new Error('In diesem Bild ist kein Logo zu erkennen.'); x.putImageData(bild, 0, 0); const w = r - l + 1, h = u - o + 1;
  for (let g = 480; g > 100; g -= 80) { const m = Math.min(1, g / Math.max(w, h)), [z, y] = malen(Math.max(1, Math.round(w * m)), Math.max(1, Math.round(h * m))); y.imageSmoothingQuality = 'high'; y.drawImage(c, l, o, w, h, 0, 0, z.width, z.height); const s = z.toDataURL('image/png'); if (s.length < 14e4) return { bild: s, form: Math.round(w / h * 1000) / 1000 }; }
  throw new Error('Das Logo ist zu aufwendig. Bitte eine einfachere Fassung nehmen.');
}
