import { starte, lage, beiAenderung, angemeldet, api } from './speicher.js';
import { akt, B, F, zu, marke, logo, appName } from './kontext.js'; import { $, fensterLive, meldung, fenster, istApp, istIosGeraet, kannInstallieren, installLeisteHtml, installKnopfText, installWeglegen, appInstallieren, beiInstallAenderung, iosAnleitung, chromeAnleitung } from './ui.js'; import { esc, heute } from './basis.js'; import { plan } from './plan.js';
import { kalender } from './kalender.js'; import { bestand } from './bestand.js'; import { sauen } from './sauen.js'; import { reinigung } from './hygiene.js'; import { flaechen, karteEin } from './flaechen.js'; import { einstellungen } from './einstellungen.js';
const I = { kalender: '<path d="M4 6h16v14H4zM4 10.5h16M8 3.5v4M16 3.5v4"/>', bestand: '<path d="M3 20V9l9-5 9 5v11M3 20h18M8 20v-7h8v7"/>', sauen: '<path d="M5 3.5h14v9c0 5-3 7-7 8-4-1-7-3-7-8z"/><path d="M12 6.4h.01M9 12h6M9 15h6"/>', reinigung: '<path d="M14 3 11.5 11M7 11h9l2.5 9.5H4.500zM9 20l.8-4M14 20l-.5-4"/>', flaechen: '<path d="M3 6.500 9 4l6 2.500L21 4v13.500L15 20l-6-2.500L3 20zM9 4v13.500M15 6.500V20"/>', einstellungen: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.200"/><circle cx="9" cy="17" r="2.200"/>' };
const S = { kalender: ['Kalender', kalender], bestand: ['Bestand', bestand], sauen: ['Sauen', sauen], reinigung: ['Hygiene', reinigung], flaechen: ['Flächen', flaechen], einstellungen: ['Einstellungen', einstellungen] };
const ico = k => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`;
const seite = () => { const h = location.hash.slice(1); return S[h] ? h : 'kalender'; };
let bereit = false, steht = '', tagZuletzt = heute();
function installLeiste() {
  const el = $('#install'); if (!el) return;
  el.hidden = !installLeisteZeigen();
  const b = el.querySelector('[data-a=appInstall]'); if (b) b.textContent = installKnopfText();
}
function rahmen() {
  steht = 'app'; $('#wurzel').innerHTML = `<div id="app"><header class="kopf">${logo('')}<b id="appname"></b><span id="lage" role="status"></span><a href="#einstellungen" class="kgear" aria-label="Einstellungen">${ico('einstellungen')}</a></header><nav aria-label="Bereiche">${Object.entries(S).map(([k, [n]]) => `<a href="#${k}" data-n="${k}"${k === 'einstellungen' ? ' class="nurbreit"' : ''}>${ico(k)}<span>${n}</span></a>`).join('')}</nav><div class="koerper">${installLeisteHtml()}<main id="inhalt"></main></div></div>`;
}
function anmeldung() {
  marke(); steht = 'anm'; const e = lage.einrichten;
  $('#wurzel').innerHTML = `<div class="anm">${plan(F.staelle(), () => ({}), '')}<form id="anm">${logo('gross')}<h1>${esc(appName())}${e ? ' einrichten' : ''}</h1>${e ? '<p class="hilfe">Lege jetzt den Admin-Zugang an. Den Einrichtungscode zeigt der Server beim ersten Start.</p><div><label for="l_code">Einrichtungscode</label><input id="l_code" name="code" inputmode="numeric" autocomplete="off" required></div>' : ''}<div><label for="l_name">Name</label><input id="l_name" name="name" autocomplete="username" autocapitalize="none" required></div><div><label for="l_kw">Kennwort</label><input id="l_kw" name="kennwort" type="password" autocomplete="${e ? 'new-password' : 'current-password'}" required></div>${e ? '<p class="hilfe">Mindestens 10 Zeichen.</p>' : ''}<p class="fehler" role="alert" hidden></p><button class="haupt">${e ? 'Einrichten' : 'Anmelden'}</button>${!istApp() ? `<p class="hilfe">Tipp: ${istIosGeraet() ? 'In Safari über Teilen → Zum Home-Bildschirm' : 'Über „Als App installieren“ im Browser-Menü'} als App aufs Gerät legen.</p>` : ''}${lage.offen() ? `<p class="hilfe">${lage.offen()} Eingaben auf diesem Gerät werden nach dem Anmelden übertragen.</p>` : ''}</form></div>`;
  $('#anm').onsubmit = async ev => { ev.preventDefault(); const f = ev.target, b = $('button', f), w = Object.fromEntries(new FormData(f)); b.disabled = true; try { await angemeldet(await api(e ? 'einrichten' : 'anmelden', w)); } catch (x) { const m = $('.fehler', f); if (m) { m.textContent = x.status ? x.message : 'Der Server ist gerade nicht erreichbar.'; m.hidden = false; } b.disabled = false; } };
}
// Gruppentabelle mit Eingabefeldern: nur Geändertes anpassen, damit beim Weiterspringen kein Feld den Fokus verliert
function angleichen(a, b) {
  if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName || a.id !== b.id) return a.replaceWith(b.cloneNode(true));
  if (a.nodeType !== 1) { if (a.data !== b.data) a.data = b.data; return; }
  for (const x of [...a.attributes]) if (!b.hasAttribute(x.name)) a.removeAttribute(x.name);
  for (const x of b.attributes) if (a.getAttribute(x.name) !== x.value) a.setAttribute(x.name, x.value);
  const l = [...a.childNodes], n = [...b.childNodes]; n.forEach((x, i) => l[i] ? angleichen(l[i], x) : a.append(x.cloneNode(true))); l.slice(n.length).forEach(x => x.remove());
  if (a !== document.activeElement && /^(INPUT|SELECT)$/.test(a.nodeName)) { if (a.type === 'checkbox') a.checked = b.checked; else if (a.value !== b.value) a.value = b.value; }
}
function zeichne() {
  if (!bereit) return;
  if (lage.art === 'server' && !lage.ich) { document.querySelectorAll('dialog').forEach(d => d.close()); if (steht !== 'anm') anmeldung(); return; }
  if (steht !== 'app') rahmen();
  if (tagZuletzt !== heute()) { if (zu.tag === tagZuletzt) { zu.tag = heute(); zu.monat = zu.tag.slice(0, 7); } if (zu.bis === tagZuletzt) zu.bis = heute(); tagZuletzt = heute(); }
  const s = seite(), m = $('#inhalt'), a = document.activeElement, id = m.contains(a) && a.id, wert = id && 'value' in a && a.type !== 'checkbox' && a.type !== 'file' ? a.value : null;
  let von = null; try { von = a.selectionStart; } catch { /* Datumsfeld */ }
  const neu = document.createElement('main'); neu.innerHTML = S[s][1](); const tab = $('.ferkel', m); if (tab && tab.id === $('.ferkel', neu)?.id) { neu.id = m.id; angleichen(m, neu); } else m.replaceChildren(...neu.childNodes); document.title = `${S[s][0]} – ${appName()}`; marke(); $('#appname').textContent = appName(); for (const t of m.querySelectorAll('.reiter .an')) t.parentNode.scrollLeft = t.offsetLeft - t.parentNode.offsetLeft - 70;
  document.querySelectorAll('nav a').forEach(x => x.dataset.n === s ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current'));
  if (s === 'flaechen') karteEin();
  const e = id && document.getElementById(id); if (e && e !== a) { if (wert != null && e.tagName !== 'SELECT' && e.type !== 'date') e.value = wert; e.focus({ preventScroll: true }); try { if (von != null) e.setSelectionRange(von, von); } catch { /* Datumsfeld */ } }
  const n = lage.offen(), l = $('#lage'), t = lage.fehler || (lage.art === 'server' && !lage.netz ? `Ohne Netz${n ? `, ${n} warten` : ''}` : n ? 'Speichert …' : lage.art === 'lokal' ? 'Nur in diesem Browser' : lage.art === 'claude' ? 'Testversion' : 'Gespeichert'); l.textContent = t; l.className = lage.fehler ? 'x' : '';
  installLeiste();
}
B.zeichne = zeichne;
beiAenderung(() => { zeichne(); fensterLive(); });
addEventListener('hashchange', () => { document.querySelectorAll('dialog').forEach(d => d.close()); zu.gruppe = null; zu.rListe = false; zeichne(); scrollTo(0, 0); });
const lauf = (n, x, el) => { try { Promise.resolve(akt[n]?.(x, el)).catch(e => meldung(e.message, true)); } catch (e) { console.error(e); meldung(e.message || 'Das hat nicht geklappt.', true); } };
document.addEventListener('click', e => { const b = e.target.closest?.('[data-a]'); if (b && !b.dataset.a.startsWith('_') && b.dataset.a) lauf(b.dataset.a, b.dataset.x, b); });
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('g[data-a]')) { e.preventDefault(); lauf(e.target.dataset.a, e.target.dataset.x, e.target); } });
document.addEventListener('change', e => { const c = e.target.dataset?.c; if (c) lauf(c, e.target.dataset.x, e.target); });
document.addEventListener('input', e => { const c = e.target.dataset?.i; if (c) lauf(c, e.target.dataset.x, e.target); });
document.addEventListener('submit', e => { const s = e.target.dataset?.s; if (s) { e.preventDefault(); const w = Object.fromEntries(new FormData(e.target)); e.target.reset(); lauf(s, w); } });
setInterval(() => { if (tagZuletzt !== heute()) zeichne(); }, 6e4);
if (istApp()) document.documentElement.classList.add('als-app');
akt.appInstall = async () => {
  if (kannInstallieren()) { const r = await appInstallieren(); if (r === 'accepted') meldung('Die App ist installiert.'); zeichne(); return; }
  fenster({ titel: 'Als App installieren', inhalt: () => istIosGeraet() ? iosAnleitung() : chromeAnleitung() });
};
akt.installWeg = () => { installWeglegen(); installLeiste(); };
beiInstallAenderung(() => { if (bereit) installLeiste(); });
if ('serviceWorker' in navigator && !window.claude && isSecureContext) navigator.serviceWorker.register(document.querySelector('meta[name=hof-sw]')?.content || 'sw.js').catch(() => {});
await starte(); bereit = true; zeichne();
