/* ============================================================================
   CONFIGURATION GLOBALE
   ----------------------------------------------------------------------------
   Constantes réutilisées dans tout le projet. Les regrouper ici permet
   de tout ajuster depuis un seul endroit (durée d'intro vidéo, durée des
   slides, etc.) sans chercher dans le code.
   ============================================================================ */
const CONFIG = {
  // Nombre de secondes entre le lancement de la vidéo et son climax.
  // Climax à 6 s → la vidéo démarre à 23:59:54 (minuit - 6 s).
  INTRO_VIDEO_SECONDES: 6,

  // Durée d'affichage de chaque image du slideshow (en secondes)
  DUREE_SLIDE_SECONDES: 5,

  // L'utilisateur a-t-il demandé à réduire les animations (OS-level) ?
  // On respecte ce réglage pour l'accessibilité.
  PREFERS_REDUCED_MOTION:
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
};


/* ============================================================================
   PARTIE 1 — CIEL ÉTOILÉ
   ----------------------------------------------------------------------------
   Canvas #etoiles (z-index 2, au-dessus du slideshow, sous la vidéo).
   Dessine :
     - des étoiles qui scintillent en permanence
     - de temps en temps une étoile filante
   ============================================================================ */

const canvasEtoiles = document.getElementById('etoiles');
const ctxEtoiles = canvasEtoiles.getContext('2d');

let etoiles = [];        // tableau d'objets {x, y, rayon, ...}
let etoileFilante = null;

/* --- Sprite pré-rendu d'une étoile ------------------------------------------
   Créer un radial-gradient pour chaque étoile à chaque frame serait
   très coûteux. On génère donc UNE petite image (32x32) contenant un
   point lumineux avec halo, qu'on réutilise ensuite via drawImage().
   C'est ~100x plus rapide que de recalculer un gradient par étoile.
   ------------------------------------------------------------------------- */
function creerSpriteEtoile() {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0,   'rgba(255, 255, 255, 1)');    // cœur très lumineux
  grad.addColorStop(0.2, 'rgba(255, 255, 220, 0.8)');  // petit halo
  grad.addColorStop(0.5, 'rgba(255, 255, 200, 0.2)');  // halo diffus
  grad.addColorStop(1,   'rgba(255, 255, 200, 0)');    // bord transparent
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  return c;
}
const spriteEtoile = creerSpriteEtoile();

/* --- Adapte la taille du canvas à la fenêtre ------------------------------- */
function redimensionnerEtoiles() {
  canvasEtoiles.width  = window.innerWidth;
  canvasEtoiles.height = window.innerHeight;
}

/* --- Crée un nouveau tableau d'étoiles aléatoires --------------------------
   La quantité est proportionnelle à la surface de l'écran, plafonnée
   pour éviter de saturer le CPU sur les grands écrans.
   ------------------------------------------------------------------------- */
function creerEtoiles() {
  etoiles = [];
  const surface = canvasEtoiles.width * canvasEtoiles.height;
  // 1 étoile par ~8000 pixels, max 350
  const nombre = Math.min(350, Math.floor(surface / 8000));

  for (let i = 0; i < nombre; i++) {
    etoiles.push({
      x: Math.random() * canvasEtoiles.width,
      y: Math.random() * canvasEtoiles.height,
      rayon: Math.random() * 1.5 + 0.3,            // taille en px
      alphaBase: Math.random() * 0.5 + 0.3,        // opacité moyenne
      // Vitesse de scintillement : très lente → période ~1,5 à 6 s
      vitesseScintillement: Math.random() * 0.003 + 0.001,
      phase: Math.random() * Math.PI * 2           // décalage initial
    });
  }
}

/* --- Boucle de dessin des étoiles -----------------------------------------
   Appelée par requestAnimationFrame → le navigateur synchronise
   l'exécution avec le taux de rafraîchissement de l'écran (60 fps
   en général). Le paramètre `temps` est un timestamp en millisecondes
   fourni automatiquement par rAF.
   ------------------------------------------------------------------------- */
