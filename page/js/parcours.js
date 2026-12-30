// L'écran du parcours : les disques, les dossiers, les informations, comme avec le Finder, mais à la voix. Tout ce qui est dit ici reste ici.
import { comprendre, nu, avecZoom } from './ordres.js';
import { comprendreParcours, PHRASES_MAC, PHRASES_FICHIER } from './ordres-mac.js';
import { libre, secours } from './libre.js';
import { sure } from './mots-surs.js';
import { octets, quand } from './tailles.js';
const $ = id => document.getElementById(id), borne = (x, a, b) => Math.max(a, Math.min(b, x));
/** Les ordres de lecture qui gardent leur sens ici : tout le temps, ou devant un fichier ouvert. */
const TOUJOURS = new Set(['micro', 'muet', 'son']), LIRE = new Set(['pause', 'reprise', 'debut', 'encore', 'grand', 'petit', 'entier', 'cote', 'haut', 'bas', 'page', 'page+', 'page-', 'vite', 'lent', 'avancer', 'aller', 'bascule']), ZOOM = new Set(['grand', 'petit', 'entier', 'cote']);
/** Ce que l'écran règle seul ou qui n'a qu'un sens. Tout autre geste est relu en entier par le moteur, qui connaît les fichiers et les dossiers voisins. */
const SIMPLES = new Set(['finir', 'page', 'reviens', 'remonte', 'stop', 'coller', 'lacher', 'vider', 'ejecter', 'compresser', 'deballer', 'etiqueter', 'alias', 'caches', 'reglages', 'donner', 'recents', 'gros', 'disques', 'ouvrir', 'finder', 'voisin', 'annuler', 'remettre', 'repondre', 'trier', 'chercher']), CORRIGE = /^(?:(?:ah|oh|euh|heu|mais|en fait) )*(?:non|plutot|pas|attends|pardon)\b/;
const RAPPEL = { question: 'Dis « Ana, oui » ou « non »', travail: 'Dis « stop » pour arrêter', porte: 'Va au bon endroit, puis dis « Ana, colle ici »', disques: 'Dis un numéro, ou « Ana » et un nom', dossier: 'Dis un numéro, « reviens » ou « les plus récents d’abord »', cherche: 'Dis un numéro ou « reviens »', corbeille: 'Dis « Ana, remets le 2 » ou « Ana, vide la corbeille »', infos: 'Dis « reviens », « Ana, copie-le » ou « Ana, renomme-le en… »', fichier: 'Dis « suivant », « infos » ou « reviens »', ferme: 'Dis « ouvre les réglages d’accès » ou « reviens »' };
const AIDE = { question: 'Dis « Ana, oui » ou « non ».', travail: 'Je travaille. Dis « stop » pour arrêter.', porte: 'Entre dans le bon dossier, puis dis « Ana, colle ici », ou « lâche ».', disques: 'Dis un numéro, « cherche … », « mes fichiers récents » ou « j’ai fini ».', dossier: 'Dis un numéro, « infos du 2 », « Ana, copie le 2 », « les plus gros d’abord », « reviens » ou « j’ai fini ».', cherche: 'Dis un numéro, « les plus récents d’abord », « reviens » ou « j’ai fini ».', corbeille: 'Dis « Ana, remets le 2 », « Ana, vide la corbeille » ou « reviens ».', infos: 'Dis « Ana, copie-le », « Ana, renomme-le en… », « Ana, à la corbeille » ou « reviens ».', fichier: 'Dis « suivant », « infos », « reviens », « Ana, copie-le » ou « Ana, à la corbeille ».', ferme: 'Dis « ouvre les réglages d’accès » ou « reviens ».' };

/** La dictée ne rend parfois qu'un bout de la phrase. « Grand », devant une photo, c'est « plus grand » ; « page » tout seul n'est pas une recherche. */
const RACCOURCIS = { grand: 'plus grand', petit: 'plus petit', haut: 'plus haut', bas: 'plus bas' }, DEBUT = /^(?:(?:la |les )?pages?|plus|moins|va(?: dans)?|(?:ouvre|montre|cherche|trouve|retrouve|affiche)(?: moi)?(?: les?| la| l| mes| mon| ma)?|trie(?: par)?|les?|la|mes|mon|ma)$/;

