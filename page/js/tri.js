// L'écran du tri : d'abord des paquets numérotés, puis un fichier à la fois. Tout ce qui est dit ici reste ici.
import { comprendre, comprendreTri, LIRE_TRI as LIRE } from './ordres.js';
import { teinte } from './toile.js';
const $ = id => document.getElementById(id), fois = (n, un, des) => `${n} ${n > 1 ? des : un}`;
const PROMESSE = 'tes fichiers restent sur ce Mac, aucune IA ne les voit';
const AIDE = { accord: 'Dis « Ana, oui » ou « non ».', lecture: 'Je lis encore. Dis « stop » pour arrêter.', paquets: 'Dis « Ana, oui » pour tout ranger, « pas le 2 », « montre le 3 », « un par un » ou « j’ai fini ».', ouvert: 'Dis « Ana, oui » pour ranger ce paquet, « enlève le 2 » ou « reviens ».', vu: 'Dis « enlève-le » ou « reviens ».', un: 'Dis « Ana, le 1 », « Ana, dans Voiture », « Ana, corbeille », « passe » ou « j’ai fini ».', creer: 'Dis « Ana, oui » pour créer ce dossier, ou « non ».' };

export class EcranTri {
  constructor(o) { Object.assign(this, o); this.v = null; this.ouvert = null; this.couleurs = new Map(); }
  get actif() { return !!this.v; }
  get moment() { const v = this.v; return v.etape === 'paquets' && this.ouvert ? (this.vu ? 'vu' : 'ouvert') : v.etape === 'un' && v.creer ? 'creer' : v.etape; }
  /** Le fichier d'un paquet ouvert en grand, s'il y en a un. */
  get vu() { return this.ouvert && this.film.i > 0 ? this.film.plans[this.film.i]?.f : null; }
  get rappel() { return { accord: 'Dis « Ana, oui » ou « non »', lecture: 'Dis « stop » pour arrêter', paquets: 'Dis « Ana, oui », « pas le 2 » ou « montre le 3 »', ouvert: 'Dis « Ana, oui », « enlève le 2 » ou « reviens »', vu: 'Dis « enlève-le » ou « reviens »', un: 'Dis « Ana » et un dossier, « Ana, corbeille » ou « passe »', creer: 'Dis « Ana, oui » ou « non »' }[this.moment]; }

  /** « force » : redessiner même si rien n'a changé côté serveur. */
  recevoir(v, force = false) {
    const s = JSON.stringify(v); if (s === this.sig && !force) return; this.sig = s; if (v.etape === 'un' && !this.fichier(v.f)) { this.attend = v; this.sig = null; return; } this.attend = null; // la liste des fichiers arrive juste après
    const a = this.v, neuf = v.etape !== a?.etape; this.v = v.etape ? v : null; if (neuf) { this.ouvert = null; this.page = 0; this.vus = new Set(); } if (v.dit !== a?.dit || neuf) this.depuis = performance.now();
    document.body.classList.toggle('tri', !!this.v); $('idees').hidden = !this.v; if (!a !== !this.v) { this.toile.taille(); this.debut(); } clearTimeout(this.minuteur);
    if (!this.v) { $('tri').hidden = true; this.vider(); this.toile.maison(); this.ecran.lieu({}); this.parler(v.dit); this.fin(v.dit); return this.etat(); }
    if (v.etape === 'un') { $('tri').hidden = true; this.un(v, a); return this.etat(); }
    if (this.ouvert) { const p = v.paquets.find(p => p.n === this.ouvert); if (p?.etat === 'attente') { this.voir(p, v.dit); return this.etat(); } this.ouvert = null; }
    this.liste(v, a); this.etat();
  }
  vider() { this.film.couper(); this.film.plans = []; this.film.i = -1; this.film.pause = false; this.film.etat = 'vide'; $('chapitres').replaceChildren(); }
  /** Écrit la phrase, et la dit si la voix est active. « annule » reste écrit, jamais dit : le micro pourrait l'entendre. */
  parler(t) { this.ecran.dire(t); this.voix.dire(t.replace(/ ?Dis « .*$/, '')); }
  dossier(d) { const e = this.el('em', {}, d.nom), c = this.couleurs; if (!c.has(d.d)) c.set(d.d, c.size); e.style.setProperty('--c', teinte(c.get(d.d))); return e; } // une couleur par dossier, la même du début à la fin

  /** Les réponses possibles, dans la bande : elles se disent, et se cliquent si le micro est coupé. */
  boutons(...l) { $('idees').replaceChildren(...l.map(([classe, o, ...quoi]) => this.el('button', { type: 'button', className: classe, onclick: () => this.faire(typeof o === 'function' ? o() : o) }, ...quoi))); }