function dessinerEtoiles(temps) {
  // Si les étoiles sont cachées par le CSS (états "video" ou
  // "bonne-annee"), on saute le rendu pour économiser le CPU.
  // On continue quand même à demander la prochaine frame, pour
  // reprendre automatiquement dès qu'on revient à l'état "compte".
  const etat = document.body.dataset.etat;
  if (etat === 'video' || etat === 'bonne-annee') {
    if (!CONFIG.PREFERS_REDUCED_MOTION) {
      requestAnimationFrame(dessinerEtoiles);
    }
    return;
  }

  // Efface tout le canvas (on redessine tout à chaque frame)
  ctxEtoiles.clearRect(0, 0, canvasEtoiles.width, canvasEtoiles.height);

  // Dessine chaque étoile avec un alpha qui oscille (scintillement)
  for (const e of etoiles) {
    // sin() oscille entre -1 et 1 → l'alpha varie entre
    // alphaBase - 0.3 et alphaBase + 0.3, en douceur.
    const alpha = e.alphaBase + Math.sin(temps * e.vitesseScintillement + e.phase) * 0.3;
    const alphaFinal = Math.max(0, alpha);

    ctxEtoiles.globalAlpha = alphaFinal;
    // La sprite fait 32x32 mais on l'affiche à une taille ~4× le rayon
    const taille = e.rayon * 4;
    ctxEtoiles.drawImage(
      spriteEtoile,
      e.x - taille / 2,
      e.y - taille / 2,
      taille,
      taille
    );
  }
  ctxEtoiles.globalAlpha = 1;

  /* --- Étoile filante -----------------------------------------------------
     Chance d'apparition : 0,4 % par frame → en moyenne toutes les 4 s
     à 60 fps. Désactivée si l'utilisateur préfère réduire les animations.
     ---------------------------------------------------------------------- */
  if (!etoileFilante && !CONFIG.PREFERS_REDUCED_MOTION && Math.random() < 0.004) {
    etoileFilante = {
      x: Math.random() * canvasEtoiles.width * 0.8,
      y: Math.random() * canvasEtoiles.height * 0.4,
      vx: 8 + Math.random() * 4,   // vitesse horizontale
      vy: 3 + Math.random() * 2,   // vitesse verticale (moins vite → diagonale douce)
      vie: 1,                       // 1 → 0 (opacité)
      longueur: 60 + Math.random() * 40
    };
  }

  if (etoileFilante) {
    const ef = etoileFilante;

    // Extrémité de la traînée (point en arrière)
    const x2 = ef.x - ef.longueur;
    const y2 = ef.y - ef.longueur * (ef.vy / ef.vx);

    // Traînée en dégradé : opaque à la tête, transparente à la queue
    const gradient = ctxEtoiles.createLinearGradient(ef.x, ef.y, x2, y2);
    gradient.addColorStop(0, `rgba(255, 255, 255, ${ef.vie})`);
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');

    ctxEtoiles.strokeStyle = gradient;
    ctxEtoiles.lineWidth = 2;
    ctxEtoiles.shadowBlur = 15;
    ctxEtoiles.shadowColor = '#fff';
    ctxEtoiles.beginPath();
    ctxEtoiles.moveTo(ef.x, ef.y);
    ctxEtoiles.lineTo(x2, y2);
    ctxEtoiles.stroke();
    ctxEtoiles.shadowBlur = 0;

    // Avance l'étoile filante
    ef.x += ef.vx;
    ef.y += ef.vy;
    ef.vie -= 0.015;

    // Retire quand elle est morte ou sortie de l'écran
    if (ef.vie <= 0 || ef.x > canvasEtoiles.width || ef.y > canvasEtoiles.height) {
      etoileFilante = null;
    }
  }

  // Continue la boucle sauf si l'utilisateur préfère réduire les animations
  if (!CONFIG.PREFERS_REDUCED_MOTION) {
    requestAnimationFrame(dessinerEtoiles);
  }
}

/* --- Initialisation du ciel étoilé ---------------------------------------- */
function initialiserEtoiles() {
  redimensionnerEtoiles();
  creerEtoiles();
  // Premier rendu. Si PREFERS_REDUCED_MOTION, ce sera le seul
  // (pas de boucle relancée), sinon rAF continue automatiquement.
  dessinerEtoiles(0);
}


/* ============================================================================
   PARTIE 2 — FEUX D'ARTIFICIE
   ----------------------------------------------------------------------------
   Canvas #feux (z-index 4, au-dessus de tout, sous les boutons).
   Système de particules déclenché à la demande (à minuit, via
   lancerFeu()). Chaque particule :
     - a une vitesse initiale répartie en cercle
     - subit une gravité vers le bas
     - est ralentie par un frottement
     - laisse une traînée lumineuse grâce à un effacement progressif
   ============================================================================ */

const canvasFeux = document.getElementById('feux');
const ctxFeux = canvasFeux.getContext('2d');

let particules = [];              // particules actives
let boucleFeuxEnCours = false;    // évite de lancer plusieurs boucles rAF
let framesVides = 0;              // compte les frames sans particules

/* --- Adapte la taille du canvas à la fenêtre ------------------------------- */
function redimensionnerFeux() {
  canvasFeux.width  = window.innerWidth;
  canvasFeux.height = window.innerHeight;
}

/* --- Crée une explosion à la position (x, y) -------------------------------
   Appelée par la logique de minuit (Brique 4). Si l'utilisateur
   préfère réduire les animations, on ne fait rien (les feux sont
   une animation "agressive" qu'on peut supprimer sans impact UX).
   ------------------------------------------------------------------------- */