export class EcranParcours {
  constructor(o) { this.venues = new Map(); this.prises = new Set(); Object.assign(this, o); this.v = null; this.page = 0; this.pages = 1; this.lignes = []; }
  get actif() { return !!this.v; }
  get moment() { const v = this.v; return v.question ? 'question' : v.travail ? 'travail' : v.refus ? 'ferme' : v.porte && ['dossier', 'disques'].includes(v.etape) ? 'porte' : v.etape; }
  get rappel() { return RAPPEL[this.moment]; }
  /** Où en est l'écran, pour savoir ce qui peut se dire sans « Ana ». */
  get contexte() { const v = this.v; return { etape: v.etape, n: 99, question: !!v.question, fort: !!v.question?.fort, travail: !!v.travail, porte: !!v.porte, lequel: Date.now() - (v.lequel ?? 0) < 20000 }; }
  /** Les mots que la dictée doit savoir écrire : les ordres d'ici, et les noms à l'écran. */
  get mots() { return [...(this.v?.etape === 'fichier' ? PHRASES_FICHIER : []), ...PHRASES_MAC, ...this.visibles.map(l => l.nom)].slice(0, 100); }
  get visibles() { return this.v?.etape === 'disques' ? this.lignes : this.lignes.slice(this.page * this.par, (this.page + 1) * this.par); }

  recevoir(v) {
    const a = this.v; if (!v.etape) return a && this.sortir(v); const depart = v.etape === 'fichier' ? this.vignette(v.f) : null; if (v.meme) v.lignes = this.lignes; if (v.lignes) this.lignes = v.lignes; v.lignes = undefined;
    const lieu = x => x && [x.etape, x.titre, ...x.chemin, x.i ?? x.fiche?.i ?? ''].join('|'), neuf = lieu(v) !== lieu(a), endroit = x => x && ['infos', 'fichier'].includes(x.etape); this.v = v;
    if (!a) this.entrer(); if (neuf && !endroit(v) && !endroit(a) || JSON.stringify(v.tri) !== JSON.stringify(a?.tri)) this.page = 0; if (v.question?.id !== a?.question?.id) this.depuis = performance.now();
    if (v.etape === 'fichier' && !v.question) { $('parcours').hidden = true; if (neuf || !this.film.plans.length) { this.ouvrir(v); this.toile.depart = depart; } else if (v.dit && v.dit !== a?.dit) this.parler(v.dit); }
    else { if (this.film.plans.length) this.vider(); this.dessiner(); if (!v.discret && (neuf || v.dit !== a?.dit || v.question?.id !== a?.question?.id)) this.parler(v.dit); else this.ecran.dire(v.dit); }
    this.boutons(); this.etat(); if (neuf) this.voix.apprendre(this.mots);
  }
  /** Où se trouve à l'écran la vignette d'un fichier : c'est d'elle qu'il s'ouvre. */
  vignette(f) {
    const z = $('parcours'), k = [this.vise - 1, this.lignes.findIndex(l => l.nom === f.nom)].find(k => this.lignes[k]?.nom === f.nom); this.vise = null; if (z.hidden || k === undefined || !this.plage) return null;
    const r = z.querySelectorAll('li')[k + 1 - this.plage[0]]?.querySelector('.apercu')?.getBoundingClientRect(), c = this.toile.c.getBoundingClientRect(); return r?.width ? { x: r.x + r.width / 2 - c.x, y: r.y + r.height / 2 - c.y, w: r.width } : null;
  }
  entrer() { const f = this.film; this.toile.nue = true; this.avant ??= f.plans.length ? { plans: f.plans.slice(), i: Math.max(0, f.i), id: f.id, qui: f.qui } : null; document.body.classList.add('parcours'); $('idees').hidden = false; this.toile.taille(); this.vider(); this.ecran.lieu({}); this.debut(); }
  sortir(v) { this.v = null; this.lignes = []; document.body.classList.remove('parcours'); $('idees').hidden = $('parcours').hidden = true; $('parcours').replaceChildren(); this.vider(); this.toile.nue = false; this.toile.taille(); const a = this.avant; this.avant = null; this.fin(v.dit, a); this.parler(v.dit); this.etat(); }
  vider() { const f = this.film; f.couper(); f.plans = []; f.i = -1; f.pause = false; f.etat = 'vide'; $('chapitres').replaceChildren(); this.ecran.effacer(); this.toile.maison(); }
  parler(t) { if (!t) return; this.ecran.dire(t); this.voix.dire(t.replace(/ ?Dis « .*$/, '')); }
  /** Le nom de l'endroit, en haut de la bande. */
  lieu() { const v = this.v; return v.etape === 'fichier' ? [v.f.nom, v.sur > 1 ? `${v.rang} sur ${v.sur}` : ''] : v.etape === 'disques' ? ['Mon Mac', v.complet ? 'rien de ce que tu regardes ici ne part à une IA' : 'certains dossiers restent fermés, dis « donne tous les accès »'] : v.etape === 'infos' ? ['Informations', v.fiche.nom] : v.chemin.length ? [v.titre, v.chemin.slice(0, -1).join(' › ')] : [v.titre, '']; }
  ecrireLieu() { const [a, b] = this.lieu(); $('couleur').textContent = a; $('nom').textContent = b; }

