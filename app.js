'use strict';
// Zeigt die vom Programm geschriebenen Wochendateien an und rechnet nichts selbst.
// Texte kommen nur über textContent auf die Seite, nie als HTML.

/** Stand des ganzen Programms, steht in den Einstellungen: grundlegend.sichtbar.intern. werkzeuge/bundle.sh besteht auf einer neuen Nummer. */
const VERSION = '1.0.1';
const STANDARD = { thema: 'handy', saison: 'neueste', nurSehenswert: false, sprueche: true, wann: 'alle', pushCode: null, startHinweisWeg: false };
const AB_SEHENSWERT = 2;
const NEU_LADEN_NACH = 10 * 60 * 1000;

const inhalt = document.getElementById('inhalt');
const leiste = document.getElementById('leiste');
const e = liesEinstellungen();
const z = { verzeichnis: null, eintrag: null, woche: null, fehler: false, offen: false, ansicht: 'liste', geladen: 0, push: { lage: 'unbekannt', meldung: '' } };

// ---------- Hilfen ----------

function liesEinstellungen() {
  try {
    return { ...STANDARD, ...JSON.parse(localStorage.getItem('einstellungen') || '{}') };
  } catch {
    return { ...STANDARD };
  }
}

function merke(aenderung) {
  Object.assign(e, aenderung);
  try {
    localStorage.setItem('einstellungen', JSON.stringify(e));
  } catch {
    // Privater Modus: Die Einstellung gilt dann nur, solange die App offen ist.
  }
}

/** Baut ein Element: el('div', { class: 'x', onclick: f }, 'Text', kind …). */
function el(name, angaben, ...kinder) {
  const x = document.createElement(name);
  for (const [k, v] of Object.entries(angaben || {})) {
    if (k.startsWith('on')) {
      x.addEventListener(k.slice(2), v);
    } else if (v === true) {
      x.setAttribute(k, '');
    } else if (v !== null && v !== undefined && v !== false) {
      x.setAttribute(k, v);
    }
  }
  x.append(...kinder.flat().filter(k => k !== null && k !== undefined && k !== false));
  return x;
}

function zeichen(...pfade) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of pfade) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}

const pfeilLinks = () => zeichen('M15 5l-7 7 7 7');
const pfeilRechts = () => zeichen('M9 5l7 7-7 7');
const regler = () => zeichen('M4 7h9M19 7h1M4 17h1M11 17h9', 'M13 7a3 3 0 1 0 6 0a3 3 0 1 0-6 0', 'M5 17a3 3 0 1 0 6 0a3 3 0 1 0-6 0');

// ---------- Daten ----------

async function hole(datei) {
  const antwort = await fetch(`wochen/${datei}`);
  if (!antwort.ok) {
    throw new Error(`Fehler ${antwort.status}`);
  }
  return antwort.json();
}

const saisons = () => [...new Set(z.verzeichnis.wochen.map(w => w.saison))].sort((a, b) => b - a);
const gewaehlteSaison = () => (saisons().includes(Number(e.saison)) ? Number(e.saison) : saisons()[0]);
const wochenDerSaison = () => z.verzeichnis.wochen.filter(w => w.saison === gewaehlteSaison());
/** Gezeigt wird zuerst die neueste bewertete Woche; vor der ersten Mail einer Saison die erste Vorschau. */
const neuesteWoche = () => wochenDerSaison().findLast(w => !w.vorschau) || wochenDerSaison()[0];

async function ladeAlles() {
  try {
    const verzeichnis = await hole('verzeichnis.json');
    // Wer die neueste Woche ansieht, bekommt die neue neueste; eine bewusst gewählte ältere bleibt stehen.
    const warNeueste = z.verzeichnis && z.eintrag?.datei === neuesteWoche()?.datei;
    z.verzeichnis = verzeichnis;
    z.geladen = Date.now();
    const da = !warNeueste && wochenDerSaison().find(w => w.datei === z.eintrag?.datei);
    await zeigeWoche(da || neuesteWoche());
  } catch {
    z.fehler = true;
    male();
  }
}

let anfrage = 0;
async function zeigeWoche(eintrag) {
  const meine = ++anfrage;
  z.eintrag = eintrag || null;
  z.offen = false;
  z.fehler = false;
  if (!eintrag) {
    z.woche = null;
    male();
    return;
  }
  if (z.woche && z.woche.datei !== eintrag.datei) {
    z.woche = null;
    scrollTo(0, 0);
  }
  male();
  try {
    const daten = await hole(eintrag.datei);
    if (meine === anfrage) {
      z.woche = { ...daten, datei: eintrag.datei };
    }
  } catch {
    if (meine === anfrage) {
      z.fehler = true;
    }
  }
  if (meine === anfrage) {
    male();
  }
}