function lancerFeu(x, y) {
  if (CONFIG.PREFERS_REDUCED_MOTION) return;

  const teinte = Math.random() * 360;              // couleur aléatoire
  const nb = 55 + Math.floor(Math.random() * 35);  // 80-140 particules

  for (let i = 0; i < nb; i++) {
    const angle = (Math.PI * 2 * i) / nb;          // réparties en cercle
    const vitesse = Math.random() * 5 + 2;         // 2 à 7 px/frame

    particules.push({
      x, y,
      vx: Math.cos(angle) * vitesse,
      vy: Math.sin(angle) * vitesse,
      vie: 1,                                       // opacité
      decroissance: 0.008 + Math.random() * 0.012,  // vitesse de disparition
      couleur: `hsl(${teinte + Math.random() * 40}, 100%, ${60 + Math.random() * 20}%)`,
      taille: Math.random() * 2.5 + 1
    });
  }

  // Démarre la boucle si elle n'est pas déjà en cours
  demarrerBoucleFeux();
}

/* --- Démarre la boucle de rendu des feux ----------------------------------- */
function demarrerBoucleFeux() {
  if (!boucleFeuxEnCours) {
    boucleFeuxEnCours = true;
    requestAnimationFrame(boucleFeux);
  }
  framesVides = 0;  // reset du compteur (on vient d'ajouter des particules)
}

/* --- Boucle de rendu des feux --------------------------------------------- */
function boucleFeux() {
  /* EFFET DE TRAÎNÉE --------------------------------------------------------
     On n'efface PAS tout le canvas. On utilise "destination-out" qui
     retire progressivement les pixels (15 % à chaque frame via alpha 0.15).
     Résultat : les particules laissent une traînée lumineuse derrière
     elles, comme un vrai feu d'artifice.
     ---------------------------------------------------------------------- */
  ctxFeux.globalCompositeOperation = 'destination-out';
  ctxFeux.fillStyle = 'rgba(0, 0, 0, 0.15)';
  ctxFeux.fillRect(0, 0, canvasFeux.width, canvasFeux.height);

  /* MODE ADDITIF -------------------------------------------------------------
     "lighter" additionne les couleurs quand plusieurs particules se
     chevauchent → effet de halo naturel, sans avoir besoin de
     shadowBlur partout.
     ---------------------------------------------------------------------- */
  ctxFeux.globalCompositeOperation = 'lighter';

  // Retire les particules mortes
  particules = particules.filter(p => p.vie > 0);

  // Si plus aucune particule : on attend 60 frames avant d'arrêter la
  // boucle (pour laisser le temps aux dernières traînées de s'effacer)
  if (particules.length === 0) {
    framesVides++;
    if (framesVides > 60) {
      boucleFeuxEnCours = false;
      ctxFeux.globalCompositeOperation = 'source-over';
      return;  // STOP la boucle → économie CPU/batterie
    }
    requestAnimationFrame(boucleFeux);
    return;
  }

  framesVides = 0;

  // Met à jour et dessine chaque particule
  for (const p of particules) {
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.06;     // gravité (tire vers le bas)
    p.vx *= 0.985;    // frottement (ralentit l'expansion)
    p.vy *= 0.985;
    p.vie -= p.decroissance;

    ctxFeux.globalAlpha = Math.max(0, p.vie);
    ctxFeux.beginPath();
    ctxFeux.arc(p.x, p.y, p.taille, 0, Math.PI * 2);
    ctxFeux.fillStyle = p.couleur;
    ctxFeux.fill();
  }

  ctxFeux.globalAlpha = 1;
  ctxFeux.shadowBlur = 0;

  // Continue la boucle
  requestAnimationFrame(boucleFeux);
}

/* ============================================================================
   PARTIE 3 — ÉTATS, COMPTE À REBOURS, VIDÉO
   ----------------------------------------------------------------------------
   Orchestration complète :
     - 3 états visuels : compte / video / bonne-annee
     - compte à rebours mis à jour chaque seconde
     - déclenchement vidéo à minuit - INTRO_VIDEO_SECONDES
     - tentative d'autoplay avec son + fallback muet + bouton son
     - écoute de 'ended' → passage automatique à "bonne-annee"
   ============================================================================ */

/* --- [A] CONSTANTES DE TEMPS ----------------------------------------------- */
const MS_SECONDE = 1000;
const MS_MINUTE  = MS_SECONDE * 60;
const MS_HEURE   = MS_MINUTE * 60;
const MS_JOUR    = MS_HEURE * 24;

/* --- [B] RÉFÉRENCES DOM ---------------------------------------------------- */