  /** Un fichier, en grand, avec le même écran que pour les papiers du dossier ouvert. */
  ouvrir(v) { const { toile, film } = this; toile.feuilles.get(v.f.id) || toile.fichier(v.f, true); toile.disposer(); this.vider(); film.charger({ id: 0, plans: [{ type: 'lecture', f: v.f.id, arrets: [], titre: v.f.nom, dire: v.dit ?? '' }] }); this.ecrireLieu(); }

  // ---- dessiner ----
  dessiner() {
    const v = this.v; if (!v || v.etape === 'fichier' && !v.question) return; const z = $('parcours'); z.hidden = false; this.prises.clear(); this.ecrireLieu(); z.className = v.question ? 'question' : v.refus ? 'ferme' : v.etape;
    if (v.question) return this.question(v.question); if (v.refus) return this.ferme(); if (v.etape === 'disques') return this.disques(); if (v.etape === 'infos') return this.infos(v.fiche); this.liste();
  }
  bouton(l, n, ...quoi) { return this.el('button', { type: 'button', onclick: () => this.faire({ faire: 'entrer', places: [n] }) }, this.pastille(n), ...quoi); }
  barre(total, libre) { const pris = total ? borne((total - libre) / total, 0, 1) : 0, b = this.el('i', { className: libre / total < .1 ? 'jauge plein' : 'jauge' }, this.el('b')); b.style.setProperty('--k', pris.toFixed(4)); return b; }
  disques() {
    const { el } = this, d = this.lignes.filter(l => l.total !== undefined), r = this.lignes.filter(l => l.total === undefined), S = { mac: 'Disque du Mac', interne: 'Disque interne', externe: 'Disque branché', cle: 'Clé ou carte', image: 'Image disque', reseau: 'Disque du réseau' };
    $('parcours').replaceChildren(el('ol', { className: 'disques' }, ...d.map((l, k) => el('li', {}, this.bouton(l, k + 1, el('span', { className: 'nom' }, el('b', { textContent: l.nom }), el('span', { textContent: S[l.genre] + (l.lecture ? ', lecture seule' : '') })), el('span', { className: 'place' }, this.barre(l.total, l.libre), el('span', {}, el('b', { textContent: octets(l.libre) }), ` libres sur ${octets(l.total)}`)))))), el('ol', { className: 'lieux' }, ...r.map((l, k) => el('li', {}, this.bouton(l, d.length + k + 1, el('span', { textContent: l.nom }))))));
    const z = $('parcours'); this.par = this.lignes.length || 1; this.pages = 1; this.plage = [1, this.lignes.length]; z.classList.remove('serre'); if (z.scrollHeight <= z.clientHeight + 1) { this.page = 0; return; } z.classList.add('serre'); if (z.scrollHeight <= z.clientHeight + 1) { this.page = 0; return; }
    // Trop de disques pour l'écran : ils se feuillettent, comme une liste.
    const li = [...z.querySelectorAll('li')], st = getComputedStyle(z), h = z.clientHeight - parseFloat(st.paddingTop) - parseFloat(st.paddingBottom), R = li.map(e => e.getBoundingClientRect()), groupes = [[]]; let haut = R[0].top;
    li.forEach((e, i) => { if (R[i].bottom - haut > h && groupes.at(-1).length) { groupes.push([]); haut = R[i].top; } groupes.at(-1).push(i); }); this.pages = groupes.length; this.page = borne(this.page, 0, this.pages - 1); const g = groupes[this.page]; this.plage = [g[0] + 1, g.at(-1) + 1]; li.forEach((e, i) => { if (!g.includes(i)) e.remove(); }); for (const ol of z.querySelectorAll('ol')) if (!ol.childElementCount) ol.remove();
  }
  /** L'image d'un élément : son aperçu, ou une feuille avec son genre, ou un dossier. */
  image(l, grande = false) {
    const x = this.el('span', { className: l.d ? 'apercu dossier' : 'apercu' }); if (l.d) return x; const ext = /\.([^. ]{1,5})$/.exec(l.nom)?.[1] ?? ''; x.dataset.e = ext.toUpperCase();
    if (!l.l && l.img !== false) { // Une vignette déjà venue resert telle quelle : sans cela, toutes redeviennent blanches un instant à chaque geste.
      const src = `/api/vignette?i=${l.i}&l=${grande ? 480 : 160}&v=${l.sig ?? ''}`, deja = !this.prises.has(src) && this.venues.get(src); this.prises.add(src); if (deja) { x.classList.add('la'); x.append(deja); return x; }
      const im = this.el('img', { alt: '', loading: 'lazy', onload: () => { im.onload = null; x.classList.add('la'); this.venues.delete(src); this.venues.set(src, im); if (this.venues.size > 90) this.venues.delete(this.venues.keys().next().value); }, onerror: () => im.remove() }); im.src = src; x.append(im); }
    return x;
  }
  detail(l) { const par = this.v.tri.par, t = l.t === null ? (par === 'taille' ? 'je pèse…' : '') : octets(l.t) + (l.p ? ' au moins' : ''); return [l.g, t, quand(l.m, { court: true }), l.l ? 'resté en ligne' : '', l.v ? 'verrouillé' : '', l.k ? 'caché' : ''].filter(Boolean); }
  liste() {
    const { el } = this, v = this.v, z = $('parcours'), l = this.lignes, W = innerWidth, st = getComputedStyle(z), h = z.clientHeight - parseFloat(st.paddingTop) - parseFloat(st.paddingBottom);
    if (!l.length) { this.pages = 1; this.par = 1; this.plage = [0, 0]; z.replaceChildren(el('p', { className: 'rien', textContent: v.dit || 'Rien ici' })); return; }
    const photos = v.tri.par !== 'taille' && l.length > 3 && l.filter(x => x.g === 'image' || x.g === 'vidéo').length / l.length >= .7;
    let cols, rangs; if (photos) { cols = Math.max(2, Math.min(l.length, Math.floor((z.clientWidth - 80) / (l.length > 12 ? 215 : 280)))); rangs = Math.max(1, Math.min(Math.ceil(l.length / cols), Math.floor(h / 200))); } else { const tient = Math.max(3, Math.floor(h / 62)); cols = l.length > tient && W >= 1000 ? 2 : 1; rangs = Math.min(tient, Math.ceil(l.length / cols)); }
    this.par = cols * rangs; this.pages = Math.ceil(l.length / this.par); this.page = borne(this.page, 0, this.pages - 1); const a = this.page * this.par; this.plage = [a + 1, Math.min(l.length, a + this.par)]; const plus = Math.max(1, ...l.map(x => x.t ?? 0)), taille = v.tri.par === 'taille';
    z.classList.toggle('photos', photos); z.style.setProperty('--c', cols); z.style.setProperty('--r', rangs); z.style.setProperty('--l', `${Math.floor(borne((h - (rangs - 1) * 6) / rangs, 52, photos ? 420 : 84))}px`);
    z.replaceChildren(el('ol', { className: 'elements' }, ...l.slice(a, a + this.par).map((x, k) => { const d = this.detail(x), e = el('li', { className: x.k ? 'cache' : '' }, this.bouton(x, a + k + 1, this.image(x, photos), el('span', { className: 'nom' }, el('b', {}, ...(x.e ?? []).map(t => { const p = el('i', { className: 'etiq', title: t.nom }); p.dataset.c = t.c; return p; }), x.nom), el('span', { textContent: [...d.filter((_, i) => !(taille && i === 1)), x.ou].filter(Boolean).join(' · ') })), taille && !photos ? el('span', { className: 'poids', textContent: d[1] ?? '' }) : null)); if (taille) e.style.setProperty('--p', ((x.t ?? 0) / plus).toFixed(4)); return e; })));
  }
  infos(f) {
    const { el } = this; $('parcours').replaceChildren(f.disque ? el('div', { className: 'grand rond' }, (() => { const r = el('i', { className: 'anneau' }); r.style.setProperty('--k', borne((f.disque.total - f.disque.libre) / f.disque.total, 0, 1).toFixed(4)); return r; })(), el('p', {}, el('b', { textContent: octets(f.disque.libre) }), 'libres')) : el('div', { className: 'grand' }, this.image({ ...f, img: f.img }, true)), el('div', { className: 'fiche' }, el('h2', { textContent: f.nom }), el('dl', {}, ...f.lignes.flatMap(([n, t]) => [el('dt', { textContent: n }), el('dd', { textContent: t })]))));
  }
  question(q) {
    const { el } = this, z = $('parcours'); z.classList.toggle('fort', !!q.fort); const li = q.lignes.map(l => el('li', {}, this.image({ ...l, img: l.i ? l.img !== false : false }), el('b', { textContent: l.nom }), l.vers ? el('span', { className: 'fl', textContent: '→' }) : null, l.vers ? el('b', { className: 'vers', textContent: l.vers }) : null)), ul = el('ul', {}, ...li), reste = el('p', { className: 'reste' }); z.replaceChildren(ul, reste);
    let k = li.length; const compter = () => { const n = q.total - k; reste.textContent = n > 0 ? `et ${n.toLocaleString('fr-FR')} autre${n > 1 ? 's' : ''}` : ''; }; compter(); while (k > 1 && z.scrollHeight > z.clientHeight + 1) { li[--k].remove(); compter(); }
  }
  ferme() {
    const { el } = this; $('parcours').replaceChildren(el('div', {}, el('h2', { textContent: 'Le Mac garde cet endroit fermé' }), el('p', { textContent: 'Pour voir les mêmes choses que le Finder, Éclaireur a besoin de l’accès complet au disque. Toi seul peux le donner, une fois pour toutes :' }), el('ol', {}, el('li', {}, 'Dis ', el('b', { textContent: '« ouvre les réglages d’accès »' })), el('li', {}, 'Dans la liste, allume ', el('b', { textContent: 'Éclaireur' })), el('li', {}, 'Le Mac propose de relancer Éclaireur : accepte'))));
  }

