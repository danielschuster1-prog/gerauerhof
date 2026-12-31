// Fenster, Formulare und kurze Meldungen
import { esc, lies, heute, istDatum, nachZs, zsName } from './basis.js';
import { db } from './speicher.js';
export const $ = (s, w = document) => w.querySelector(s);
export const $$ = (s, w = document) => [...w.querySelectorAll(s)];
let mt; export function meldung(t, schlecht) { const m = $('#meldung'); m.textContent = t; m.className = schlecht ? 'da schlecht' : 'da'; clearTimeout(mt); mt = setTimeout(() => { m.className = ''; }, schlecht ? 7000 : 3200); }
// Saugferkel, bei denen Meldungen und Wurfzahlen nach dem Absetzen nicht zusammenpassen
export const saugHinweis = l => l.map(x => `<div class="warn" style="margin-top:12px"><p><b>${esc(x.name)}:</b> ${x.lebend} lebend geboren, ${x.abgesetzt} abgesetzt, ${x.gemeldet} tot gemeldet. ${x.rest > 0 ? `${x.rest} Saugferkel ${x.rest === 1 ? 'steht' : 'stehen'} deshalb noch im Bestand. Trage sie mit dem jeweiligen Tag unter „Tote Tiere eintragen“ nach.` : `Das ${x.rest === -1 ? 'ist 1 Ferkel' : `sind ${-x.rest} Ferkel`} zu viel. Bitte die Meldungen und die abgesetzten Ferkel prüfen.`}</p></div>`).join('');
export const zs = s => `<b class="zs">${esc(zsName(s))}</b>`;
export const knopf = (a, l, x = '', k = '') => `<button type="button" class="${k}" data-a="${a}" data-x="${esc(x)}">${esc(l)}</button>`;

const INSTALL_WEG = 'hof_install_weg';
export const istApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const istIosGeraet = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let deferredInstall = null;
const installH = [];
export const beiInstallAenderung = fn => { installH.push(fn); };
export const kannInstallieren = () => !!deferredInstall;
export const installWeggelegt = () => { try { return !!localStorage.getItem(INSTALL_WEG); } catch { return false; } };
export const installWeglegen = () => { try { localStorage.setItem(INSTALL_WEG, '1'); } catch { /* merkt nur, ob der Hinweis weg soll */ } };
export const installLeisteZeigen = () => !istApp() && !installWeggelegt() && (kannInstallieren() || istIosGeraet());
export async function appInstallieren() {
  if (!deferredInstall) return 'kein';
  deferredInstall.prompt();
  const { outcome } = await deferredInstall.userChoice;
  deferredInstall = null;
  if (outcome === 'accepted') installWeglegen();
  installH.forEach(f => f());
  return outcome;
}
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; installH.forEach(f => f()); });
addEventListener('appinstalled', () => { deferredInstall = null; installWeglegen(); installH.forEach(f => f()); });
const iosTeilen = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4M7 8l5-5 5 5"/><path d="M5 12v8h14v-8"/></svg>';
export const iosAnleitung = () => `<div class="iosweg"><p>Auf dem iPhone und iPad legt Safari die App auf den Home-Bildschirm. Danach öffnet sie sich ohne Browser-Leiste, auch ohne Netz.</p><ol><li>Tippe unten auf <b>Teilen</b> ${iosTeilen} (Quadrat mit Pfeil nach oben).</li><li>Scrolle in der Liste und wähle <b>Zum Home-Bildschirm</b>.</li><li>Tippe auf <b>Hinzufügen</b>.</li></ol><p class="hilfe">In Chrome auf dem iPhone geht das nicht. Bitte die Seite in Safari öffnen.</p></div>`;
export const chromeAnleitung = () => `<div class="iosweg"><p>In Chrome oder Edge auf dem Handy: das Menü mit den drei Punkten öffnen und <b>App installieren</b> bzw. <b>Zum Startbildschirm hinzufügen</b> wählen.</p><p class="hilfe">Am Computer erscheint der Installieren-Knopf in der Adresszeile, sobald der Browser die App anbieten kann. Die Website muss über HTTPS laufen.</p></div>`;
export const installKnopfText = () => kannInstallieren() ? 'Als App installieren' : istIosGeraet() ? 'So geht’s auf dem iPhone' : 'Anleitung';
export const installLeisteHtml = () => `<div id="install" class="install"${installLeisteZeigen() ? '' : ' hidden'}><p>Lege die App auf den Home-Bildschirm. Dann geht sie ohne Browser-Leiste auf — auch ohne Netz.</p><div class="zeile">${knopf('appInstall', installKnopfText(), '', 'haupt')}${knopf('installWeg', 'Jetzt nicht', '', 'still')}</div></div>`;
export const installEinstellungenHtml = () => {
  if (istApp()) return '<p>Die App läuft auf diesem Gerät ohne Browser-Leiste.</p>';
  if (kannInstallieren()) return `<p class="hilfe">Der Browser kann die App jetzt auf diesem Gerät ablegen.</p><div class="zeile">${knopf('appInstall', 'Als App installieren', '', 'haupt')}</div>`;
  if (istIosGeraet()) return `${iosAnleitung()}<div class="zeile">${knopf('appInstall', 'Schritte noch einmal zeigen')}</div>`;
  return `${chromeAnleitung()}<div class="zeile">${knopf('appInstall', 'Anleitung zeigen')}</div>`;
};

