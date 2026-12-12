// =============================================================================
// graphique.js : courbes du cuivre et de l'aluminium (€/kg) sur 30 ou 90 jours,
// avec un résumé texte (alternative pour lecteurs d'écran) et un tableau.
// Utilise Chart.js (js/vendor/chart.umd.min.js).
// =============================================================================
(function () {
  'use strict';

  const F = window.Format;
  const METAUX = [
    { metal: 'cuivre', nom: 'Cuivre', varCouleur: '--serie-cuivre' },
    { metal: 'aluminium', nom: 'Aluminium', varCouleur: '--serie-alu' },
  ];

  let cours = [];

  const css = (nom) => getComputedStyle(document.documentElement).getPropertyValue(nom).trim();
  const mouvementReduit = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Données de la période choisie : dates communes + valeurs par métal.
  function donneesPeriode(jours) {
    const toutesDates = [...new Set(cours.map((l) => l.date))].sort();
    if (!toutesDates.length) return { dates: [], valeurs: {} };
    const fin = new Date(toutesDates[toutesDates.length - 1] + 'T12:00:00Z');
    fin.setUTCDate(fin.getUTCDate() - jours);
    const debut = fin.toISOString().slice(0, 10);
    const dates = toutesDates.filter((d) => d > debut);
    const valeurs = {};
    for (const { metal } of METAUX) {
      const parDate = new Map(cours.filter((l) => l.metal === metal).map((l) => [l.date, l.eur_kg]));
      valeurs[metal] = dates.map((d) => (parDate.has(d) ? parDate.get(d) : null));
    }
    return { dates, valeurs };
  }

  // Phrase qui résume la tendance d'un métal (texte alternatif du graphique).
  function resumer(jours, dates, valeurs, nom) {
    const points = dates.map((d, i) => [d, valeurs[i]]).filter(([, v]) => v != null);
    if (points.length < 2) return `${nom} : pas encore assez de cours pour tracer une évolution.`;
    const [dDebut, debut] = points[0];
    const [dFin, fin] = points[points.length - 1];
    const pct = ((fin - debut) / debut) * 100;
    const sens = Math.abs(pct) < 0.05 ? 'stable' : pct > 0 ? `en hausse de ${F.pourcent(pct)}` : `en baisse de ${F.pourcent(pct)}`;
    const v = points.map(([, x]) => x);
    return `Sur ${jours} jours, du ${F.date(dDebut)} au ${F.date(dFin)}, le ${nom.toLowerCase()} est passé de ${F.prix(debut)} à ${F.prix(fin)}, ${sens}. Plus bas : ${F.prix(Math.min(...v))}, plus haut : ${F.prix(Math.max(...v))}.`;
  }

  function remplirTableau({ dates, valeurs }) {
    const tbody = document.querySelector('#tableau-cours tbody');
    tbody.innerHTML = '';
    // Du plus récent au plus ancien
    for (let i = dates.length - 1; i >= 0; i--) {
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.scope = 'row';
      th.textContent = F.date(dates[i]);
      tr.append(th);
      for (const { metal } of METAUX) {
        const td = document.createElement('td');
        const v = valeurs[metal][i];
        td.textContent = v == null ? '–' : F.nombre(v);
        tr.append(td);
      }
      tbody.append(tr);
    }
  }

  const graphiques = {};

  function dessiner() {
    const jours = Number(document.querySelector('input[name="periode"]:checked').value);
    const d = donneesPeriode(jours);
    remplirTableau(d);
    for (const { metal, nom } of METAUX) {
      document.getElementById('resume-' + metal).textContent = resumer(jours, d.dates, d.valeurs[metal], nom);
    }
    if (!window.Chart) return; // bibliothèque absente : les textes et le tableau suffisent

    const texte = css('--texte');
    const texteDiscret = css('--texte-discret');
    const grille = css('--grille');
    const surface = css('--fond-carte');

    for (const { metal, nom, varCouleur } of METAUX) {
      const couleur = css(varCouleur);
      const config = {
        type: 'line',
        data: {
          labels: d.dates.map((x) => F.date(x).slice(0, 5)), // JJ/MM
          datasets: [{
            label: nom,
            data: d.valeurs[metal],
            borderColor: couleur,
            backgroundColor: couleur,
            borderWidth: 2,
            pointRadius: 0,
            pointHitRadius: 12,
            pointHoverRadius: 6,
            pointHoverBorderColor: surface,
            pointHoverBorderWidth: 2,
            spanGaps: true,
            tension: 0,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: mouvementReduit() ? false : { duration: 300 },
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: { display: false }, // une seule courbe : le titre suffit
            tooltip: {
              backgroundColor: surface,
              titleColor: texte,
              bodyColor: texte,
              borderColor: grille,
              borderWidth: 1,
              titleFont: { size: 16 },
              bodyFont: { size: 16 },
              padding: 10,
              displayColors: false,
              callbacks: {
                title: (items) => F.date(d.dates[items[0].dataIndex]),
                label: (item) => `${nom} : ${F.prix(item.parsed.y)}`,
              },
            },
          },
          scales: {
            x: {
              ticks: { color: texteDiscret, font: { size: 14 }, maxRotation: 0, autoSkipPadding: 20 },
              grid: { display: false },
              border: { color: grille },
            },
            y: {
              ticks: { color: texteDiscret, font: { size: 14 }, maxTicksLimit: 6, callback: (v) => F.nombre(v) },
              grid: { color: grille },
              border: { display: false },
            },
          },
        },
      };
      if (graphiques[metal]) graphiques[metal].destroy();
      graphiques[metal] = new window.Chart(document.getElementById('graphique-' + metal), config);
    }
  }

  window.Graphique = {
    init(donnees) {
      cours = donnees || [];
      document.querySelectorAll('input[name="periode"]').forEach((r) => r.addEventListener('change', dessiner));
      // Redessine si l'utilisateur passe en mode sombre/clair.
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', dessiner);
      dessiner();
    },
  };
})();