const elEtatCompte     = document.getElementById('etat-compte');
const elEtatBonneAnnee = document.getElementById('etat-bonne-annee');
const elVideo          = document.getElementById('video');
const elBtnSon         = document.getElementById('btn-son');
const elTitre          = document.getElementById('titre');
const elJours          = document.getElementById('jours');
const elHeures         = document.getElementById('heures');
const elMinutes        = document.getElementById('minutes');
const elSecondes       = document.getElementById('secondes');
const elBarreRemplie   = document.getElementById('barre-remplie');
const elBarreLabel     = document.getElementById('barre-label');
const elMessageBA      = document.getElementById('message-bonne-annee');
const slides           = document.querySelectorAll('.slide');

/* --- [C] ÉTAT GLOBAL ------------------------------------------------------- */
let etatActuel       = null;     // 'compte' | 'video' | 'bonne-annee'
let indexSlide       = 0;
let videoPrechargee  = false;
let anneeCibleSequence = null;   // année célébrée par la séquence en cours

const timers = {
  sequence:      null,   // déclenchement de la séquence minuit
  feuxMinuit:    null,   // salves de feux à minuit
  retourCompte:  null,   // retour au compte à rebours (2 janvier 00:00)
  feuxContinus:  null,   // feux aléatoires après minuit
  slideshow:     null    // défilement des 8 images
};

/* --- [D] CHANGEMENT D'ÉTAT ------------------------------------------------- */
function changerEtat(nouvelEtat) {
  if (etatActuel === nouvelEtat) return;

  // Quand on QUITTE l'état "video" → on coupe la vidéo et le bouton son
  if (etatActuel === 'video' && nouvelEtat !== 'video') {
    if (!elVideo.paused) elVideo.pause();
    cacherBoutonSon();
  }

  // Quand on QUITTE "bonne-annee" → on arrête les particules dorées
  if (etatActuel === 'bonne-annee' && nouvelEtat !== 'bonne-annee') {
    arreterParticulesDorees();
  }

  if (etatActuel === 'compte' && nouvelEtat !== 'video') {
    cacherBoutonSon();
  }

  etatActuel = nouvelEtat;
  document.body.dataset.etat = nouvelEtat;

  elEtatCompte.hidden     = true;
  elEtatBonneAnnee.hidden = true;
  elVideo.hidden          = true;

  if (nouvelEtat === 'compte') {
    elEtatCompte.hidden = false;
  } else if (nouvelEtat === 'video') {
    elVideo.hidden = false;
  } else if (nouvelEtat === 'bonne-annee') {
    elEtatBonneAnnee.hidden = false;
    cacherBoutonSon();
    // Démarre les particules dorées (après un mini-délai pour que le canvas soit visible)
    requestAnimationFrame(demarrerParticulesDorees);
  }
}

/* --- [F] CALCULS DE TEMPS -------------------------------------------------- */
function estLeJourDeLAn(maintenant) {
  return maintenant.getMonth() === 0 && maintenant.getDate() === 1;
}

function calculerProchainNouvelAn(maintenant) {
  return new Date(maintenant.getFullYear() + 1, 0, 1, 0, 0, 0, 0);
}

/* --- [G] MISE À JOUR DU COMPTEUR (toutes les secondes) --------------------- */
function majCompteur() {
  const maintenant = new Date();

  // Préchargement vidéo à J-10 min (une seule fois)
  if (!videoPrechargee && !estLeJourDeLAn(maintenant)) {
    const prochain = calculerProchainNouvelAn(maintenant);
    if (prochain - maintenant <= 10 * MS_MINUTE) {
      prechargerVideo();
    }
  }

  if (etatActuel !== 'compte') return;

  const cible = calculerProchainNouvelAn(maintenant);
  const diff  = Math.max(0, cible - maintenant);

  const jours    = Math.floor(diff / MS_JOUR);
  const heures   = Math.floor((diff % MS_JOUR) / MS_HEURE);
  const minutes  = Math.floor((diff % MS_HEURE) / MS_MINUTE);
  const secondes = Math.floor((diff % MS_MINUTE) / MS_SECONDE);

  elJours.textContent    = String(jours).padStart(2, '0');
  elHeures.textContent   = String(heures).padStart(2, '0');
  elMinutes.textContent  = String(minutes).padStart(2, '0');
  elSecondes.textContent = String(secondes).padStart(2, '0');

  elTitre.textContent = `Nouvel An ${cible.getFullYear()}`;

  const anneeActuelle = maintenant.getFullYear();
  const debutAnnee = new Date(anneeActuelle, 0, 1);
  const finAnnee   = new Date(anneeActuelle + 1, 0, 1);
  const pourcentage = ((maintenant - debutAnnee) / (finAnnee - debutAnnee)) * 100;

  elBarreRemplie.style.width = pourcentage.toFixed(2) + '%';
  elBarreLabel.textContent = `Année ${anneeActuelle} : ${pourcentage.toFixed(2)} % écoulée`;

  // Bouton son : apparaît à 23:55 (5 min avant minuit)
  if (diff <= 5 * MS_MINUTE && diff > 0) {
    if (elBtnSon.hidden) afficherBoutonSon(false);
  }
}

