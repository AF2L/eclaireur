// Compare ce qu'Éclaireur a compris à ce qu'une personne attendait (essais/limites.json, 110 phrases écrites sans voir le code). Sert à essais/limites.mjs. Seul : « node essais/limites-juge.mjs » lit les phrases sans fenêtre.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { demandes } from '../moteur/demandes.mjs';
import { comprendreParcours } from '../page/js/ordres-mac.js';
import { adresse, nomme } from '../page/js/appel.js';
import { nu } from '../page/js/ordres.js';
const ICI = dirname(fileURLToPath(import.meta.url));
export const PHRASES = JSON.parse(readFileSync(join(ICI, 'limites.json'), 'utf8'));
export const LIEUX = { Essai: ['À trier/', 'Badges/', 'Papiers/', 'Photos/', 'Vacances/'], Photos: ['La croix du Bois.jpg', 'La prairie.jpg', 'La vieille maison.jpg', 'Le belvédère.jpg', 'Le blason.png', 'Le pont du train.jpg', 'Le viaduc.jpg', 'Les chênes.jpg'], Voiture: ['assurance auto.pdf', 'contrôle technique.pdf', 'facture garage juillet.pdf'] };
export const VAUT = { copier: ['copier'], deplacer: ['deplacer'], supprimer: ['corbeille'], dupliquer: ['dupliquer'], renommer: ['renommer'], creer: ['creer'], ouvrir: ['ouvrir', 'entrer', 'aller'], trier: ['trier'], chercher: ['chercher'], infos: ['infos', 'peser'], annuler: ['annuler'], suivant: ['voisin'], precedent: ['voisin'], revenir: ['reviens'] };
/** Vrai si la suite de gestes comprise est celle attendue. */
export function juste(attend, faits) {
  if (attend[0]?.geste === 'demander') return !faits.length || faits.some(f => ['doute', 'IGNORÉE'].includes(f.faire) || f.quoi?.[0]?.startsWith('?'));
  if (!attend.length) return !faits.length; if (attend.length !== faits.length) return false;
  return attend.every((a, i) => { const f = faits[i]; if (!VAUT[a.geste].includes(f.faire)) return false; if (a.geste === 'suivant' && f.d !== 1 || a.geste === 'precedent' && f.d !== -1) return false; if (a.par && f.par !== a.par) return false; if (['trier', 'annuler', 'chercher', 'suivant', 'precedent', 'revenir'].includes(a.geste)) return true;
    if (a.quoi?.length && a.geste !== 'creer' && JSON.stringify([...a.quoi].sort()) !== JSON.stringify([...(f.quoi ?? [])].sort())) return false; return !a.vers || nu(a.vers) === nu(f.vers ?? ''); });
}
/** Ce que l'écran et le moteur comprennent ensemble, sans fenêtre. */
export function lireSeul(x) {
  const lieu = x.lieu === 'fichier' ? 'Photos' : x.lieu, lignes = LIEUX[lieu].map((n, i) => ({ i, nom: n.replace('/', ''), d: n.endsWith('/'), c: '/' + lieu + '/' + n.replace('/', '') })), ctx = { lignes, ici: lieu, courant: x.lieu === 'fichier' ? lignes[6] : null, dossiers: LIEUX.Essai.map(n => ({ nom: n.slice(0, -1), c: '/Essai/' + n.slice(0, -1) })), vides: new Set(['/Essai/À trier', '/Essai/Vacances']) };
  const a = adresse(x.dit); if (a === null && nomme(x.dit)) return x.attend.length ? [{ faire: 'IGNORÉE' }] : []; const dit = a || x.dit, r = demandes(dit, ctx), nom = e => ({ faire: e.faire, d: e.d, par: e.par, quoi: e.l?.map(y => y.nom) ?? (e.la ? [e.la.nom] : undefined) ?? (e.de?.nom ? LIEUX[e.de.nom] : undefined), vers: e.vers?.nom ?? e.vers?.neuf ?? e.vers?.inconnu ?? e.nom }); if (r?.rien) return []; if (r?.doute) return [{ faire: 'doute', vers: r.doute }]; if (r) return r.etapes.map(nom);
  const o = comprendreParcours(dit, { etape: x.lieu === 'fichier' ? 'fichier' : 'dossier', n: lignes.length }); return !o ? [] : [{ faire: o.faire, d: o.d, par: o.par, quoi: o.places?.map(p => lignes[p - 1]?.nom) ?? (o.nomme ? ['?' + o.nomme] : undefined), vers: o.nom ?? o.vers?.nom ?? (typeof o.vers === 'string' ? o.vers : undefined) }];
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const liste = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], 'utf8')).filter(x => !x.attend.some(g => ['zoomer', 'dezoomer', 'bouger'].includes(g.geste))) : PHRASES; let bons = 0; for (const [i, x] of liste.entries()) { let f; try { f = lireSeul(x); } catch (e) { f = [{ faire: 'ERREUR', vers: e.stack.split('\n').slice(0, 3).join(' ') }]; } const ok = juste(x.attend, f); bons += ok; if (!ok) console.log(`${i} [${x.lieu}] ${x.dit}\n    veut ${JSON.stringify(x.attend).slice(0, 300)}\n    fait ${JSON.stringify(f).slice(0, 300)}`); } console.log(`${bons} sur ${liste.length}`);
}
