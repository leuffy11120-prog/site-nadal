#!/usr/bin/env node
// =============================================================================
// maj-cours.mjs : met à jour data/cours.json avec les cours LME publiés
// par westmetall.com (cours officiels « Cash-Settlement » en US$/t et
// taux de change « LME-FX-rate (MTLE) »).
//
// Utilisation (Node 18 ou plus récent, aucune installation nécessaire) :
//   node scripts/maj-cours.mjs                     -> ajoute les 14 derniers jours manquants
//   node scripts/maj-cours.mjs --depuis 2026-11-02 -> ajoute tout depuis cette date
//   node scripts/maj-cours.mjs --essai             -> affiche ce qui serait ajouté sans écrire
//
// Règles de sécurité :
//   - on n'ajoute une ligne que si (date, métal) n'existe pas déjà : pas de doublon ;
//   - les anciennes lignes ne sont jamais modifiées ni supprimées ;
//   - si westmetall est indisponible ou a changé de format, le fichier n'est
//     PAS modifié et un message d'erreur clair est écrit dans les logs
//     (code de sortie 1, donc le workflow GitHub apparaît en rouge).
// =============================================================================

import { readFile, writeFile, rename } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FICHIER = path.join(RACINE, 'data', 'cours.json');
const SITE = 'https://www.westmetall.com/en/';
const PAGE_MARCHE = SITE + 'markdaten.php';

// Les métaux suivis. « libelle » sert à reconnaître la ligne sur la page
// westmetall ; « champ » est l'identifiant de la page d'historique, utilisé
// seulement si on ne le trouve pas automatiquement sur la page principale.
const METAUX = [
  { metal: 'cuivre', libelle: /copper/i, champ: 'LME_Cu_cash' },
  { metal: 'aluminium', libelle: /alumin(i)?um/i, champ: 'LME_Al_cash' },
  { metal: 'plomb', libelle: /\blead\b/i, champ: 'LME_Pb_cash' },
  { metal: 'zinc', libelle: /\bzinc\b/i, champ: 'LME_Zn_cash' },
  { metal: 'nickel', libelle: /nickel/i, champ: 'LME_Ni_cash' },
  { metal: 'etain', libelle: /\btin\b/i, champ: 'LME_Sn_cash' },
];

// Fourchettes de vraisemblance (US$/t) : protège contre une erreur de lecture.
const FOURCHETTES = {
  cuivre: [2000, 40000], aluminium: [800, 10000], plomb: [800, 8000],
  zinc: [800, 10000], nickel: [4000, 120000], etain: [5000, 150000],
};
const FOURCHETTE_EURUSD = [0.6, 2.0];

// ---------------------------------------------------------------- utilitaires
class ErreurFormat extends Error {}

function log(...m) { console.log('[maj-cours]', ...m); }

async function telecharger(url) {
  const reponse = await fetch(url, {
    headers: { 'User-Agent': 'site-nadal-maj-cours/1.0 (usage personnel)' },
    signal: AbortSignal.timeout(30000),
  });
  if (!reponse.ok) throw new Error(`westmetall a répondu ${reponse.status} pour ${url}`);
  return reponse.text();
}

// Transforme un morceau de HTML en texte brut lisible.
function texte(html) {
  return html
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ')
    .trim();
}

// Découpe toutes les lignes de tableau : [{ cellules: [texte...], html }]
function lignesDeTableau(html) {
  const lignes = [];
  for (const tr of html.match(/<tr[\s\S]*?<\/tr>/gi) || []) {
    const cellules = (tr.match(/<t[hd][^>]*>[\s\S]*?<\/t[hd]>/gi) || []).map(texte);
    if (cellules.length) lignes.push({ cellules, html: tr });
  }
  return lignes;
}

