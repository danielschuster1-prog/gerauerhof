import { esc, heute, plus, wtag, WT, WTL, MON, dat, datK, kw, tage, neuId } from './basis.js';
import { F, A, db, akt, zu, B, ausgeben } from './kontext.js'; import { formular, meldung, frage, knopf, $ } from './ui.js';

// Bei Ferkelimpfungen und -behandlungen stehen Gruppe und Stall klein darunter, bei Baycox Gruppe und ZS (offen: jetziger Stall, erledigt: der am Tag der Behandlung)
const evOrt = e => e.unter ? `<div class="klein">${esc(e.unter)}</div>` : e.planId ? `<div class="klein">${esc([db.get(e.gruppeId)?.name, !e.vorschau && F.ferkelOrt(e.zyklusId, e.erledigt ? e.datum : '9999-12-31')].filter(Boolean).join(' - '))}</div>` : '';
const evZeile = e => `<li class="${e.typ}"><span class="pkt${e.vorschau ? ' v' : ''}"></span><div>${e.erledigt ? `<span class="fertig">${esc(e.name || e.titel)}</span>` : esc(e.name || e.titel)}${e.vorschau ? '<div class="klein">Vorschau, berechnet aus dem laufenden Zyklus</div>' : ''}${evOrt(e)}${e.alt ? `<div class="klein">geplant für ${datK(e.datum)}</div>` : ''}</div>${e.vorschau ? '' : knopf('termin', e.erledigt ? 'Ansehen' : 'Öffnen', e.key)}</li>`;
export function kalender() {
  const H = heute(), [j, m] = zu.monat.split('-').map(Number), eins = zu.monat + '-01', start = plus(eins, -wtag(eins));
  const letzt = plus(`${m === 12 ? j + 1 : j}-${String(m % 12 + 1).padStart(2, '0')}-01`, -1), wo = Math.ceil((tage(start, letzt) + 1) / 7);
  const je = new Map(); for (const e of F.termine(start, plus(start, wo * 7 - 1))) je.has(e.datum) ? je.get(e.datum).push(e) : je.set(e.datum, [e]);
  let g = '<span></span>' + WT.map(t => `<span>${t}</span>`).join('');
  for (let i = 0; i < wo * 7; i++) {
    const d = plus(start, i); if (i % 7 === 0) g += `<span class="kw" title="Kalenderwoche">${kw(d)}</span>`;
    const ev = je.get(d) || [], a = F.aufgaben(d), tgl = d === H ? F.taeglich(d).filter(x => !x.e.erledigt).length : 0, off = a.offen.length + tgl, n = off + a.erledigt.length, notiz = db.get('n_' + d)?.text;
    g += `<button type="button" class="tag${d.slice(0, 7) !== zu.monat ? ' aus' : ''}${d === H ? ' heute' : ''}" aria-pressed="${d === zu.tag}" data-a="tag" data-x="${d}" aria-label="${dat(d)}, ${ev.length} Termine, ${n} Aufgaben"><i>${Number(d.slice(8))}</i>${ev.slice(0, 4).map(e => `<span class="ev ${e.typ}${e.vorschau ? ' v' : ''}${e.erledigt ? ' ok' : ''}">${esc(e.titel)}</span>`).join('')}${ev.length > 4 ? `<span class="auf">+${ev.length - 4}</span>` : ''}${n || notiz ? `<span class="auf">${n ? `${off || '✓'}<em>${off ? (off === 1 ? ' Aufgabe' : ' Aufgaben') : ' erledigt'}</em>` : ''}${notiz ? ' ✎' : ''}</span>` : ''}</button>`;
  }
  const leer = !db.all('sau').length && !db.all('bewegung').length && !db.all('gruppe').length;
  return `${leer ? `<div class="leer" style="margin-bottom:20px"><h2>Willkommen</h2><p>Die App ist noch leer. Zum Kennenlernen kannst du erfundene Beispieldaten laden und später in den Einstellungen wieder entfernen.</p><div class="zeile">${knopf('bspLaden', 'Beispieldaten laden', '', 'haupt')}</div></div>` : ''}<div class="kal"><section><div class="zeile mk"><h1>${MON[m - 1]} ${j}</h1><div class="blatt">${knopf('monat', 'Heute', '0')}<button type="button" data-a="monat" data-x="-1" aria-label="Vorheriger Monat">‹</button><button type="button" data-a="monat" data-x="1" aria-label="Nächster Monat">›</button></div></div><div class="monat">${g}</div><div class="tbx">${knopf('tagebuch', 'Tagebuch als Excel', '', 'still')}</div></section>${tagPanel(H)}</div>`;
}
function tagPanel(H) {
  const d = zu.tag, ev = F.termine(d, d), a = F.aufgaben(d), notiz = db.get('n_' + d);
  const alt = d === H ? F.termine(plus(H, -90), plus(H, -1)).filter(e => !e.erledigt && !e.vorschau).map(e => ({ ...e, alt: true })) : [];
  const auf = x => `<li><label class="haken" style="flex:1"><input type="checkbox" id="a_${esc(x.id)}" data-c="aufgabe" data-x="${esc(x.id)}"${x.erledigt ? ' checked' : ''}><span class="${x.erledigt ? 'fertig' : ''}">${esc(x.text)}${!x.erledigt && x.datum < d ? `<span class="klein"> seit ${datK(x.datum)}</span>` : ''}</span></label>${x.pacht ? '' : knopf('aufgabeBearb', 'Ändern', x.id, 'still')}</li>`;
  return `<section class="tp"><h2>${d === H ? 'Heute, ' : ''}${WTL[wtag(d)]} ${dat(d)}</h2>
${alt.length ? `<h3 class="schlecht">Überfällig</h3><ul class="liste">${alt.map(evZeile).join('')}</ul>` : ''}
<h3>Termine</h3>${ev.length ? `<ul class="liste">${ev.map(evZeile).join('')}</ul>` : '<p class="klein">Kein Termin an diesem Tag.</p>'}
<div class="zeile" style="margin-top:8px">${knopf('terminNeu', 'Scan planen', 'scan')}${knopf('terminNeu', 'Termin eintragen', 'sonst')}</div>
${F.taeglich(d).length ? `<h3>Täglich</h3><ul class="liste tgl">${F.taeglich(d).map(({ a: x, e }) => `<li><label class="haken"><input type="checkbox" id="tg_${esc(x.id)}" data-c="taeglich" data-x="${esc(x.id)}"${e.erledigt ? ' checked' : ''}><span class="${e.erledigt ? 'fertig' : ''}">${esc(x.text)}${!e.erledigt && d < H ? '<span class="schlecht klein"> nicht abgehakt</span>' : ''}</span></label><input id="tn_${esc(x.id)}" data-c="tglNotiz" data-x="${esc(x.id)}" maxlength="500" autocomplete="off" placeholder="Notiz, zum Beispiel Nippel getauscht" aria-label="Notiz: ${esc(x.text)}" value="${esc(e.notiz || '')}"></li>`).join('')}</ul>` : ''}
<h3>Aufgaben</h3><ul class="liste">${[...a.offen, ...a.erledigt].map(auf).join('')}</ul>
<form class="neuauf" data-s="aufgabeNeu"><input id="aufgabe_neu" name="text" maxlength="300" placeholder="Neue Aufgabe für diesen Tag" aria-label="Neue Aufgabe" autocomplete="off"><button>Hinzufügen</button></form>
<h3><label for="notiz_tag">Notizen</label></h3><textarea id="notiz_tag" data-c="notiz" data-x="${d}" rows="4" style="margin-top:8px">${esc(notiz?.text)}</textarea></section>`;
}
akt.tag = d => { zu.tag = d; if (d.slice(0, 7) !== zu.monat) zu.monat = d.slice(0, 7); B.zeichne(); if (innerWidth < 1080) $('.tp')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'start' }); };
akt.monat = n => { if (n === '0') { zu.tag = heute(); zu.monat = zu.tag.slice(0, 7); } else { const [j, m] = zu.monat.split('-').map(Number), x = j * 12 + m - 1 + Number(n); zu.monat = `${Math.floor(x / 12)}-${String(x % 12 + 1).padStart(2, '0')}`; } B.zeichne(); };
akt.aufgabeNeu = w => { if (!w.text.trim()) return; db.put({ id: neuId('a'), t: 'aufgabe', text: w.text.trim(), datum: zu.tag }); };
// Erledigt wird auf den tatsächlichen Tag gebucht. Beim Nachtragen in der Vergangenheit gilt der angesehene Tag.
akt.aufgabe = (id, el) => { const vorh = db.get(id), wann = zu.tag < heute() ? zu.tag : heute(); if (vorh) { if (el.checked) db.put({ id, erledigt: wann }); else if (id.startsWith('pa_')) db.del(id); else db.put({ id, erledigt: null }); } else { const p = F.pachtAufgaben(zu.tag > heute() ? zu.tag : heute()).find(x => x.id === id); if (p) db.put({ ...p, erledigt: wann }); } };
const tgl = (id, w) => db.put({ id: `tgl_${id}_${zu.tag}`, t: 'tagerl', aufgabe: id, datum: zu.tag, ...w });
akt.taeglich = (id, el) => tgl(id, { erledigt: el.checked });
akt.tglNotiz = (id, el) => tgl(id, { notiz: el.value.trim() });
akt.tglPlan = id => { const x = db.get(id) || {}, f = formular({ titel: 'Tägliche Aufgabe', felder: [{ k: 'text', l: 'Aufgabe', wert: x.text, pflicht: true }], extra: x.id ? knopf('_weg', 'Entfernen', '', 'gefahr') : '', ok: w => db.put({ id: x.id || neuId('tg'), t: 'taeglich', aktiv: true, ab: x.ab || heute(), text: w.text }) }); if (x.id) $('[data-a=_weg]', f.d).onclick = () => { db.put({ id, aktiv: false }); f.zu(); }; };
akt.tglExport = () => ausgeben('Taegliche_Kontrollen', [{ name: 'Tägliche Kontrollen', kopf: ['Datum', 'Aufgabe', 'Erledigt', 'Notiz', 'Eingetragen von'], zeilen: db.all('tagerl').sort((a, b) => a.datum.localeCompare(b.datum)).map(e => [e.datum, db.get(e.aufgabe)?.text, e.erledigt ? 'ja' : 'nein', e.notiz, e.wer]) }]);
// Tagebuch: eine Zeile je Tag mit Eintrag. Mehreres steht untereinander in der Zelle, Aufgaben nur wenn erledigt, Vorschau-Termine nie
export function tagebuch(von, bis) {
  const H = heute(), tag = new Map(), rein = (d, i, text) => { if (d < von || d > bis) return; if (!tag.has(d)) tag.set(d, [[], [], []]); tag.get(d)[i].push(text); };
  for (const e of F.termine(von, bis)) if (!e.vorschau) rein(e.datum, 0, e.titel + (!e.erledigt && e.datum < H ? ' (nicht erledigt)' : ''));
  for (const e of db.all('tagerl')) { const text = db.get(e.aufgabe)?.text || 'Tägliche Aufgabe'; if (e.erledigt) rein(e.datum, 1, text + (e.notiz ? `: ${e.notiz}` : '')); else if (e.notiz) rein(e.datum, 2, `${text}: ${e.notiz}`); }
  for (const a of db.all('aufgabe')) if (a.erledigt) rein(a.erledigt, 1, a.text);
  for (const n of db.all('notiz')) if (n.text) rein(n.id.slice(2), 2, n.text);
  return [...tag].sort((a, b) => a[0].localeCompare(b[0])).map(([d, l]) => [d, WTL[wtag(d)], ...l.map(x => x.join('\n'))]);
}
akt.tagebuch = () => { const H = heute(), eins = zu.monat + '-01', ende = plus(`${plus(eins, 31).slice(0, 7)}-01`, -1); formular({ titel: 'Tagebuch als Excel', felder: [{ k: 'von', l: 'Von', typ: 'datum', wert: eins, pflicht: true }, { k: 'bis', l: 'Bis', typ: 'datum', wert: eins <= H && H < ende ? H : ende, pflicht: true }], knopf: 'Excel', ok: w => {
  if (w.bis < w.von) throw new Error('„Bis“ liegt vor „Von“.'); const zeilen = tagebuch(w.von, w.bis); if (!zeilen.length) throw new Error('In diesem Zeitraum steht nichts im Kalender.');
  ausgeben(`Tagebuch_${w.von}_bis_${w.bis}`, [{ name: 'Tagebuch', kopf: ['Datum', 'Wochentag', 'Termin', 'Aufgaben', 'Notizen'], breiten: [12, 13, 42, 48, 48], zeilen }], 'xlsx', true); } }); };