const offen = [];
// inhalt() zeichnet das Fenster; live() füllt nur Summenfelder nach, damit Eingaben den Fokus behalten
export function fenster({ titel, inhalt, live, breit, beiZu }) {
  const d = document.createElement('dialog'); d.className = breit ? 'breit' : '';
  const f = { d, zu: () => d.close(), neu: () => { $('.fi', d).innerHTML = inhalt(); f.live(); }, live: () => { if (live) for (const [k, w] of Object.entries(live())) for (const e of $$(`[data-live="${k}"]`, d)) if (e.innerHTML !== w) e.innerHTML = w; } };
  d.innerHTML = `<div class="fk"><h2>${esc(titel)}</h2><button type="button" class="zu" aria-label="Schließen"><svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5 5 19"/></svg></button></div><div class="fi"></div>`;
  document.body.append(d); f.neu(); offen.push(f);
  $('.zu', d).onclick = f.zu; d.addEventListener('close', () => { offen.splice(offen.indexOf(f), 1); d.remove(); beiZu?.(); });
  d.showModal(); return f;
}
export const fensterLive = () => offen.forEach(f => f.live());
export const oberstes = () => offen.at(-1);

const optionen = (l, w) => l.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(w ?? '') ? ' selected' : ''}>${esc(t)}</option>`).join('');
let fz = 0;
/* Felder: { k, l, typ: text|zahl|datum|wahl|lang|haken|sauen|pdf|info, opt: Liste oder w=>Liste, wert, pflicht, zeig: w=>bool, hilfe, min }
   ok(werte) speichert; ein geworfener Fehler wird im Formular angezeigt. */
export function formular({ titel, felder, ok, knopf: kt = 'Speichern', hinweis, extra = '', breit }) {
  const n = ++fz, id = f => `f${n}_${f.k}`;
  const feld = f => {
    const a = `id="${id(f)}" name="${f.k}"`, w = f.wert ?? '';
    if (f.typ === 'info') return `<div class="feld" data-f="${f.k}"><p class="hilfe">${esc(f.l)}</p></div>`;
    if (f.typ === 'haken') return `<div class="feld" data-f="${f.k}"><label class="haken"><input type="checkbox" ${a}${w ? ' checked' : ''}><span>${esc(f.l)}</span></label></div>`;
    if (f.typ === 'sauen') { const s = new Set(f.wert || []); return `<fieldset class="feld sauwahl" data-f="${f.k}"><legend>${esc(f.l)}</legend><input type="search" id="${id(f)}_such" placeholder="ZS-Nr. suchen" aria-label="ZS-Nr. suchen" inputmode="numeric"><div>${f.opt.slice().sort(nachZs).map(x => `<label><input type="checkbox" name="${f.k}" value="${esc(x.id)}"${s.has(x.id) ? ' checked' : ''}><span class="zs">${esc(zsName(x))}</span></label>`).join('') || '<p class="hilfe">Keine Sauen vorhanden.</p>'}</div></fieldset>`; }
    if (f.typ === 'liste') { const s = new Set(f.wert || []); return `<fieldset class="feld" data-f="${f.k}"><legend>${esc(f.l)}</legend>${f.opt.map(([v, t]) => `<label class="haken"><input type="checkbox" name="${f.k}" value="${esc(v)}"${s.has(v) ? ' checked' : ''}><span>${esc(t)}</span></label>`).join('') || '<p class="hilfe">Nichts vorhanden.</p>'}</fieldset>`; }
    if (f.typ === 'datei') return `<div class="feld" data-f="${f.k}"><label for="${id(f)}">${esc(f.l)}</label>${(f.wert || []).map((x, i) => `<div class="zeile"><label class="haken" style="flex:1"><input type="checkbox" name="${f.k}_alt" value="${i}" checked><span>${esc(x.name)}</span></label>${knopf('schein', 'Ansehen', JSON.stringify([x]), 'still')}</div>`).join('')}<input type="file" ${a} multiple accept="image/*,application/pdf,.pdf"><p class="hilfe">Foto mit der Kamera aufnehmen, Scan oder PDF auswählen. Mehrere Seiten sind möglich.${f.wert?.length ? ' Ein weggenommener Haken entfernt die Datei.' : ''}</p></div>`;
    const e = f.typ === 'wahl' ? `<select ${a}>${optionen(typeof f.opt === 'function' ? [] : f.opt, w)}</select>` : f.typ === 'lang' ? `<textarea ${a} rows="3">${esc(w)}</textarea>`
      : f.typ === 'datum' ? `<input type="date" ${a} value="${esc(w)}">` : f.typ === 'zahl' ? `<input ${a} inputmode="decimal" autocomplete="off" value="${esc(typeof w === 'number' ? String(w).replace('.', ',') : w)}">`
        : f.typ === 'bild' ? `<input type="file" ${a} accept="image/*">` : f.typ === 'pdf' ? `<input type="file" ${a} accept="application/pdf,.pdf">` : `<input type="${f.typ === 'kennwort' ? 'password' : f.typ === 'email' ? 'email' : 'text'}" ${a} autocomplete="${f.auto || 'off'}" value="${esc(w)}"${f.liste ? ` list="${id(f)}_l"` : ''}>${f.liste ? `<datalist id="${id(f)}_l">${f.liste.map(x => `<option value="${esc(x)}">`).join('')}</datalist>` : ''}`;
    return `<div class="feld" data-f="${f.k}"><label for="${id(f)}">${esc(f.l)}</label>${e}${f.hilfe ? `<p class="hilfe">${esc(f.hilfe)}</p>` : ''}</div>`;
  };
  const F = fenster({ titel, breit, inhalt: () => `<form novalidate>${felder.map(feld).join('')}<p class="warn" hidden></p><p class="fehler" role="alert" hidden></p><div class="fu">${extra}<button class="haupt">${esc(kt)}</button></div></form>` });
  const fo = $('form', F.d);
  const werte = () => { const w = {}; for (const f of felder) { if (f.typ === 'info') continue; const e = fo.elements[f.k]; if (f.typ === 'datei') { w[f.k] = { alt: $$(`input[name="${f.k}_alt"]:checked`, fo).map(x => f.wert[x.value]), neu: [...e.files] }; continue; } if (f.typ === 'sauen' || f.typ === 'liste') { w[f.k] = $$(`input[name="${f.k}"]:checked`, fo).map(x => x.value); continue; } w[f.k] = f.typ === 'haken' ? e.checked : f.typ === 'zahl' ? lies(e.value) : f.typ === 'pdf' || f.typ === 'bild' ? e.files[0] : f.typ === 'kennwort' ? e.value : e.value.trim(); } return w; };
  const nach = () => {
    for (const f of felder) if (typeof f.opt === 'function') { const s = fo.elements[f.k], l = f.opt(werte()), neu = JSON.stringify(l); if (s.dataset.o !== neu) { const alt = s.dataset.o ? s.value : f.wert; s.dataset.o = neu; s.innerHTML = optionen(l, alt); } }
    const w = werte(); for (const f of felder) if (f.zeig) $(`[data-f="${f.k}"]`, fo).hidden = !f.zeig(w);
    const h = hinweis?.(w), e = $('.warn', fo); e.hidden = !h; e.textContent = h || '';
  };
  fo.addEventListener('input', e => { if (e.target.type === 'search') { const q = e.target.value.trim(); $$('label', e.target.closest('fieldset')).forEach(l => { l.hidden = !!q && !l.textContent.includes(q); }); } else nach(); });
  nach();
  fo.addEventListener('submit', async e => {
    e.preventDefault(); const w = werte(), fe = $('.fehler', fo), b = $('.haupt', fo);
    try {
      for (const f of felder) {
        if (f.zeig && !f.zeig(w)) { if (f.typ !== 'info') w[f.k] = f.typ === 'sauen' || f.typ === 'liste' ? [] : f.typ === 'haken' ? false : null; continue; }
        const v = w[f.k], leer = v == null || v === '' || (Array.isArray(v) && !v.length);
        if (f.typ === 'zahl' && fo.elements[f.k].value.trim() && v == null) throw new Error(`${f.l}: Das ist keine Zahl.`);
        if (f.pflicht && leer) throw new Error(`${f.l} fehlt.`);
        if (f.typ === 'zahl' && v != null && v < (f.min ?? 0)) throw new Error(`${f.l} ist zu klein.`);
        if (f.ganz && v != null && !Number.isInteger(v)) throw new Error(`${f.l} muss eine ganze Zahl sein.`);
        if (f.typ === 'datum' && v && (!istDatum(v) || v < '1990' || v > '2100')) throw new Error(`${f.l} ist kein gültiges Datum.`);
        if (f.vergangen && v > heute()) throw new Error(`${f.l} liegt in der Zukunft.`);
      }
      b.disabled = true; if (await ok(w) !== false) F.zu();
    } catch (x) { fe.textContent = x.message || 'Das hat nicht geklappt.'; fe.hidden = false; fe.scrollIntoView({ block: 'nearest' }); } finally { b.disabled = false; }
  });
  return F;
}
export const frage = (titel, text, kt, ok) => formular({ titel, felder: [{ k: 'i', typ: 'info', l: text }], knopf: kt, ok });
export const PARTNERROLLE = { k: 'Käufer', v: 'Verkäufer' };
// Auswahlliste mit der Möglichkeit, gleich einen neuen Eintrag anzulegen
export const partnerFelder = (l, zeig, wert, ueber) => [
  { k: 'partnerId', l, typ: 'wahl', wert, zeig, opt: [['', 'Bitte wählen'], ...db.all('partner').sort((a, b) => a.name.localeCompare(b.name, 'de')).map(p => [p.id, p.name + (p.vvvo ? `, ${p.vvvo}` : '')]), ['+', 'Neu anlegen …']] },
  { k: 'pName', l: `${l}: Name`, zeig: w => (!zeig || zeig(w)) && w.partnerId === '+' }, { k: 'pVvvo', l: 'VVVO-Nr.', zeig: w => (!zeig || zeig(w)) && w.partnerId === '+' },
  { k: 'ueber', l: l === 'Käufer' ? 'Verkauf über (Vermarkter)' : 'Ankauf über (Vermittler)', wert: ueber, zeig, liste: [...new Set([...db.all('partner'), ...db.all('bewegung')].map(p => p.ueber).filter(Boolean))], hilfe: 'Steht im Register beim Grund. Leer lassen, dann gilt der Eintrag beim Käufer oder Verkäufer.' }];
