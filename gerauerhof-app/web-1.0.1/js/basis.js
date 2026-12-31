// Datum, Zahlen, Text und die mitgelieferten Grundeinstellungen
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const p2 = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const heute = () => iso(new Date());
export const plus = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + Number(n)); return x.toISOString().slice(0, 10); };
export const plusMonate = (d, n) => { const j = Number(d.slice(0, 4)), m = Number(d.slice(5, 7)) - 1 + Number(n), l = new Date(Date.UTC(j, m + 1, 0)); return new Date(Date.UTC(j, m, Math.min(Number(d.slice(8)), l.getUTCDate()))).toISOString().slice(0, 10); };
export const tage = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
export const wtag = d => (new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7; // 0 = Montag
export const WT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export const WTL = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
export const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export const dat = d => d ? `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}` : '';
export const datK = d => d ? `${WT[wtag(d)]} ${d.slice(8, 10)}.${d.slice(5, 7)}.` : '';
export const kw = d => { const t = plus(d, 3 - wtag(d)); return 1 + Math.floor(tage(t.slice(0, 4) + '-01-01', t) / 7); };
export const istDatum = d => /^\d{4}-\d\d-\d\d$/.test(d || '') && !isNaN(Date.parse(d)) && plus(d, 0) === d;
export const zahl = (n, k = 0) => n == null || !isFinite(n) ? '–' : Number(n).toLocaleString('de-DE', { minimumFractionDigits: k, maximumFractionDigits: k });
// "1.234,5" und "1234.5" werden beide verstanden; leer oder unlesbar ergibt null
export const lies = s => {
  s = String(s ?? '').trim(); if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  return /^-?\d*\.?\d+$/.test(s) ? Number(s) : null;
};
export const neuId = t => t + '_' + Date.now().toString(36) + Array.from(crypto.getRandomValues(new Uint8Array(6)), b => (b % 36).toString(36)).join('');
export const summe = (l, f) => l.reduce((s, x) => s + (Number(f(x)) || 0), 0);
export const nachZs = (a, b) => String(a.zs || 'x' + a.om).localeCompare(String(b.zs || 'x' + b.om), 'de', { numeric: true }) || zsName(a).localeCompare(zsName(b), 'de', { numeric: true });

export const KAT = ['Saugferkel', 'Ferkel bis 30 kg', 'Mastschwein', 'Jungsau', 'Zuchtsau', 'Eber'];
export const EINZEL = ['Jungsau', 'Zuchtsau', 'Eber']; // mit eigener Nummer geführt
export const ZUGANG = ['Zukauf', 'Anfangsbestand'];
export const ABGANG = ['Verkauf', 'Verendung', 'Notkeulung', 'Schlachtung'];
export const VERLUST = ['Verendung', 'Notkeulung'];
export const artName = a => ({ Verendung: 'Tod', Typwechsel: 'Kategoriewechsel' }[a] || a);
// Einzeltiere heißen nach ihrer dreistelligen ZS-Nr., zugekaufte Jungsauen bis zur Vergabe nach der Ohrmarke
// V voran: verkauft oder verendet, die Nummer ist wieder frei. J hinten: Jungsau, bis zum ersten Mal Ferkel abgesetzt sind.
// Gespeichert bleibt immer nur die Nummer selbst.
export const mitJ = s => s.typ === 'Jungsau' || !!s.jung;
export const beimMetzger = s => !!s.metzger && !s.gruppeId;
export const zsName = s => s?.zs ? `${s.status && s.status !== 'aktiv' ? 'V ' : ''}${s.zs}${mitJ(s) ? ' J' : ''}` : s?.om ? 'OM ' + s.om : '?';
export const STALLTYP = ['Abferkeln', 'Jungsauen', 'Quarantäne', 'Warten/Decken', 'Aufzucht', 'Mast'];
export const GRUND = ['Lahmheit', 'Durchfall', 'Husten', 'Verletzung', 'Fieber', 'Schwanzbeißen', 'Impfung', 'Sonstiges'];

// Beschäftigungsmaterial je Stall nach ihrem Dokument 4.2; Stall 9 steht dort ohne Tiere
const material = nr => nr <= 3 ? 'Sauen: Strohkörbe über den Trögen. Ferkel: Seil im Ferkelnest' : nr === 4 ? 'Strohraufen (je 12 Tiere), zusätzlich Easyfix Luna je Bucht' : nr === 5 ? 'Strohraufen (je 12 Tiere)' : nr <= 7 ? 'Strohraufen' : nr === 8 ? 'Holzlatten' : nr === 9 ? '' : 'Strohraufe und Seil mit 2 Enden (je 24 Tiere), bei Auffälligkeiten zusätzlich Easyfix Luna';
const st = (nr, name, typ) => ({ id: 's' + nr, t: 'stall', nr, name, typ, material: material(nr), ...(typ === 'Abferkeln' ? { afb: nr === 3 ? 12 : 24 } : {}), buchten: [], aktiv: true });
const pp = (id, name, ziel) => ({ id: 'pp_' + id, t: 'plan', name, ziel, bezug: 'abferkeln', tage: null, aktiv: true });
// Grundeinstellungen: gelten, bis sie in den Einstellungen geändert werden. Gespeichert wird nur die Änderung.
export const GRUND_DATEN = [
  st(1, 'Abferkelbucht', 'Abferkeln'), st(2, 'Abferkelbucht', 'Abferkeln'), st(3, 'Abferkelbucht', 'Abferkeln'),
  st(4, 'Breiautomaten', 'Jungsauen'), st(5, 'Quarantäne', 'Quarantäne'), st(6, 'Warte/Deck', 'Warten/Decken'),
  st(7, 'Anbaustall', 'Warten/Decken'), st(8, 'Pferdestall', 'Mast'), st(9, 'Mast', 'Mast'),
  ...[10, 11, 12, 13, 14, 15].map(n => st(n, 'Ferkelaufzucht', 'Aufzucht')),
  { id: 'frist_basis', t: 'frist', ab: '2000-01-01', bes1: 4, bes2: 5, abferkeln: 115, saeugen: 28, faz: 21, rhythmus: 35, typDatum: 'absetzen' },
  pp('eisen', 'Eisen/Naxcel', 'Ferkel'), pp('schwanz', 'Schwanzkupieren', 'Ferkel'), pp('ohr', 'Ohrmarken setzen', 'Ferkel'),
  { ...pp('baycox', 'Baycox', 'Ferkel'), tage: 1, jeSau: true }, // je Wurf abgehakt, gerechnet ab dem Abferkeltag der Sau
  { id: 'tg_traenke', t: 'taeglich', text: 'Tränk- und Fütterungssystem kontrollieren und ggf. warten', ab: '2026-12-31', aktiv: true },
  // Köderstellen nach dem Plan des Betriebs, Lage in Koordinaten des Gebäudeplans
  ...[[435, 428], [391, 380], [400, 324], [350, 264], [383, 236], [313, 130]].map(([x, y], i) => ({ id: 'ko_' + (i + 1), t: 'koeder', ort: String(i + 1), x, y, notiz: '', aktiv: true })),
  ...[['entw', 'Entwurmung'], ['flu', 'Flu3/Flu1'], ['pavo', 'Pavo'], ['app', 'APP'], ['prrs', 'PRRS'], ['strep', 'Streptokokken + Coli']].map(([id, name]) => ({ id: 'bi_' + id, t: 'bimpf', name, monate: 4, start: null, aktiv: true })),
  // Eingliederung: dieselben Impfungen wie im Bestand (Name von dort), die Tage trägt sie ein
  ...['flu', 'pavo', 'app', 'prrs', 'strep'].map(id => ({ id: 'ji_' + id, t: 'jimpf', von: 'bi_' + id, name: '', tag: null, aktiv: true })),
];
export const inTagen = n => n === 1 ? 'morgen' : `in ${n} Tagen`;