  // ---- étape 1 : les paquets ----
  liste(v, a) {
    const { el, pastille } = this, z = $('tri'); this.vider(); this.ecran.lieu({}); $('couleur').textContent = 'Rangement'; $('nom').textContent = PROMESSE; z.hidden = false;
    this.boutons(...(v.etape === 'accord' ? [['oui', { faire: 'accord', oui: true }, 'Oui'], ['', { faire: 'accord', oui: false }, 'Non']] : v.etape === 'paquets' ? [['oui', { faire: 'tout' }, 'Oui'], ['mot', { faire: 'suite' }, 'un par un']] : []));
    if (v.etape !== 'paquets') { z.replaceChildren(v.etape === 'lecture' ? el('p', { className: 'compte' }, el('b', { textContent: v.total ? v.lus : '' }), v.total ? ` sur ${v.total}` : '') : el('ul', { className: 'endroits' }, ...['Téléchargements', 'Bureau', 'Documents'].map(x => el('li', { textContent: x })))); if (v.dit !== a?.dit) this.parler(v.dit); else this.ecran.dire(v.dit); return; }
    z.replaceChildren(el('ol', {}, ...v.paquets.map(p => {
      const l = p.ids.map(this.fichier).filter(Boolean), quoi = p.photos ? fois(p.ids.length, 'photo', 'photos') : fois(p.ids.length, 'fichier', 'fichiers');
      return el('li', { className: p.etat }, el('button', { type: 'button', onclick: () => this.faire({ faire: 'voir', n: p.n }) }, pastille(p.n), el('span', { className: 'vues' }, ...l.slice(0, 3).map(f => el('img', { src: `/api/page?f=${f.id}&p=0&l=160&v=${f.sig}`, alt: '' }))), el('span', { textContent: quoi }), el('span', { className: 'fl', textContent: '→' }), this.dossier(p), el('span', { className: 'dire', textContent: p.etat === 'range' ? 'Rangé' : p.etat === 'laisse' ? 'Plus tard' : p.photos ? 'des photos, comme ce dossier' : p.pourquoi.join(', ') })));
    }))); this.decouper(); if (v.dit !== a?.dit) this.parler(v.dit); else this.ecran.dire(v.dit);
  }
  /** Une longue liste défile seule, page par page, jusqu'à ce que tout ait été vu. */
  decouper() {
    const li = [...$('tri').querySelectorAll('li')]; if (this.v?.etape !== 'paquets' || !li.length || $('tri').hidden) return; for (const x of li) x.hidden = false; const ol = li[0].parentElement, gap = parseFloat(getComputedStyle(ol).rowGap) || 0, st = getComputedStyle($('tri')), h = $('tri').clientHeight - parseFloat(st.paddingTop) - parseFloat(st.paddingBottom); ol.style.setProperty('--l', `${Math.max(48, Math.min(74, Math.floor((h - gap * (li.length - 1)) / li.length)))}px`); const k = Math.max(1, Math.floor((h + gap) / (Math.max(...li.map(x => x.offsetHeight)) + gap)));
    this.pages = Math.ceil(li.length / k); this.page = Math.min(this.page ?? 0, this.pages - 1); li.forEach((x, i) => { x.hidden = Math.floor(i / k) !== this.page; }); this.vus.add(this.page); clearTimeout(this.minuteur);
    if (this.pages < 2) $('nom').textContent = PROMESSE; else { $('nom').textContent = `paquets ${this.page * k + 1} à ${Math.min(li.length, (this.page + 1) * k)} sur ${li.length}, tes fichiers restent sur ce Mac`; if (this.vus.size < this.pages) this.minuteur = setTimeout(() => this.tourner(1), 4200); }
  }
  tourner(d) { if ((this.pages ?? 1) < 2) return false; this.page = (this.page + d + this.pages) % this.pages; this.decouper(); return true; }
  /** Un paquet ouvert : ses papiers côte à côte, numérotés. */
  voir(p, dit) {
    $('tri').hidden = true; clearTimeout(this.minuteur); this.ouvert = p.n; this.depuis = performance.now(); const n = p.ids.length;
    this.boutons(['oui', { faire: 'paquet', ns: [p.n], oui: true }, 'Oui'], ['', { faire: 'paquet', ns: [p.n], oui: false }, 'Non'], ['mot', { faire: 'fermer' }, 'reviens']);
    this.film.charger({ id: 0, plans: [{ type: 'choix', forme: n <= 5 ? 'rang' : 'mur', entrees: p.ids.map(i => ({ ids: [i] })), parPage: n <= 5 ? 5 : innerWidth < 820 ? 4 : 8, page: 0, titre: p.nom, dire: `${dit ? dit + ' ' : ''}${fois(n, p.photos ? 'photo' : 'fichier', p.photos ? 'photos' : 'fichiers')} pour « ${p.nom} ». Je range ce paquet ?` }] });
  }

  // ---- étape 2 : un fichier à la fois ----
  un(v, a) {
    const { el, pastille } = this; if (a?.f !== v.f || a?.etape !== 'un') { this.arrive = performance.now(); this.film.charger({ id: 0, plans: [{ ...this.planFichier(v.f), dire: v.dit }] }); } else if (v.dit !== a.dit) this.parler(v.dit);
    this.boutons(...(v.creer ? [['oui', { faire: 'reponse', oui: true }, 'Oui'], ['', { faire: 'reponse', oui: false }, 'Non']] : [...v.idees.map((d, i) => ['', { faire: 'dossier', d: d.d }, pastille(i + 1), this.dossier(d)]), ['mot', { faire: 'passe' }, 'passe'], ['mot', { faire: 'corbeille' }, 'corbeille']])); $('idees').append(el('span', { className: 'rang', textContent: `${v.rang} sur ${v.total}` }));
  }

