// =============================================================================
// releves.js : mes prix relevés chez Nadal.
//  - Connexion par lien magique (e-mail) avec Supabase ;
//  - ajout, historique, suppression avec confirmation ;
//  - file d'attente hors ligne (localStorage), envoyée au retour du réseau ;
//  - export CSV / JSON et import JSON.
// Si Supabase n'est pas configuré (js/config.js vide), tout reste sur l'appareil.
// =============================================================================
(function () {
  'use strict';

  const F = window.Format;
  const $ = (id) => document.getElementById(id);

  // Clés de stockage dans le navigateur
  const CLE_ATTENTE = 'nadal-releves-en-attente'; // relevés pas encore envoyés
  const CLE_CACHE = 'nadal-releves-cache';        // dernière copie des relevés du serveur
  const CLE_LOCAL = 'nadal-releves-local';        // mode sans Supabase

  let matieres = [];
  let quandChange = () => {};
  let client = null;      // client Supabase (null = mode local)
  let session = null;     // session de connexion Supabase
  let releves = [];       // relevés du serveur (ou locaux)
  let envoiEnCours = false;

  // ------------------------------------------------------------ stockage local
  const lire = (cle) => { try { return JSON.parse(localStorage.getItem(cle)) || []; } catch { return []; } };
  const ecrire = (cle, valeur) => localStorage.setItem(cle, JSON.stringify(valeur));
  const idLocal = () => 'local-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const nomMatiere = (id) => (matieres.find((m) => m.id === id) || {}).nom || id;

  // Liste affichée = relevés connus + relevés en attente d'envoi
  function tousLesReleves() {
    const attente = client ? lire(CLE_ATTENTE).map((r) => ({ ...r, enAttente: true })) : [];
    return releves.concat(attente)
      .sort((a, b) => (b.date + (b.created_at || '')).localeCompare(a.date + (a.created_at || '')));
  }

  // ------------------------------------------------------------------ messages
  function annoncer(message, type) {
    const p = $('annonce');
    p.className = 'annonce' + (type ? ' annonce-' + type : '');
    // On vide puis remplit pour que le même message soit ré-annoncé.
    p.textContent = '';
    setTimeout(() => { p.textContent = message; }, 50);
  }

  function erreurChamp(id, message) {
    const champ = $(id);
    const p = $(id + '-erreur');
    if (message) {
      champ.setAttribute('aria-invalid', 'true');
      p.textContent = message;
      p.hidden = false;
    } else {
      champ.removeAttribute('aria-invalid');
      p.textContent = '';
      p.hidden = true;
    }
  }

  // ----------------------------------------------------------------- affichage
  function afficher() {
    const configure = !!client;
    const connecte = !configure || !!session;
    $('bloc-local').hidden = configure;
    $('bloc-connexion').hidden = !configure || !!session;
    $('bloc-releves').hidden = !connecte;
    $('deconnexion').hidden = !session;
    $('compte').textContent = session ? `Connecté avec ${session.user.email}.` : '';

    const liste = connecte ? tousLesReleves() : [];
    const tbody = document.querySelector('#tableau-releves tbody');
    tbody.innerHTML = '';
    for (const r of liste) {
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.scope = 'row';
      // Matière puis date sur deux lignes : le tableau tient sur un petit écran.
      const nom = document.createElement('span');
      nom.className = 'releve-matiere';
      nom.textContent = nomMatiere(r.matiere);
      th.append(nom, ' ', Object.assign(document.createElement('span'), { className: 'releve-date', textContent: F.date(r.date) }));
      const tdPrix = document.createElement('td');
      tdPrix.textContent = F.prix(Number(r.prix));
      if (r.enAttente) {
        const s = document.createElement('span');
        s.className = 'etiquette etiquette-attente';
        s.textContent = 'À synchroniser';
        tdPrix.append(' ', s);
      }
      const tdAction = document.createElement('td');
      const bouton = document.createElement('button');
      bouton.type = 'button';
      bouton.className = 'bouton bouton-petit';
      bouton.textContent = 'Supprimer';
      // Nom accessible complet : « Supprimer le relevé Laiton du 12/12/2026 »
      bouton.setAttribute('aria-label', `Supprimer le relevé ${nomMatiere(r.matiere)} du ${F.date(r.date)} à ${F.prix(Number(r.prix))}`);
      bouton.addEventListener('click', () => demanderSuppression(r));
      tdAction.append(bouton);
      tdPrix.className = 'releve-prix';
      tr.append(th, tdPrix, tdAction);
      tbody.append(tr);
    }
    $('aucun-releve').hidden = liste.length > 0;
    document.querySelector('#tableau-releves').parentElement.hidden = liste.length === 0;

    const nbAttente = client ? lire(CLE_ATTENTE).length : 0;
    $('attente').hidden = nbAttente === 0;
    $('attente').textContent = nbAttente
      ? `${nbAttente} relevé(s) enregistré(s) sur cet appareil, en attente de synchronisation.`
      : '';

    quandChange(connecte ? liste : []);
  }

  // ------------------------------------------------------------ synchronisation
  async function chargerDepuisServeur() {
    if (!client || !session) return;
    const { data, error } = await client
      .from('releves')
      .select('id, date, matiere, prix, created_at')
      .order('date', { ascending: false });
    if (error) { console.warn('Lecture des relevés impossible :', error.message); return; }
    releves = data;
    ecrire(CLE_CACHE, data);
  }

  // Envoie les relevés en attente. Renvoie le nombre de relevés envoyés.
  async function envoyerAttente() {
    if (!client || !session || envoiEnCours || !navigator.onLine) return 0;
    const attente = lire(CLE_ATTENTE);
    if (!attente.length) return 0;
    envoiEnCours = true;
    let envoyes = 0;
    try {
      for (const r of attente) {
        const { error } = await client.from('releves')
          .insert({ date: r.date, matiere: r.matiere, prix: r.prix, created_at: r.created_at });
        if (error) { console.warn('Envoi impossible :', error.message); break; }
        envoyes++;
        // On retire de la file au fur et à mesure (rien n'est perdu en cas de coupure).
        ecrire(CLE_ATTENTE, lire(CLE_ATTENTE).filter((x) => x.idLocal !== r.idLocal));
      }
    } finally {
      envoiEnCours = false;
    }
    if (envoyes) await chargerDepuisServeur();
    return envoyes;
  }

  async function synchroniser({ annoncerResultat } = {}) {
    const n = await envoyerAttente();
    if (n === 0) await chargerDepuisServeur();
    afficher();
    if (n && annoncerResultat) annoncer(`Connexion retrouvée : ${n} relevé(s) synchronisé(s).`, 'succes');
  }

  // Ajoute des relevés (formulaire ou import). Renvoie true si tout est synchronisé.
  async function ajouter(nouveaux) {
    const avecId = nouveaux.map((r) => ({ ...r, idLocal: idLocal(), created_at: r.created_at || new Date().toISOString() }));
    if (!client) {
      releves = releves.concat(avecId.map((r) => ({ ...r, id: r.idLocal })));
      ecrire(CLE_LOCAL, releves);
      afficher();
      return true;
    }
    ecrire(CLE_ATTENTE, lire(CLE_ATTENTE).concat(avecId));
    await envoyerAttente();
    afficher();
    return lire(CLE_ATTENTE).length === 0;
  }

  // --------------------------------------------------------------- formulaire
  async function soumettreReleve(evenement) {
    evenement.preventDefault();
    const matiere = $('matiere').value;
    const date = $('date').value;
    const prix = F.lirePrix($('prix').value);
    let premierInvalide = null;

    erreurChamp('matiere', matiere ? '' : 'Choisissez une matière.');
    if (!matiere) premierInvalide = premierInvalide || 'matiere';

    const dateOk = /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= F.aujourdhui();
    erreurChamp('date', dateOk ? '' : (date ? 'La date ne peut pas être dans le futur.' : 'Indiquez la date du relevé.'));
    if (!dateOk) premierInvalide = premierInvalide || 'date';

    const prixOk = Number.isFinite(prix) && prix > 0 && prix < 1000;
    erreurChamp('prix', prixOk ? '' : 'Indiquez un prix en €/kg, par exemple 7,45.');
    if (!prixOk) premierInvalide = premierInvalide || 'prix';

    if (premierInvalide) {
      $(premierInvalide).focus();
      annoncer('Le relevé n\'est pas enregistré : corrigez le champ signalé.', 'erreur');
      return;
    }

    const synchronise = await ajouter([{ date, matiere, prix: Math.round(prix * 1000) / 1000 }]);
    const resume = `${nomMatiere(matiere)} à ${F.prix(prix)} le ${F.date(date)}`;
    if (!client) annoncer(`Relevé enregistré sur cet appareil : ${resume}.`, 'succes');
    else if (synchronise) annoncer(`Relevé enregistré et synchronisé : ${resume}.`, 'succes');
    else annoncer(`Enregistré sur cet appareil, sera synchronisé dès que la connexion reviendra : ${resume}.`, 'attente');
    $('prix').value = '';
  }

  // ---------------------------------------------------------------- suppression
  function demanderSuppression(r) {
    const dialogue = $('dialogue-suppression');
    $('dialogue-texte').textContent = `${nomMatiere(r.matiere)}, ${F.prix(Number(r.prix))}, relevé le ${F.date(r.date)}. Cette action est définitive.`;
    dialogue.returnValue = '';
    dialogue.onclose = async () => {
      if (dialogue.returnValue !== 'supprimer') return;
      await supprimer(r);
    };
    dialogue.showModal();
  }

  async function supprimer(r) {
    if (r.enAttente) {
      ecrire(CLE_ATTENTE, lire(CLE_ATTENTE).filter((x) => x.idLocal !== r.idLocal));
    } else if (!client) {
      releves = releves.filter((x) => x.id !== r.id);
      ecrire(CLE_LOCAL, releves);
    } else {
      if (!navigator.onLine) { annoncer('Suppression impossible hors ligne. Réessayez une fois connecté.', 'erreur'); return; }
      const { error } = await client.from('releves').delete().eq('id', r.id);
      if (error) { annoncer('La suppression a échoué : ' + error.message, 'erreur'); return; }
      releves = releves.filter((x) => x.id !== r.id);
      ecrire(CLE_CACHE, releves);
    }
    afficher();
    annoncer('Relevé supprimé.', 'succes');
    // Le bouton a disparu : on replace le focus sur le titre de l'historique.
    const region = document.querySelector('#tableau-releves').parentElement;
    (region.hidden ? $('aucun-releve') : region).focus();
  }

  // --------------------------------------------------------- export / import
  function telechargerFichier(nom, contenu, type) {
    const url = URL.createObjectURL(new Blob([contenu], { type }));
    const a = Object.assign(document.createElement('a'), { href: url, download: nom });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exporterCsv() {
    // Format adapté à Excel en français : point-virgule, virgule décimale, BOM UTF-8.
    const lignes = [['Date', 'Matière', 'Prix (€/kg)', 'Code matière']];
    for (const r of tousLesReleves()) lignes.push([F.date(r.date), nomMatiere(r.matiere), F.nombre(Number(r.prix)), r.matiere]);
    const csv = lignes.map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    telechargerFichier(`releves-nadal-${F.aujourdhui()}.csv`, '﻿' + csv, 'text/csv;charset=utf-8');
    annoncer('Fichier CSV téléchargé.', 'succes');
  }

  function exporterJson() {
    const donnees = tousLesReleves().map(({ date, matiere, prix, created_at }) => ({ date, matiere, prix: Number(prix), created_at }));
    telechargerFichier(`releves-nadal-${F.aujourdhui()}.json`, JSON.stringify(donnees, null, 2), 'application/json');
    annoncer('Fichier JSON téléchargé.', 'succes');
  }

  async function importerJson(evenement) {
    const fichier = evenement.target.files[0];
    evenement.target.value = '';
    if (!fichier) return;
    let liste;
    try {
      liste = JSON.parse(await fichier.text());
      if (!Array.isArray(liste)) liste = liste.releves;
      if (!Array.isArray(liste)) throw new Error();
    } catch {
      annoncer('Ce fichier n\'est pas une sauvegarde JSON valide.', 'erreur');
      return;
    }
    const existants = new Set(tousLesReleves().map((r) => `${r.date}|${r.matiere}|${Number(r.prix)}`));
    const aAjouter = [];
    let ignores = 0;
    for (const brut of liste) {
      const matiere = (matieres.find((m) => m.id === brut?.matiere || m.nom === brut?.matiere) || {}).id;
      const prix = typeof brut?.prix === 'number' ? brut.prix : F.lirePrix(brut?.prix);
      const date = String(brut?.date || '').slice(0, 10);
      const cle = `${date}|${matiere}|${prix}`;
      if (!matiere || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !(prix > 0 && prix < 1000) || existants.has(cle)) { ignores++; continue; }
      existants.add(cle);
      aAjouter.push({ date, matiere, prix, created_at: brut.created_at });
    }
    if (!aAjouter.length) { annoncer(`Aucun relevé importé (${ignores} déjà présent(s) ou invalide(s)).`, 'erreur'); return; }
    const synchronise = await ajouter(aAjouter);
    annoncer(`${aAjouter.length} relevé(s) importé(s)${ignores ? `, ${ignores} ignoré(s) (déjà présents ou invalides)` : ''}.`
      + (client && !synchronise ? ' Enregistré sur cet appareil, sera synchronisé.' : ''), 'succes');
  }

  // ------------------------------------------------------------------ connexion
  async function demanderLien(evenement) {
    evenement.preventDefault();
    const email = $('email').value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      erreurChamp('email', 'Indiquez une adresse e-mail valide, par exemple nom@exemple.fr.');
      $('email').focus();
      return;
    }
    erreurChamp('email', '');
    const { error } = await client.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: location.origin + location.pathname },
    });
    if (error) annoncer('L\'envoi du lien a échoué : ' + error.message, 'erreur');
    else annoncer(`Lien envoyé à ${email}. Ouvrez l'e-mail sur cet appareil et cliquez sur le lien.`, 'succes');
  }

  // ------------------------------------------------------------------ démarrage
  function remplirListeMatieres() {
    const select = $('matiere');
    select.innerHTML = '';
    select.append(new Option('Choisir une matière…', ''));
    for (const m of matieres) select.append(new Option(m.nom, m.id));
  }

  window.Releves = {
    async init(listeMatieres, rappel) {
      matieres = listeMatieres;
      quandChange = rappel;
      remplirListeMatieres();
      $('date').value = F.aujourdhui();
      $('date').max = F.aujourdhui();

      $('form-releve').addEventListener('submit', soumettreReleve);
      $('export-csv').addEventListener('click', exporterCsv);
      $('export-json').addEventListener('click', exporterJson);
      $('import-json').addEventListener('change', importerJson);

      const cfg = window.CONFIG_NADAL || {};
      if (!cfg.supabaseUrl || !cfg.supabaseAnonKey || !window.supabase) {
        // Mode local : pas de synchronisation.
        releves = lire(CLE_LOCAL);
        afficher();
        return;
      }

      client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      });
      releves = lire(CLE_CACHE); // affichage immédiat, même hors ligne
      $('form-connexion').addEventListener('submit', demanderLien);
      $('deconnexion').addEventListener('click', async () => {
        await client.auth.signOut();
        releves = [];
        ecrire(CLE_CACHE, []);
        afficher();
        annoncer('Vous êtes déconnecté.', 'succes');
      });

      const { data } = await client.auth.getSession();
      session = data.session;
      afficher();
      client.auth.onAuthStateChange((_evenement, nouvelleSession) => {
        const avant = session?.user?.id;
        session = nouvelleSession;
        if (session?.user?.id !== avant) {
          if (!session) releves = [];
          synchroniser();
        }
      });
      if (session) synchroniser();

      // Retour du réseau : on envoie ce qui attend.
      window.addEventListener('online', () => synchroniser({ annoncerResultat: true }));
    },
  };
})();