// ---------- Ansicht: Woche ----------

const spieleGezeigt = w => (w.spiele || []).filter(s => !e.nurSehenswert || s.stufe >= AB_SEHENSWERT);
const stufe = s => z.verzeichnis.stufen[s];

function kopf(w) {
  const gezeigt = spieleGezeigt(w);
  const zahlen = z.verzeichnis.stufen
    .map((s, i) => [s, gezeigt.filter(g => (g.stufe || 0) === i).length])
    .filter(([, n]) => n > 0).reverse()
    .map(([s, n]) => `${s.symbol}\u00a0${s.name}\u00a0${n}`).join(' · ');
  return el('header', { class: 'kopf' },
    el('div', { class: 'oben' }, `NFL ${w.saison} · ${w.name} · ${w.umfang}${w.fertig ? '' : ' – der Rest kommt noch'}`),
    el('div', { class: 'emojis', 'aria-hidden': 'true' }, '🏈🛋️🍿'),
    el('h1', null, w.begruessung),
    el('div', { class: 'unter' }, 'Hier ist dein spoilerfreier Spielplan für die Couch.'),
    zahlen && el('div', { class: 'zahl' }, zahlen));
}

function spielZeile(s) {
  const zeit = s.zeit + (s.ungenau ? ' · 🔮 Bewertung ungenauer' : '');
  return el('div', { class: `spiel stufe-${s.stufe || 0}` },
    el('div', { class: 'symbol', role: 'img', 'aria-label': stufe(s.stufe || 0).name }, stufe(s.stufe || 0).symbol),
    el('div', { class: 'mitte' },
      el('div', { class: 'paarung' }, s.paarung),
      el('div', { class: 'zeile' }, ...(e.sprueche && s.spruch ? [el('b', null, s.spruch), ` · ${zeit}`] : [zeit]))),
    el('div', { class: 'wert' }, s.neu ? '🆕\u00a0' : '', `${s.wert || 0} %`));
}

function abschnitt(titel, spiele) {
  return spiele && spiele.length > 0
    ? [el('h2', null, titel), ...spiele.map(s => el('div', { class: 'offen' }, `${s.paarung} · ${s.zeit}`))]
    : [];
}

/** Kommende Woche: nur die Paarungen, je Tag ein Kasten. */
function vorschauAnsicht(w) {
  const anzahl = n => (n === 1 ? '1 Spiel' : `${n} Spiele`);
  // „So 03.01. 19:00“ ist Tag und Uhrzeit; ein offener Termin hat keine Uhrzeit und bekommt einen eigenen Kasten.
  const spiele = w.kommtNoch.map(s => {
    const [, tag, uhr] = s.zeit.match(/^(.*) (\d+:\d+)$/) || [null, s.zeit, null];
    return { paarung: s.paarung, tag, uhr };
  });
  const tage = [...new Set(spiele.map(s => s.tag))];
  return [
    el('header', { class: 'kopf' },
      el('div', { class: 'oben' }, `NFL ${w.saison} · ${w.name} · ${w.umfang}`),
      el('div', { class: 'emojis', 'aria-hidden': 'true' }, '🏈📅'),
      el('h1', null, w.begruessung),
      el('div', { class: 'unter' }, 'Die Bewertungen kommen nach den Spielen.'),
      el('div', { class: 'zahl' }, `${anzahl(w.kommtNoch.length)} · ${w.zeitraum}`)),
    startHinweis(),
    el('div', { class: 'liste' },
      tage.map(tag => {
        const amTag = spiele.filter(s => s.tag === tag);
        return el('section', { class: 'tag' },
          el('h2', null, tag, el('span', null, anzahl(amTag.length))),
          amTag.map(s => el('div', null, s.uhr && el('span', null, s.uhr), el('span', null, s.paarung))));
      }),
      spiele.some(s => s.uhr) && el('p', { class: 'offen' }, '🕖 Zeiten in deutscher Zeit')),
  ];
}

