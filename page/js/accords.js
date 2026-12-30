// L'écran des autorisations : tout ce que le Mac doit accorder à Éclaireur, demandé une fois, au premier lancement. L'application (app/Accords.swift) sait ce qui est accordé.
import { nu } from './ordres.js';
const porte = globalThis.window?.webkit?.messageHandlers?.accords, $ = id => document.getElementById(id);
/** « Ana, autorisations » */
export const demandeAccords = phrase => /^(?:(?:ouvre|montre|affiche|donne|accorde|valide|gere|change|voir|va dans|retourne dans)(?: moi)? )?(?:toutes )?(?:l'|les |mes |tes |ses )?(?:ecran (?:des |d')|menu (?:des |d')|page (?:des |d'))?autorisations?$/.test(nu(phrase));
const FERME = /^(?:ferme|reviens|retour|continue|commence|commencer|plus tard|pas maintenant|ok|merci|c'est bon|d'accord|stop|annule|enleve ca|cache ca)(?: (?:l'ecran|les autorisations|ca|merci))?$/, TOUT = /^(?:(?:oui )?(?:tout autoriser|autorise(?: moi)? tout|donne tout|accorde tout|vas y)|oui|(?:ouvre|montre) les reglages|(?:donne|ouvre|accorde) (?:tous )?les acces)$/;
export class EcranAccords {
  constructor(el) { this.el = el; this.premier = true; window.accords = v => this.recevoir(v); this.demander('etat'); }
  get la() { return !$('accords').hidden; }
  demander(faire) { porte?.postMessage({ faire }); }
  recevoir(v) { const neuf = JSON.stringify(v) !== JSON.stringify(this.v); this.v = v; const manque = v.micro !== 'oui' || !v.disque; if (v.ouvrir || this.premier && !v.vu && manque) this.montrer(); else if (this.la && neuf) this.dessiner(); this.premier = false; }
  montrer() { if (!this.v) return false; $('accords').hidden = false; this.dessiner(); clearInterval(this.minuteur); this.minuteur = setInterval(() => this.demander('etat'), 900); return true; } // l'accord se donne dans une autre fenêtre : l'écran le voit tout seul
  /** Il laisse la place, et reviendra au prochain lancement s'il manque encore quelque chose. */
  ceder() { clearInterval(this.minuteur); $('accords').hidden = true; }
  fermer() { this.ceder(); this.demander('vu'); }
  /** Vrai si la phrase était pour cet écran. */
  entendre(phrase) { const p = nu(phrase); if (FERME.test(p)) this.fermer(); else if (TOUT.test(p)) this.demander('tout'); else if (!demandeAccords(phrase)) { this.ceder(); return false; } return true; }
  dessiner() {
    const { el, v } = this, fini = v.micro === 'oui' && v.disque, b = (t, faire, className = '') => el('button', { type: 'button', className, textContent: t, onclick: () => faire === 'fermer' ? this.fermer() : this.demander(faire) });
    const ligne = (n, titre, texte, etat, ok, ...boutons) => el('li', { className: ok ? 'ok' : '' }, el('span', { className: 'n', textContent: ok ? '' : n, ariaHidden: 'true' }), el('div', {}, el('h3', { textContent: titre }), el('p', { textContent: texte })), el('div', { className: 'faire' }, el('b', { textContent: etat }), ...boutons));
    const trois = v.dossiers === 'oui', un = v.dossiers === 'non';
    $('accords').replaceChildren(
      el('header', {}, el('h2', { textContent: fini ? 'Tout est accordé' : v.micro !== 'oui' && !v.disque ? 'Deux accords à donner, une seule fois' : 'Encore un accord à donner' }), el('p', { textContent: fini ? 'Le Mac ne te redemandera rien pour Éclaireur.' : 'Ils servent à Éclaireur, sur ce Mac. Une IA comme Claude ne voit toujours que le dossier que tu lui ouvres.' })),
      el('ol', {},
        ligne('1', 'Le micro', v.micro === 'non' ? 'Le Mac l’a refusé. Dans la liste des réglages, allume Éclaireur.' : 'Pour entendre ce que tu demandes. Il reste coupé tant que tu ne l’allumes pas.', { oui: 'Accordé', non: 'Refusé' }[v.micro] ?? '', v.micro === 'oui', v.micro === 'oui' ? null : b(v.micro === 'non' ? 'Ouvrir les réglages' : 'Autoriser', 'micro')),
        ligne('2', 'Tous tes fichiers, comme le Finder', v.disque ? 'Tes dossiers, les disques branchés, iCloud et la corbeille.' : `Tes dossiers, les disques branchés, iCloud et la corbeille. Dans la liste des réglages, allume Éclaireur${v.regles ? ', puis accepte de le relancer.' : '.'}`, v.disque ? 'Accordé' : trois ? 'En partie' : un ? `Fermé : ${v.fermes.join(', ')}` : '', v.disque, ...(v.disque ? [] : [b('Ouvrir les réglages', 'disque'), v.regles ? b('Relancer Éclaireur', 'relancer', 'mot') : trois ? null : b(un ? 'Rouvrir ces dossiers' : 'Seulement Bureau, Documents et Téléchargements', 'dossiers', 'mot')]))),
      el('footer', {}, fini ? b('Commencer', 'fermer', 'oui') : b('Tout autoriser', 'tout', 'oui'), fini ? null : b(v.micro === 'oui' || trois ? 'Continuer comme ça' : 'Plus tard', 'fermer', 'mot')));
  }
}
