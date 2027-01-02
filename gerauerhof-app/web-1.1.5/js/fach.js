// Fachlogik: Fristen, Sauengruppen, Bestandsbuchungen, Kalender. Ohne Oberfläche, damit sie testbar bleibt.
import { plus, plusMonate, tage, summe, nachZs, dat, heute, KAT, EINZEL, ABGANG, VERLUST, zsName } from './basis.js';

export function fach(db) {
  const { all, get } = db;
  let stand = -1, merk = {};
  const einmal = (k, f) => { if (stand !== db.version()) { stand = db.version(); merk = {}; } return k in merk ? merk[k] : (merk[k] = f()); };
  const nachFeld = (t, feld) => einmal(`ix_${t}_${feld}`, () => { const m = new Map(); for (const r of all(t)) { const k = r[feld]; m.has(k) ? m.get(k).push(r) : m.set(k, [r]); } return m; });

  const frist = d => { const l = all('frist').sort((a, b) => a.ab < b.ab ? -1 : 1); return l.filter(f => f.ab <= (d || heute())).at(-1) || l[0]; };
  const staelle = () => all('stall').filter(s => s.aktiv !== false).sort((a, b) => a.nr - b.nr);
  const stallName = id => { const s = get(id); return s ? `${s.nr} ${s.name}` : 'ohne Stall'; };
  const ort = p => p?.stall ? stallName(p.stall) + (p.bucht ? `, ${p.bucht}` : '') : '';

  // ---- Sauengruppen und Zyklen
  const gruppen = () => all('gruppe').filter(g => g.aktiv !== false).sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }));
  const zyklen = gid => (nachFeld('zyklus', 'gruppeId').get(gid) || []).slice().sort((a, b) => a.nr - b.nr);
  const aktuell = gid => zyklen(gid).at(-1);
  const sauen = () => all('sau').filter(s => s.status === 'aktiv');
  // ZS-Spanne: in den Einstellungen, Vorgabe 100–800. Vergebene Nummern aktiver Sauen; verkaufte/verendete Nummern sind wieder frei.
  const zsSpanne = () => {
    const b = get('betrieb') || {};
    const von = Number.isInteger(b.zsVon) ? b.zsVon : 100, bis = Number.isInteger(b.zsBis) ? b.zsBis : 800;
    return von >= 1 && bis >= von ? { von, bis } : { von: 100, bis: 800 };
  };
  const freieZs = () => {
    const { von, bis } = zsSpanne(), da = new Set();
    for (const s of sauen()) { const n = Number(s.zs); if (Number.isInteger(n) && n >= von && n <= bis) da.add(n); }
    const teile = [];
    for (let i = von, start = null; i <= bis + 1; i++) {
      const frei = i <= bis && !da.has(i);
      if (frei) { if (start == null) start = i; }
      else if (start != null) { teile.push(start === i - 1 ? String(start) : start + '-' + (i - 1)); start = null; }
    }
    return { von, bis, teile, text: teile.join(', ') };
  };
  const wuerfe = zid => nachFeld('wurf', 'zyklusId').get(zid) || [];
  const wurf = (zid, sid) => get(`w_${zid}_${sid}`) || { id: `w_${zid}_${sid}`, t: 'wurf', zyklusId: zid, sauId: sid };
  // Mitglieder eines Zyklus: solange er läuft die Gruppe, dazu jede Sau, für die schon etwas eingetragen ist
  const mitglieder = z => {
    const ids = new Set(wuerfe(z.id).filter(w => w.besamt1 || w.besamt2 || w.scan || w.lebend != null).map(w => w.sauId));
    if (z.sauen) z.sauen.forEach(i => ids.add(i));
    else for (const s of nachFeld('sau', 'gruppeId').get(z.gruppeId) || []) if (s.status === 'aktiv') ids.add(s.id);
    return [...ids].map(get).filter(Boolean).sort(nachZs);
  };
  const rang = { traechtig: 0, nicht: 2, verworfen: 3 };
  const nachScan = z => mitglieder(z).sort((a, b) => (rang[wurf(z.id, a.id).scan] ?? 1) - (rang[wurf(z.id, b.id).scan] ?? 1) || nachZs(a, b));
  const erste = l => l.filter(Boolean).sort()[0] || null;
  const ersteAbferkelung = z => erste(wuerfe(z.id).filter(w => w.lebend != null).map(w => w.abferkelDatum));

  const zTermine = z => einmal('zt_' + z.id, () => rechne(z, wuerfe(z.id)));
  function rechne(z, w) {
    const f0 = frist(z.start || z.bes1Dat || z.abfDat);
    const bes1 = z.bes1Dat || (z.start ? plus(z.start, f0.bes1) : null);
    const bes2 = z.bes2Dat || (z.start && !z.bes1Dat ? plus(z.start, f0.bes2) : bes1 ? plus(bes1, f0.bes2 - f0.bes1) : null);
    const basis = erste(w.map(x => x.besamt1)) || z.bes1Erl || bes1;
    const abf = erste(w.filter(x => x.lebend != null).map(x => x.abferkelDatum)) || z.abfDat || (basis ? plus(basis, frist(basis).abferkeln) : null);
    const abs = z.absErl || z.absDat || (abf ? plus(abf, frist(abf).saeugen) : null);
    const faz = z.fazErl || z.fazDat || (abs ? plus(abs, frist(abs).faz) : null);
    return { bes1, bes2, abf, abs, faz };
  }
  const phase = z => {
    const w = wuerfe(z.id), t = zTermine(z), m = mitglieder(z);
    if (z.absErl) return 'abgesetzt';
    if (w.some(x => x.lebend != null)) return 'säugend';
    if (w.some(x => x.scan === 'traechtig')) return 'tragend';
    if (z.bes1Erl || w.some(x => x.besamt1)) return 'besamt';
    return m.length ? (t.bes1 ? 'wartet auf Besamung' : 'offen') : 'leer';
  };
  // Umgesetzte Ferkel (Fremdsäuger): die lebend geborenen bleiben bei der Mutter gespeichert, die Versetzung steht daneben
  const versetzt = (zid, sid) => { const l = einmal('vs_' + zid, () => all('versetzt').filter(v => v.zyklusId === zid && v.anzahl > 0)), weg = l.filter(v => v.von === sid), dazu = l.filter(v => v.nach === sid); return { weg, dazu, diff: summe(dazu, v => v.anzahl) - summe(weg, v => v.anzahl) }; };
  const verendet = w => w.lebend != null && w.abgesetzt != null ? w.lebend + versetzt(w.zyklusId, w.sauId).diff - w.abgesetzt : null;
  // Welche Schritte eines Zyklus erledigt sind, für Gruppe und Kalender gleich
  const erledigt = z => {
    const w = wuerfe(z.id), m = mitglieder(z), da = f => m.length > 0 && m.every(s => f(wurf(z.id, s.id))), geb = w.some(x => x.lebend != null), spaeter = geb || w.some(x => x.scan === 'traechtig' || x.scan === 'verworfen');
    return { bes1: !!(z.bes1Erl || spaeter || da(x => x.besamt1)), bes2: !!(z.bes2Erl || spaeter || da(x => x.besamt2)), abf: !!(z.absErl || (geb && da(x => x.lebend != null || x.scan === 'nicht' || x.scan === 'verworfen'))), abs: !!z.absErl, faz: !!z.fazErl };
  };
  // Vergleich der Sauen einer Gruppe über alle ihre Zyklen, auch aus früheren Gruppen. Maßstab: aufgezogene Ferkel je Zyklus (lebend geboren minus verendet),
  // ein Zyklus ohne Wurf (nicht trächtig, verworfen) zählt 0. Wenige Zyklen werden zum Gruppenschnitt hin gedämpft, damit ein einzelner Wurf nicht alles entscheidet
  const bewertung = gid => {
    const M = l => l.length ? summe(l, v => v) / l.length : null, de = v => v.toFixed(1).replace('.', ',');
    const l = sauen().filter(s => s.gruppeId === gid && s.typ !== 'Eber').sort(nachZs).map(s => {
      const w = (nachFeld('wurf', 'sauId').get(s.id) || []).filter(x => get(x.zyklusId)), mit = w.filter(x => x.lebend != null), ohne = w.filter(x => x.lebend == null && (x.scan === 'nicht' || x.scan === 'verworfen')), v = mit.map(verendet).filter(x => x != null).map(x => Math.max(0, x));
      return { s, mit, n: mit.length + ohne.length, nicht: ohne.filter(x => x.scan === 'nicht').length, verworfen: ohne.filter(x => x.scan === 'verworfen').length, lebend: M(mit.map(x => x.lebend)), tot: M(mit.map(x => (x.tot || 0) + (x.mumien || 0))), verendet: M(v), abgesetzt: M(mit.filter(x => x.abgesetzt != null).map(x => x.abgesetzt)) };
    });
    const da = l.filter(x => x.n), mv = M(da.map(x => x.verendet).filter(x => x != null)) || 0, ml = M(da.map(x => x.lebend).filter(x => x != null)) || 0;
    for (const x of da) x.summe = summe(x.mit, y => { const v = verendet(y); return y.lebend - (v == null ? mv : Math.max(0, v)); });
    const schnitt = da.length ? summe(da, x => x.summe) / summe(da, x => x.n) : 0; for (const x of da) { x.wert = x.summe / x.n; x.note = (x.summe + schnitt) / (x.n + 1); }
    da.slice().sort((a, b) => a.note - b.note || nachZs(a.s, b.s)).slice(0, Math.min(4, da.length - 1)).forEach((x, i) => {
      const g = [], leer = x.nicht + x.verworfen; x.rang = i + 1;
      if (leer) g.push([x.nicht ? `${x.nicht}× nicht trächtig` : '', x.verworfen ? `${x.verworfen}× verworfen` : ''].filter(Boolean).join(', ') + ` in ${x.n} ${x.n === 1 ? 'Zyklus' : 'Zyklen'}`);
      if (x.lebend != null && ml - x.lebend >= .5) g.push(`Ø ${de(x.lebend)} lebend geboren (Gruppe ${de(ml)})`);
      if (x.verendet != null && x.verendet - mv >= .5) g.push(`Ø ${de(x.verendet)} verendet (Gruppe ${de(mv)})`);
      if (!g.length) g.push(`Ø ${de(x.wert)} aufgezogen (Gruppe ${de(schnitt)})`);
      if (x.n === 1 && !leer) g.push('erst 1 Zyklus'); x.grund = g.join('; ');
    });
    return { zeilen: l, schnitt };
  };
  // Baycox: je Wurf fällig ab dem eingestellten Tag nach dem Abferkeln, bis es abgehakt ist
  const baycox = w => { const p = get('pp_baycox'); if (!p || p.aktiv === false || p.tage == null || !(w.lebend > 0) || !w.abferkelDatum) return null; const datum = plus(w.abferkelDatum, p.tage), offen = !w.baycox && !get(w.zyklusId)?.absErl; return { datum, erledigt: w.baycox || null, offen, faellig: offen && datum <= heute() }; };
  // ZS-Nrn. hintereinander in einer Zeile, wie im Kalender auf der Karte
  const zsReihe = ids => [...new Set(ids)].map(get).filter(s => s?.zs).sort(nachZs).map(s => s.zs).join(', ');
  const zyklusZs = z => {
    const geb = wuerfe(z.id).filter(x => x.lebend > 0);
    return zsReihe((geb.length ? geb.map(x => x.sauId) : mitglieder(z).map(s => s.id)));
  };
  // Behandlungs- und Impfplan der Ferkel eines Zyklus
  const ferkelPlan = z => { const t = zTermine(z), b = { besamung: t.bes1, abferkeln: t.abf, absetzen: t.abs, umstallung: t.faz };
    return plaene().filter(p => p.ziel === 'Ferkel' && !p.jeSau).map(p => {
      const er = get(`pe_${z.id}_${p.id}`); return { p, datum: er?.erledigt || er?.verschoben || (b[p.bezug] && p.tage != null ? plus(b[p.bezug], p.tage) : null), erledigt: er?.erledigt || null, notiz: er?.notiz };
    }); };
  const wurfSummen = z => {
    const w = wuerfe(z.id).filter(x => x.lebend != null), n = w.length, s = k => summe(w, x => x[k]);
    const lebend = s('lebend'), mitAbs = w.filter(x => x.abgesetzt != null), abgesetzt = s('abgesetzt');
    return { n, lebend, tot: s('tot'), mumien: s('mumien'), abgesetzt, abgesetztFehlt: n - mitAbs.length,
      verendet: summe(mitAbs, verendet), schnitt: n ? lebend / n : null, schnittAbs: mitAbs.length ? abgesetzt / mitAbs.length : null };
  };

  // ---- Bestandsbuchungen
  const fgId = z => 'fg_' + z.id;
  // Nur Geburt (lebend geborene) und Absetzen ergeben sich aus den Abferkeldaten. Totgeburten stehen nur bei der Sau,
  // ebenso die berechneten Verluste; tote Saugferkel kommen allein über „Tote Tiere eintragen“ ins Register.
  const gemeldet = () => einmal('gem', () => { const m = new Map(); for (const b of all('bewegung')) if (b.kat === 'Saugferkel' && [...ABGANG, 'Typwechsel'].includes(b.art)) m.set(b.gruppe, (m.get(b.gruppe) || 0) + b.anzahl); return m; });
  // Vergleich nach den Wurfzahlen: rest > 0 fehlt noch als Meldung, rest < 0 ist zu viel gemeldet
  const saugAbgleich = z => { const s = wurfSummen(z), g = gemeldet().get(fgId(z)) || 0; return { z, lebend: s.lebend, abgesetzt: s.abgesetzt, gemeldet: g, rest: s.lebend - s.abgesetzt - g }; };
  const saugOffen = gid => all('zyklus').filter(z => z.absErl && (!gid || z.gruppeId === gid) && get(z.gruppeId)).map(saugAbgleich).filter(x => x.rest);
  const automatisch = () => {
    const erg = [], manuell = gemeldet();
    for (const z of all('zyklus')) {
      if (!z.gruppeId || !get(z.gruppeId)) continue;
      const s = wurfSummen(z), d = ersteAbferkelung(z); if (!s.lebend || !d) continue;
      const pos = { stall: z.stallId || 's1', bucht: '' }, g = fgId(z), name = get(z.gruppeId)?.name || '';
      const b = (k, x) => erg.push({ id: `auto_${k}_${z.id}`, t: 'bewegung', auto: true, zyklusId: z.id, gruppe: g, kat: 'Saugferkel', von: pos, nach: pos, ...x });
      b('geb', { datum: d, art: 'Geburt', anzahl: s.lebend, notiz: `Lebend geboren, Gruppe ${name}` });
      if (!z.absErl) continue;
      const frei = s.lebend - (manuell.get(g) || 0), abg = Math.min(s.abgesetzt, Math.max(0, frei));
      if (abg) b('abs', { datum: frist(d).typDatum === 'absetzen' ? z.absErl : d, art: 'Typwechsel', katNach: 'Ferkel bis 30 kg', anzahl: abg, notiz: `Abgesetzt, Gruppe ${name}` });
    }
    return erg;
  };
  const FOLGE = { Anfangsbestand: 0, Zukauf: 1, Geburt: 1, Typwechsel: 2, Umstallung: 3 };
  const bewegungen = () => einmal('bew', () => [...all('bewegung'), ...automatisch()].sort((a, b) =>
    a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : (FOLGE[a.art] ?? 4) - (FOLGE[b.art] ?? 4) || (a.id < b.id ? -1 : 1)));

  // Wirkung einer Buchung als Liste von Zu- und Abgängen je Platz
  const wirkung = b => {
    const n = Number(b.anzahl) || 0, an = (kat, p, m, g) => ({ kat, gruppe: g || '', stall: p?.stall || '', bucht: p?.bucht || '', n: m });
    switch (b.art) {
      case 'Anfangsbestand': case 'Zukauf': case 'Geburt': return [an(b.kat, b.nach, n, b.gruppe)];
      case 'Verkauf': case 'Verendung': case 'Notkeulung': case 'Schlachtung': return [an(b.kat, b.von, -n, b.gruppe)];
      case 'Korrektur': return [an(b.kat, b.von || b.nach, n, b.gruppe)];
      case 'Typwechsel': return [an(b.kat, b.von, -n, b.gruppe), an(b.katNach, b.nach || b.von, n, b.gruppeNach || b.gruppe)];
      case 'Umstallung': return [an(b.kat, b.von, -n, b.gruppe), an(b.kat, b.nach, n, b.gruppeNach || b.gruppe)];
      default: return [];
    }
  };
  const bestand = (bis = '9999-12-31') => {
    const r = Object.fromEntries(KAT.map(k => [k, 0]));
    for (const b of bewegungen()) if (b.datum <= bis) for (const w of wirkung(b)) r[w.kat] = (r[w.kat] || 0) + w.n;
    return r;
  };
  // Plätze der gezählten Tiere (Ferkel, Mast); Sauen stehen einzeln in der Sauenliste
  const plaetze = () => einmal('pl', () => {
    const m = new Map();
    for (const b of bewegungen()) if (b.datum <= heute()) for (const w of wirkung(b)) {
      if (EINZEL.includes(w.kat)) continue;
      const k = [w.kat, w.gruppe, w.stall, w.bucht].join('|'), a = m.get(k) || { ...w, key: k, n: 0 }; a.n += w.n; m.set(k, a);
    }
    return [...m.values()].filter(p => p.n !== 0).sort((a, b) => (get(a.stall)?.nr ?? 99) - (get(b.stall)?.nr ?? 99) || gruppenName(a.gruppe, a.kat).localeCompare(gruppenName(b.gruppe, b.kat), 'de', { numeric: true }) || a.bucht.localeCompare(b.bucht, 'de', { numeric: true }));
  });
  // Eigene Ferkel heißen ab dem Umstallen in den Maststall "Mast (…)". Ohne Kategorie zählt, was die Gruppe heute ist, bei leeren Gruppen zuletzt war
  const istMast = id => { const l = plaetze().filter(p => p.gruppe === id && p.n > 0); if (l.length) return l.every(p => p.kat === 'Mastschwein'); const b = bewegungen().filter(b => b.gruppe === id || b.gruppeNach === id).at(-1); return !!b && (b.katNach || b.kat) === 'Mastschwein'; };
  const gruppenName = (id, kat) => {
    if (!id) return 'ohne Gruppe';
    const r = get(id); if (r?.name) return r.name;
    const z = id.startsWith('fg_') && get(id.slice(3)); if (!z) return 'unbekannte Gruppe';
    const d = ersteAbferkelung(z) || zTermine(z).abf;
    return `${(kat ? kat === 'Mastschwein' : istMast(id)) ? 'Mast' : 'Ferkel'} (${get(z.gruppeId)?.name || '?'}${d ? `, ${dat(d)}` : ''})`;
  };
  // Wo die Ferkel eines Zyklus an einem Tag stehen (künftige Tage: wie heute), vor der Geburt der geplante Abferkelstall
  const ferkelOrt = (zid, tag) => {
    const g = 'fg_' + zid, m = new Map(); let da = false;
    for (const b of bewegungen()) if (b.gruppe === g || b.gruppeNach === g) { if (b.datum > tag || b.datum > heute()) continue; da = true; for (const w of wirkung(b)) if (w.gruppe === g) m.set(w.stall, (m.get(w.stall) || 0) + w.n); }
    const l = da ? [...m].filter(([, n]) => n > 0).map(([s]) => s) : [get(zid)?.stallId].filter(Boolean);
    return l.sort((a, b) => (get(a)?.nr ?? 99) - (get(b)?.nr ?? 99)).map(s => kurz(s).replace(/^(?=\d)/, 'Stall ')).filter(Boolean).join(', ');
  };
  // Gruppen im Bestand; stehen Teile schon in der Mast, gibt es je einen Eintrag für Ferkel und Mast
  const bestandGruppen = () => { const m = new Map(); for (const p of plaetze()) if (p.n > 0) { const mast = p.kat === 'Mastschwein', k = p.gruppe + (mast ? '|M' : ''), a = m.get(k) || { key: k, id: p.gruppe, mast, name: gruppenName(p.gruppe, p.kat), n: 0 }; a.n += p.n; m.set(k, a); } return [...m.values()].sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true })); };
  const tiergruppen = () => {
    const ids = new Set(all('tiergruppe').map(g => g.id));
    for (const b of bewegungen()) { if (EINZEL.includes(b.kat)) continue; if (b.gruppe) ids.add(b.gruppe); if (b.gruppeNach) ids.add(b.gruppeNach); }
    const n = new Map(); for (const p of plaetze()) n.set(p.gruppe, (n.get(p.gruppe) || 0) + p.n);
    return [...ids].map(id => ({ id, name: gruppenName(id), n: n.get(id) || 0 })).sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }));
  };
  // ---- Bestandsregister im Aufbau der Excel des Betriebs: eine Zeile je Tag und Vorgang, eine Spalte je Kategorie
  const kurz = id => { const s = get(id); return !s ? '' : s.typ === 'Abferkeln' ? `AFB ${s.nr}` : s.typ === 'Aufzucht' ? `FAZ ${s.nr}` : String(s.nr); };
  const zielKurz = (id, kat) => kat === 'Mastschwein' ? 'Mast' : kurz(id);
  const mitMarke = (b, kat) => kat === 'Mastschwein' || (kat === 'Ferkel bis 30 kg' && !b.id.startsWith('auto_abs_')) || (['Saugferkel', 'Ferkel bis 30 kg'].includes(kat) && b.gruppe?.startsWith('fg_') && (get(`pe_${b.gruppe.slice(3)}_pp_ohr`)?.erledigt || '9999') <= b.datum);
  const omKurz = l => { let v = ''; return [...new Set(l)].map(o => { const k = v.length > 3 && o.length === v.length && o.slice(0, -3) === v.slice(0, -3); v = o; return k ? '-' + o.slice(-3) : o; }).join(', '); };
  const marken = l => {
    const tiere = l.flatMap(b => (b.sauen || []).map(get)).filter(Boolean), zs = tiere.filter(s => s.zs).sort(nachZs).map(s => s.zs), om = tiere.filter(s => !s.zs && s.om).map(s => s.om);
    const einzel = [zs.length ? `ZS: ${zs.join(', ')}` : '', om.length ? `OM: ${omKurz(om)}` : ''].filter(Boolean).join(' / '), eigen = l.some(b => !EINZEL.includes(b.kat) && mitMarke(b, b.kat)) ? get('betrieb')?.om || '' : '';
    return einzel && eigen ? `${einzel} / Ferkel: ${eigen}` : einzel || eigen;
  };
  const orte = l => {
    const m = new Map(); for (const b of l) if (b.kat !== 'Zuchtsau' && b.von?.stall) { const k = kurz(b.von.stall); m.set(k, (m.get(k) || 0) + b.anzahl); }
    const n = [...m].sort((a, b) => a[0].localeCompare(b[0], 'de', { numeric: true })); return n.map(([k, z]) => n.length > 1 ? `${k}:${z}` : k).join(', ');
  };
  const partnerText = p => p ? [p.name, p.vvvo].filter(Boolean).join(', ') : '';
  const registerJahr = jahr => einmal('reg_' + jahr, () => {
    const a = `${jahr}-01-01`, e = `${jahr}-12-31`, gr = new Map(), leer = () => Object.fromEntries(KAT.map(k => [k, 0])), anfang = leer(), zu = leer(), ab = leer(); let ersterStand = null;
    for (const b of bewegungen()) {
      if (b.datum > e) break;
      if (b.datum < a || b.art === 'Anfangsbestand') { for (const w of wirkung(b)) anfang[w.kat] += w.n; if (b.datum >= a) ersterStand = ersterStand > b.datum ? ersterStand : b.datum; continue; }
      if (['Umstallung', 'Wiegung'].includes(b.art)) continue;
      const eingl = b.art === 'Typwechsel' && b.katNach === 'Zuchtsau', abges = b.id.startsWith('auto_abs_');
      const k = VERLUST.includes(b.art) ? 'tot' : b.art === 'Verkauf' ? `v|${b.partnerId || ''}|${b.ueber || ''}|${b.itw ? 'itw' : ''}` : eingl ? 'eingl' : b.art === 'Typwechsel' && !abges ? `t|${b.von?.stall}|${b.kat}|${b.katNach}` : b.art === 'Schlachtung' ? 'schl' : b.id;
      const key = b.datum + '|' + k; gr.has(key) ? gr.get(key).push(b) : gr.set(key, [b]);
    }
    const zeilen = [...gr.values()].map(l => {
      const b = l[0], n = {}, p = get(b.partnerId); for (const x of l) for (const w of wirkung(x)) { n[w.kat] = (n[w.kat] || 0) + w.n; (w.n > 0 ? zu : ab)[w.kat] += w.n; }
      const notiz = l.filter(x => !x.auto && x.notiz).map(x => x.notiz); let grund = b.art, om = marken(l), bem = orte(l);
      if (VERLUST.includes(b.art)) { grund = [l.some(x => x.art === 'Verendung') && 'Tod', l.some(x => x.art === 'Notkeulung') && 'Notkeulung'].filter(Boolean).join(', '); }
      else if (b.art === 'Verkauf') { grund = ['Verkauf', b.ueber || p?.ueber || p?.name].filter(Boolean).join(' - '); bem = partnerText(p); }
      else if (b.art === 'Zukauf') { grund = 'Ankauf' + (b.ueber || p?.ueber ? ` -> ${b.ueber || p.ueber}` : ''); bem = partnerText(p); const t = (b.sauen || []).map(get).filter(s => s?.om); om = t.length ? omKurz(t.map(s => s.om)) : om; }
      else if (b.art === 'Geburt') { bem = kurz(b.nach?.stall); om = ''; }
      else if (b.art === 'Typwechsel') {
        if (b.katNach === 'Zuchtsau') { grund = 'Eingliederung'; bem = ''; }
        else if (b.id.startsWith('auto_abs_')) { const z = get(b.zyklusId); grund = `${kurz(b.von?.stall)} abgesetzt`; bem = `Ferkel verbleiben im Stall\n(Umstallung am ${z.fazErl ? dat(z.fazErl) : '_______'})`; }
        else {
          const v = kurz(b.von?.stall), nr = [...new Set(l.map(x => zielKurz((x.nach || x.von)?.stall, x.katNach)))].sort((x, y) => x.localeCompare(y, 'de', { numeric: true }));
          const bleibt = l.every(x => (x.nach || x.von)?.stall === x.von?.stall);
          if (bleibt && b.katNach === 'Mastschwein') { grund = `${v || '?'} auf Mast`; bem = 'verbleiben in der FAZ'; }
          else { grund = `${v || '?'} -> ${nr[0]}${nr.slice(1).map(x => '/' + x.replace(/^(AFB|FAZ) /, '')).join('')}`; bem = ''; }
        }
      } else if (b.art === 'Korrektur') bem = orte(l);
      const bleibtMast = b.art === 'Typwechsel' && b.katNach === 'Mastschwein' && l.every(x => (x.nach || x.von)?.stall === x.von?.stall);
      const frei = l.filter(x => !x.auto), ids = frei.map(x => x.id);
      return { datum: b.datum, grund, om, n, bem: [...new Set([bem, ...notiz])].filter(Boolean).join(' / '), ids, auto: l.some(x => x.auto), itw: b.art === 'Verkauf' && !!b.itw, scheine: l.flatMap(x => x.schein || []).length, rang: bleibtMast ? 4 : b.art === 'Geburt' ? 0 : VERLUST.includes(b.art) ? 2 : 1, ausgeblendet: ids.length > 0 && frei.every(x => x.ausgeblendet) };
    });
    for (const v of all('vermerk')) if (v.datum >= a && v.datum <= e) zeilen.push({ datum: v.datum, vermerk: v.text, ids: [v.id], rang: 3, ausgeblendet: !!v.ausgeblendet });
    zeilen.sort((x, y) => x.datum < y.datum ? -1 : x.datum > y.datum ? 1 : x.rang - y.rang);
    return { jahr, zeilen, anfang, zu, ab, ende: Object.fromEntries(KAT.map(k => [k, anfang[k] + zu[k] + ab[k]])), anfangDatum: ersterStand && ersterStand > a ? ersterStand : a };
  });
  // Ausgeblendete Zeilen: für Nur-Lesen und Excel weg, ihre Zahlen sitzen im Anfangsbestand. Bestand (Ställe) bleibt.
  const registerSicht = (r, mitAus) => {
    const nAus = r.zeilen.filter(x => x.ausgeblendet).length;
    if (mitAus) return { ...r, nAus };
    const anfang = { ...r.anfang }, zu = { ...r.zu }, ab = { ...r.ab }, zeilen = [];
    for (const x of r.zeilen) {
      if (!x.ausgeblendet) { zeilen.push(x); continue; }
      for (const k of KAT) {
        const v = x.n?.[k] || 0; if (!v) continue;
        anfang[k] += v; (v > 0 ? zu : ab)[k] -= v;
      }
    }
    return { ...r, zeilen, anfang, zu, ab, nAus };
  };

  // Zunahme und Futter: von der ersten Wiegung bis zum Verkauf, sonst bis zur letzten Wiegung
  const auswertung = gid => {
    const l = bewegungen().filter(b => b.gruppe === gid && b.gewicht > 0 && b.anzahl > 0);
    const futter = all('futter').filter(f => f.gruppe === gid), kg = summe(futter, f => f.menge), kosten = summe(futter, f => f.kosten);
    const mittel = x => { const n = summe(x, b => b.anzahl), t0 = x[0].datum; return { n, kg: summe(x, b => b.gewicht) / n, tag: summe(x, b => tage(t0, b.datum) * b.anzahl) / n, t0 }; };
    const verluste = summe(bewegungen().filter(b => b.gruppe === gid && VERLUST.includes(b.art)), b => b.anzahl);
    const erg = { futter: kg, kosten, verluste, wiegungen: l.length };
    if (!l.length) return erg;
    const anf = mittel(l.filter(b => b.datum === l[0].datum && b.art === l[0].art)), verk = l.filter(b => b.art === 'Verkauf' && b.datum > l[0].datum);
    erg.anfang = anf.kg; erg.anfangDatum = l[0].datum;
    const ende = verk.length ? mittel(verk) : l.at(-1).datum > l[0].datum ? mittel(l.filter(b => b.datum === l.at(-1).datum)) : null;
    if (!ende) return erg;
    const t = tage(l[0].datum, ende.t0) + ende.tag;
    Object.assign(erg, { ende: ende.kg, tage: t, zunahme: (ende.kg - anf.kg) / t * 1000, zuwachs: (ende.kg - anf.kg) * ende.n });
    if (kg && erg.zuwachs > 0) erg.fvw = kg / erg.zuwachs;
    return erg;
  };

  // ---- Impfungen: Bestandsimpfung der Zuchtsauen in Durchgängen, Eingliederungsimpfung der Jungsauen nach Tagen ab Zugang
  const bimpfPlaene = () => all('bimpf').filter(p => p.aktiv !== false);
  const jimpfPlaene = () => all('jimpf').filter(p => p.aktiv !== false).map(p => p.name ? p : { ...p, name: get(p.von)?.name || 'Impfung' }).sort((a, b) => (a.tag ?? 1e6) - (b.tag ?? 1e6) || a.name.localeCompare(b.name));
  const impfungenVon = sid => { const m = einmal('imp', () => { const m = new Map(); for (const x of all('impfung')) for (const i of x.sauen || []) m.has(i) ? m.get(i).push(x) : m.set(i, [x]); return m; }); return (m.get(sid) || []).slice().sort((a, b) => b.datum.localeCompare(a.datum)); };
  const eingegliedert = () => einmal('eing', () => { const m = new Map(); for (const b of all('bewegung')) if (b.art === 'Typwechsel' && b.katNach === 'Zuchtsau') for (const i of b.sauen || []) m.set(i, b.datum); return m; });
  // Der nächste Durchgang zählt ab dem Beginn des letzten; offen sind Sauen, die beim letzten Durchgang schon da waren und ausgelassen wurden
  const bimpfStand = p => einmal('bi_' + p.id, () => {
    const l = all('impfung').filter(x => x.plan === p.id), runden = [...new Set(l.map(x => x.runde || x.datum))].sort(), letzte = runden.at(-1) || null, dabei = new Set(l.filter(x => (x.runde || x.datum) === letzte).flatMap(x => x.sauen));
    const offen = !letzte ? [] : sauen().filter(s => s.typ === 'Zuchtsau' && !(s.metzger && !s.gruppeId) && !dabei.has(s.id) && s.zugang <= letzte && !(eingegliedert().get(s.id) > letzte)).sort(nachZs);
    const naechste = letzte ? plusMonate(letzte, p.monate) : p.start || null; return { runden, letzte, naechste, offen, faellig: !!naechste && naechste <= heute() };
  });
  const jungStand = () => einmal('ji', () => {
    const besamt = new Set(all('wurf').filter(w => w.besamt1).map(w => w.sauId)), l = sauen().filter(s => (s.typ === 'Jungsau' || s.jung) && !besamt.has(s.id)).sort(nachZs), pl = jimpfPlaene();
    const zeilen = l.map(s => ({ s, punkte: pl.map(p => ({ s, p, datum: p.tag == null ? null : plus(s.zugang, p.tag), erledigt: impfungenVon(s.id).find(x => x.plan === p.id)?.datum || null })) }));
    return { zeilen, plaene: pl, offen: zeilen.flatMap(z => z.punkte).filter(x => !x.erledigt && x.datum) };
  });
  const schaedlinge = () => einmal('schad', () => { const liste = all('monitoring').sort((a, b) => b.datum.localeCompare(a.datum)); return { liste, naechste: liste.length ? plusMonate(liste[0].datum, 3) : null }; });

  // ---- Kalender
  // Reihenfolge wie im Ablauf: alles auf Tage nach dem Abferkeln umgerechnet, denn "10 Tage nach dem Absetzen" kommt nach "21 Tage nach dem Abferkeln".
  // Ein selbst angelegtes "Baycox" entfällt neben dem Haken je Sau
  const lage = p => { const f = frist(); return p.tage == null ? 1e9 : p.tage + ({ besamung: -f.abferkeln, absetzen: f.saeugen, umstallung: f.saeugen + f.faz }[p.bezug] || 0); };
  const plaene = () => { const l = all('plan').filter(p => p.aktiv !== false), je = l.some(p => p.jeSau); return l.filter(p => p.jeSau || !je || !/^\s*baycox\s*$/i.test(p.name)).sort((a, b) => lage(a) - lage(b) || a.name.localeCompare(b.name)); };
  const termine = (von, bis) => {
    const e = [];
    const rein = x => { if (x.datum && x.datum >= von && x.datum <= bis) e.push(x); };
    const ausZyklus = (z, t, vorschau) => {
      const g = get(z.gruppeId); if (!g) return;
      const w = vorschau ? [] : wuerfe(z.id), er = vorschau ? {} : erledigt(z);
      const r = (typ, feld, titel, datum, erledigt) => rein({ key: `${z.id}_${typ}`, typ, feld, titel: `${titel} ${g.name}`, datum, erledigt: !!erledigt, zyklusId: z.id, gruppeId: g.id, vorschau });
      r('bes1', 'bes1Dat', '1. Besamung', t.bes1, er.bes1);
      r('bes2', 'bes2Dat', '2. Besamung', t.bes2, er.bes2);
      r('abf', 'abfDat', 'Abferkelung', t.abf, er.abf);
      r('abs', 'absDat', 'Absetzen', t.abs, z.absErl);
      rein({ key: `${z.id}_faz`, typ: 'faz', feld: 'fazDat', titel: `Umstallung Aufzucht: Ferkel (${g.name}${t.abf ? `, ${dat(t.abf)}` : ''})`, datum: t.faz, erledigt: !!z.fazErl, zyklusId: z.id, gruppeId: g.id, vorschau });
      const b = { besamung: t.bes1, abferkeln: t.abf, absetzen: t.abs, umstallung: t.faz };
      // Gleiche Behandlung einer Gruppe an einem Tag: eine Karte, ZS-Nrn. hintereinander
      const bayL = []; for (const x of w) { const y = baycox(x); if (y && (y.offen || y.erledigt)) bayL.push([x, y]); }
      if (bayL.length) {
        const offen = bayL.filter(([, y]) => y.offen), l = offen.length ? offen : bayL, name = get('pp_baycox').name;
        const zs = zsReihe(l.map(([x]) => x.sauId)), datum = l.map(([, y]) => y.datum).sort()[0];
        rein({ key: `${z.id}_bay`, typ: 'plan', titel: `${name} ${g.name}`, name, unter: g.name, zs, datum, erledigt: !offen.length, zyklusId: z.id, gruppeId: g.id, akt: ['baycoxAlle', z.id] });
      }
      for (const p of plaene()) if (p.tage != null && b[p.bezug] && !p.jeSau) {
        const id = `pe_${z.id}_${p.id}`, pe = !vorschau && get(id);
        rein({ key: id, typ: 'plan', titel: `${p.name} ${g.name}`, name: p.name, zs: vorschau ? '' : zyklusZs(z), datum: pe?.erledigt || pe?.verschoben || plus(b[p.bezug], p.tage), erledigt: !!pe?.erledigt, zyklusId: z.id, gruppeId: g.id, planId: p.id, vorschau });
      }
    };
    for (const g of gruppen()) {
      const l = zyklen(g.id); for (const z of l) ausZyklus(z, zTermine(z), false);
      let z = l.at(-1), t = z && zTermine(z);
      for (let i = 1; t?.abs && t.abs <= bis && i < 30; i++) { const v = { id: `${z.id}_v${i}`, gruppeId: g.id, start: t.abs }; t = rechne(v, []); ausZyklus(v, t, true); }
    }
    for (const t of all('termin')) rein({ key: t.id, typ: t.art === 'scan' ? 'scan' : 'termin', titel: t.titel || `Trächtigkeits-Scan ${get(t.gruppeId)?.name || ''}`, datum: t.datum, erledigt: !!t.erledigt, terminId: t.id, zyklusId: t.zyklusId, gruppeId: t.gruppeId });
    for (const p of bimpfPlaene()) { const s = bimpfStand(p); for (const x of s.runden) rein({ key: `${p.id}_${x}`, typ: 'plan', titel: `Bestandsimpfung ${p.name}`, datum: x, erledigt: true, akt: ['impfReiter', 'bestand'] }); if (s.naechste) rein({ key: `${p.id}_neu`, typ: 'plan', titel: `Bestandsimpfung ${p.name}`, datum: s.naechste, erledigt: false, akt: ['bimpfung', p.id] }); }
    const ji = new Map(); for (const x of jungStand().offen) { const k = `${x.p.id}_${x.datum}`; ji.has(k) ? ji.get(k).push(x) : ji.set(k, [x]); }
    for (const [k, l] of ji) rein({ key: k, typ: 'plan', titel: `${l[0].p.name}: ${l.length} ${l.length === 1 ? 'Jungsau' : 'Jungsauen'}`, datum: l[0].datum, erledigt: false, akt: ['jimpfung', l[0].p.id] });
    const sm = schaedlinge(); for (const x of sm.liste) rein({ key: x.id, typ: 'plan', titel: 'Schädlingsmonitoring', datum: x.datum, erledigt: true, akt: ['monitoring', x.id] }); for (const x of sm.liste) { const bef = Object.values(x.befunde || {}).some(Boolean); if (x.bekDatum || bef) rein({ key: x.id + '_b', typ: 'plan', titel: 'Schädlingsbekämpfung', datum: x.bekDatum || plus(x.datum, 1), erledigt: !!x.bekDatum, akt: [x.bekDatum ? 'monitoring' : 'bekaempfung', x.id] }); } if (sm.naechste) rein({ key: 'schad_neu', typ: 'plan', titel: 'Schädlingsmonitoring', datum: sm.naechste, erledigt: false, akt: ['monitoring', ''] });
    const buendel = [], ix = new Map();
    for (const x of e) {
      if (x.typ !== 'plan' || !x.gruppeId || !x.name || x.vorschau) { buendel.push(x); continue; }
      const k = `${x.datum}|${x.gruppeId}|${x.name}|${x.erledigt ? 1 : 0}|${x.zyklusId || ''}`;
      const i = ix.get(k);
      if (i == null) { ix.set(k, buendel.length); buendel.push(x); continue; }
      const a = buendel[i], zs = [...new Set([...(a.zs || '').split(', '), ...(x.zs || '').split(', ')].filter(Boolean))];
      zs.sort((p, q) => p.localeCompare(q, 'de', { numeric: true })); a.zs = zs.join(', ');
    }
    return buendel.sort((a, b) => a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : a.titel.localeCompare(b.titel, 'de', { numeric: true }));
  };

  // ---- Aufgaben: offene wandern durch Rechnen auf heute, nicht durch Umschreiben
  const pachtAufgaben = bis => {
    const l = [];
    for (const f of all('flaeche')) {
      const p = f.pacht; if (!p?.beginn || f.art === 'Eigenbewirtschaftung') continue;
      const ende = p.dauer ? `${Number(p.beginn.slice(0, 4)) + Math.floor(p.dauer)}${p.beginn.slice(4)}` : '9999';
      const ab = p.ab > p.beginn ? p.ab : p.beginn;
      (p.faellig || []).forEach(x => {
        for (let j = Number(ab.slice(0, 4)); j <= Number(bis.slice(0, 4)); j++) {
          const letzter = new Date(Date.UTC(j, x.monat, 0)).getUTCDate();
          const d = `${j}-${String(x.monat).padStart(2, '0')}-${String(Math.min(x.tag, letzter)).padStart(2, '0')}`;
          if (d < ab || d > ende || d > bis) continue;
          const id = `pa_${f.id}_${x.monat}_${x.tag}_${j}`;
          if (get(id)) continue;
          l.push({ id, t: 'aufgabe', pacht: true, datum: d, text: `Pacht ${f.art === 'Verpachtet' ? 'kassieren' : 'zahlen'}: ${f.name || f.flur}${p.partner ? `, ${p.partner}` : ''}${x.betrag ? ` (${Number(x.betrag).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })})` : ''}` });
        }
      });
    }
    return l;
  };
  // Tägliche Aufgaben: je Tag ein eigener Eintrag mit Haken und Notiz. Künftige Tage bleiben leer, damit der Kalender ruhig bleibt
  const taeglich = tag => tag > heute() ? [] : all('taeglich').filter(a => a.ab <= tag && (a.aktiv !== false || get(`tgl_${a.id}_${tag}`))).sort((a, b) => a.text.localeCompare(b.text)).map(a => ({ a, e: get(`tgl_${a.id}_${tag}`) || {} }));
  const aufgaben = (tag, jetzt = heute()) => {
    const l = [...all('aufgabe'), ...pachtAufgaben(tag > jetzt ? tag : jetzt)];
    return {
      offen: l.filter(a => !a.erledigt && (a.datum < jetzt ? jetzt : a.datum) === tag).sort((a, b) => a.datum < b.datum ? -1 : 1),
      erledigt: l.filter(a => a.erledigt === tag),
    };
  };

  const wartezeit = (datum, { gruppe, sauId }) => all('gesund').filter(x => x.frei && x.frei >= datum && x.datum <= datum && ((gruppe && x.gruppe === gruppe) || (sauId && x.sauId === sauId))).concat(sauId ? impfungenVon(sauId).filter(x => x.frei && x.frei >= datum && x.datum <= datum) : []);

  return { frist, staelle, stallName, ort, gruppen, zyklen, aktuell, sauen, zsSpanne, freieZs, wuerfe, wurf, mitglieder, nachScan, zTermine, ersteAbferkelung, phase, wurfSummen, fgId, saugAbgleich, saugOffen, versetzt, verendet, erledigt, bewertung, baycox, taeglich, ferkelPlan, bimpfPlaene, jimpfPlaene, impfungenVon, bimpfStand, jungStand, schaedlinge,
    bewegungen, wirkung, bestand, plaetze, gruppenName, ferkelOrt, bestandGruppen, tiergruppen, registerJahr, registerSicht, kurz, partnerText, auswertung, plaene, termine, aufgaben, pachtAufgaben, wartezeit };
}