function wochenAnsicht() {
  const w = z.woche;
  if (!w) {
    const text = z.fehler ? 'Diese Woche ließ sich nicht laden. Ohne Internet gibt es nur Wochen, die du schon einmal geöffnet hast.'
      : z.verzeichnis && !z.eintrag ? 'Noch keine Empfehlungen da. Nach dem nächsten Spieltag geht es los.' : 'Einen Moment …';
    return [
      el('header', { class: 'kopf' }, el('div', { class: 'emojis', 'aria-hidden': 'true' }, '🏈🛋️🍿'), el('h1', null, z.eintrag ? z.eintrag.name : 'NFL Couch Coach')),
      el('div', { class: 'meldung' }, el('p', null, text), z.fehler && el('button', { onclick: ladeAlles }, 'Noch einmal versuchen')),
    ];
  }
  if (w.vorschau) {
    return vorschauAnsicht(w);
  }
  const gezeigt = spieleGezeigt(w);
  const versteckt = (w.spiele || []).length - gezeigt.length;
  const neu = gezeigt.some(s => s.neu);
  return [
    kopf(w),
    startHinweis(),
    el('div', { class: 'liste' },
      gezeigt.length === 0 && el('p', { class: 'offen' }, versteckt > 0 ? 'Diese Woche ist nichts ab „Sehenswert“ dabei.' : 'Noch keine bewerteten Spiele.'),
      gezeigt.map(spielZeile),
      versteckt > 0 && el('p', { class: 'offen' }, `${versteckt} ${versteckt === 1 ? 'weiteres Spiel' : 'weitere Spiele'} unter „Sehenswert“ ausgeblendet.`),
      abschnitt('🤷 Ohne Bewertung (zu wenige Daten)', w.ohneBewertung),
      abschnitt(w.fertig ? '⏳ Noch offen' : '⏳ Kommt noch', w.kommtNoch),
      el('div', { class: 'rezept' },
        el('strong', null, '🧪 Das Rezept hinter dem Wert'),
        z.verzeichnis.rezept.map(r => el('div', null, r)),
        el('div', null, `🕖 Zeiten in deutscher Zeit${neu ? ' · 🆕 = neu seit der letzten Mail' : ''}`))),
  ];
}

const alsApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const istIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** Nur auf dem iPhone und nur, bis er weggetippt ist: Apple bietet die Installation nicht von selbst an. */
function startHinweis() {
  return istIphone() && !alsApp() && !e.startHinweisWeg
    ? el('div', { class: 'hinweis' }, 'Tipp: Unten auf „Teilen“ und dann „Zum Home-Bildschirm“ tippen, dann liegt die App bei deinen anderen Apps.',
      el('button', { onclick: () => { merke({ startHinweisWeg: true }); male(); } }, 'Verstanden'))
    : null;
}

// ---------- Ansicht: Einstellungen ----------

function schalter(titel, an, name, aendere) {
  return el('div', { class: 'set' }, el('span', null, titel),
    el('button', { id: `s-${name}`, role: 'switch', 'aria-checked': String(an), 'aria-label': titel, onclick: aendere }, an ? 'An' : 'Aus'));
}

function auswahl(titel, name, optionen, wert, aendere) {
  return el('div', { class: 'set' }, el('label', { for: `s-${name}` }, titel),
    el('select', { id: `s-${name}`, onchange: x => aendere(x.target.value) },
      optionen.map(([w, t]) => el('option', { value: w, selected: String(w) === String(wert) }, t))));
}

function einstellungen() {
  const liste = z.verzeichnis ? saisons() : [];
  return [
    el('header', { class: 'kopf' }, el('h1', null, 'Einstellungen')),
    ...pushEinstellung(),
    liste.length > 0 && auswahl('📅 Saison', 'saison', [['neueste', `Neueste (${liste[0]})`], ...liste.map(s => [s, s])], e.saison, s => {
      merke({ saison: s });
      z.eintrag = null;
      zeigeWoche(neuesteWoche());
    }),
    el('div', { class: 'set block' }, el('span', null, '🌗 Darstellung'),
      el('div', { class: 'wahl', role: 'group', 'aria-label': 'Darstellung' }, [['handy', 'Wie Handy'], ['hell', 'Hell'], ['dunkel', 'Dunkel']].map(([w, t]) =>
        el('button', { id: `s-thema-${w}`, 'aria-pressed': String(e.thema === w), onclick: () => { merke({ thema: w }); Thema.setze(w); male(); } }, t)))),
    schalter('👍 Nur ab Sehenswert', e.nurSehenswert, 'nur', () => { merke({ nurSehenswert: !e.nurSehenswert }); male(); }),
    schalter('💬 Sprüche zeigen', e.sprueche, 'sprueche', () => { merke({ sprueche: !e.sprueche }); male(); }),
    el('p', { class: 'version' }, `NFL Couch Coach · Version ${VERSION}`),
  ];
}