  /** Les réponses possibles, dans la bande : elles se disent, et se cliquent si le micro est coupé. */
  boutons() {
    const { el } = this, v = this.v, z = $('idees'), b = (t, o, classe = 'mot') => el('button', { type: 'button', className: classe, textContent: t, onclick: () => this.faire(o) }), rang = t => el('span', { className: 'rang', textContent: t }), m = this.moment, fini = b('j’ai fini', { faire: 'finir' });
    if (m === 'question') return z.replaceChildren(b(v.question.fort ? 'Oui, effacer' : 'Oui', { faire: 'repondre', oui: true }, v.question.fort ? 'oui fort' : 'oui'), b('Non', { faire: 'repondre', oui: false }, ''));
    if (m === 'travail') { const w = v.travail, k = w.total ? borne(w.fait / w.total, 0, 1) : 0, j = el('i', { className: 'jauge avance' }, el('b')); j.style.setProperty('--k', k.toFixed(4)); return z.replaceChildren(j, el('span', { className: 'rang', textContent: !w.total ? '' : w.unite === 'octets' ? `${octets(w.fait)} sur ${octets(w.total)}` : `${w.fait} sur ${w.total}` }), b('stop', { faire: 'stop' })); }
    const geste = [b('copie-le', { faire: 'copier' }, 'mot plus'), b('déplace-le', { faire: 'deplacer' }, 'mot plus'), b('à la corbeille', { faire: 'corbeille' }, 'mot plus')], retour = b('reviens', { faire: 'reviens' }), l = m === 'ferme' ? [b('Ouvrir les réglages', { faire: 'reglages', quoi: 'acces' }, 'oui'), retour, fini]
      : v.etape === 'disques' ? [b('mes fichiers récents', { faire: 'recents' }), fini] : v.etape === 'corbeille' ? [this.lignes.length ? b('vide la corbeille', { faire: 'vider' }) : null, retour, fini] : v.etape === 'fichier' ? [retour, v.rang > 1 ? b('précédent', { faire: 'voisin', d: -1 }) : null, v.rang < v.sur ? b('suivant', { faire: 'voisin', d: 1 }) : null, b('infos', { faire: 'infos' }), ...geste]
      : v.etape === 'infos' ? [retour, ...(v.fiche.disque ? [this.lignes.find(x => x.i === v.fiche.i)?.genre === 'mac' ? b('ouvre les réglages', { faire: 'reglages', quoi: 'stockage' }) : b('éjecte', { faire: 'ejecter', ns: [v.fiche.i] })] : geste)] : [retour, b(v.tri.par === 'date' ? 'par ordre alphabétique' : 'les plus récents', { faire: 'trier', par: v.tri.par === 'date' ? 'nom' : 'date' }), b('les plus gros', { faire: 'trier', par: 'taille' }, 'mot plus'), v.etape === 'dossier' ? b('infos', { faire: 'infos' }, 'mot plus') : null, fini];
    if (v.porte && v.etape !== 'corbeille') l.unshift(...(v.etape === 'dossier' && m !== 'ferme' ? [b('colle ici', { faire: 'coller' }, 'oui')] : []), b(`lâche ${v.porte.nom}`, { faire: 'lacher' }));
    if (this.pages > 1 && !['infos', 'fichier'].includes(v.etape)) { const n = this.lignes.length; l.push(b('la suite', { faire: 'page', d: 1 }), rang(`${this.plage[0]} à ${this.plage[1]} sur ${(v.total > n ? v.total : n).toLocaleString('fr-FR')}`)); } z.replaceChildren(...l.filter(Boolean)); this.serrer();
  }
  /** Sur une petite fenêtre, les boutons les moins utiles s'effacent : ils se disent toujours. */
  serrer() { const z = $('idees'); for (const x of [...z.querySelectorAll('.plus')].reverse()) { if (z.scrollWidth <= z.clientWidth + 1) break; x.remove(); } }
  redessiner() { this.dessiner(); this.boutons(); if (this.v.etape === 'fichier') this.ecrireLieu(); }