akt.notiz = (d, el) => { const t = el.value.trim(); if (t || db.get('n_' + d)) db.put({ id: 'n_' + d, t: 'notiz', text: t }); };
akt.aufgabeBearb = id => { const a = db.get(id); const f = formular({ titel: 'Aufgabe ändern', felder: [{ k: 'text', l: 'Aufgabe', wert: a.text, pflicht: true }, { k: 'datum', l: 'Fällig am', typ: 'datum', wert: a.datum, pflicht: true }], extra: knopf('_weg', 'Löschen', '', 'gefahr'), ok: w => db.put({ id, ...w }) }); $('[data-a=_weg]', f.d).onclick = () => { db.del(id); f.zu(); }; };
akt.terminNeu = art => {
  const gs = F.gruppen().filter(g => F.aktuell(g.id));
  if (art === 'scan') { if (!gs.length) return meldung('Lege zuerst eine Sauengruppe an.', true); return formular({ titel: 'Trächtigkeits-Scan planen', felder: [{ k: 'gruppeId', l: 'Sauengruppe', typ: 'wahl', opt: gs.map(g => [g.id, g.name]) }, { k: 'datum', l: 'Datum', typ: 'datum', wert: zu.tag, pflicht: true }], ok: w => db.put({ id: neuId('t'), t: 'termin', art: 'scan', ...w, zyklusId: F.aktuell(w.gruppeId).id }) }); }
  formular({ titel: 'Termin eintragen', felder: [{ k: 'titel', l: 'Was', pflicht: true }, { k: 'datum', l: 'Datum', typ: 'datum', wert: zu.tag, pflicht: true }], ok: w => db.put({ id: neuId('t'), t: 'termin', art: 'sonst', ...w }) });
};
akt.termin = key => {
  const e = F.termine('2000-01-01', plus(heute(), 800)).find(x => x.key === key); if (!e) return; if (e.akt) return akt[e.akt[0]](e.akt[1]);
  if (e.typ === 'plan') return akt.planErl(`${e.zyklusId}|${e.planId}`);
  if (e.typ === 'termin') { const t = db.get(e.terminId), f = formular({ titel: 'Termin', felder: [{ k: 'titel', l: 'Was', wert: t.titel, pflicht: true }, { k: 'datum', l: 'Datum', typ: 'datum', wert: t.datum, pflicht: true }, { k: 'erledigt', l: 'Erledigt', typ: 'haken', wert: t.erledigt }], extra: knopf('_weg', 'Löschen', '', 'gefahr'), ok: w => db.put({ id: t.id, ...w }) }); $('[data-a=_weg]', f.d).onclick = () => { db.del(t.id); f.zu(); }; return; }
  akt[{ bes1: 'besamung', bes2: 'besamung', scan: 'scan', abf: 'abferkelung', abs: 'absetzen', faz: 'aufzucht' }[e.typ]](e.zyklusId);
};