  // ---- ce que l'humain dit ----
  /** Où en est le tri : ce qu'une phrase courte veut dire maintenant. */
  get contexte() { return { etape: this.v.etape, paquets: this.v.paquets, ouvert: this.ouvert, fichier: this.vu, n: (this.moment === 'ouvert' ? this.numerotes()?.n : 0) ?? 0, idees: this.v.idees, creer: this.v.creer }; }
  entendre(phrase) {
    const m = this.moment, num = m === 'ouvert' ? this.numerotes() : null, lire = comprendre(phrase, { numeros: num?.n ?? 0, media: this.mediaLa(), zip: false });
    // Une vidéo qui parle ne doit rien ranger ni rien jeter.
    if (this.mediaSonne()) return lire && LIRE.has(lire.ordre) && !['app', 'finder', 'numero'].includes(lire.ordre) ? this.ordonner(lire) : this.souffler('Pendant le son, je n’écoute que « stop » et « coupe le son »', 4000);
    // « la suite », « reviens » tournent d'abord les pages de ce qui est à l'écran.
    if (lire && ['suivant', 'precedent'].includes(lire.ordre)) { const d = lire.ordre === 'suivant' ? 1 : -1; if (m === 'paquets' && this.pages > 1 || m === 'ouvert' && this.film.plans[0].entrees.length > this.film.plans[0].parPage && d > 0 || m === 'un' && this.film.plans[0]?.zip?.entrees.length > 8 && !(d < 0 && !this.film.plans[0].page)) { this.souffler(`« ${phrase} »`, 1600); return m === 'paquets' ? this.tourner(d) : this.tournerFilm(d); } if (m === 'vu' && d < 0) return this.film.precedent(); }
    const o = comprendreTri(phrase, this.contexte);
    // « plus grand », « page 2 », « stop » : lire passe avant un dossier qui s'appellerait pareil, sauf s'il existe vraiment.
    if (lire && LIRE.has(lire.ordre) && (!o || o.nom)) { if (lire.ordre === 'pause' && !this.film.enMarche && !this.mediaLa()) return this.aider('Dis « j’ai fini » pour arrêter le tri.'); this.souffler(`« ${phrase} »`, 1600); return this.ordonner(lire); }
    if (!o) return this.aider(); this.souffler(`« ${phrase} »`, 1600); return this.faire(o);
  }
  aider(t = AIDE[this.moment]) { this.souffler(t, 6000); }
  async faire(o) {
    const v = this.v; if (!v) return; const frais = performance.now() - this.depuis;
    if (o.faire === 'aide') return this.aider(); if (o.faire === 'fermer') { this.ouvert = null; return this.recevoir(v, true); }
    if (o.faire === 'voir') { const p = v.paquets.find(p => p.n === o.n); if (!p) return this.aider(`Il n’y a que ${v.paquets.length} paquets.`); if (p.etat !== 'attente') return this.aider(p.etat === 'range' ? 'Ce paquet est déjà rangé.' : 'On verra ces fichiers après, un par un.'); this.voir(p); return this.etat(); }
    // Un accord vaut pour ce qu'on a eu le temps de lire, et seulement si tout a été montré.
    if ((o.faire === 'tout' || o.oui === true && (this.ouvert || o.faire !== 'paquet')) && frais < 900) return this.aider('Je viens de poser la question. ' + AIDE[this.moment]);
    if (o.faire === 'tout' && this.vus.size < this.pages) { this.tourner(1); return this.aider('Regarde d’abord la suite, puis dis « Ana, oui ».'); }
    if (v.etape === 'paquets' && o.ns?.some(n => !v.paquets.some(p => p.n === n)) || o.sauf?.some(n => !v.paquets.some(p => p.n === n))) return this.aider(`Il n’y a que ${v.paquets.length} paquets.`);
    if (o.places) { const l = this.film.plans[0].entrees, ids = o.places.map(i => l[i - 1]?.ids[0]); if (ids.some(i => !i)) return this.aider(`Il n’y en a que ${l.length}.`); for (const f of ids) await this.envoyer({ faire: 'sortir', n: o.n, f }); return; }
    if (v.etape === 'un') { if (['corbeille', 'dossier', 'passe'].includes(o.faire) && performance.now() - this.arrive < 700) return this.aider('Attends, voici le suivant.'); o = { ...o, f: v.f }; }
    return this.envoyer(o);
  }
  async envoyer(o) { const r = await this.poster('/api/tri', o); if (r.inconnu) this.aider(`Je ne connais pas « ${o.nom} ». Dis « Ana, dans ${o.nom} » pour créer ce dossier.`); else { if (r.dit || r.erreur) this.parler(r.dit ?? r.erreur); this.etat(); } }
}