// ---------- Push ----------

const base64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const ausBase64url = text => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));

/** Der Code für das GitHub-Secret: Adresse und Schlüssel dieses Handys und wann es Nachrichten will. */
function pushCode(abo) {
  const angaben = { e: abo.endpoint, p: base64url(abo.getKey('p256dh')), a: base64url(abo.getKey('auth')), w: e.wann };
  return base64url(new TextEncoder().encode(JSON.stringify(angaben)));
}

async function pruefePush() {
  const schluessel = z.verzeichnis && z.verzeichnis.push;
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    z.push.lage = istIphone() && !alsApp() ? 'erst-installieren' : 'geht-nicht';
  } else if (!schluessel) {
    z.push.lage = 'nicht-eingerichtet';
  } else {
    const dienst = await navigator.serviceWorker.ready;
    const abo = await dienst.pushManager.getSubscription();
    z.push.code = abo ? pushCode(abo) : null;
    z.push.lage = abo ? 'an' : 'aus';
  }
}

async function schaltePush() {
  z.push.meldung = '';
  const ausschalten = z.push.lage === 'an';
  try {
    // Die Frage muss als Erstes kommen: Das iPhone zeigt sie nur direkt nach dem Tippen, nicht nach einem Warten.
    const erlaubt = ausschalten || await Notification.requestPermission() === 'granted';
    const dienst = await navigator.serviceWorker.ready;
    if (ausschalten) {
      await (await dienst.pushManager.getSubscription())?.unsubscribe();
      merke({ pushCode: null });
    } else if (erlaubt) {
      await dienst.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: ausBase64url(z.verzeichnis.push) });
    } else {
      z.push.meldung = 'Das Handy erlaubt der App keine Nachrichten. Ändern kannst du das in den Einstellungen des Handys.';
    }
    await pruefePush();
  } catch {
    z.push.meldung = 'Einschalten hat nicht geklappt. Bitte später noch einmal versuchen.';
  }
  male();
}

function pushEinstellung() {
  const p = z.push;
  const titel = '🔔 Push-Nachrichten';
  const texte = {
    'erst-installieren': 'Auf dem iPhone erst „Teilen“ und „Zum Home-Bildschirm“ tippen, dann hier in der App einschalten.',
    'geht-nicht': 'Dieser Browser kann keine Push-Nachrichten.',
    'nicht-eingerichtet': 'Noch nicht eingerichtet. Wie es geht, steht in ANLEITUNG-APP.md.',
    'unbekannt': 'Einen Moment …',
  };
  if (texte[p.lage]) {
    return [el('div', { class: 'set block' }, el('span', null, titel), el('p', null, texte[p.lage]))];
  }
  const an = p.lage === 'an';
  const eingetragen = an && e.pushCode === p.code;
  return [
    schalter(titel, an, 'push', schaltePush),
    p.meldung && el('div', { class: 'set block' }, el('p', { role: 'alert' }, p.meldung)),
    an && auswahl('Wann', 'wann', [['alle', 'Bei jeder Mail'], ['komplett', 'Nur Woche komplett']], e.wann, async w => {
      merke({ wann: w });
      await pruefePush();
      male();
    }),
    an && !eingetragen && el('div', { class: 'set block' },
      el('strong', null, 'Noch ein Schritt'),
      el('p', null, 'Trag diesen Code bei GitHub als Secret NFL_PUSH_GERAET_1 ein (zweites Handy: _2, drittes: _3). Erst dann kommen Nachrichten.'),
      el('textarea', { id: 's-code', readonly: true, 'aria-label': 'Code für GitHub', onfocus: x => x.target.select() }, p.code),
      el('div', { class: 'wahl' },
        el('button', { id: 's-kopieren', onclick: kopiereCode }, 'Code kopieren'),
        el('button', { id: 's-eingetragen', onclick: () => { merke({ pushCode: p.code }); male(); } }, 'Ist eingetragen'))),
  ];
}

async function kopiereCode() {
  try {
    await navigator.clipboard.writeText(z.push.code);
    document.getElementById('s-kopieren').textContent = 'Kopiert ✓';
  } catch {
    document.getElementById('s-code').select();
  }
}

