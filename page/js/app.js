import { Toile, teinte, NUIT } from './toile.js';
import { Film } from './film.js';
import { Voix } from './voix.js';
import { APPEL, Appel, adresse, DUREE, enchaines } from './appel.js';
import { comprendre, motsPleins, nu, PHRASES } from './ordres.js';
import { memoire } from './images.js';
import { EcranTri } from './tri.js';
import { EcranParcours } from './parcours.js';
import { versParcours } from './ordres-mac.js';
import { libre, secours } from './libre.js';
import { surs, demandeAide } from './mots-surs.js';
import { demandeAccords, EcranAccords } from './accords.js';
import { cadrage, choisir as choisirQui, mot as motEcrit, parleDeGens } from './viser.js';

const $ = id => document.getElementById(id), el = (t, p = {}, ...e) => { const x = Object.assign(document.createElement(t), p); x.append(...e.filter(y => y != null)); return x; };
let envois = 0; const poster = (u, d) => (envois++, fetch(u, { method: 'POST', headers: { 'content-type': 'application/json', 'x-eclaireur': '1' }, body: JSON.stringify(d) }).then(r => r.json()).finally(() => { envois--; }).catch(() => ({ erreur: 'Éclaireur est fermé. Rouvre l’application.' })));
await document.fonts.load('700 20px "Schibsted Grotesk"').catch(() => {});

const toile = new Toile($('toile')); let vue = null, carte = null, questions = [], lieuCourant = {}, qui = 'l’IA', dernierePhrase = 0;
const fichier = id => toile.feuilles.get(id)?.f, piece = n => toile.pieces.get(n), nomPiece = n => n || vue?.nom || '';
const couleur = (n, l) => teinte(piece(n)?.i ?? 0, l);

const pastille = n => el('b', { className: 'n', textContent: n });
/** Réduit un texte juste assez pour qu'il tienne dans sa zone. */
function tenir(zone, e) { let k = 1; e.style.setProperty('--k', k); while (zone.scrollHeight > zone.clientHeight + 1 && k > .62) e.style.setProperty('--k', k -= .05); }

// ---- vidéo et son ----
let silence = false; // « coupe le son » : vaut jusqu'à « mets le son »
const mediaLa = () => $('media').dataset.la === '1', mediaSonne = () => { const m = $('media'); return mediaLa() && !m.muted && !m.paused && !m.ended && !m.error && m.webkitAudioDecodedByteCount !== 0; };
const heure = s => { s = Math.floor(s || 0); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return `${h ? h + ':' + String(m).padStart(2, '0') : m}:${String(s % 60).padStart(2, '0')}`; };
const formes = new Map();
/** La forme du son, calculée dans la page : on voit où ça parle et où c'est silencieux. */
function onde(f) {
  const N = innerWidth < 820 ? 44 : 96, l = Array.from({ length: N }, () => el('i')); $('onde').replaceChildren(...l); const cle = f.id + f.sig + N;
  if (!formes.has(cle)) formes.set(cle, (async () => {
    const r = await fetch(`/api/brut?f=${f.id}`); if (!r.ok || +r.headers.get('content-length') > 60e6) { r.body?.cancel(); return null; } // un très long son : la barre du temps suffit
    const b = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(await r.arrayBuffer()), c = b.getChannelData(0), n = c.length / N, v = Array.from({ length: N }, (_, i) => { let e = 0; const a = Math.floor(i * n), z = Math.floor((i + 1) * n); for (let k = a; k < z; k++) e += c[k] * c[k]; return Math.sqrt(e / Math.max(1, z - a)); }), max = Math.max(...v, 1e-6); return v.map(x => x / max);
  })().catch(() => null));
  formes.get(cle).then(v => v?.forEach((x, i) => l[i].style.setProperty('--v', x.toFixed(3)))); return l;
}