/* --- [H] PRÉCHARGEMENT VIDÉO ---------------------------------------------- */
function prechargerVideo() {
  if (videoPrechargee) return;
  videoPrechargee = true;

  elVideo.preload = 'auto';
  elVideo.load();

  console.log('[info] Vidéo préchargée à', new Date().toLocaleTimeString());
}

/* --- [I] PLANIFICATION ----------------------------------------------------- */
function planifier() {
  if (timers.sequence) { clearTimeout(timers.sequence); timers.sequence = null; }

  const maintenant = new Date();

  /* Cas 1 : 1er janvier → écran "Bonne année" toute la journée */
  if (estLeJourDeLAn(maintenant)) {
    afficherBonneAnnee(maintenant.getFullYear());

    const finJournee = new Date(maintenant.getFullYear(), 0, 2, 0, 0, 0, 0);
    if (timers.retourCompte) clearTimeout(timers.retourCompte);
    timers.retourCompte = setTimeout(planifier, finJournee - maintenant);
    return;
  }

  /* Cas 2 : dans les N dernières secondes avant minuit → lancer la séquence */
  const prochain = calculerProchainNouvelAn(maintenant);
  const diff = prochain - maintenant;
  const delaiDeclenchement = diff - CONFIG.INTRO_VIDEO_SECONDES * MS_SECONDE;

  if (delaiDeclenchement <= 0) {
    lancerSequenceMinuit();
    return;
  }

  /* Cas 3 : n'importe quand dans l'année */
  afficherEtatCompte();
  timers.sequence = setTimeout(lancerSequenceMinuit, delaiDeclenchement);
}

/* --- [J] AFFICHAGE DES ÉTATS ----------------------------------------------- */
function afficherEtatCompte() {
  changerEtat('compte');
  majCompteur();
}
function afficherBonneAnnee(annee) {
  changerEtat('bonne-annee');
  const elAnneeBA = document.getElementById('annee-ba');
  if (elAnneeBA) elAnneeBA.textContent = annee;
}
/* --- [E] BOUTON SON (visibilité) ------------------------------------------- */
function afficherBoutonSon(urgent = false) {
  elBtnSon.hidden = false;
  elBtnSon.classList.toggle('urgent', urgent);
}

function cacherBoutonSon() {
  elBtnSon.hidden = true;
  elBtnSon.classList.remove('urgent');
}

/* --- [K] SÉQUENCE MINUIT --------------------------------------------------
   Appelée à minuit - INTRO_VIDEO_SECONDES.
   - Passe en état "video"
   - Lance la vidéo (avec tentative de son)
   - Programme les feux au climax (INTRO_VIDEO_SECONDES plus tard)
   ------------------------------------------------------------------------- */
function lancerSequenceMinuit() {
  if (etatActuel === 'video') return;

  // On fige l'année célébrée AU DÉMARRAGE de la séquence.
  // - Le 31 décembre → année suivante
  // - Le 1er janvier (cas rare : onglet réveillé en retard) → année en cours
  const maintenant = new Date();
  anneeCibleSequence = (maintenant.getMonth() === 0 && maintenant.getDate() === 1)
    ? maintenant.getFullYear()
    : maintenant.getFullYear() + 1;

  // Accessibilité : reduced motion → direct au message, sans vidéo
  if (CONFIG.PREFERS_REDUCED_MOTION) {
    changerEtat('bonne-annee');
    afficherBonneAnnee(anneeCibleSequence);
    return;
  }

  changerEtat('video');
  lancerVideo();

  // Les feux canvas automatiques restent désactivés pendant la vidéo
  // (ta vidéo contient déjà son propre moment de feux d'artifice).
}
function lancerSequenceMinuit() {
  if (etatActuel === 'video') return;

  changerEtat('video');
  lancerVideo();
}
  // Les feux tombent au climax, c.-à-d. INTRO_VIDEO_SECONDES après le lancement
    // Les feux canvas automatiques sont désactivés pendant la vidéo :
  // ta vidéo contient déjà son propre moment de feux d'artifice,
  // et superposer le canvas + la vidéo provoque des ralentissements.
  // (La fonction lancerFeuxDeMinuit reste disponible pour un test manuel.)

/* --- [L] LECTURE VIDÉO ----------------------------------------------------
   Stratégie :
     1. Tenter play() avec son.
     2. Si NotAllowedError → retenter play() en muet.
     3. Si le muet marche → afficher le bouton son en mode urgent.
     4. Si rien ne marche → fallback direct à "bonne-annee".
   ------------------------------------------------------------------------- */
