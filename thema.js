'use strict';
// Vor dem ersten Zeichnen geladen, damit die Seite im Dunkeln nicht kurz hell aufblitzt.
const Thema = {
  dunkelImSystem: matchMedia('(prefers-color-scheme: dark)'),
  setze(wahl) {
    const dunkel = wahl === 'dunkel' || (wahl !== 'hell' && this.dunkelImSystem.matches);
    document.documentElement.dataset.thema = dunkel ? 'dunkel' : 'hell';
  },
};
try {
  Thema.setze(JSON.parse(localStorage.getItem('einstellungen') || '{}').thema);
} catch {
  Thema.setze('handy');
}