// ---- ce que le film affiche ----
const ecran = {
  dire(t, discret = false) { const d = $('dit'); ecrire(d, t); d.classList.toggle('discret', discret); tenir(d, d); },
  lieu(l) {
    lieuCourant = l; if (parc.actif) { document.body.classList.toggle('document', !!l.f); $('bande').style.setProperty('--piece', NUIT); this.effacer(); return parc.ecrireLieu(); } const f = fichier(l.f), c = l.cotes?.map(fichier), p = f ? f.piece : l.piece; majCommandes(); document.body.classList.toggle('document', !!f);
    $('couleur').textContent = f ? nomPiece(p) : ''; $('nom').textContent = f ? f.nom : '';
    $('bande').style.setProperty('--piece', p !== undefined ? couleur(p, .66) : NUIT); this.effacer();
  },
  effacer() { $('legendes').replaceChildren(); $('reponse').hidden = true; const m = $('media'); if (mediaLa()) { m.pause(); m.removeAttribute('src'); m.load(); delete m.dataset.la; } m.hidden = $('temps').hidden = $('onde').hidden = $('contenu').hidden = true; },
  legendes(places, l) { $('legendes').replaceChildren(...places.map((p, i) => { const f = fichier(p.id), t = l.find(x => x.f === p.id)?.legende, d = el('div', {}, el('strong', {}, places.length > 1 ? pastille(i + 1) : null, t || f.nom), t ? el('span', { textContent: f.nom }) : null); d.style.cssText = `left:${p.x + 8}px;width:${p.w - 16}px;top:${p.y}px;animation-delay:${i * .09}s`; return d; })); },
  /** Sous chaque papier à choisir : son numéro, et ce qui le distingue. Sur une photo, le numéro seul. */
  numeros(places, l, a) { $('legendes').replaceChildren(...places.map((p, i) => { const e = l[i], f = fichier(e.ids[0]); let d; if (p.coin) { d = el('div', { className: 'coin' }, pastille(a + i + 1)); d.style.cssText = `left:${p.coin.x + 10}px;top:${p.coin.y + 10}px`; } else { d = el('div', {}, el('strong', {}, pastille(a + i + 1), e.nom ?? f?.note ?? f?.titre ?? ''), el('span', { textContent: e.nom !== undefined ? `${e.ids.length} fichier${e.ids.length > 1 ? 's' : ''}` : f?.detail ?? '' })); d.style.cssText = `left:${p.x + 8}px;width:${p.w - 16}px;top:${p.y}px`; } d.style.animationDelay = `${i * .06}s`; return d; })); },
  contenu(p, l, a) { const n = i => tri.actif ? el('i', { textContent: '·' }) : pastille(a + i + 1), seul = new Set(p.zip.entrees.map(e => e.dossier)).size < 2; $('contenu').replaceChildren(el('img', { src: `/api/page?f=${p.f}&p=0&l=480`, alt: '' }), el('ol', {}, ...l.map((e, i) => el('li', {}, el('button', { type: 'button', onclick: () => tri.actif || ordonner({ ordre: 'numero', n: a + i + 1 }) }, n(i), el('span', { textContent: e.nom }), el('span', { textContent: seul ? '' : e.dossier.split('/').at(-1) })))))); $('contenu').hidden = false; },
  raisonZip({ entrees: e, applications: a, protege }, parPage) { const n = e.length; return !n ? a ? 'Ce ZIP contient une application. Je montre seulement les fichiers.' : 'Ce ZIP est vide.' : `Il y a ${n === 1 ? 'un fichier' : `${EN_LETTRES[n] ?? n} fichiers`} dedans.${protege ? ' Il est protégé par un mot de passe.' : a ? ' Je laisse de côté ce qui est une application.' : ''}${n > parPage ? ' Dis un numéro, ou « la suite ».' : ''}`; },
  /** Un fichier qu'on ne sait pas lire : dire pourquoi, et quoi faire. */
  raison(f) {
    const vrai = 'Dis « ouvre en vrai » pour essayer avec son application.'; if (/^(?:dmg|pkg|mpkg|iso)$/.test(f.ext)) return 'C’est un installateur. Je montre seulement les fichiers.';
    return { 'resté en ligne': 'Ce fichier est resté dans iCloud. Dis « ouvre en vrai » pour le faire venir.', programme: 'C’est un programme. Je montre seulement les fichiers.', archive: `Je ne sais pas ouvrir cette archive. ${vrai}`, 'vidéo': `Je ne sais pas lire cette vidéo. ${vrai}`, son: `Je ne sais pas lire ce son. ${vrai}`, police: `C’est une police de caractères. ${vrai}`, 'fichier de création': 'Voici son aperçu. Dis « ouvre en vrai » pour le voir en entier.', 'paquet du Mac': 'Voici son aperçu. Dis « ouvre en vrai » pour le voir en entier.', 'trop gros': `Ce fichier est trop gros pour moi. ${vrai}` }[f.muet] ?? `Je ne sais pas lire ce fichier. ${vrai}`;
  },
  /** Face à face : chaque moitié porte le nom de son papier. */
  etiquettes(R, ids) { $('legendes').replaceChildren(...ids.map((id, i) => { const f = fichier(id), d = el('p', { className: 'etiquette' }, el('b', { textContent: nomPiece(f?.piece) }), ` ${f?.nom ?? ''}`); d.style.cssText = `left:${R[i].x + 16}px;top:${R[i].y + 14}px;max-width:${R[i].w - 32}px`; d.style.setProperty('--c', couleur(f?.piece)); return d; })); },
  reponse(p) {
    const s = $('reponse');
    s.replaceChildren(...p.phrases.map(x => { const d = el('div', { className: x.perdu ? 'phrase doute' : 'phrase' }, el('p', { textContent: x.texte.replace(/ (?=[:;!?»€%])|(?<=\d) (?=\d{3}(?!\d))|(?<=«) /g, '\u00a0') })); /* ni « : » ni « € » seuls en début de ligne */ d.append(x.perdu ? el('span', { className: 'deduit', textContent: `${x.perdu} Cette phrase n’est plus sûre.` }) : x.preuves.length ? el('div', { className: 'preuves' }, ...x.preuves.map(q => { const f = fichier(q.f), i = el('i'); const b = el('button', { type: 'button', className: 'preuve', title: 'Voir en grand', onclick: () => montrerPassage(q, x.texte) }, i, el('span', { textContent: `${nomPiece(f?.piece)}, ${f?.nom}` })); return b; })) : el('span', { className: 'deduit', textContent: 'Pas de preuve dans tes papiers pour ce point.' })); return d; })); s.hidden = false;
    const b = p.bilan ?? { ouverts: 0, total: 0 }, reste = [b.ouverts ? `J’ai ouvert ${b.ouverts} fichier${b.ouverts > 1 ? 's' : ''} sur ${b.coupe ? 'plus de ' : ''}${b.total}${b.cherche ? ` et cherché des mots dans ${b.cherche}` : ''}.` : b.cherche ? `J’ai seulement cherché des mots dans ${b.cherche} fichiers sur ${b.total}, sans les ouvrir.` : 'Je n’ai rien relu pour cette réponse.', p.reste].filter(Boolean).join(' ');
    const ajuster = () => {
      // Deux preuves pour une phrase : l'une sous l'autre si ça tient, bien plus lisible que côte à côte.
      s.style.setProperty('--k', 1); s.classList.remove('pile'); if (p.phrases.some(x => x.preuves.length > 1)) { s.classList.add('pile'); for (let h = 62; h >= 46; h -= 4) { s.style.setProperty('--h', h + 'px'); if (s.scrollHeight <= s.clientHeight + 1) return; } s.classList.remove('pile'); }
      let h = Math.max(64, Math.min(150, toile.h / (p.phrases.length + .6) - 70)); s.style.setProperty('--h', h + 'px'); while (s.scrollHeight > s.clientHeight + 1 && h > 44) s.style.setProperty('--h', (h -= 6) + 'px'); tenir(s, s); };
    ajuster(); return { ajuster, montrer: a => s.children[a].classList.add('vue'), cadre: (a, k) => { const r = s.children[a].querySelectorAll('i')[k].getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, reste };
  },
  /** Une vidéo ou un son : le temps qui passe est toujours écrit. Rend quand c'est fini. */
  async media(id, genre, verifier, dire) {
    const m = $('media'), f = fichier(id), t = $('temps'), [ici, fin] = t.querySelectorAll('span'), barres = genre === 'audio' ? onde(f) : [], depuis = film.depuis ?? 0, reste = film.i < film.plans.length - 1; film.depuis = null; film.duree = 0;
    // Un son que l'humain a demandé s'entend. Celui d'un film monté par l'IA suit la voix : coupé si elle est coupée.
    m.muted = silence || tri.actif || (film.id !== 0 && !voix.sonore); m.src = `/api/brut?f=${id}`; m.hidden = genre === 'audio'; m.dataset.la = '1'; t.hidden = false; $('onde').hidden = genre !== 'audio'; this.dire(dire || f.titre); if (depuis) m.addEventListener('loadedmetadata', () => { m.currentTime = Math.min(depuis, m.duration - .2); }, { once: true });
    const montrer = () => { const d = m.duration || 0, k = d ? m.currentTime / d : 0; ici.textContent = heure(m.currentTime); fin.textContent = d ? heure(d) : ''; t.style.setProperty('--k', k); barres.forEach((b, i) => b.classList.toggle('fait', d > 0 && i / barres.length <= k)); ecran.avance(film.i, k); }; montrer(); etat();
    await new Promise(ok => { const x = setInterval(() => { const stop = () => { clearInterval(x); ok(); }; try { verifier(); } catch { m.pause(); return stop(); } montrer(); if (!mediaLa() || m.ended || m.error || (reste && m.currentTime > 60)) return stop(); if (film.pause) { if (!m.paused) m.pause(); } else if (m.paused && !m.dataset.lance) { m.dataset.lance = '1'; m.play().catch(() => { m.muted = true; return m.play(); }).then(etat, () => {}).finally(() => { delete m.dataset.lance; }); } }, 120); });
    verifier(); montrer(); if (m.error) { $('onde').hidden = t.hidden = m.hidden = true; this.dire(`Je ne sais pas lire ${genre === 'audio' ? 'ce son' : 'cette vidéo'}. Dis « ouvre en vrai ».`); }
  },
  chapitres(l, i = -1) { $('chapitres').replaceChildren(...l.map((p, k) => { const b = el('button', { type: 'button', onclick: () => film.jouer(k) }, el('span', { className: 'no', textContent: `${k + 1}  ` }), p.titre); b.style.setProperty('--fait', k < i ? 1 : 0); return b; })); },
  plan(i, p) { if (mediaLa()) $('media').pause(); [...$('chapitres').children].forEach((b, k) => { b.style.setProperty('--fait', k < i ? 1 : 0); k === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'); }); if (p.type !== 'reponse') { film.poserPreuves = null; for (const [k, v] of toile.vues) if (v.cadre) toile.vues.delete(k); } if (p.type === 'maison' || p.type === 'rang') this.lieu({}); const n = toile.pieces.get(p.piece)?.feuilles.length; if (p.type !== 'reponse') this.dire(p.dire || (p.type === 'piece' && n ? `${n} ${toile.pieces.get(p.piece).feuilles.every(s => s.f.photo) ? 'photo' : 'papier'}${n > 1 ? 's' : ''}` : p.titre), !p.dire); etat(); },
  avance(i, k) { $('chapitres').children[i]?.style.setProperty('--fait', k.toFixed(4)); },
  fini() { etat(); regarder(); suivante(); },
};

// ---- voix ----
let ecoute = false, annonce = false; // ecoute : une IA attend une phrase ; annonce : on vient de dire où part la voix
const voix = new Voix(auMicro, (e, pourquoi) => {
  if (e === 'ecoute') { if (!annonce) { annonce = true; souffler(prive() ? VOIX_ICI : `Ta voix reste sur ce Mac, le texte va à ${qui}`, 9000); } }
  else if (e === 'doute') souffler('J’ai cru m’entendre parler. Redis-le.', 4000);
  else { voix.sonner(false); souffler(e === 'refusee' ? 'Le micro est refusé. Autorise Éclaireur dans Réglages Système, Confidentialité, Micro.' : pourquoi ?? 'Je n’entends que dans l’application Éclaireur.', 12000); }
});
/** Pendant le tri, rien ne sort du Mac : ni les fichiers, ni la voix, ni le texte. */
const VOIX_ICI = 'Ta voix reste sur ce Mac, elle aussi';
let mot = null; // la dernière phrase à garder à l'écran quand le dossier se rafraîchit
/** Un seul bouton : la voix d'Ana s'allume et se coupe avec le micro. */
function allumerMicro() { voix.activer(); silence = false; etat(); parlerAvecLui(); }
function couperMicro(pourquoi = 'Micro et voix coupés') { if (!voix.active) return; voix.couper(); appel.fermer(); voix.sonner(false); annonce = false; souffler(pourquoi, 5000); }
/** Prépare la voix, puis lit la phrase déjà à l'écran. Sans elle, le micro marche quand même et l'écran dit pourquoi elle se tait. */
async function parlerAvecLui() {
  const e = await voix.sonner(true); if (e) { while (voix.active && (!annonce || passager)) await new Promise(r => setTimeout(r, 200)); if (voix.active) souffler(e, 9000); return; } // d'abord où part ta voix, ensuite pourquoi la sienne manque if (!voix.sonore) return;
  prevoir(film.plans.slice(Math.max(0, film.i))); if (tri.actif) tri.parler($('dit').textContent); else if (film.enMarche) film.encore(); else if (!mediaLa()) voix.dire($('dit').textContent.replace(/ ?Dis « .*$/, ''));
}
const film = new Film(toile, voix, ecran), parc = new EcranParcours({ toile, voix, ecran, film, el, pastille, poster, souffler: (...a) => souffler(...a), etat: () => passager || etat(), ordonner: (o, sur) => ordonner(o, sur), numerotes: () => numerotes(), mediaLa, mediaSonne, debut: () => { boutonSortie('J’ai fini'); if (voix.active) souffler(VOIX_ICI, 9000); }, fin: quitterParcours }), prive = () => tri.actif || parc.actif;
const boutonSortie = t => { $('commandes').querySelector('[data-ordre=maison]').textContent = t; };
/** On quitte le parcours : le dossier ouvert revient, et le film qu'on regardait avant aussi. */
function quitterParcours(t, avant) {
  boutonSortie('Tout voir'); mot = t; voix.apprendre(attendus()); if (vueGardee ?? vue) nouveauTerrain(vueGardee ?? vue); else toile.garnir({ racine: null, nom: '', fichiers: [] }); vueGardee = null; ecran.lieu({});
  if (avant?.plans.length && avant.plans.every(p => !p.f || fichier(p.f))) { Object.assign(film, { ...avant, etat: 'fini' }); ecran.chapitres(film.plans, film.i + 1); } lister(); suivante();
}
let vueGardee = null; // le dossier ouvert a changé pendant le parcours
const tri = new EcranTri({ toile, voix, ecran, film, el, pastille, poster, fichier: id => fichier(id), planFichier: id => planFichier(id), souffler: (...a) => souffler(...a), etat: () => passager || etat(), ordonner: o => ordonner(o), numerotes: () => numerotes(), tournerFilm: d => tourner(d), mediaLa, mediaSonne, debut: () => { $('commandes').querySelector('[data-ordre=maison]').textContent = tri.actif ? 'Arrêter le tri' : 'Tout voir'; if (tri.actif && voix.active) souffler(VOIX_ICI, 9000); }, fin: t => { mot = t; lister(); } });
/** Un guillemet ne reste jamais seul au bout d'une ligne. Le texte, lui, ne change pas. */
function ecrire(z, t) { z.replaceChildren(...String(t ?? '').split(/(« ?[^\s»]+(?: »[.,?]?)?|[^\s«]+ »[.,?]?| [:?!](?= |$))/).filter(Boolean).map(x => /[«»]/.test(x) ? el('span', { className: 'uni', textContent: x }) : x)); }
const AVEC_OUI = `Dis « ${APPEL}, oui » ou « non »`; let passager = false; // un message court est à l'écran : ne pas l'effacer pour rien
function etat(t) {
  passager = !!t;
  document.body.classList.toggle('demande', !$('proposition').hidden);
  const b = $('voix'); b.classList.toggle('active', voix.active); b.textContent = voix.active ? 'Couper micro et voix' : 'Allumer micro et voix';
  ecrire($('etat'), t || (voix.active && !appel.ouvert ? appel.question ? AVEC_OUI : `Dis « ${APPEL} », puis ta demande` : tri.actif ? (voix.active ? tri.rappel : 'Micro coupé') : parc.actif ? (voix.active ? parc.rappel : 'Micro coupé') : carte ? (carte.vus.size < carte.pages.length ? 'Je te montre tout, puis tu réponds' : voix.active ? AVEC_OUI : 'Oui ou non ?') : !voix.active ? (mediaLa() && $('media').muted ? 'Micro coupé, son coupé' : 'Micro coupé') : mediaLa() ? (film.pause ? 'En pause. Dis « continue »' : $('media').muted ? 'Son coupé. Dis « mets le son »' : 'Dis « stop », « avance », « recule »') : (!$('contenu').hidden || toile.mode.quoi === 'choix' && !toile.vues.size) ? 'Dis un numéro' : film.pause ? (questions.length ? 'En pause. Une question t’attend à la fin' : 'En pause. Dis « continue »') : film.enMarche ? 'Dis « stop », « reviens », « plus grand »' : ecoute ? `Micro allumé, ${qui} t’écoute` : 'Je t’écoute, sans IA'));
  $('bascule').textContent = film.pause || film.etat === 'fini' ? 'Reprendre' : 'Pause';
}
let retour; const souffler = (t, ms = 2600, fort = false) => { etat(t); $('etat').classList.toggle('fort', fort); clearTimeout(retour); retour = setTimeout(() => { $('etat').classList.remove('fort'); etat(); }, ms); }; // « fort » : montré même dans une petite fenêtre, où cette ligne est cachée
const accords = new EcranAccords(el);
let traite = -1; const PAS_SOUS_LE_SON = new Set(['oui', 'non', 'annuler', 'app', 'finder', 'preciser']); // ce qui agit sur les fichiers attend le silence
const appel = new Appel(() => voix, () => tri.actif ? { tri: tri.contexte } : { parc: parc.actif ? parc.contexte : null, carte: !parc.actif && (!!carte || questions.length > 0 && !film.enMarche), zip: !$('contenu').hidden }); let ouvrait = false;
setInterval(() => { if (voix.active && appel.ouvert !== ouvrait) { ouvrait = appel.ouvert; if (!passager) etat(); } }, 400);
/** Deux ordres dits d'un trait : le second attend que le premier soit fait, trois secondes au plus. */
async function pose() { const t = performance.now(); do await new Promise(ok => setTimeout(ok, 180)); while (envois && performance.now() - t < 3000); await new Promise(ok => setTimeout(ok, 120)); }
/** Ce que le micro entend dans la pièce. Seul ce qui est dit à Éclaireur continue ; le reste est oublié aussitôt, sans rien montrer. */
function auMicro(phrase, finale, rang, bout, pres) {
  const l = finale && !bout ? enchaines(phrase) : null; if (l) return void l.reduce((p, x, i) => p.then(async () => { if (i) await pose(); auMicro(x, true, i ? null : rang, false, pres); }), Promise.resolve());
  const a = appel.lire(phrase, finale); if (finale && (a.phrase || a.appele) && adresse(phrase) !== null) voix.reconnue(); if (a.phrase) return entendre(a.phrase, finale, rang, bout, pres); if (!finale) return;
  if (a.appele) { voix.taire(); return souffler('Je t’écoute', DUREE); } if (!a.oubli || pres && !a.oui && !(a.toucher && !bout)) return; /* juste après Ana : une vraie réponse sans son nom s'explique, un reste de son écho non */ if (a.oui) return souffler(`${AVEC_OUI}. « Oui » tout seul ne compte pas`, 6000, true); if (appel.ouvert) souffler(a.toucher ? `Pour toucher aux fichiers, dis « ${APPEL} » avant` : `Dis « ${APPEL} » avant ta demande`, a.toucher ? 6000 : 4000, !!a.toucher);
}
/** Tout ce qui est dit à Éclaireur passe ici. « Stop » agit avant même la fin de la phrase. */
export function entendre(phrase, finale = true, rang = null, bout = false, pres = false) {
  $('voix').style.setProperty('--son', 1.1); setTimeout(() => $('voix').style.setProperty('--son', 0), 180);
  if (!finale) { if (tri.actif && tri.v.etape === 'lecture') return; if (rang !== null && rang !== traite && comprendre(phrase)?.ordre === 'pause') { traite = rang; parc.actif ? parc.entendre('stop') : ordonner({ ordre: 'pause' }); } return; }
  if (rang !== null && rang === traite) { traite = -1; if (comprendre(phrase)?.ordre === 'pause') return; }
  if (accords.la && accords.entendre(phrase)) return; if (demandeAccords(phrase)) { fermerSurs(); if (accords.montrer()) return; }
  if (!$('surs').hidden) { fermerSurs(); if (/^(?:ferme|reviens|retour|ok|merci|c'est bon|d'accord|compris|enleve ca|cache ca|stop)(?: (?:l'aide|la liste|ca|merci))?$/.test(nu(phrase))) return; }
  if (!tri.actif && demandeAide(phrase)) return montrerSurs();
  if (tri.actif) return tri.entendre(phrase); // tout ce qui est dit pendant le tri y reste
  if (parc.actif) return parc.entendre(phrase, pres); // et tout ce qui est dit en parcourant le Mac aussi
  const num = numerotes(), o = comprendre(phrase, { numeros: num?.n ?? 0, photo: !!vueActive(), media: mediaLa(), zip: !$('contenu').hidden, chapitres: film.plans.map(p => p.titre), proposition: !!carte || (questions.length > 0 && !film.enMarche), pieces: [...toile.pieces.keys()].filter(Boolean), fichiers: [...toile.feuilles.values()].map(s => s.f).filter(f => !f.dedans) });
  // Le micro entend aussi la vidéo : pendant qu'elle parle, seuls les ordres comptent, et rien de ce qu'il entend ne part à une IA.
  if (mediaSonne() && (!o || PAS_SOUS_LE_SON.has(o.ordre))) return souffler('Pendant le son, je n’écoute que « stop », « avance », « recule », « coupe le son »', 4000);
  const mac = mediaSonne() ? null : versParcours(phrase, { disques, fichier: lieuCourant.f }) ?? (o ? null : versParcours(phrase, { disques, fort: false })); if (mac) { souffler(`« ${phrase} »`, 1600); return ordonner({ ordre: 'disques', d: mac, phrase }); }
  if (o) { souffler(`« ${phrase} »`, 1600); return ordonner(o); }
  if (phrase.trim().length < 3 || bout && phrase.trim().split(/\s+/).length < 3) return; return reste(phrase, num); // « bout » : ce qui reste après l'écho d'Ana ; un ou deux mots perdus ne partent pas à l'IA
}
/** « Ana, aide » : une phrase sûre par action, celles qui marchent là où l'on est. La phrase suivante la referme. */
function montrerSurs() {
  const m = parc.actif ? parc.moment : 'accueil', l = surs(m, parc.actif ? parc.exemple : undefined); if (!l.length) return parc.aider();
  $('surs').replaceChildren(el('h2', { textContent: `Commence par « ${APPEL} »` }), el('ul', {}, ...l.map(x => el('li', {}, el('span', { textContent: x.titre }), el('b', { textContent: x.dis }))))); $('surs').hidden = false; souffler('Dis une de ces phrases, ou « ferme »', 12000);
}
const fermerSurs = () => { $('surs').hidden = true; };
/** Ce que les réflexes n'ont pas compris : une précision sur les papiers à l'écran, une demande de fichier quand aucune IA n'écoute, sinon l'IA. */
async function reste(phrase, num) {
  if (await departager(phrase, num)) return;
  mot = null; film.arreter(); dernierePhrase = Date.now(); ecran.dire(`« ${phrase} »`);
  regarder(true).then(() => poster('/api/dire', { texte: phrase })).then(r => { if (r.erreur) return ecran.dire(r.erreur); r.ecoute || r.garde ? souffler(r.ecoute ? `Transmis à ${qui}.` : `${qui} est au travail. Je lui passe ta phrase dès que possible.`, 9000) : seul(phrase); });
}
/** Aucune IA n'écoute : Éclaireur cherche lui-même, ou dit en grand ce qu'il n'a pas compris. */
function seul(phrase) {
  const l = libre(phrase); if (l.faire !== 'aide') return ordonner({ ordre: 'disques', d: { faire: 'commencer', puis: l } });
  const t = secours(phrase, l.quoi === 'ranger' ? '' : l.quoi); ecran.dire(t); if (l.quoi === 'bonjour') voix.dire(t.replace(/ ?Dis « .*$/, '')); etat();
}

// ---- choisir par numéro ----
const EN_LETTRES = ['', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix'];
/** Ce qui porte un numéro à l'écran en ce moment, et ce que chaque numéro ouvre. */
function numerotes() {
  const z = film.plans[film.i]; if (!carte && !$('contenu').hidden && z?.zip) return { n: z.zip.entrees.length, noms: z.zip.entrees, ouvrir: async i => { const d = await poster('/api/dedans', { f: z.f, n: z.zip.entrees[i].n }); if (d.erreur) return ecran.dire(`${d.erreur[0].toUpperCase()}${d.erreur.slice(1)}.`); if (!toile.feuilles.has(d.id)) { if (!parc.actif) vue.fichiers.push(d); toile.fichier(d, true); toile.disposer(); } suite([planFichier(d.id)]); } };
  if (carte || mediaLa() || !$('reponse').hidden || [...toile.vues.values()].some(v => !v.cadre)) return null; const p = film.plans[film.i], m = toile.mode;
  if (m.quoi === 'choix' && p?.type === 'choix') return { n: p.entrees.length, ids: p.entrees.flatMap(e => e.ids), ouvrir: i => { const e = p.entrees[i]; e.nom === undefined ? suite([planFichier(e.ids[0])]) : suite([planChoix(e.ids, e.nom, { piece: e.piece })]); } };
  const ids = m.quoi === 'rang' && toile.places.length > 1 ? toile.places.map(x => x.id) : m.quoi === 'piece' ? toile.pieces.get(m.piece)?.feuilles.map(s => s.f.id) : null; return ids?.length ? { n: ids.length, ids, ouvrir: i => suite([planFichier(ids[i])]) } : null;
}
const planFichier = id => ({ type: 'lecture', f: id, arrets: [], titre: fichier(id).note ?? fichier(id).titre, dire: '' });
/** Cinq papiers au plus se comparent côte à côte. Au-delà : des piles par dossier, ou un mur s'ils sont tous au même endroit. */
function planChoix(ids, titre, { piece: pc, precise = false } = {}) {
  const l = [...new Set(ids)].filter(fichier), n = l.length, groupes = new Map(); for (const i of l) { const k = fichier(i).piece; groupes.set(k, [...groupes.get(k) ?? [], i]); }
  const forme = n <= 5 ? 'rang' : groupes.size > 1 && !l.every(i => fichier(i).photo) ? 'piles' : 'mur', entrees = forme === 'piles' ? [...groupes].sort((a, b) => b[1].length - a[1].length).map(([k, v]) => ({ ids: v, nom: nomPiece(k), piece: k })) : l.map(i => ({ ids: [i] })), parPage = forme === 'rang' ? 5 : innerWidth < 820 ? 4 : 8;
  return { type: 'choix', forme, entrees, parPage, page: 0, piece: pc, titre: titre.slice(0, 40), dire: `${precise ? `Il en reste ${EN_LETTRES[n] ?? n}` : pc === undefined ? `J’en ai trouvé ${EN_LETTRES[n] ?? n}` : `${EN_LETTRES[n]?.replace(/^./, x => x.toUpperCase()) ?? n} fichiers dans « ${nomPiece(pc)} »`}. ${forme === 'piles' ? 'Dans quel dossier ?' : 'Lequel ?'}${entrees.length > parPage ? ' Dis un numéro, ou « la suite ».' : ''}` };
}
const choisir = (ids, titre) => ids.length === 1 ? montrerFichier(ids[0]) : film.charger({ id: 0, qui, plans: [planChoix(ids, titre)] });
/** Ouvre la suite d'un choix : « reviens » ramène aux numéros. Le film d'une IA, lui, n'est jamais effacé. */
function suite(plans) { if (film.id === 0) film.plans.length = film.i + 1; const n = film.plans.length; film.plans.push(...plans); film.precharger(plans); film.pause = false; ecran.chapitres(film.plans, n); film.jouer(n); }
const QUESTION = /\b(?:est ce|pourquoi|comment|combien|quel(?:le)?s?|quand|qui|quoi|explique|resume|compare|dis|supprime|jette|range|deplace|renomme|difference)\b/, DEMANDE = /^(?:ouvre|montre|affiche)(?: moi)? /;
/** « celui de juillet », « les freins » : la recherche se fait sur ce Mac, dans les papiers à l'écran. Rend vrai si la phrase a trouvé preneur. */
async function departager(phrase, num) {
  const p = nu(phrase), n = motsPleins(phrase).length, demande = DEMANDE.test(p); if (!n || QUESTION.test(p)) return false;
  if (num?.noms) { const q = motsPleins(phrase), l = num.noms.map((e, i) => [i, new Set(motsPleins(`${e.nom} ${e.dossier}`.replace(/[_./-]/g, ' ')))]).filter(([, m]) => q.every(x => m.has(x))); if (l.length === 1) { souffler(`« ${phrase} »`, 1600); num.ouvrir(l[0][0]); return true; } return false; }
  if (num && n <= 4) { const r = await poster('/api/parmi', { ids: num.ids, texte: phrase }), l = r.ids ?? []; if (l.length && l.length < num.ids.length) { souffler(`« ${phrase} »`, 1600); suite([l.length === 1 ? planFichier(l[0]) : planChoix(l, phrase, { precise: true })]); return true; } if (!ecoute && !demande) { ecran.dire(l.length ? 'Ça ne les départage pas. Dis un numéro.' : `Je n’en vois aucun avec « ${phrase} ». Dis un numéro.`); return true; } }
  if (demande && n <= 6 && !ecoute) { const r = await poster('/api/parmi', { texte: phrase }); if (r.ids?.length) { choisir(r.ids, phrase.replace(/^\S+ /, '')); return true; } }
  return false;
}
/** « la suite », « reviens » : les pages d'un long choix. */
function tourner(d) { const p = film.plans[film.i], z = p?.zip && !$('contenu').hidden; if (!z && (toile.mode.quoi !== 'choix' || p?.type !== 'choix' || toile.vues.size || mediaLa())) return false; const n = Math.ceil((p.entrees ?? p.zip.entrees).length / p.parPage), q = (p.page ?? 0) + d; if (q < 0) return false; if (q >= n) { souffler(n > 1 ? 'C’était la dernière page' : 'Tout est à l’écran', 4000); return true; } p.page = q; film.jouer(film.i); return true; }

// ---- ordres ----
const vueActive = () => [...toile.vues.values()].filter(v => !v.cadre).at(0);
function aLaMain() { if (film.arreter() || film.pause) film.deplace = true; etat(); }
function deplacer(dy, zoom = 1, dx = 0) { if (toile.mode.quoi === 'piece' && !toile.vues.size) { aLaMain(); film.glisse = null; toile.defile = Math.max(0, Math.min(toile.hauteurPiece, toile.defile + dy)); toile.reveiller(); return true; } const l = [...toile.vues.values()].filter(v => !v.cadre); if (!l.length) return false; aLaMain(); for (const v of l) { const c = v.voyage && v.cible || v.cam; v.aller({ x: c.x + dx / c.s, y: c.y + dy / c.s, s: c.s * zoom }, { duree: Math.abs(dy) > 60 || zoom !== 1 ? .55 : .001, libre: true, droit: true }).then(() => regarder()); } return true; }
/** « Plus grand », « zoome trois fois », « zoome en haut à gauche » : chaque cran part de là où le précédent allait, même s'il n'est pas fini. Au bout, l'écran le dit. */
let dernierZoom = null, visees = 0;
function zoomer(o) {
  const moi = ++visees; if (o.vise || o.quoi) { const v = vueActive(); if (v) return viser(v, o, moi); }
  const v = vueActive(); if (!v) { if (mediaLa()) return souffler('Je zoome les photos et les papiers, pas les vidéos', 5000); return deplacer(0, o.ordre === 'petit' ? 1 / 1.45 : 1.45); }
  const c = v.voyage && v.cible || v.cam /* une photo qui s'ouvre encore : on part de sa taille d'arrivée */, p = v.pageAuCentre(), loin = o.fois === 99; let but;
  if (o.ordre === 'entier' || o.ordre === 'petit' && loin && c.s > v.base * 1.02) but = { s: v.base, x: .5, y: v.hauts[p] + v.formes[p] / 2 };
  else if (o.ordre === 'cote') but = { ...c, x: c.x + o.d * (loin ? 9 : .6 * v.but.w / c.s) }; else if (o.ordre === 'haut' || o.ordre === 'bas') but = { ...c, y: o.ordre === 'haut' ? v.hauts[p] : v.hauts[p] + v.formes[p] };
  else { const k = 1.45 ** (loin ? 40 : o.fois ?? 1); but = { ...c, s: o.ordre === 'petit' ? c.s / k : c.s * k }; if (o.v !== undefined) { const e = o.bord ? .5 : .3, r = v.formes[p], q = o.partie ?? .55, s = Math.max(v.base * 1.9, Math.min(v.base * (q < .5 ? 3.4 : 2.3), Math.max(o.h ? v.but.w / q : 0, o.v ? v.but.h / q / r : 0))); Object.assign(but, { x: .5 + e * o.h, y: v.hauts[p] + r * (.5 + e * o.v), s: o.partie && !loin ? s * k / 1.45 : Math.max(but.s, s) }); } }
  const n = v.caler(but), bouge = Math.abs(n.s / c.s - 1) > .01 || Math.hypot(n.x - c.x, n.y - c.y) * c.s > 4; dernierZoom = { o, f: v.f.id, t: performance.now() };
  if (!bouge) return souffler({ grand: 'C’est le plus grand possible', petit: 'C’est le plus petit possible', entier: 'Tout est déjà à l’écran', cote: c.s <= v.but.w ? 'Toute la largeur est déjà à l’écran' : o.d < 0 ? 'C’est le bord gauche' : 'C’est le bord droit', haut: 'C’est le haut', bas: 'C’est le bas' }[o.ordre], 4000);
  aLaMain(); if (o.inconnu) souffler(o.inconnu, 6000); v.aller(n, { duree: .55, libre: true, droit: true }).then(() => regarder());
}
/** « Zoome sur la personne du milieu », « sur le total » : Vision dit où sont les gens, le texte déjà lu dit où sont les mots. Tout se passe sur le Mac. */
async function viser(v, o, moi) {
  const p = v.pageAuCentre(), r = v.formes[p], attend = o.vise && setTimeout(() => souffler('Je regarde l’image…', 9000), 300), q = await poster('/api/reperes', { f: v.f.id, p, mots: !o.vise }); clearTimeout(attend);
  if (moi !== visees || vueActive() !== v) return; if (q.erreur) return souffler(q.erreur, 5000);
  const ecranDe = { w: v.but.w, h: v.but.h, base: v.base }; let c, dit;
  if (o.vise) { const x = choisirQui(o.vise, q, r); dit = x.dit; if (x.l.length) c = cadrage(o.vise, x.l, r, ecranDe, o.fois); else return souffler(dit, 7000); }
  else {
    const m = motEcrit(o.quoi, q.lignes); if (!m) return zoomer({ ...o, quoi: undefined, inconnu: parleDeGens(o.quoi) ? `Je vois les gens, mais pas « ${o.quoi} ». Dis « zoome sur la personne du milieu »` : `Je ne sais pas où est « ${o.quoi} ». Dis « zoome en haut à gauche »` });
    dit = m.n > 1 ? `« ${o.quoi} » est écrit ${m.n} fois ici : voilà le premier` : ''; c = cadrage({ quoi: 'mot' }, [{ c: m.b }], r, ecranDe); c.s = Math.min(c.s, Math.max(v.base * 1.6, 60 / (m.b[3] * r))); c.y = (m.b[1] + m.b[3] / 2) * r;
  }
  aLaMain(); dernierZoom = { o: { ordre: 'grand', fois: 1 }, f: v.f.id, t: performance.now() }; if (dit) souffler(dit, 8000); else etat(); v.aller({ ...c, y: v.hauts[p] + c.y }, { duree: .7, libre: true, droit: true }).then(() => regarder());
}
async function montrerFichier(id) { if (prive()) return; film.charger({ id: 0, qui, plans: [planFichier(id)] }); }
function montrerPassage(q, dire) { film.plans.push({ type: 'lecture', f: q.f, titre: 'La preuve', sig: q.sig, dire: '', arrets: [{ traits: q.traits, texte: q.texte, dire }] }); ecran.chapitres(film.plans, film.plans.length - 1); film.jouer(film.plans.length - 1); }
async function decider(oui) {
  const c = carte; if (!c) return suivante();
  // Un « oui » ne vaut que pour la carte qu'on a sous les yeux, et seulement si on a tout vu.
  if (oui && performance.now() - c.depuis < 1200) return souffler('Je viens de poser la question. Oui ou non ?', 4000);
  if (oui && c.vus.size < c.pages.length) { feuilleter(1); return souffler('Regarde d’abord la suite, puis dis « Ana, oui »', 4000); }
  ranger(); const r = await poster('/api/decision', { id: c.id, oui }); const t = r.erreur ?? r.dit; ecran.dire(t); voix.dire(t.split(/(?<=\.) /)[0]); etat(); // « annule » reste écrit, jamais dit : le micro pourrait l’entendre
  if (questions.length) setTimeout(suivante, 2600);
}
export async function ordonner(demande, sur = false) {
  let { ordre, n, piece: pc, id, ids, mots, s, ou, d, phrase } = demande;
  mot = null; if (parc.actif && !sur) { const r = parc.ordre(ordre); if (r !== false) return r; }
  if (tri.actif && ordre === 'annuler') return tri.faire({ faire: 'annuler' }); if (tri.actif && ['maison', 'choisir', 'disques', 'piece', 'fichier', 'suivant', 'precedent', 'cadenas', 'trier'].includes(ordre)) return tri.aider('Le tri est ouvert. Dis « j’ai fini » pour en sortir.');
  const v = vueActive(), page = d => { if (!v) return; aLaMain(); const p = Math.max(0, Math.min(v.hauts.length - 1, d)); v.aller({ s: v.base, x: .5, y: v.hauts[p] + v.but.h / 2 / v.base }, { duree: .8, libre: true }).then(() => regarder()); };
  if (carte) switch (ordre) {
    case 'bas': case 'suivant': case 'page+': return feuilleter(1); case 'haut': case 'precedent': case 'page-': return feuilleter(-1);
    case 'pause': carte.fige = true; return souffler('Je m’arrête là. Dis « continue »', 4000); case 'preciser': case 'reprise': if (carte.fige) { carte.fige = false; return feuilleter(1); } ordre = 'preciser'; break;
    case 'debut': case 'encore': ecran.dire(carte.phrase); voix.dire(carte.phrase); return feuilleter(-carte.p);
    case 'fichier': case 'piece': case 'chapitre': questions.unshift(carte); ranger(); break; // il veut vérifier avant de répondre : la question reviendra après
    case 'maison': case 'grand': case 'petit': case 'page': ordre = 'preciser'; break;
  }
  if (['suivant', 'page+', 'bas'].includes(ordre) && tourner(1) || ['precedent', 'page-', 'haut'].includes(ordre) && tourner(-1)) { etat(); return regarder(); }
  switch (ordre) {
    case 'choix': choisir(ids, mots); break;
    case 'disques': { film.arreter(); const r = await poster('/api/parcours', d ?? { faire: 'commencer' }); if (r.inconnu && phrase) return reste(phrase, numerotes()); if (r.dit || r.erreur) ecran.dire(r.dit ?? r.erreur); return; }
    case 'trier': { film.arreter(); const r = await poster('/api/tri', { faire: 'commencer', ou: ou === 'maison' && !vue?.lieux['Téléchargements'] ? 'maison' : 'ici' }); if (r.dit || r.erreur) ecran.dire(r.dit ?? r.erreur); return; }
    case 'deballer': { souffler('Je déballe…', 60000); const r = await poster('/api/deballer', { f: lieuCourant.f }); clearTimeout(retour); ecran.dire(r.dit ?? r.erreur); voix.dire(r.dit?.split(/(?<=\.) /)[0]); break; }
    case 'numero': { const l = numerotes(); if (!l) break; if (n > l.n || n < 1) { souffler(`Il n’y en a que ${l.n}.`, 4000); return; } l.ouvrir(n - 1); break; }
    case 'pause': film.arreter(); if (film.etat !== 'joue') voix.taire(); break;
    case 'reprise': if (!film.continuer() && film.plans.length && film.etat === 'fini') film.suivant() || film.encore(); break;
    case 'debut': if (film.plans.length) film.jouer(0); break; case 'encore': if (dernierZoom && dernierZoom.f === v?.f.id && performance.now() - dernierZoom.t < 30000) return zoomer(dernierZoom.o); /* après un zoom, « encore » zoome encore */ film.encore(); break; case 'precedent': film.precedent(); break; case 'suivant': film.suivant(); break; case 'chapitre': film.jouer(n); break;
    case 'grand': case 'petit': case 'entier': case 'cote': return zoomer(demande); /* son message reste à l'écran */ case 'haut': case 'bas': if (demande.fois === 99) return zoomer({ ordre }); deplacer((ordre === 'haut' ? -1 : 1) * toile.h * .6); break;
    case 'page': page(n - 1); break; case 'page+': v && page(v.pageAuCentre() + 1); break; case 'page-': v && page(v.pageAuCentre() - 1); break;
    case 'vite': film.vitesse = Math.min(2.4, film.vitesse * 1.35); voix.debit = Math.min(1.4, voix.debit * 1.15); souffler('Plus vite'); break;
    case 'lent': film.vitesse = Math.max(.45, film.vitesse / 1.35); voix.debit = Math.max(.75, voix.debit / 1.15); souffler('Plus lentement'); break;
    case 'maison': aLaMain(); film.couper(); film.pause = false; film.etat = film.plans.length ? 'fini' : 'vide'; if (film.i >= 0) ecran.avance(film.i, 1); for (const [k, x] of toile.vues) if (x.cadre) toile.vues.delete(k); toile.eclairer(null); toile.maison(); ecran.lieu({}); accueil(); suivante(); break;
    case 'piece': film.charger({ id: 0, qui, plans: [{ type: 'piece', piece: pc, titre: nomPiece(pc), dire: '' }] }); break;
    case 'fichier': montrerFichier(id); break;
    case 'app': case 'finder': { if (parc.actif) return parc.ordre(ordre); const f = v?.f.id ?? lieuCourant.f; if (f) { film.arreter(); const r = await poster('/api/ouvrir', { f, ou: ordre }); if (r.dit || r.erreur) ecran.dire(r.dit ?? r.erreur); } break; }
    case 'avancer': case 'aller': { const m = $('media'); if (!mediaLa()) break; const but = Math.max(0, Math.min((m.duration || 0) - .2, ordre === 'aller' ? s : m.currentTime + s)); if (film.etat === 'fini') { film.depuis = but; film.jouer(film.i); } else m.currentTime = but; break; }
    case 'muet': silence = true; $('media').muted = true; voix.sonner(false); if (mediaLa()) break; return souffler('Voix coupée, je t’écoute toujours. Dis « parle » pour la remettre', 6000);
    case 'son': silence = false; if (mediaLa()) { $('media').muted = false; if (voix.active && !voix.sonore) voix.sonner(true); break; } if (voix.sonore) break; souffler('La voix se prépare…', 2000); return parlerAvecLui();
    case 'micro': couperMicro(); return regarder();
    case 'oui': await decider(true); break; case 'non': await decider(false); break; case 'preciser': ecran.dire('Dis « Ana, oui » pour accepter, « non » pour refuser.'); voix.dire('Je n’ai pas bien compris ta réponse.'); break;
    case 'annuler': { const r = await poster('/api/annuler', {}); mot = r.dit ?? r.erreur; ecran.dire(mot); voix.dire(r.dit); break; }
    case 'bascule': film.pause ? film.continuer() : film.enMarche ? film.arreter() : film.etat === 'fini' && film.jouer(0); break;
    case 'cadenas': { const r = cheminCourant(); if (r) await poster('/api/fermer', { r, ferme: !vue.fermes.includes(r) }); break; }
    case 'choisir': { const r = await poster('/api/choisir', {}); if (r.dit) ecran.dire(r.dit); break; }
  }
  etat(); regarder();
}
const cheminCourant = () => lieuCourant.f ? fichier(lieuCourant.f)?.r : vue?.lieux[lieuCourant.piece] ?? lieuCourant.piece;
function majCommandes() { const r = cheminCourant(); $('cadenas').hidden = !r; if (r) $('cadenas').textContent = vue?.fermes.includes(r) ? 'Rouvrir à l’IA' : 'Fermer à l’IA'; }
function accueil() { if (mot) return ecran.dire(mot); if (!vue?.racine) return ecran.dire('Aucun dossier ouvert. Bouge la souris, puis « Changer de dossier ».'); const n = vue.fichiers.filter(f => !f.dedans).length, d = toile.pieces.size; ecran.dire(vue.question ? vue.question : vue.coupe ? `${vue.total.toLocaleString('fr-FR')} fichiers en tout. Je garde les ${n.toLocaleString('fr-FR')} plus utiles : les papiers d’abord, les plus récents d’abord.` : `${n} fichiers, ${d} ${Object.keys(vue.lieux).length ? 'endroits' : 'dossiers'}. ${invite()}`, false); }
/** Inviter à parler à une IA quand aucune n'écoute, c'est faire parler dans le vide. */
let oreilleVue = -Infinity; const AVEC = 'Demande à ton IA, je te montre.', SANS = 'Dis « Ana, montre mes disques », ou « Ana » et ce que tu cherches.', invite = () => ecoute || Date.now() - oreilleVue < 120000 ? AVEC : SANS;

// ---- ce que l'IA doit savoir : où se pose le regard ----
let minuteur, dernierRegard = '';
function regarder(vite = false) { if (prive()) return Promise.resolve(); return new Promise(ok => { clearTimeout(minuteur); const f = async () => { if (prive()) return ok(); const v = vueActive(), d = v ? { f: v.f.id, ...v.visible() } : { titre: film.plans[film.i]?.titre ?? (toile.mode.piece !== undefined ? nomPiece(toile.mode.piece) : 'tout le dossier'), f: film.plans[film.i]?.f, piece: toile.mode.piece ?? film.plans[film.i]?.piece }, s = JSON.stringify(d); if (s !== dernierRegard) { dernierRegard = s; await poster('/api/regard', d); } ok(); }; vite ? f() : minuteur = setTimeout(f, 350); }); }

// ---- nouvelles du serveur ----
/** Ce que l'humain dira sans doute : les ordres courts, et les noms de ses dossiers. */
const attendus = () => [...PHRASES, ...[...toile.pieces.keys()].filter(Boolean).slice(0, 80).flatMap(p => [`dans ${p}`, `ouvre ${p}`])];
const flux = new EventSource('/api/flux'), sur = (n, f) => flux.addEventListener(n, e => f(JSON.parse(e.data)));
let filmPret = null;
let disques = []; sur('disques', l => { disques = l; });
sur('parcours', v => parc.recevoir(v));
sur('terrain', v => { if (parc.actif) vueGardee = v; else nouveauTerrain(v); });
function nouveauTerrain(v) {
  const neuf = !vue || vue.racine !== v.racine; vue = v; document.title = `${v.nom} · Éclaireur`; if (neuf) { film.couper(); film.plans = []; film.etat = 'vide'; film.docs.clear(); $('chapitres').replaceChildren(); }
  const avant = neuf ? new Map() : new Map([...toile.feuilles.values()].map(s => [s.f.id, s.f.sig])), apres = new Map(v.fichiers.map(f => [f.id, f.sig]));
  toile.garnir(v); voix.apprendre(attendus()); if (tri.actif) { majCommandes(); $('liste').replaceChildren(); if (tri.attend) tri.recevoir(tri.attend); return; }
  change([...avant].filter(([i, g]) => apres.has(i) && apres.get(i) !== g).map(([i]) => i), [...avant.keys()].filter(i => !apres.has(i))); if (neuf || film.etat === 'vide') { ecran.lieu({}); accueil(); } majCommandes(); etat(); lister();
  if (tri.attend) tri.recevoir(tri.attend);
  if (filmPret) { const f = filmPret; filmPret = null; film.charger(f, f.reprise); }
}
/** La liste des fichiers pour les lecteurs d'écran. */
function lister() { $('liste').replaceChildren(el('ul', {}, ...(vue?.fichiers ?? []).filter(f => !f.dedans).map(f => el('li', {}, el('button', { type: 'button', tabIndex: -1, textContent: `${f.nom}, ${nomPiece(f.piece)}${f.note ? ', ' + f.note : ''}`, onclick: () => montrerFichier(f.id) }))))); }
sur('fichier', f => { if (parc.actif && toile.feuilles.has(f.id)) return toile.fichier(f); const i = vue?.fichiers.findIndex(x => x.id === f.id); if (!(i >= 0)) return; const g = toile.feuilles.get(f.id)?.f.sig; vue.fichiers[i] = f; toile.fichier(f); if (g && g !== f.sig) change([f.id], []); });
/** Tout ce que le film va dire, dans l'ordre. */
function prevoir(plans) { voix.preparer(plans.flatMap(p => [p.dire, ...(p.arrets ?? []).map(a => a.dire), ...(p.phrases ?? []).map(x => x.texte)]).filter(Boolean)); }
sur('film', f => { if (parc.actif) { parc.avant = { plans: f.plans, i: f.plans.length - 1, id: f.id, qui: f.qui }; return; } accords.ceder(); prevoir(f.plans); oublier('proposition'); qui = f.qui ?? qui; toile.actif.clear(); if (vue) film.charger(f, f.reprise); else filmPret = f; if (carte) film.arreter(); etat(); });
sur('suite', f => { if (parc.actif) return; prevoir(f.plans); film.suite(f.plans); });
sur('tri', v => tri.recevoir(v));
sur('oreille', o => { ecoute = o.ecoute; if (ecoute) oreilleVue = Date.now(); if (ecoute && !parc.actif && $('dit').textContent.endsWith(SANS)) accueil(); if (!passager) etat(); });
sur('oubliee', () => souffler('Ta phrase n’a pas été prise à temps. Je l’ai oubliée.', 6000));
sur('question', q => { qui = q.qui ?? qui; if (vue) vue.question = q.question; if (parc.actif) return; film.couper(); film.plans = []; film.etat = 'vide'; $('chapitres').replaceChildren(); for (const s of toile.feuilles.values()) s.f.lu = 0; for (const [k, x] of toile.vues) if (x.cadre) toile.vues.delete(k); toile.maison(); toile.eclairer([]); ecran.lieu({}); ecran.dire(q.question); etat(`${qui} commence`); });
sur('activite', a => { if (parc.actif) return;
  if (a.f) { const s = toile.feuilles.get(a.f); if (s) s.f.lu = Math.max(s.f.lu, a.lu, .001); }
  if (film.enMarche || toile.vues.size) return souffler(`${a.qui} ${a.quoi === 'chercher' ? 'cherche' : 'lit'}…`);
  if (toile.mode.quoi !== 'maison') toile.maison(), ecran.lieu({});
  if (a.quoi === 'chercher') { toile.eclairer(a.touches); toile.signaler(a.touches, 700); ecran.dire(`${a.qui} cherche « ${a.mots} » : ${a.touches.length} fichier${a.touches.length > 1 ? 's' : ''} sur ${a.total}`, true); }
  else { toile.signaler([a.f], 1100); ecran.dire(`${a.qui} ${a.quoi === 'lire' ? 'lit' : 'regarde'} ${fichier(a.f)?.note ?? fichier(a.f)?.nom}`, true); }
});
// ---- les questions à l'humain : une seule carte à la fois, jamais remplacée sous ses yeux ----
sur('proposition', p => { oublier('proposition'); if (p) { questions.push({ genre: 'proposition', ...p }); suivante(); } });
sur('acces', a => { oublier('acces'); if (a) { questions.push({ genre: 'acces', ...a }); suivante(); } });
function oublier(genre) { questions = questions.filter(q => q.genre !== genre); if (carte?.genre === genre) { ranger(); suivante(); } }
function ranger() { clearTimeout(carte?.minuteur); carte = null; $('proposition').hidden = true; etat(); const [a, b] = changements; changements = [[], []]; film.change(a, b); }
let changements = [[], []]; const change = (a, b) => { if (carte) changements[0].push(...a), changements[1].push(...b); else film.change(a, b); }; // rien ne se rejoue sous une question
/** Montre la question suivante. Une proposition ne coupe jamais le film : elle attend la fin. */
function suivante() {
  if (carte || parc.actif) return; const i = questions.findIndex(q => q.genre === 'acces' || !film.enMarche); if (i < 0) return etat(); accords.ceder();
  const q = carte = questions.splice(i, 1)[0]; film.arreter(); let lignes, resume = '', jetes = 0;
  if (q.genre === 'acces') { lignes = q.dossiers.map(d => el('li', {}, el('span'), el('span', { className: 'non', textContent: d }))); q.phrase = `${q.qui} veut ouvrir ${q.plusieurs ? 'les dossiers' : 'le dossier'} «\u00a0${q.nom}\u00a0». Tu veux bien\u00a0?`; }
  else {
    const n = q.gestes.length; jetes = q.gestes.filter(g => g.faire === 'corbeille').length; const copies = q.gestes.filter(g => g.faire === 'copier').length, ranges = n - jetes - copies; if (n > 1) resume = [jetes && `${jetes} à la corbeille`, copies && `${copies} à copier`, ranges && `${ranges} à ranger`].filter(Boolean).join(', ');
    lignes = q.gestes.map(g => { const f = fichier(g.f), lieu = Object.entries(vue.lieux).find(([, l]) => g.vers?.startsWith(l + '/')), d = (lieu ? lieu[0] + g.vers.slice(lieu[1].length) : g.vers)?.split('/') ?? [], pc = d.length > 1 ? d[0] : '', im = el('img', { src: `/api/page?f=${g.f}&p=0&l=160&v=${f?.sig}`, alt: '' }), em = n => { const e = el('em', { textContent: nomPiece(n) }); e.style.setProperty('--c', couleur(n)); return e; };
      // Une copie va dans un dossier, parfois sur un autre disque : l'original ne bouge pas, et ça se lit.
      const copie = () => { const loin = g.vers.startsWith('/Volumes/'), [a = '', ...suite] = (loin ? g.vers.slice(9) : g.vers).split('/'), e = em(loin ? '' : a); if (loin) { e.textContent = a; e.style.setProperty('--c', 'oklch(.42 .07 215)'); } return el('span', { className: 'va' }, 'copie dans ', e, suite.join(' / ')); };
      return el('li', {}, im, el('span', { className: 'non', textContent: g.de.split('/').at(-1) }), el('span', { className: 'fl', textContent: '→' }), g.faire === 'corbeille' ? el('span', { className: 'va', textContent: 'Corbeille' }) : g.faire === 'copier' ? copie() : el('span', { className: 'va' }, em(pc), d.slice(pc ? 1 : 0).join(' / '))); });
    // Ce qui part à la corbeille est toujours annoncé par l'explorateur, quoi que dise l'IA.
    q.phrase = q.dire + (jetes ? ` ${jetes > 1 ? `Attention, ${jetes} fichiers partent` : 'Attention, un fichier part'} à la corbeille.` : '');
  }
  const z = $('proposition'); z.classList.toggle('serre', lignes.length > 8);
  z.replaceChildren(el('p', { className: 'resume' }, el('span', { textContent: resume }), el('b')), el('ul', {}, ...lignes), el('div', {}, el('button', { type: 'button', className: 'oui', textContent: 'Oui', onclick: () => decider(true) }), el('button', { type: 'button', textContent: 'Non', onclick: () => decider(false) }))); z.hidden = false;
  Object.assign(q, { resume, depuis: performance.now(), p: 0, vus: new Set(), pages: [], fige: false }); decouper(); ecran.dire(q.phrase); voix.dire(q.phrase); etat();
}
/** Coupe une longue liste en pages qui tiennent vraiment à l'écran, et les fait défiler seules. */
function decouper() {
  const z = $('proposition'), ul = z.querySelector('ul'), li = [...ul.children], st = getComputedStyle(z), gap = parseFloat(getComputedStyle(ul).rowGap) || 0; ul.style.height = ''; z.querySelector('.resume').hidden = false; for (const x of li) x.hidden = false;
  const place = z.clientHeight - parseFloat(st.paddingTop) - parseFloat(st.paddingBottom) - z.querySelector('.resume').offsetHeight - z.querySelector('div').offsetHeight - 2 * (parseFloat(st.rowGap) || 0), pages = [[]]; let h = 0, haut = 0;
  for (const x of li) { const k = x.offsetHeight; if (pages.at(-1).length && h + gap + k > place) { pages.push([]); h = 0; } h += (pages.at(-1).length ? gap : 0) + k; pages.at(-1).push(x); haut = Math.max(haut, h); }
  if (pages.length > 1) ul.style.height = haut + 'px'; // les boutons ne bougent pas d'une page à l'autre
  carte.pages = pages; carte.vus = new Set(); feuilleter(0, true);
}
function feuilleter(d, neuf = false) {
  const c = carte; if (!c) return; const n = c.pages.length; if (neuf) c.p = 0; else c.p = (c.p + d + n) % n; clearTimeout(c.minuteur); c.pages.forEach((l, i) => l.forEach(x => { x.hidden = i !== c.p; })); c.vus.add(c.p);
  const de = c.pages.slice(0, c.p).flat().length, z = $('proposition').querySelector('.resume'); z.querySelector('b').textContent = n > 1 ? `${de + 1} à ${de + c.pages[c.p].length} sur ${c.pages.flat().length}` : ''; z.hidden = !c.resume && n < 2;
  if (n > 1 && !c.fige) c.minuteur = setTimeout(() => carte === c && feuilleter(1), Math.max(3200, c.pages[c.p].length * 850) / Math.min(film.vitesse, 5)); etat();
}
flux.onerror = () => etat('Éclaireur est fermé. Rouvre l’application.'); flux.onopen = () => etat();

// ---- les mains, en secours ----
$('voix').onclick = () => voix.active ? couperMicro() : allumerMicro();
// Le micro ne tourne jamais dans une fenêtre qu'on ne voit pas.
let absent = false; document.addEventListener('visibilitychange', () => { if (document.hidden) { if (voix.active) { couperMicro(); absent = true; } } else if (absent) { absent = false; souffler('Micro coupé quand la fenêtre était cachée', 9000); } });
$('commandes').onclick = e => { const o = e.target.closest('button')?.dataset.ordre; if (o) tri.actif && o === 'maison' ? tri.faire({ faire: 'finir' }) : ordonner({ ordre: o }); };
let cache; addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && !e.movementX && !e.movementY) return; document.body.classList.add('main'); clearTimeout(cache); cache = setTimeout(() => document.body.classList.remove('main'), 2600); });
$('toile').addEventListener('wheel', e => { e.preventDefault(); const k = e.deltaMode ? 30 : 1; if (e.ctrlKey) deplacer(0, Math.exp(-e.deltaY * .01)); else deplacer(e.deltaY * k, 1, e.deltaX * k); }, { passive: false });
let prise = null; const T = $('toile');
T.onpointerdown = e => { prise = { x: e.clientX, y: e.clientY, bouge: false, e: toile.sous(e.clientX, e.clientY) }; T.setPointerCapture(e.pointerId); };
T.onpointermove = e => { if (!prise) { T.style.cursor = toile.sous(e.clientX, e.clientY) ? 'pointer' : ''; return; } const dx = e.clientX - prise.x, dy = e.clientY - prise.y; if (prise.bouge || Math.hypot(dx, dy) > 5) { prise.bouge = true; prise.x = e.clientX; prise.y = e.clientY; deplacer(-dy, 1, -dx); } };
T.onpointerup = () => { const p = prise; prise = null; if (!p || p.bouge || !p.e) return; if (p.e.vue) ordonner({ ordre: 'bascule' }); else if (p.e.place !== undefined) ordonner({ ordre: 'numero', n: (film.plans[film.i].page ?? 0) * film.plans[film.i].parPage + p.e.place + 1 }); else if (p.e.feuille) montrerFichier(p.e.feuille.f.id); else ordonner({ ordre: 'piece', piece: p.e.piece.nom }); };
addEventListener('keydown', e => { if (e.target.closest?.('button') && (e.key === ' ' || e.key === 'Enter')) return; if (e.metaKey || e.altKey) return; if (accords.la) { if (e.key === 'Escape') { e.preventDefault(); accords.fermer(); } return; } const o = { ' ': 'bascule', ArrowLeft: 'precedent', ArrowRight: 'suivant', ArrowUp: 'haut', ArrowDown: 'bas', '+': 'grand', '=': 'grand', '-': 'petit', Escape: carte || parc.actif && parc.v.question ? 'non' : tri.actif ? 'fin' : 'maison', Backspace: 'maison' }[e.key]; if (parc.actif && ['Escape', 'Backspace'].includes(e.key) && o !== 'non') { e.preventDefault(); return parc.faire({ faire: 'reviens' }); } if (o) { e.preventDefault(); o === 'fin' ? tri.faire({ faire: 'finir' }) : ordonner({ ordre: o }); } });
toile.surMode = () => document.body.classList.toggle('numerote', ['choix', 'rang', 'piece'].includes(toile.mode.quoi) && (toile.mode.quoi !== 'rang' || toile.mode.ids.length > 1));
toile.surTaille = () => { tenir($('dit'), $('dit')); if (carte) decouper(); if (tri.actif) tri.decouper(); if (parc.actif) parc.redessiner(); const p = film.plans[film.i]; if (toile.vues.size && p && ['lecture', 'face'].includes(p.type)) { const pause = film.pause; film.jouer(film.i, film.k); if (pause) film.arreter(); } else if (p?.type === 'rang' && toile.mode.quoi === 'rang') ecran.legendes(toile.places, p.fichiers); else if (p?.type === 'choix' && toile.mode.quoi === 'choix') { const a = p.page * p.parPage; ecran.numeros(toile.places, p.entrees.slice(a, a + p.parPage), a); } else film.poserPreuves?.(); };
etat();

/** Pour les essais : dire une phrase comme au micro, et lire ce qui est à l'écran. */
window.eclaireur = { get envois() { return envois; }, entendre, appel, ordonner, toile, film, voix, memoire, tri, parc, etat: () => { const v = vueActive(); return { plan: film.i, type: film.plans[film.i]?.type ?? null, arret: film.k, etat: film.etat, pause: film.pause, mode: toile.mode.quoi, dit: $('dit').textContent, vues: [...toile.vues.values()].map(x => ({ f: x.f.nom, page: x.pageAuCentre(), s: Math.round(x.cam.s), traits: x.traits.length, avance: x.avance })), media: mediaLa() ? { t: $('media').currentTime, d: $('media').duration, muet: $('media').muted, pause: $('media').paused } : null, page: v?.pageAuCentre() ?? null, s: v ? Math.round(v.cam.s) : null, y: v?.cam.y ?? null }; } };
document.documentElement.dataset.pret = '1';
