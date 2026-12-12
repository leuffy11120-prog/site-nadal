// =============================================================================
// app.js : charge les cours et les coefficients, calcule les estimations,
// affiche la phrase du haut, les cartes et la date de mise à jour.
// =============================================================================
(function () {
  'use strict';

  const F = window.Format;
  const $ = (id) => document.getElementById(id);

  // Écart en dessous duquel on considère le prix « stable » (en %).
  const SEUIL_STABLE = 0.05;

  // Données partagées entre les fonctions de ce fichier.
  const etat = {
    matieres: [],   // depuis coefficients.json
    cours: [],      // depuis data/cours.json
    estimations: {},// id matière -> { prix, variation, date }
    releves: [],    // mes relevés (fournis par releves.js)
  };

  // --------------------------------------------------------------- calculs

  // Ajoute (ou retire) des jours à une date AAAA-MM-JJ.
  function decalerDate(iso, jours) {
    const d = new Date(iso + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + jours);
    return d.toISOString().slice(0, 10);
  }

  // Série triée { date -> eur_kg } pour un métal.
  function serie(metal) {
    return etat.cours
      .filter((l) => l.metal === metal && Number.isFinite(l.eur_kg))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  // Dernier cours d'un métal et variation en % sur 7 jours.
  function dernierCours(metal) {
    const s = serie(metal);
    if (!s.length) return null;
    const dernier = s[s.length - 1];
    const limite = decalerDate(dernier.date, -7);
    // Le cours de référence est le dernier publié 7 jours avant (ou plus tôt
    // si ce jour-là était férié ou un week-end).
    const reference = [...s].reverse().find((l) => l.date <= limite);
    const variation = reference ? ((dernier.eur_kg - reference.eur_kg) / reference.eur_kg) * 100 : null;
    return { eur_kg: dernier.eur_kg, date: dernier.date, variation };
  }

  function calculerEstimations() {
    etat.estimations = {};
    for (const m of etat.matieres) {
      if (typeof m.prixFixe === 'number') {
        etat.estimations[m.id] = { prix: m.prixFixe, variation: null, date: null, fixe: true };
        continue;
      }
      const c = dernierCours(m.base);
      if (!c) continue;
      etat.estimations[m.id] = { prix: c.eur_kg * m.coef, variation: c.variation, date: c.date, fixe: false };
    }
  }

  // Texte de variation : { sens, fleche, texte }
  function decrireVariation(variation) {
    if (variation == null) return null;
    if (Math.abs(variation) < SEUIL_STABLE) return { sens: 'stable', fleche: '→', texte: 'stable' };
    return variation > 0
      ? { sens: 'hausse', fleche: '▲', texte: `en hausse de ${F.pourcent(variation)}` }
      : { sens: 'baisse', fleche: '▼', texte: `en baisse de ${F.pourcent(variation)}` };
  }

  // ------------------------------------------------------------- affichage

  function afficherResume() {
    const e = etat.estimations['cuivre-denude'];
    const resume = $('resume');
    if (!e) { resume.textContent = "Les cours ne sont pas encore disponibles."; return; }
    const v = decrireVariation(e.variation);
    const morceauVariation = v ? `, ${v.texte} sur 7 jours` : '';
    resume.innerHTML = '';
    resume.append(
      'Cuivre dénudé : environ ',
      Object.assign(document.createElement('strong'), { textContent: F.prix(e.prix) }),
      ` chez Nadal${morceauVariation} (cours du ${F.date(e.date)}).`
    );
  }

  // Dernier relevé (le plus récent par date, puis par heure de saisie) d'une matière.
  function dernierReleve(idMatiere) {
    return etat.releves
      .filter((r) => r.matiere === idMatiere)
      .sort((a, b) => (b.date + (b.created_at || '')).localeCompare(a.date + (a.created_at || '')))[0];
  }

  function element(balise, classe, texte) {
    const el = document.createElement(balise);
    if (classe) el.className = classe;
    if (texte != null) el.textContent = texte;
    return el;
  }

  function afficherCartes() {
    const liste = $('cartes');
    liste.innerHTML = '';
    for (const m of etat.matieres) {
      const e = etat.estimations[m.id];
      const li = element('li', 'carte');
      const idTitre = 'carte-' + m.id;

      const titre = element('h3', 'carte-titre', m.nom);
      titre.id = idTitre;
      li.append(titre);

      // Estimation
      const ligneEstime = element('p', 'carte-ligne');
      ligneEstime.append(element('span', 'etiquette etiquette-estime', m.prixFixe != null ? 'Prix fixe estimé' : 'Estimé'));
      li.append(ligneEstime);
      li.append(element('p', 'prix-grand', e ? F.prix(e.prix) : 'Indisponible'));

      // Variation sur 7 jours : flèche + mot + couleur
      if (e && !e.fixe) {
        const v = decrireVariation(e.variation);
        const p = element('p', 'variation ' + (v ? 'variation-' + v.sens : ''));
        if (v) {
          p.append(element('span', 'fleche', v.fleche));
          p.lastChild.setAttribute('aria-hidden', 'true');
          p.append(` ${v.texte[0].toUpperCase() + v.texte.slice(1)} sur 7 jours`);
        } else {
          p.textContent = 'Variation sur 7 jours pas encore disponible';
        }
        li.append(p);
      } else if (e && e.fixe) {
        li.append(element('p', 'variation', 'Prix fixe, sans variation'));
      }

      // Mon dernier relevé
      const r = dernierReleve(m.id);
      if (r) {
        const p = element('p', 'carte-releve');
        p.append(element('span', 'etiquette etiquette-releve', 'Relevé'), ' ');
        p.append(element('strong', null, F.prix(Number(r.prix))));
        p.append(` le ${F.date(r.date)}`);
        if (r.enAttente) p.append(' (pas encore synchronisé)');
        li.append(p);
      }
      liste.append(li);
    }
  }

  function afficherDerniereMaj() {
    const dates = etat.cours.map((l) => l.date).sort();
    const p = $('derniere-maj');
    p.textContent = dates.length
      ? `Derniers cours disponibles : ${F.date(dates[dates.length - 1])}. Mise à jour automatique chaque jour ouvré vers 19 h.`
      : "Aucun cours n'a encore été récupéré.";
  }

  // Bandeau hors ligne
  function afficherEtatReseau() {
    const b = $('etat-reseau');
    if (navigator.onLine) { b.hidden = true; b.textContent = ''; }
    else { b.hidden = false; b.textContent = 'Vous êtes hors ligne : les prix affichés sont ceux du dernier chargement.'; }
  }

  // --------------------------------------------------------------- démarrage

  async function chargerJson(url) {
    const r = await fetch(url, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`${url} : ${r.status}`);
    return r.json();
  }

  async function demarrer() {
    afficherEtatReseau();
    window.addEventListener('online', afficherEtatReseau);
    window.addEventListener('offline', afficherEtatReseau);

    try {
      const [coef, cours] = await Promise.all([chargerJson('coefficients.json'), chargerJson('data/cours.json')]);
      etat.matieres = coef.matieres || [];
      etat.cours = Array.isArray(cours) ? cours : [];
    } catch (e) {
      console.error(e);
      $('resume').textContent = 'Impossible de charger les cours pour le moment. Réessayez plus tard.';
    }

    calculerEstimations();
    afficherResume();
    afficherCartes();
    afficherDerniereMaj();
    if (window.Graphique) window.Graphique.init(etat.cours);

    // Les relevés : quand ils changent, on met à jour les cartes.
    if (window.Releves) {
      window.Releves.init(etat.matieres, (releves) => {
        etat.releves = releves;
        afficherCartes();
      });
    }

    // Service worker (application installable et consultable hors ligne).
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Service worker :', e));
    }
  }

  document.addEventListener('DOMContentLoaded', demarrer);
})();
