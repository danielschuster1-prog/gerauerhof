// Vorgänge, die mehrere Datensätze zusammen ändern
import { neuId, EINZEL, ABGANG } from './basis.js';

export function aktionen(db, F) {
  const { get, put, del, all } = db;
  const neueGruppe = ({ name, notiz, ab, datum, stallId }) => {
    const id = neuId('g'); put({ id, t: 'gruppe', name, notiz: notiz || '', aktiv: true });
    const z = { id: `z_${id}_1`, t: 'zyklus', gruppeId: id, nr: 1, stallId: stallId || 's1' };
    if (datum) z[{ absetzen: 'start', besamung: 'bes1Dat', abferkeln: 'abfDat' }[ab]] = datum;
    put(z); return id;
  };
  const bew = x => put({ id: neuId('b'), t: 'bewegung', ...x });

  // Neue Einzeltiere mit Nummer, dazu genau eine Buchung im Register
  const sauenAnlegen = ({ nummern, oms, typ, art, datum, stall, bucht, gruppeId, partnerId, ueber, gewicht, notiz, schein }) => {
    const ids = (nummern?.length ? nummern : oms.map(() => '')).map((zs, i) => { const id = neuId('sau'); put({ id, t: 'sau', zs, om: oms?.[i] || '', typ, jung: typ === 'Jungsau', status: 'aktiv', gruppeId: gruppeId || null, stallId: stall || '', bucht: bucht || '', zugang: datum, notiz: '' }); return id; });
    bew({ datum, art, kat: typ, anzahl: ids.length, sauen: ids, nach: { stall, bucht }, partnerId, ueber, gewicht, notiz, schein });
    return ids;
  };
  // Zuordnung zu einer Gruppe; aus einer Jungsau wird dabei eine Zuchtsau
  // Ohne gruppeId steht eine Sau im Bereich Ohne Gruppe oder, wenn sie verkauft werden soll, im Bereich Metzger
  const zuordnen = (ids, gruppeId, datum, metzger = false) => {
    const js = [];
    for (const id of ids) {
      const s = get(id); put({ id, t: 'sau', gruppeId: gruppeId || null, metzger: !gruppeId && metzger, ...(gruppeId && s.typ === 'Jungsau' ? { typ: 'Zuchtsau', jung: true } : {}) });
      if (gruppeId && s.typ === 'Jungsau') js.push(s);
    }
    if (js.length) bew({ datum, art: 'Typwechsel', kat: 'Jungsau', katNach: 'Zuchtsau', anzahl: js.length, sauen: js.map(s => s.id), notiz: `Eingliederung in ${get(gruppeId).name}` });
  };
  const sauenUmstallen = (ids, stall, bucht, datum, id, notiz = '') => {
    const je = new Map();
    for (const i of ids) { const s = get(i), k = `${s.typ}|${s.stallId || ''}|${s.bucht || ''}`; je.has(k) ? je.get(k).push(i) : je.set(k, [i]); put({ id: i, t: 'sau', stallId: stall, bucht: bucht || '' }); }
    let n = 0;
    for (const [k, l] of je) { const [kat, vs, vb] = k.split('|'); put({ id: id ? `${id}_${n++}` : neuId('b'), t: 'bewegung', datum, art: 'Umstallung', kat, anzahl: l.length, sauen: l, von: { stall: vs, bucht: vb }, nach: { stall, bucht: bucht || '' }, notiz }); }
  };
  // Ganze Gruppe; geht sie vor dem Abferkeln in einen Abferkelstall, werden dort auch die Ferkel geführt
  const gruppeUmstallen = (gid, stall, bucht, datum, notiz) => {
    const ids = F.sauen().filter(s => s.gruppeId === gid).map(s => s.id), z = F.aktuell(gid); sauenUmstallen(ids, stall, bucht, datum, null, notiz || '');
    if (z && get(stall).typ === 'Abferkeln' && !F.ersteAbferkelung(z)) put({ id: z.id, t: 'zyklus', stallId: stall });
    return ids.length;
  };
  const sauenAbgang = ({ ids, art, datum, partnerId, ueber, gewicht, notiz, schein }) => {
    const je = new Map(); for (const i of ids) { const s = get(i); je.has(s.typ) ? je.get(s.typ).push(s) : je.set(s.typ, [s]); }
    const alle = ids.length;
    for (const [kat, l] of je) bew({ datum, art, kat, anzahl: l.length, sauen: l.map(s => s.id), vorher: Object.fromEntries(l.map(s => [s.id, s.gruppeId || null])), von: { stall: l[0].stallId, bucht: l[0].bucht }, partnerId, ueber, gewicht: gewicht ? gewicht * l.length / alle : null, notiz, schein });
    for (const i of ids) put({ id: i, t: 'sau', status: { Verkauf: 'verkauft', Verendung: 'verendet', Notkeulung: 'notgekeult', Schlachtung: 'geschlachtet' }[art], abgang: datum, gruppeId: null });
  };

  // 1. oder 2. Besamung für die ganze Gruppe erledigt; sids sind die Sauen, die noch kein Datum haben. datum null nimmt es zurück.
  const besamungErledigt = (zid, n, datum, sids) => {
    const z = get(zid), alt = z[`bes${n}Erl`], f = 'besamt' + n;
    for (const sid of sids) { const w = F.wurf(zid, sid); if (datum && !w[f]) put({ id: w.id, t: 'wurf', zyklusId: zid, sauId: sid, [f]: datum }); else if (!datum && w[f] && (!alt || w[f] === alt)) put({ id: w.id, t: 'wurf', [f]: null }); }
    put({ id: zid, t: 'zyklus', [`bes${n}Erl`]: datum || null });
  };
  // Ferkel einer Sau auf andere verteilen; ziele: Map sauId -> Anzahl, 0 nimmt die Versetzung zurück
  const versetzen = (zid, von, ziele, datum) => {
    const w = F.wurf(zid, von), summeN = [...ziele.values()].reduce((a, b) => a + (b || 0), 0), da = (w.lebend || 0) + F.versetzt(zid, von).dazu.reduce((a, v) => a + v.anzahl, 0);
    if (summeN > da) throw new Error(`Bei der Sau sind nur ${da} Ferkel.`);
    for (const [nach, n] of ziele) { const id = `vs_${zid}_${von}_${nach}`, alt = get(id); if (n) { if (alt?.anzahl !== n) put({ id, t: 'versetzt', zyklusId: zid, von, nach, anzahl: n, datum }); } else if (alt) del(id); }
  };

  // Absetzen: Gruppe geht geschlossen in den Wartestall, ein neuer Zyklus beginnt
  const absetzen = (z, datum, zielStall) => {
    const m = F.mitglieder(z), aktiv = m.filter(s => s.status === 'aktiv' && s.gruppeId === z.gruppeId).map(s => s.id);
    const erst = m.filter(s => s.jung && F.wurf(z.id, s.id).abgesetzt > 0).map(s => s.id); erst.forEach(id => put({ id, t: 'sau', jung: false }));
    put({ id: z.id, t: 'zyklus', absErl: datum, sauen: m.map(s => s.id), jungWeg: erst });
    put({ id: `z_${z.gruppeId}_${z.nr + 1}`, t: 'zyklus', gruppeId: z.gruppeId, nr: z.nr + 1, start: datum, stallId: z.stallId || 's1' });
    if (zielStall && aktiv.length) sauenUmstallen(aktiv, zielStall, '', datum, 'um_' + z.id);
  };
  const absetzenZurueckMoeglich = z => {
    const n = get(`z_${z.gruppeId}_${z.nr + 1}`);
    return !!(z.absErl && n && n.id === F.aktuell(z.gruppeId)?.id && !F.wuerfe(n.id).length && !z.fazErl && !all('bewegung').some(b => b.gruppe === F.fgId(z) && b.kat === 'Ferkel bis 30 kg'));
  };
  const absetzenZurueck = z => {
    for (const b of all('bewegung').filter(b => b.id.startsWith(`um_${z.id}_`))) { for (const i of b.sauen) if (get(i)) put({ id: i, t: 'sau', stallId: b.von.stall, bucht: b.von.bucht }); del(b.id); }
    for (const i of z.jungWeg || []) if (get(i)) put({ id: i, t: 'sau', jung: true });
    del(`z_${z.gruppeId}_${z.nr + 1}`); put({ id: z.id, t: 'zyklus', absErl: null, sauen: null, jungWeg: null });
  };

  // Ferkel in der FAZ: Kategorie auf Mast, Stall bleibt
  const aufMast = ({ platz, anzahl, datum, notiz }) => {
    if (platz.kat !== 'Ferkel bis 30 kg') throw new Error('Nur Ferkel bis 30 kg.');
    if (get(platz.stall)?.typ !== 'Aufzucht') throw new Error('Nur in der FAZ.');
    const ort = { stall: platz.stall, bucht: platz.bucht };
    bew({ datum, art: 'Typwechsel', kat: 'Ferkel bis 30 kg', katNach: 'Mastschwein', anzahl, gruppe: platz.gruppe, von: ort, nach: ort, notiz });
  };
  // Umstallung oder Kategoriewechsel gezählter Tiere
  const tiereUmstallen = ({ platz, anzahl, stall, bucht, datum, gewicht, katNach, gruppeNach, notiz }) => {
    if (platz.kat === 'Ferkel bis 30 kg' && get(stall)?.typ === 'Mast') katNach = 'Mastschwein'; // im Maststall sind es Mastschweine, das Register bucht den Wechsel
    const wechsel = katNach && katNach !== platz.kat;
    bew({ datum, art: wechsel ? 'Typwechsel' : 'Umstallung', kat: platz.kat, ...(wechsel ? { katNach } : {}), anzahl, gruppe: platz.gruppe, gruppeNach: gruppeNach || '', von: { stall: platz.stall, bucht: platz.bucht }, nach: { stall, bucht: bucht || '' }, gewicht, notiz });
    const z = platz.gruppe?.startsWith('fg_') && get(platz.gruppe.slice(3));
    if (z && !z.fazErl && get(stall)?.typ === 'Aufzucht') put({ id: z.id, t: 'zyklus', fazErl: datum });
  };
  const tiereZugang = ({ kat, art, anzahl, stall, bucht, datum, gruppe, neuName, partnerId, ueber, gewicht, notiz, schein }) => {
    if (!gruppe && neuName) { gruppe = neuId('tg'); put({ id: gruppe, t: 'tiergruppe', name: neuName }); }
    bew({ datum, art, kat, anzahl, gruppe: gruppe || '', nach: { stall, bucht: bucht || '' }, partnerId, ueber, gewicht, notiz, schein });
  };
  const tiereAbgang = ({ platz, art, anzahl, datum, partnerId, ueber, gewicht, notiz, itw, schein }) =>
    bew({ datum, art, kat: platz.kat, anzahl, gruppe: platz.gruppe, von: { stall: platz.stall, bucht: platz.bucht }, partnerId, ueber, gewicht, notiz, itw: itw || undefined, schein });
  // Ein Verkauf über mehrere Ställe und Gruppen: eine Buchung je Platz, das Gesamtgewicht nach Stückzahl verteilt, der Lieferschein nur einmal
  const kgTeile = (zahlen, gewicht) => { const alle = zahlen.reduce((a, n) => a + n, 0); let kg = gewicht || 0; return zahlen.map((n, i) => { const g = !gewicht ? null : Math.round((i === zahlen.length - 1 ? kg : gewicht * n / alle) * 10) / 10; kg -= g || 0; return g; }); };
  const tiereVerkauf = ({ teile, gewicht, schein, notiz, ...rest }) => {
    const l = teile.filter(t => t.anzahl > 0), kg = kgTeile(l.map(t => t.anzahl), gewicht), verkauf = l.length > 1 ? neuId('v') : undefined;
    l.forEach((t, i) => bew({ ...rest, art: 'Verkauf', kat: t.platz.kat, anzahl: t.anzahl, gruppe: t.platz.gruppe, von: { stall: t.platz.stall, bucht: t.platz.bucht }, itw: rest.itw || undefined, gewicht: kg[i], notiz: i ? '' : notiz, schein: i ? undefined : schein, verkauf, teil: verkauf && i }));
  };
  const verkaufTeile = v => all('bewegung').filter(b => b.verkauf === v).sort((a, b) => a.teil - b.teil);
  // Den ganzen Verkauf ändern: Zahl je Teil in der Reihenfolge von verkaufTeile, 0 nimmt den Teil heraus
  const verkaufAendern = (v, { zahlen, gewicht, schein, notiz, ...rest }) => {
    const alle = verkaufTeile(v), l = alle.filter((_, i) => zahlen[i] > 0), n = zahlen.filter(x => x > 0), kg = kgTeile(n, gewicht);
    alle.forEach((b, i) => { if (!(zahlen[i] > 0)) del(b.id); }); l.forEach((b, i) => put({ id: b.id, ...rest, anzahl: n[i], gewicht: kg[i], notiz: i ? '' : notiz, schein: i ? null : schein }));
  };

  // Buchung löschen und die Einzeltiere dabei auf den Stand davor setzen
  // Nummern aus einem Abgang, die inzwischen eine neue Sau trägt: dann lässt er sich nicht mehr zurücknehmen
  const nummerVergeben = b => !ABGANG.includes(b.art) ? [] : (b.sauen || []).map(get).filter(s => s?.zs && all('sau').some(x => x.id !== s.id && x.status === 'aktiv' && String(x.zs) === String(s.zs)));
  const buchungLoeschbar = b => {
    if (b.auto || b.id.startsWith('um_')) return false;
    if (!EINZEL.includes(b.kat)) return true;
    const spaeter = all('bewegung').some(x => x.id !== b.id && x.sauen?.some(i => b.sauen?.includes(i)) && (x.datum > b.datum || (x.datum === b.datum && x.id > b.id)));
    if (spaeter) return false;
    if (nummerVergeben(b).length) return false;
    if (['Zukauf', 'Anfangsbestand'].includes(b.art)) return !all('wurf').some(w => b.sauen?.includes(w.sauId));
    return true;
  };
  const buchungLoeschen = b => {
    for (const i of b.sauen || []) {
      if (!get(i)) continue;
      if (['Zukauf', 'Anfangsbestand'].includes(b.art)) del(i);
      else if (b.art === 'Umstallung') put({ id: i, t: 'sau', stallId: b.von.stall, bucht: b.von.bucht });
      else if (b.art === 'Typwechsel') put({ id: i, t: 'sau', typ: b.kat, gruppeId: null });
      else put({ id: i, t: 'sau', status: 'aktiv', abgang: null, gruppeId: b.vorher?.[i] || null });
    }
    del(b.id);
  };
  return { besamungErledigt, versetzen, neueGruppe, bew, sauenAnlegen, zuordnen, sauenUmstallen, gruppeUmstallen, sauenAbgang, absetzen, absetzenZurueckMoeglich, absetzenZurueck, aufMast, tiereUmstallen, tiereZugang, tiereAbgang, tiereVerkauf, verkaufTeile, verkaufAendern, nummerVergeben, buchungLoeschbar, buchungLoeschen };
}