// Lit un nombre écrit à l'anglaise (« 11,234.50 ») ou à la française (« 11.234,50 »).
export function lireNombre(brut) {
  if (brut == null) return NaN;
  let s = String(brut).replace(/[\s $€]/g, '');
  if (!/\d/.test(s)) return NaN;
  const dernierPoint = s.lastIndexOf('.');
  const derniereVirgule = s.lastIndexOf(',');
  if (dernierPoint > -1 && derniereVirgule > -1) {
    // Le séparateur le plus à droite est le séparateur décimal.
    s = dernierPoint > derniereVirgule ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
  } else if (derniereVirgule > -1) {
    // Seulement des virgules : « 1,234 » (milliers) ou « 1,08 » (décimale).
    s = /,\d{3}$/.test(s) && (s.match(/,/g) || []).length >= 1 && !/^0,/.test(s)
      ? s.replace(/,/g, '') : s.replace(',', '.');
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

const MOIS = {
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8,
  september: 9, october: 10, november: 11, december: 12,
  jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
  januar: 1, februar: 2, 'märz': 3, mai: 5, juni: 6, juli: 7, oktober: 10, dezember: 12,
};

// Reconnaît une date dans un texte et la renvoie au format AAAA-MM-JJ.
export function lireDate(brut) {
  const s = String(brut || '').trim();
  let m;
  const iso = (a, mo, j) => {
    const d = new Date(Date.UTC(a, mo - 1, j));
    if (d.getUTCFullYear() !== a || d.getUTCMonth() !== mo - 1 || d.getUTCDate() !== j) return null;
    return d.toISOString().slice(0, 10);
  };
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) return iso(+m[1], +m[2], +m[3]);
  if ((m = s.match(/^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/))) return iso(+m[3], +m[2], +m[1]);
  if ((m = s.match(/^(\d{1,2})\.?\s+([A-Za-zä]+)\.?\s+(\d{4})/))) {
    const mo = MOIS[m[2].toLowerCase()];
    return mo ? iso(+m[3], mo, +m[1]) : null;
  }
  if ((m = s.match(/^([A-Za-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})/))) {
    const mo = MOIS[m[1].toLowerCase()];
    return mo ? iso(+m[3], mo, +m[2]) : null;
  }
  return null;
}

// ----------------------------------------------------- lecture de westmetall

// Sur la page principale, chaque ligne de cours a un lien vers sa page
// d'historique (…markdaten.php?action=table&field=XXX). On retrouve ces
// liens d'après le libellé, pour ne pas dépendre d'identifiants codés en dur.
function trouverChamps(htmlPrincipal) {
  const champs = {};
  const lignes = lignesDeTableau(htmlPrincipal);
  for (const { cellules, html } of lignes) {
    const libelle = cellules.join(' ');
    const lien = html.match(/field=([A-Za-z0-9_]+)/);
    if (!lien) continue;
    if (/MTLE/i.test(libelle) && !champs.eurusd) champs.eurusd = lien[1];
    if (!/cash/i.test(libelle)) continue;
    for (const { metal, libelle: re } of METAUX) {
      if (re.test(libelle) && !/alloy|cobalt|nasaac/i.test(libelle) && !champs[metal]) champs[metal] = lien[1];
    }
  }
  return champs;
}

// Lit une page d'historique : renvoie Map(date -> valeur de la 1re colonne chiffrée).
function lireHistorique(html) {
  const valeurs = new Map();
  for (const { cellules } of lignesDeTableau(html)) {
    const date = lireDate(cellules[0]);
    if (!date) continue;
    const valeur = lireNombre(cellules[1]);
    if (Number.isFinite(valeur) && valeur > 0) valeurs.set(date, valeur);
  }
  return valeurs;
}

// Lit le taux MTLE affiché sur la page principale (secours si pas d'historique).
function lireMtleDuJour(htmlPrincipal) {
  for (const { cellules } of lignesDeTableau(htmlPrincipal)) {
    if (!/MTLE/i.test(cellules.join(' '))) continue;
    let date = null; let taux = NaN;
    for (const c of cellules) {
      date = date || lireDate(c);
      const n = lireNombre(c);
      if (!Number.isFinite(taux) && n > FOURCHETTE_EURUSD[0] && n < FOURCHETTE_EURUSD[1]) taux = n;
    }
    if (Number.isFinite(taux)) return { date, taux };
  }
  return null;
}

// ------------------------------------------------------------------ principal

function lireArguments(argv) {
  const opts = { depuis: null, essai: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--essai') opts.essai = true;
    else if (argv[i] === '--depuis') opts.depuis = argv[++i];
    else if (argv[i].startsWith('--depuis=')) opts.depuis = argv[i].slice(9);
  }
  if (opts.depuis && !/^\d{4}-\d{2}-\d{2}$/.test(opts.depuis)) {
    throw new Error(`--depuis attend une date AAAA-MM-JJ, reçu « ${opts.depuis} »`);
  }
  if (!opts.depuis) {
    const d = new Date(); d.setUTCDate(d.getUTCDate() - 14);
    opts.depuis = d.toISOString().slice(0, 10);
  }
  return opts;
}

async function main() {
  const opts = lireArguments(process.argv.slice(2));
  log(`Recherche des cours depuis le ${opts.depuis}…`);

  // 1. Données existantes (jamais modifiées).
  let existant = [];
  try {
    existant = JSON.parse(await readFile(FICHIER, 'utf8'));
    if (!Array.isArray(existant)) throw new Error('le fichier ne contient pas une liste');
  } catch (e) {
    if (e.code !== 'ENOENT') throw new Error(`data/cours.json illisible (${e.message}) : rien n'est modifié.`);
  }
  const dejaLa = new Set(existant.map((l) => `${l.date}|${l.metal}`));

  // 2. Page principale : liens vers les historiques.
  const htmlPrincipal = await telecharger(PAGE_MARCHE);
  const champs = trouverChamps(htmlPrincipal);
  log('Pages d\'historique trouvées :', JSON.stringify(champs));

  // 3. Taux EUR/USD (MTLE) par date.
  let taux = new Map();
  if (champs.eurusd) {
    taux = lireHistorique(await telecharger(`${PAGE_MARCHE}?action=table&field=${champs.eurusd}`));
    for (const [d, v] of taux) if (v < FOURCHETTE_EURUSD[0] || v > FOURCHETTE_EURUSD[1]) taux.delete(d);
  }
  const duJour = lireMtleDuJour(htmlPrincipal);
  if (duJour?.date && !taux.has(duJour.date)) taux.set(duJour.date, duJour.taux);
  if (taux.size === 0) {
    throw new ErreurFormat('aucun taux « LME-FX-rate (MTLE) » trouvé sur westmetall.');
  }
  log(`${taux.size} taux EUR/USD (MTLE) lus.`);

  // 4. Cours de chaque métal.
  const nouvelles = [];
  const problemes = [];
  for (const { metal, champ } of METAUX) {
    const id = champs[metal] || champ;
    let historique;
    try {
      historique = lireHistorique(await telecharger(`${PAGE_MARCHE}?action=table&field=${id}`));
    } catch (e) {
      problemes.push(`${metal} : ${e.message}`);
      continue;
    }
    const [min, max] = FOURCHETTES[metal];
    let lus = 0;
    for (const [date, usd_t] of historique) {
      if (date < opts.depuis) continue;
      lus++;
      if (usd_t < min || usd_t > max) { problemes.push(`${metal} ${date} : valeur invraisemblable ${usd_t}`); continue; }
      if (dejaLa.has(`${date}|${metal}`)) continue;
      const eurusd = taux.get(date);
      if (!eurusd) { log(`  ${metal} ${date} : pas de taux MTLE pour ce jour, ligne ignorée.`); continue; }
      nouvelles.push({ date, metal, usd_t, eurusd, eur_kg: Math.round((usd_t / eurusd / 1000) * 10000) / 10000 });
    }
    if (historique.size === 0) problemes.push(`${metal} : aucun cours lisible (format changé ?)`);
    else log(`  ${metal} : ${lus} jours lus depuis le ${opts.depuis}.`);
  }

  if (problemes.length) {
    // Format inattendu : on préfère ne rien écrire du tout.
    throw new ErreurFormat(problemes.join('\n  '));
  }

  // 5. Écriture (ajout seulement), triée par date puis métal.
  if (nouvelles.length === 0) {
    log('Aucun nouveau cours : data/cours.json est déjà à jour.');
    return;
  }
  const tout = existant.concat(nouvelles).sort((a, b) => (a.date === b.date ? a.metal.localeCompare(b.metal) : a.date.localeCompare(b.date)));
  log(`${nouvelles.length} nouvelle(s) ligne(s) : ${[...new Set(nouvelles.map((l) => l.date))].join(', ')}`);
  if (opts.essai) { log('Mode --essai : rien n\'est écrit.'); return; }
  // Écriture « atomique » : fichier temporaire puis renommage, pour ne jamais
  // laisser un fichier à moitié écrit.
  const temporaire = FICHIER + '.tmp';
  await writeFile(temporaire, JSON.stringify(tout, null, 1) + '\n', 'utf8');
  await rename(temporaire, FICHIER);
  log('data/cours.json mis à jour.');
}

// N'exécute main() que si le fichier est lancé directement (pas lors des tests).
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    const raison = e instanceof ErreurFormat ? 'Le format de westmetall semble avoir changé' : 'Erreur';
    console.error(`\n[maj-cours] ❌ ${raison} :\n  ${e.message}\n[maj-cours] data/cours.json n'a PAS été modifié : les anciennes données sont conservées.\n`);
    process.exit(1);
  });
}
