// Erfundene Daten zum Ausprobieren, alle mit bsp gekennzeichnet und in den Einstellungen wieder entfernbar
import { heute, plus, neuId } from './basis.js'; import { db, A, F } from './kontext.js';
// Stall 1 und 2 haben 24 Abferkelbuchten, die 25. Sau kommt in Stall 3
const abferkeln = (ids, stall, datum) => { A.sauenUmstallen(ids.slice(0, 24), stall, '', datum); if (ids.length > 24) A.sauenUmstallen(ids.slice(24), 's3', '', datum); };
// Ein abgeschlossener früherer Zyklus: abgeferkelt, abgesetzt, Ferkel verkauft
function vorzyklus(g, ids, start, ende, a, kaeufer) {
  const zy = F.aktuell(g), stall = a % 2 ? 's2' : 's1'; abferkeln(ids, stall, plus(start, 112));
  ids.forEach((id, i) => { const leer = i === 4, l = i === 7 ? 9 : 12 + (a * 3 + i * 3) % 5; db.put({ id: `w_${zy.id}_${id}`, t: 'wurf', zyklusId: zy.id, sauId: id, besamt1: plus(start, 4), besamt2: plus(start, 5), scan: leer ? 'nicht' : 'traechtig', ...(leer ? {} : { abferkelDatum: plus(start, 118 + i % 3), lebend: l, tot: i % 3 ? 0 : 1, mumien: i === 1 ? 2 : 0, abgesetzt: l - (i === 2 ? 5 : i % 2), baycox: plus(start, 119 + i % 3) }) }); });
  const rest = F.saugAbgleich(zy).rest; if (rest > 0) A.tiereAbgang({ platz: { kat: 'Saugferkel', gruppe: F.fgId(zy), stall, bucht: '' }, art: 'Verendung', anzahl: rest, datum: plus(ende, -12) });
  A.absetzen(db.get(zy.id), ende, 's6'); db.put({ id: zy.id, fazErl: plus(ende, 21) }); for (const x of F.ferkelPlan(db.get(zy.id))) db.put({ id: `pe_${zy.id}_${x.p.id}`, t: 'planerl', zyklusId: zy.id, planId: x.p.id, erledigt: x.datum && x.datum < plus(ende, 21) ? x.datum : plus(ende, -20) });
  // Gruppe D steht heute in der Aufzucht (Stall 10 bis 15), Gruppe C ist verkauft bis auf die eigene Mast
  const H = heute(), g0 = F.fgId(zy), in_ = st => F.plaetze().find(x => x.gruppe === g0 && x.stall === st && x.kat === 'Ferkel bis 30 kg'), n = in_(stall).n, ziel = a === 2 ? ['s10'] : ['s10', 's11', 's12', 's13', 's14', 's15'];
  ziel.forEach((st, i) => { const z = Math.floor(n / ziel.length) + (i < n % ziel.length ? 1 : 0); A.tiereUmstallen({ platz: in_(stall), anzahl: z, stall: st, datum: plus(ende, 21), gewicht: z * 9 }); });
  if (a === 2) { const mast7 = db.get('s7')?.typ === 'Mast', v = n - 45 - (mast7 ? 38 : 0); A.tiereAbgang({ platz: in_('s10'), art: 'Verkauf', anzahl: v, datum: plus(H, -40), partnerId: kaeufer, gewicht: v * 28, itw: true }); A.tiereUmstallen({ platz: in_('s10'), anzahl: 45, stall: 's8', datum: plus(H, -38), gewicht: 45 * 30, katNach: 'Mastschwein' }); if (mast7) A.tiereUmstallen({ platz: in_('s10'), anzahl: 38, stall: 's7', datum: plus(H, -38), gewicht: 38 * 30, katNach: 'Mastschwein' }); }
  else A.tiereAbgang({ platz: in_('s13'), art: 'Verendung', anzahl: 1, datum: plus(H, -15) });
  return g0;
}
export function beispiel() {
  db.beispiel = true;
  try {
    const H = heute(), mast7 = db.get('s7')?.typ === 'Mast', z = (a, i) => (a * 7 + i * 5) % 6;
    const [k, v] = [['Beispiel Viehhandel', '000 000 000 0001'], ['Beispiel Jungsauen', '000 000 000 0002']].map(([name, vvvo]) => { const id = neuId('p'); db.put({ id, t: 'partner', name, vvvo }); return id; });
    const li = neuId('l'); db.put({ id: li, t: 'lieferant', name: 'Beispiel Futtermühle' });
    let gr;
    // Vier Gruppen mit je 25 Sauen an verschiedenen Stellen im Zyklus. B ferkelt gerade in Stall 2 und 3 ab
    ['A', 'B', 'C', 'D'].forEach((n, a) => {
      const start = plus(H, [-151, -120, -84, -49][a]), alt = a > 1, vor = alt ? plus(start, -147) : start, g = A.neueGruppe({ name: `Gruppe ${n}`, ab: 'absetzen', datum: vor, stallId: a % 2 ? 's2' : 's1' });
      const ids = A.sauenAnlegen({ nummern: Array.from({ length: 25 }, (_, i) => String((a + 1) * 100 + i + 1)), typ: 'Zuchtsau', art: 'Anfangsbestand', datum: vor, stall: 's6', gruppeId: g });
      // Sie sind schon länger auf dem Betrieb als die App-Daten zurückreichen
      ids.forEach((id, i) => db.put({ id, zugang: plus(H, -480 - a * 40 - (i % 5) * 70) }));
      if (alt) { const x = vorzyklus(g, ids, vor, start, a, k); if (a === 2) gr = x; }
      const zy = F.aktuell(g), w = (i, x) => db.put({ id: `w_${zy.id}_${ids[i]}`, t: 'wurf', zyklusId: zy.id, sauId: ids[i], ...x });
      ids.forEach((_, i) => w(i, { besamt1: plus(start, 4), besamt2: plus(start, 5) }));
      if (a !== 3) ids.forEach((_, i) => { const scan = i === 4 && a === 2 ? 'nicht' : i === 8 && a === 2 ? 'verworfen' : 'traechtig'; w(i, { scan, ...(scan === 'verworfen' ? { scanDatum: plus(start, 40) } : {}) }); });
      if (a === 3) db.put({ id: neuId('t'), t: 'termin', art: 'scan', gruppeId: g, zyklusId: zy.id, datum: H });
      if (a === 0) abferkeln(ids, 's1', plus(start, 112)); else if (a === 1) { A.sauenUmstallen(ids.slice(0, 13), 's2', '', plus(start, 112)); A.sauenUmstallen(ids.slice(13), 's3', '', plus(start, 112)); } else if (a === 2 && !mast7) A.sauenUmstallen(ids, 's7', '', plus(start, 35));
      if (a === 0) { ids.forEach((_, i) => w(i, { abferkelDatum: plus(start, 118 + i % 3), lebend: 12 + z(a, i) % 4, tot: i % 3 ? 0 : 1, mumien: i === 6 ? 1 : 0, abgesetzt: 11 + z(a, i) % 4 - (i % 4 === 0 ? 1 : 0) })); const tot = F.saugAbgleich(zy).rest; if (tot > 0) A.tiereAbgang({ platz: { kat: 'Saugferkel', gruppe: F.fgId(zy), stall: 's1', bucht: '' }, art: 'Verendung', anzahl: tot, datum: plus(H, -15) }); A.absetzen(db.get(zy.id), plus(H, -4), 's6'); }
      if (a === 0) { ids.forEach((_, i) => w(i, { baycox: plus(start, 119 + i % 3) })); for (const x of F.ferkelPlan(db.get(zy.id))) { const d = x.datum || (x.p.id === 'pp_ohr' ? plus(H, -20) : null); if (d && d <= H) db.put({ id: `pe_${zy.id}_${x.p.id}`, t: 'planerl', zyklusId: zy.id, planId: x.p.id, erledigt: d }); } }
      if (a === 1) ids.slice(0, 13).forEach((_, i) => w(i, { abferkelDatum: plus(H, -(i % 3)), lebend: 13 + z(a, i) % 4, tot: i % 2, mumien: 0, baycox: i % 3 === 2 ? plus(H, -1) : null }));
      if (a === 1) A.versetzen(zy.id, ids[2], new Map([[ids[5], 2]]), plus(H, -1));
    });
    A.sauenAnlegen({ nummern: ['621', '622', '623', '624'], oms: Array(4).fill('88810'), typ: 'Jungsau', art: 'Zukauf', datum: plus(H, -20), stall: 's5', partnerId: v, gewicht: 480 });
    const js = A.sauenAnlegen({ nummern: ['611', '612', '613', '614', '615', '616', '617', '618'], oms: Array(8).fill('88810'), typ: 'Jungsau', art: 'Zukauf', datum: plus(H, -65), stall: 's5', partnerId: v, gewicht: 840 }); A.sauenUmstallen(js, 's4', '', plus(H, -23));
    A.sauenAnlegen({ nummern: ['E1'], typ: 'Eber', art: 'Anfangsbestand', datum: plus(H, -150), stall: 's6' });
    const sf = F.plaetze().find(x => x.kat === 'Saugferkel'); A.tiereAbgang({ platz: sf, art: 'Verendung', anzahl: 3, datum: H }); db.put({ id: neuId('vm'), t: 'vermerk', datum: plus(H, -10), text: 'Beispiel: Quartalsmeldung erledigt' });
    db.put({ id: neuId('fu'), t: 'futter', datum: plus(H, -45), gruppe: gr, menge: 2900, sorte: 'Ferkelaufzucht', lieferantId: li, kosten: 1390 });
    const lahm = F.sauen().find(s => s.zs === '305'); db.put({ id: neuId('ge'), t: 'gesund', datum: plus(H, -3), art: 'Lahmheit', sauId: lahm.id, stall: lahm.stallId, bucht: '', notiz: 'Hinten links, beobachten' });
    [['s1', -41, 1, 0], ['s3', -9, 1, 1], ['s10', -30, 1, 0], ['s14', -29, 1, 0]].forEach(([stallId, d, s, t]) => db.put({ id: neuId('r'), t: 'reinigung', stallId, datum: plus(H, d), stall: !!s, tier: !!t, bemerkung: '' }));
    [['Futterautomat in Stall 4 prüfen', -2], ['Ohrmarken nachbestellen', 0]].forEach(([text, d]) => db.put({ id: neuId('a'), t: 'aufgabe', text, datum: plus(H, d) }));
    // Impfungen, Köderstellen und ein ITW-Verkauf
    // Je Impfung mehrere Durchgänge: Abstand des letzten zu heute, danach die ausgelassenen Sauen
    const zst = F.sauen().filter(s => s.typ === 'Zuchtsau'), inB = s => s.gruppeId === F.gruppen().find(g => g.name === 'Gruppe B').id, nr = s => Number(s.zs) % 100;
    const luecke = { bi_pavo: inB, bi_prrs: s => [103, 118, 211, 307, 412].includes(Number(s.zs)), bi_flu: s => nr(s) === 7, bi_app: () => false, bi_entw: () => false, bi_strep: () => false };
    for (const [id, vor] of [['bi_pavo', 60], ['bi_prrs', 112], ['bi_flu', 20], ['bi_app', 95], ['bi_entw', 75], ['bi_strep', 124]]) {
      const p = db.get(id); if (!p || p.aktiv === false) continue;
      for (let r = 0; r < 3; r++) {
        const d = plus(H, -vor - Math.round(r * p.monate * 30.4)), da = zst.filter(s => s.zugang <= d), fehlt = da.filter(r ? s => nr(s) === 3 + r * 4 : luecke[id]);
        const ein = (datum, l, notiz) => l.length && db.put({ id: neuId('im'), t: 'impfung', plan: id, name: p.name, datum, runde: d, sauen: l.map(s => s.id), mittel: `Beispielimpfstoff ${p.name}`, notiz });
        ein(d, da.filter(s => !fehlt.includes(s)), ''); if (r) ein(plus(d, 9), fehlt, 'Nachgeimpft');
      }
    }
    const ko = F.schaedlinge().liste.length ? [] : db.all('koeder').filter(k => k.aktiv !== false); if (ko.length) db.put({ id: neuId('mo'), t: 'monitoring', datum: plus(H, -80), mittel: 'Falle mit Futterköder', befunde: Object.fromEntries(ko.map((k, n) => [k.id, n % 3 === 1 ? 'Ratten' : ''])), bekDatum: plus(H, -79), bekMittel: 'Giftköder', bekTier: 'Ratten', notiz: '' });
    const o = [48.9, 11.5]; [['Hofwiese', '101', 1.42, 'Eigenbewirtschaftung', 0], ['Langer Acker', '215/2', 3.8, 'Verpachtet', 1], ['Waldstück', '330', 2.15, 'Gepachtet', 2]].forEach(([name, flur, ha, art, i]) => db.put({ id: neuId('fl'), t: 'flaeche', name, flur, gemarkung: 'Beispielgemarkung', ha, art, beschreibung: '', poly: [[0, 0], [.0012, .0004], [.001, .0021 + i * .0006], [-.0003, .0016 + i * .0006]].map(([a, b]) => [o[0] + a + i * .0017, o[1] + b + (i % 2) * .001]), pacht: i ? { partner: 'Beispiel Nachbar', beginn: plus(H, -400), dauer: 9, faellig: [{ tag: 1, monat: 10, betrag: 400 * ha }], pdf: null, ab: H } : null }));
  } finally { db.beispiel = false; }
}
// Nur in der Testversion: alles, was mit Tieren und Tagesarbeit zu tun hat, wird durch frische Beispieldaten ersetzt. Einstellungen und eigene Kontakte bleiben
const BLEIBT = ['betrieb', 'logo', 'partner', 'lieferant', 'stall', 'frist', 'plan', 'bimpf', 'jimpf', 'koeder', 'monitoring', 'taeglich', 'flaeche'];
export const beispielNeu = daten => { for (const r of daten) if (r.bsp || !BLEIBT.includes(r.t)) db.del(r.id); beispiel(); };
