// Ce que chaque phrase sûre doit faire, et ce que l'application en comprend. Sert à essais/mots-surs.mjs et à essais/bruit.mjs.
import { SURS } from '../page/js/mots-surs.js';
import { Appel } from '../page/js/appel.js';
import { comprendre } from '../page/js/ordres.js';
import { comprendreParcours, numeros, veutUnNom } from '../page/js/ordres-mac.js';
import { lireSeul, juste } from './limites-juge.mjs';
const deux = ['La prairie.jpg'], photo = ['Le viaduc.jpg'], g = (geste, o = {}) => [{ geste, ...o }];
/** Ce que chaque phrase doit faire. Dans une photo ouverte, « la photo » est Le viaduc. */
const VEUT = { ouvrir: g('ouvrir', { quoi: deux }), copier: q => g('copier', { quoi: q, vers: 'Vacances' }), deplacer: q => g('deplacer', { quoi: q, vers: 'Vacances' }), supprimer: q => g('supprimer', { quoi: q }), dupliquer: g('dupliquer', { quoi: deux }), renommer: q => g('renommer', { quoi: q, vers: 'plage' }), creer: g('creer', { vers: 'Mariage' }), trier: g('trier', { par: 'date' }), infos: g('infos', { quoi: deux }) };
const ORDRE = { zoomer: ['grand'], dezoomer: ['petit'], entier: ['entier'], cote: ['cote'], suivant: ['suivant'], precedent: ['precedent'], annuler: ['annuler'] }, MAC = { suivant: o => o.faire === 'voisin' && o.d === 1, precedent: o => o.faire === 'voisin' && o.d === -1, revenir: o => o.faire === 'reviens', annuler: o => o.faire === 'annuler', disques: o => o.faire === 'disques', aller: o => o.faire === 'aller' && /documents/i.test(o.vers), chercher: o => o.faire === 'chercher' && /facture/.test(o.mots ?? o.texte ?? '') };
const VISE = { personne: o => o.vise?.quoi === 'personne' && !!o.vise.milieu, partie: o => o.ordre === 'grand' && !!o.partie && o.h === -1 };
/** Les phrases sûres, avec l'endroit où elles se disent. */
export const L = []; const vues = new Set(); for (const [geste, titre, dis, ou] of SURS) { const lieu = ou.includes('dossier') ? 'Photos' : ou.includes('fichier') ? 'fichier' : 'Essai', dit = `Ana, ${dis.replace('$D', 'Vacances')}`; if (vues.has(lieu + dit)) continue; vues.add(lieu + dit); L.push({ geste, titre, lieu, dit, attend: null }); }
/** Ce que l'application ferait de ces bouts de phrase, avec le vrai mot d'appel : « Anna », puis « ouvre le numéro deux ». */
export function compris(x, l) {
  const a = new Appel(() => null); let dit = null; for (const e of l) { const r = a.lire(e, true); if (r.phrase) dit = r.phrase; } if (!dit) return false; const etape = x.lieu === 'fichier' ? 'fichier' : 'dossier', o = comprendre(dit, {}); if (x.geste === 'nommer') { const v = veutUnNom(dit); return !!v && !v.qui && (etape === 'fichier' ? /\bphoto$/.test(v.cible) : numeros(v.cible, 8)?.[0] === 2); } if (VISE[x.geste]) return !!o && VISE[x.geste](o); if (ORDRE[x.geste]?.includes(o?.ordre)) return true; const m = comprendreParcours(dit, { etape, n: 8 }); if (m && MAC[x.geste]?.(m)) return true;
  const v = VEUT[x.geste]; return !!v && juste(typeof v === 'function' ? v(x.lieu === 'fichier' ? photo : deux) : v, lireSeul({ lieu: x.lieu, dit: 'Ana, ' + dit }));
}