async function lancerVideo() {
  // Force le chargement si nécessaire
  elVideo.preload = 'auto';
  if (elVideo.readyState < 2) {
    elVideo.load();
  }

  // Écoute de la fin et des erreurs (une seule fois)
  elVideo.addEventListener('ended', surFinVideo, { once: true });
  elVideo.addEventListener('error', surErreurVideo, { once: true });

  // Tentative 1 : avec son
  elVideo.muted = false;
  try {
    await elVideo.play();
    console.log('[vidéo] Lecture avec son OK');
    cacherBoutonSon();
    return;
  } catch (err) {
    if (err.name !== 'NotAllowedError') {
      // Erreur autre que le blocage autoplay (format, réseau…)
      console.error('[vidéo] Erreur lecture :', err);
      surErreurVideo();
      return;
    }
  }

  // Tentative 2 : en muet (toujours autorisé par les navigateurs)
  elVideo.muted = true;
  try {
    await elVideo.play();
    console.log('[vidéo] Lecture muette OK → son à activer manuellement');
    afficherBoutonSon(true); // urgent
  } catch (err) {
    console.error('[vidéo] Impossible de lire même en muet :', err);
    surErreurVideo();
  }
}

/* --- [M] ACTIVATION MANUELLE DU SON --------------------------------------- */
async function activerSon() {
  // Si l'utilisateur clique avant que la vidéo ne soit lancée
  // → on prépare juste le terrain (pas de play ici)
  if (etatActuel !== 'video') {
    elVideo.muted = false;
    cacherBoutonSon();
    console.log('[son] Contexte préparé pour la suite');
    return;
  }

  // Sinon (pendant la vidéo) : on tente d'activer le son
  elVideo.muted = false;
  try {
    await elVideo.play();
    cacherBoutonSon();
    console.log('[son] Activé par l\'utilisateur');
  } catch (err) {
    // Rare, mais si ça échoue on remet muet
    elVideo.muted = true;
    console.error('[son] Échec activation :', err);
  }
}

/* --- [N] ÉVÉNEMENTS VIDÉO -------------------------------------------------- */
function surFinVideo() {
  console.log('[vidéo] Fin de la vidéo → écran Bonne année');
  afficherBonneAnnee(anneeCibleSequence || new Date().getFullYear());
}

function surErreurVideo() {
  console.warn('[vidéo] Erreur → fallback direct à Bonne année');
  afficherBonneAnnee(anneeCibleSequence || new Date().getFullYear());
}

/* --- [O] FEUX D'ARTIFICIE DE MINUIT ---------------------------------------- */
function lancerFeuxDeMinuit() {
  // 8 salves réparties sur ~4 s
  for (let i = 0; i < 8; i++) {
    setTimeout(() => {
      lancerFeu(
        canvasFeux.width  * (0.15 + Math.random() * 0.7),
        canvasFeux.height * (0.15 + Math.random() * 0.5)
      );
    }, i * 500);
  }

  // Feux aléatoires continus pendant 60 s max
  const fin = Date.now() + 60 * MS_SECONDE;
  if (timers.feuxContinus) clearInterval(timers.feuxContinus);
  timers.feuxContinus = setInterval(() => {
    if (Date.now() > fin) {
      clearInterval(timers.feuxContinus);
      timers.feuxContinus = null;
      return;
    }
    if (Math.random() < 0.5) {
      lancerFeu(
        canvasFeux.width  * (0.1 + Math.random() * 0.8),
        canvasFeux.height * (0.1 + Math.random() * 0.5)
      );
    }
  }, 1500);
}

/* --- [P] SLIDESHOW DES 8 SAISONS ------------------------------------------- */
function demarrerSlideshow() {
  if (slides.length === 0) return;
  slides[0].classList.add('active');
  indexSlide = 0;
  timers.slideshow = setInterval(suivantSlide, CONFIG.DUREE_SLIDE_SECONDES * MS_SECONDE);
}

function suivantSlide() {
  if (slides.length < 2) return;
  const precedent = indexSlide;
  indexSlide = (indexSlide + 1) % slides.length;
  slides[precedent].classList.remove('active');
  slides[indexSlide].classList.add('active');
}

/* --- [Q] HELPERS DE TEST --------------------------------------------------- */
window.testerBonneAnnee = function () {
  const maintenant = new Date();
  const annee = (maintenant.getMonth() === 0 && maintenant.getDate() === 1)
    ? maintenant.getFullYear()
    : maintenant.getFullYear() + 1;
  afficherBonneAnnee(annee);
};

window.testerSequenceMinuit = function () {
  lancerSequenceMinuit();
};

