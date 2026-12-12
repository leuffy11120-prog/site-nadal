// =============================================================================
// Formats français : virgule décimale, « 9,09 €/kg », dates JJ/MM/AAAA.
// =============================================================================
(function () {
  'use strict';

  const nombre2 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const nombre1 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  // Intl met une espace insécable fine dans les milliers : on la garde
  // insécable mais standard pour un meilleur rendu des polices système.
  const nettoyer = (s) => s.replace(/ /g, ' ');

  window.Format = {
    // 9.0912 -> « 9,09 €/kg »
    prix(valeur) {
      return nettoyer(nombre2.format(valeur)) + ' €/kg';
    },
    // 9.0912 -> « 9,09 »
    nombre(valeur) {
      return nettoyer(nombre2.format(valeur));
    },
    // -1.04 -> « 1,0 % » (valeur absolue)
    pourcent(valeur) {
      return nettoyer(nombre1.format(Math.abs(valeur))) + ' %';
    },
    // « 2026-12-12 » -> « 12/12/2026 »
    date(iso) {
      if (!iso) return '';
      const [a, m, j] = String(iso).slice(0, 10).split('-');
      return `${j}/${m}/${a}`;
    },
    // Date du jour au format AAAA-MM-JJ, à l'heure locale (pour <input type="date">)
    aujourdhui() {
      const d = new Date();
      const p = (n) => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    },
    // Lit un prix saisi : « 7,45 », « 7.45 », « 7,45 € » -> 7.45 (ou NaN)
    lirePrix(saisie) {
      const s = String(saisie || '').trim().replace(/\s|€|\/kg/gi, '').replace(',', '.');
      if (!/^\d+(\.\d+)?$/.test(s)) return NaN;
      return Number(s);
    },
  };
})();