// ---------- Leiste unten ----------

function raster() {
  const da = wochenDerSaison();
  const knopf = (nummer, eintrag, runde) => el('button', {
    id: `w-${nummer}`, class: runde ? 'runde' : eintrag?.vorschau && 'kommt', disabled: !eintrag, 'aria-pressed': String(!!eintrag && z.eintrag?.datei === eintrag.datei),
    'aria-label': eintrag ? eintrag.name + (eintrag.vorschau ? ', Vorschau' : '') : `Woche ${nummer}, noch nicht da`, onclick: () => { scrollTo(0, 0); zeigeWoche(eintrag); },
  }, eintrag ? eintrag.kurz : String(nummer));
  return el('div', { class: 'raster', id: 'raster' },
    Array.from({ length: 18 }, (_, i) => knopf(i + 1, da.find(w => w.art === 2 && w.woche === i + 1))),
    da.filter(w => w.art === 3).map(w => knopf(`p${w.woche}`, w, true)));
}

function leisteInhalt() {
  if (z.ansicht === 'einstellungen') {
    return [el('div', { class: 'reihe' }, el('button', { id: 'fertig', class: 'breit', onclick: () => { z.ansicht = 'liste'; scrollTo(0, 0); male(); } }, 'Fertig'))];
  }
  const da = z.verzeichnis ? wochenDerSaison() : [];
  const stelle = z.eintrag ? da.findIndex(w => w.datei === z.eintrag.datei) : -1;
  const schritt = (id, name, ziel, bild) => el('button', { id, 'aria-label': name, disabled: !ziel, onclick: () => { scrollTo(0, 0); zeigeWoche(ziel); } }, bild);
  return [
    z.offen && raster(),
    el('div', { class: 'reihe' },
      schritt('vor', 'Vorige Woche', stelle > 0 ? da[stelle - 1] : null, pfeilLinks()),
      el('button', { id: 'auf', class: 'breit', disabled: da.length === 0, 'aria-expanded': String(z.offen), onclick: () => { z.offen = !z.offen; male(); } }, z.eintrag ? z.eintrag.name : 'Woche'),
      schritt('nach', 'Nächste Woche', stelle >= 0 ? da[stelle + 1] : null, pfeilRechts()),
      el('button', {
        id: 'einstellungen', 'aria-label': 'Einstellungen', onclick: async () => {
          z.ansicht = 'einstellungen';
          z.offen = false;
          scrollTo(0, 0);
          male();
          await pruefePush().catch(() => { z.push.lage = 'geht-nicht'; });
          male();
        },
      }, regler())),
  ];
}

// ---------- Zeichnen und Start ----------

function male() {
  const vorher = document.activeElement?.id;
  inhalt.replaceChildren(...(z.ansicht === 'einstellungen' ? einstellungen() : wochenAnsicht()).filter(Boolean));
  leiste.replaceChildren(...leisteInhalt().filter(Boolean));
  if (vorher) {
    // Nach dem Neuzeichnen bleibt die Tastatur dort, wo sie war; ist der Knopf weg oder gesperrt, auf der Wochenauswahl.
    const ziel = document.getElementById(vorher);
    (ziel && !ziel.disabled ? ziel : document.getElementById('auf') || document.getElementById('fertig'))?.focus({ preventScroll: true });
  }
}

/** Eine Push-Nachricht wurde angetippt: Sie meint immer die neueste Woche, auch wenn eine alte Saison eingestellt ist. */
function zurNeuesten() {
  merke({ saison: 'neueste' });
  z.ansicht = 'liste';
  z.eintrag = null;
}

Thema.dunkelImSystem.addEventListener('change', () => Thema.setze(e.thema));
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && z.ansicht === 'liste' && Date.now() - z.geladen > NEU_LADEN_NACH) {
    ladeAlles();
  }
});
document.addEventListener('keydown', x => {
  if (x.key === 'Escape' && z.offen) {
    z.offen = false;
    male();
  }
});
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* Ohne Dienst läuft die Seite normal, nur nicht offline. */ });
  navigator.serviceWorker.addEventListener('message', x => {
    if (x.data === 'neu-laden') {
      zurNeuesten();
      ladeAlles();
    }
  });
}
if (location.hash === '#neu') {
  zurNeuesten();
  history.replaceState(null, '', location.pathname);
}
male();
ladeAlles();