/* ============================================================================
   PARTIE 4 — PARTICULES DORÉES « BONNE ANNÉE »
   ----------------------------------------------------------------------------
   Canvas #particules (z-index 2 dans #etat-bonne-annee, sous le texte).
   Dessine une poussière d'or flottante et scintillante autour du message.
   Actif UNIQUEMENT quand body[data-etat="bonne-annee"].
   ============================================================================ */

const canvasParticules = document.getElementById('particules');
const ctxParticules    = canvasParticules.getContext('2d');

let particulesDorees   = [];
let boucleParticules   = false;

/* --- [A] SPRITE POUSSIÈRE D'OR --------------------------------------------
   Un petit disque lumineux doux, pré-rendu une fois.
   On évite ainsi shadowBlur et les gradients recalculés à chaque frame.
   ------------------------------------------------------------------------- */
function creerSpriteParticule() {
  const taille = 48;
  const c = document.createElement('canvas');
  c.width = taille;
  c.height = taille;
  const g = c.getContext('2d');
  const centre = taille / 2;

  const grad = g.createRadialGradient(centre, centre, 0, centre, centre, centre);
  grad.addColorStop(0,    'rgba(255, 245, 210, 0.95)'); // cœur champagne
  grad.addColorStop(0.25, 'rgba(240, 210, 140, 0.55)'); // or doux
  grad.addColorStop(0.6,  'rgba(201, 165, 99, 0.18)');  // halo
  grad.addColorStop(1,    'rgba(201, 165, 99, 0)');     // bord transparent

  g.fillStyle = grad;
  g.fillRect(0, 0, taille, taille);
  return c;
}

/* --- [B] SPRITE ÉCLAT 4 BRANCHES ------------------------------------------
   Quelques particules un peu plus "bijou" : une croix lumineuse fine.
   ------------------------------------------------------------------------- */