  // ---- ce que l'humain dit ----
  /** Un ordre après l'autre : le suivant attend que le précédent soit fini, une seconde et demie au plus. « Stop », « annule » et « non » passent toujours. */
  async entendre(phrase, pres = false) {
    if (this.encours && !this.v?.travail && !/^(?:stop|arrete|pause|annule|non|silence|tais|coupe)\b/.test(nu(phrase))) await Promise.race([this.encours, new Promise(ok => setTimeout(ok, 1500))]); if (!this.v) return;
    const p = this.encours = Promise.resolve(this.obeir(phrase, pres)).catch(() => {}).finally(() => { if (this.encours === p) this.encours = null; }); return p;
  }
  obeir(phrase, pres = false) {
    const seul = nu(phrase); if (seul.length < 2 && !/\d/.test(seul)) return; if (this.v.etape === 'fichier' && !this.v.question) phrase = RACCOURCIS[seul] ?? phrase; else if (!this.v.question && !this.v.travail && ['grand', 'petit'].includes(seul)) return this.aider('Je n’ai eu qu’un bout de ta phrase. Redis-la en entier.');
    const v = this.v, zip = v.etape === 'fichier' && !$('contenu').hidden, num = zip ? this.numerotes() : null, lire = comprendre(phrase, { numeros: num?.n ?? 0, photo: v.etape === 'fichier' && !v.question && !zip && !this.mediaLa(), media: this.mediaLa(), zip });
    // « Ouvre la 2 et zoome » : le zoom se fait ici, une fois la photo là ; le reste est lu à part.
    const deux = !lire && !v.question && !v.travail && !this.mediaSonne() ? avecZoom(phrase) : null; if (deux) return this.zoomerEtFaire(deux);
    // Un zoom mal compris ne ferme jamais la photo et ne lance jamais une recherche.
    if (!lire && !v.question && !v.travail && /^(?:de ?)?zoom/.test(seul)) return this.aider(v.etape === 'fichier' ? 'Dis « zoome », « zoome trois fois », « zoome à fond » ou « dézoome ».' : 'Ouvre d’abord une photo ou un papier, puis dis « zoome ».');
    // Une vidéo qui parle ne doit rien déplacer ni rien jeter.
    if (this.mediaSonne()) return lire && (LIRE.has(lire.ordre) || TOUJOURS.has(lire.ordre)) ? this.ordonner(lire, true) : this.souffler('Pendant le son, je n’écoute que « stop » et « coupe le son »', 4000);
    const suivre = () => { this.souffler(`« ${phrase} »`, 1600); return this.ordonner(lire, true); }; if (lire && TOUJOURS.has(lire.ordre)) return suivre();
    const o = comprendreParcours(phrase, { etape: v.etape, n: num?.n ?? Math.max(this.lignes.length, v.etape === 'disques' ? 0 : v.total ?? 0), question: !!v.question, fort: !!v.question?.fort, porte: !!v.porte, noms: this.lignes.map(l => l.nom) });
    if (v.etape === 'fichier' && !v.question && !v.travail && lire && (LIRE.has(lire.ordre) || zip && ['numero', 'deballer'].includes(lire.ordre)) && (!o || ['stop', 'entrer', 'aller'].includes(o.faire))) return suivre();
    if (v.etape === 'fichier' && o?.faire === 'reviens' && this.film.i > 0) return suivre(); // un fichier sorti d'un ZIP : on revient au ZIP
    if (DEBUT.test(seul) && !v.question && !v.travail && (!o || o.faire === 'aller' && !this.lignes.some(l => nu(l.nom) === seul))) return this.aider('Je n’ai eu que le début de ta phrase. Redis-la en entier.');
    if (v.question && !o && CORRIGE.test(seul)) return this.demander(phrase, () => this.aider(), true); // « non, la 3 » : la question est refaite
    if (!v.question && !v.travail && (!(o && (SIMPLES.has(o.faire) || o.faire === 'entrer' && o.places)) || /\b(?:et|puis|apres|ensuite|pardon|non|enfin)\b/.test(seul) && seul.split(' ').length > 3)) return this.demander(phrase, () => this.suite(phrase, o, lire, pres)); return this.suite(phrase, o, lire, pres);
  }
  async zoomerEtFaire({ avant, zoom, apres }) {
    if (avant) { await this.obeir(avant); for (let i = 0; i < 40 && !(this.v?.etape === 'fichier' && this.toile.vues.size); i++) await new Promise(r => setTimeout(r, 80)); await new Promise(r => setTimeout(r, 350)); }
    if (this.v?.etape !== 'fichier') return avant ? undefined : this.aider('Ouvre d’abord une photo ou un papier, puis dis « zoome ».'); await this.ordonner(zoom, true); if (apres) { await new Promise(r => setTimeout(r, 700)); return this.obeir(apres); }
  }
  /** Demande au moteur de lire la phrase entière. S'il n'y voit aucun geste, « sinon » reprend la main. */
  async demander(phrase, sinon, corrige) {
    const r = await this.poster('/api/parcours', { faire: 'demande', texte: phrase, corrige, vus: this.lignes.map(l => l.i) }); if (r.passe && r.rien && this.v) { const l = libre(phrase); return this.librement(phrase, l.faire === 'chercher' && !l.question ? { faire: 'aide', quoi: '' } : l); } // il parle, il ne cherche rien
    if (r.passe) return this.v && sinon(); this.souffler(`« ${phrase} »`, 1600); if (r.dit || r.erreur) this.parler(r.dit ?? r.erreur); this.etat(); if (r.doute) this.guider(phrase);
  }
  suite(phrase, o, lire, pres) {
    const v = this.v; if (!o && !v.question && !v.travail && lire && ZOOM.has(lire.ordre) && v.etape !== 'fichier') return this.aider('Ouvre d’abord une photo ou un papier, puis dis « zoome ».');
    if (!o) return v.question || v.travail ? this.aider() : this.librement(phrase, undefined, pres); this.souffler(`« ${phrase} »`, 1600);
    // « Cherche mes dernières photos » : la phrase entière en dit plus que ses seuls mots.
    if (o.faire === 'chercher' && !o.etiquette) { const l = libre(phrase); if (o.dans) o.repli = l.faire === 'chercher' ? l : undefined; else if (l.faire !== 'aide') return this.faire(l.faire === 'chercher' && !o.partout ? { ...l, ici: true } : l); }
    if (o.faire === 'entrer' && v.etape === 'disques' && /derni/i.test(phrase)) { const l = libre(phrase); if (l.faire !== 'aide') return this.faire(l); } // « le dernier fichier » n'est pas le dernier de la liste des disques
    if (o.faire === 'infos' && o.nomme || o.faire === 'trier' && v.etape === 'disques') { const l = libre(phrase); if (l.faire !== 'aide') { if (o.faire === 'trier') return this.faire(l); o.repli = l; } } return this.faire(o, phrase);
  }
  /** Une phrase dite comme elle vient : elle montre toujours quelque chose, ou dit en grand ce qui manque. */
  librement(phrase, l = libre(phrase), pres = false) {
    if (pres && l.faire === 'aide' && l.quoi !== 'bonjour' && phrase.trim().split(/\s+/).length < 4) return this.souffler('J’ai cru m’entendre parler. Redis-le.', 4000); // un reste de la voix d'Ana, pas une demande
    if (l.faire !== 'aide') { this.souffler(`« ${phrase} »`, 1600); return this.faire(l); } const t = secours(phrase, l.quoi); if (l.quoi === 'bonjour') this.parler(t); else this.ecran.dire(t); this.guider(phrase);
  }
  aider(t = AIDE[this.moment]) { this.souffler(t, 7000); }
  /** Le nom d'un dossier à l'écran, pour que la phrase donnée en exemple marche telle quelle. */
  get exemple() { return this.lignes.find(l => l.d && /^\p{L}{4,14}$/u.test(l.nom))?.nom ?? 'Documents'; }
  /** Mal compris : la phrase sûre du geste qu'on devine, sinon l'aide de l'endroit. */
  guider(phrase) { this.aider(sure(phrase, this.moment, this.exemple) || AIDE[this.moment]); }
  /** Les touches et les boutons du haut, quand la souris sert de secours. Rend faux si l'ordre garde son sens habituel. */
  ordre(o) {
    const f = this.v.etape === 'fichier' && !this.v.question; if (o === 'non') return this.faire({ faire: 'repondre', oui: false }); if (['maison', 'choisir', 'cadenas', 'piece', 'fichier', 'trier', 'chapitre', 'oui', 'preciser', 'choix'].includes(o)) return o === 'maison' ? this.faire({ faire: 'finir' }) : this.aider(); if (o === 'annuler') return this.faire({ faire: 'annuler' });
    if (o === 'app' || o === 'finder') return this.faire({ faire: o === 'app' ? 'ouvrir' : 'finder' }); if (o === 'precedent' || o === 'suivant') { const d = o === 'suivant' ? 1 : -1; return this.faire(f ? { faire: 'voisin', d } : { faire: 'page', d }); } if (f) return false;
    return ['bas', 'page+'].includes(o) ? this.faire({ faire: 'page', d: 1 }) : ['haut', 'page-'].includes(o) ? this.faire({ faire: 'page', d: -1 }) : TOUJOURS.has(o) || o === 'vite' || o === 'lent' ? false : undefined;
  }
  async faire(o, phrase) {
    const v = this.v; if (!v) return; o = { ...o };
    if (o.faire === 'page') { if (['infos', 'fichier'].includes(v.etape) || v.question) return this.aider(); const p = o.p ? (o.p < 0 ? this.pages - 1 : o.p - 1) : this.page + o.d; if (p < 0 || p >= this.pages) return this.aider(this.pages < 2 ? 'Tout est à l’écran.' : o.p ? `Il n’y a que ${this.pages} pages.` : o.d > 0 ? 'C’était la dernière page.' : 'C’est la première page.'); this.page = p; this.redessiner(); this.voix.apprendre(this.mots); return this.etat(); }
    if (o.faire === 'repondre') { if (!v.question) return; if (o.oui && performance.now() - this.depuis < 900) return this.aider('Je viens de poser la question. Oui ou non ?'); o.id = v.question.id; }
    const n = this.lignes.length, i = k => this.lignes[k - 1]?.i; if (o.tout && n && ['copier', 'deplacer', 'corbeille', 'compresser', 'etiqueter', 'alias', 'remettre'].includes(o.faire) && ['dossier', 'cherche', 'corbeille'].includes(v.etape)) delete o.places; else delete o.tout; /* le moteur prend tout le dossier, même ce que l'écran n'a pas reçu */ if (o.places || o.vers?.place) { if (['infos', 'fichier'].includes(v.etape)) return this.aider('Dis d’abord « reviens », puis le numéro.'); if ((o.places ?? []).some(k => !i(k)) || o.vers?.place && !i(o.vers.place)) return this.aider(n && v.total > n ? `Je n’en montre que ${n.toLocaleString('fr-FR')} sur ${v.total.toLocaleString('fr-FR')}. Cherche-le par son nom.` : n ? `Il n’y en a que ${n}.` : 'Il n’y a rien ici.'); }
    if (o.places) { if (['entrer', 'infos', 'renommer', 'deballer', 'ouvrir', 'finder', 'ejecter', 'donner'].includes(o.faire) && o.places.length > 1) return this.aider('Un seul à la fois. Lequel ?'); o.ns = o.places.map(i); this.vise = o.places[0]; delete o.places; } if (o.vers?.place) o.vers = { i: i(o.vers.place) };
    const r = await this.poster('/api/parcours', o); if (r.redire) return this.obeir(r.redire); /* « supprime », « lequel ? », « le 2 » : la phrase entière */ if (r.rien) { if (v.etape === 'fichier') return this.ordonner({ ordre: 'pause' }, true); return this.aider('Dis « j’ai fini » pour sortir.'); }
    if (r.inconnu) { const l = phrase && libre(phrase); if (l && l.faire !== 'aide' && !(l.faire === 'aller' && l.vers === o.vers)) return this.faire(l); return this.parler(`Je ne vois pas « ${o.vers} » ici. Dis un numéro, ou « cherche ${o.vers} ».`); } if (r.dit || r.erreur) this.parler(r.dit ?? r.erreur); this.etat();
  }
}