function creerSpriteEclat() {
  const taille = 64;
  const c = document.createElement('canvas');
  c.width = taille;
  c.height = taille;
  const g = c.getContext('2d');
  const centre = taille / 2;

  // Halo central doux
  const grad = g.createRadialGradient(centre, centre, 0, centre, centre, centre);
  grad.addColorStop(0,   'rgba(255, 248, 225, 1)');
  grad.addColorStop(0.2, 'rgba(245, 215, 150, 0.6)');
  grad.addColorStop(1,   'rgba(201, 165, 99, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, taille, taille);

  // Branches fines (horizontal + vertical)
  g.strokeStyle = 'rgba(255, 240, 200, 0.75)';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(centre - 18, centre);
  g.lineTo(centre + 18, centre);
  g.moveTo(centre, centre - 18);
  g.lineTo(centre, centre + 18);
  g.stroke();

  // Petit losange central
  g.fillStyle = 'rgba(255, 250, 235, 0.9)';
  g.beginPath();
  g.moveTo(centre, centre - 3);
  g.lineTo(centre + 3, centre);
  g.lineTo(centre, centre + 3);
  g.lineTo(centre - 3, centre);
  g.closePath();
  g.fill();

  return c;
}

const spriteParticule = creerSpriteParticule();
const spriteEclat     = creerSpriteEclat();

/* --- [C] DIMENSIONNEMENT --------------------------------------------------- */
function redimensionnerParticules() {
  canvasParticules.width  = window.innerWidth;
  canvasParticules.height = window.innerHeight;
}

/* --- [D] CRÉATION DES PARTICULES -------------------------------------------
   - Réparties sur tout l'écran, mais concentrées autour du centre
     (là où se trouve le texte) grâce à une distribution gaussienne simple.
   - `type: 'eclat'` pour ~15 % d'entre elles (les petites étoiles à 4 branches).
   ------------------------------------------------------------------------- */
function creerParticulesDorees() {
  redimensionnerParticules();
  particulesDorees = [];

  const surface = canvasParticules.width * canvasParticules.height;
  // ~1 particule pour 18000 px, min 35, max 70
  const nombre = Math.min(70, Math.max(35, Math.floor(surface / 18000)));

  for (let i = 0; i < nombre; i++) {
    // Position : mélange de plein écran + zone centrale plus dense
    const auCentre = Math.random() < 0.55;
    let x, y;

    if (auCentre) {
      // Autour du centre (60 % de l'écran)
      x = canvasParticules.width  * (0.2 + Math.random() * 0.6);
      y = canvasParticules.height * (0.2 + Math.random() * 0.6);
    } else {
      // Plein écran
      x = Math.random() * canvasParticules.width;
      y = Math.random() * canvasParticules.height;
    }

    const estEclat = Math.random() < 0.15;

    particulesDorees.push({
      x,
      y,
      // Taille de base (px) de la sprite dessinée
      taille: estEclat
        ? 16 + Math.random() * 14
        : 6 + Math.random() * 10,
      // Vitesse verticale négative → elles montent doucement
      vy: -(0.08 + Math.random() * 0.18),
      // Oscillation horizontale
      amplitudeX: 0.15 + Math.random() * 0.35,
      frequenceX: 0.0004 + Math.random() * 0.0008,
      phaseX: Math.random() * Math.PI * 2,
      // Scintillement
      alphaBase: 0.35 + Math.random() * 0.4,
      vitesseScintillement: 0.001 + Math.random() * 0.0025,
      phaseScint: Math.random() * Math.PI * 2,
      type: estEclat ? 'eclat' : 'poussiere'
    });
  }
}

/* --- [E] BOUCLE DE DESSIN -------------------------------------------------- */
function dessinerParticules(temps) {
  // On ne dessine QUE si on est sur l'écran "Bonne année"
  if (document.body.dataset.etat !== 'bonne-annee') {
    boucleParticules = false;
    return;
  }

  ctxParticules.clearRect(0, 0, canvasParticules.width, canvasParticules.height);

  // Version "reduced motion" : dessin statique une seule fois, sans animation
  if (CONFIG.PREFERS_REDUCED_MOTION) {
    dessinerParticulesStatiques();
    boucleParticules = false;
    return;
  }

  const w = canvasParticules.width;
  const h = canvasParticules.height;

  for (const p of particulesDorees) {
    // Déplacement vertical doux
    p.y += p.vy;

    // Oscillation horizontale autour de sa position de base
    // On stocke implicitement x comme base via sin(temps)
    const xActuel = p.x + Math.sin(temps * p.frequenceX + p.phaseX) * p.amplitudeX * 100;

    // Scintillement doux
    const alpha = p.alphaBase + Math.sin(temps * p.vitesseScintillement + p.phaseScint) * 0.25;
    const alphaFinal = Math.max(0, Math.min(1, alpha));

    // Réapparition en bas quand la particule sort par le haut
    if (p.y < -40) {
      p.y = h + 40;
      p.x = w * (0.1 + Math.random() * 0.8);
    }

    ctxParticules.globalAlpha = alphaFinal;
    const sprite = p.type === 'eclat' ? spriteEclat : spriteParticule;
    const t = p.taille;

    ctxParticules.drawImage(sprite, xActuel - t / 2, p.y - t / 2, t, t);
  }

  ctxParticules.globalAlpha = 1;
  requestAnimationFrame(dessinerParticules);
}

/* --- [F] VERSION STATIQUE (reduced motion) --------------------------------- */
function dessinerParticulesStatiques() {
  ctxParticules.clearRect(0, 0, canvasParticules.width, canvasParticules.height);
  for (const p of particulesDorees) {
    ctxParticules.globalAlpha = p.alphaBase * 0.7;
    const sprite = p.type === 'eclat' ? spriteEclat : spriteParticule;
    const t = p.taille;
    ctxParticules.drawImage(sprite, p.x - t / 2, p.y - t / 2, t, t);
  }
  ctxParticules.globalAlpha = 1;
}

/* --- [G] DÉMARRAGE --------------------------------------------------------- */
function demarrerParticulesDorees() {
  if (!canvasParticules) return;

  // (Re)génère les particules si le canvas a changé de taille ou si vide
  if (particulesDorees.length === 0 ||
      canvasParticules.width !== window.innerWidth ||
      canvasParticules.height !== window.innerHeight) {
    creerParticulesDorees();
  }

  if (!boucleParticules) {
    boucleParticules = true;
    if (CONFIG.PREFERS_REDUCED_MOTION) {
      // Un seul rendu statique
      dessinerParticulesStatiques();
      boucleParticules = false;
    } else {
      requestAnimationFrame(dessinerParticules);
    }
  }
}

/* --- [H] ARRÊT ------------------------------------------------------------- */
function arreterParticulesDorees() {
  boucleParticules = false;
  if (canvasParticules) {
    ctxParticules.clearRect(0, 0, canvasParticules.width, canvasParticules.height);
  }
}

/*============================================================================
   INITIALISATION GLOBALE
============================================================================ */
function initialiser() {
  initialiserEtoiles();
  redimensionnerFeux();
  redimensionnerParticules();
  demarrerSlideshow();

  elBtnSon.addEventListener('click', activerSon);

  planifier();
  majCompteur();
  setInterval(majCompteur, 1000);

  window.addEventListener('resize', () => {
    redimensionnerEtoiles();
    creerEtoiles();
    redimensionnerFeux();

    // Si on est sur l'écran Bonne année, on régénère les particules
    // pour la nouvelle taille d'écran
    redimensionnerParticules();
    if (etatActuel === 'bonne-annee') {
      creerParticulesDorees();
      demarrerParticulesDorees();
    }
  });
}

initialiser();