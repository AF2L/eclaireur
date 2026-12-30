// Un dossier plein de pièges, comme on en trouve sur un vrai Mac : noms bizarres, fichiers abîmés, verrouillés, énormes, raccourcis cassés.
import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, symlinkSync, truncateSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BASE } from './faux-disque.mjs';
const P = join(BASE, 'demo/Maison/Photos');
export const NOMS = ['🏖️ été à la plage.jpg', "L'été chez Mémé.jpg".normalize('NFD'), '-rf.jpg', ' espace devant.jpg', 'Facture 12:2026.jpg', '« guillemets ».jpg', '<b>gras<img src=x onerror=alert(1)>.jpg', '100%20 net.jpg', 'Oui.jpg', 'Stop.jpg', 'Ana.jpg', '2.jpg', 'le 3.jpg', 'é'.repeat(120) + '.jpg', 'point..final.jpg', 'MAJ.JPG', 'ligne\nretour.jpg', 'sans extension', 'archive.tar.gz'];
/** Remplit « ou » : Noms, Abîmés, Fermés, Foule (« foule » fichiers), Même nom, Profond. */
export function pieger(ou, { foule = 3000 } = {}) {
  const d = (...x) => { const c = join(ou, ...x); mkdirSync(c, { recursive: true }); return c; }, photo = (vers, n = 'Plage') => copyFileSync(join(P, n + '.jpg'), vers);
  const N = d('Noms'); for (const n of NOMS) photo(join(N, n));
  const A = d('Abîmés'); writeFileSync(join(A, 'vide.jpg'), ''); writeFileSync(join(A, 'texte déguisé.jpg'), 'ceci est du texte'); photo(join(A, 'coupée.jpg')); truncateSync(join(A, 'coupée.jpg'), 3000); writeFileSync(join(A, 'faux.pdf'), '%PDF-1.7\nrien'); writeFileSync(join(A, 'vide.pdf'), ''); writeFileSync(join(A, 'faux.zip'), 'PK\u0003\u0004rien'); writeFileSync(join(A, 'faux.docx'), 'PK\u0003\u0004rien'); writeFileSync(join(A, 'faux.mov'), 'rien'); writeFileSync(join(A, 'binaire.txt'), Buffer.from(Array.from({ length: 4096 }, (_, i) => i % 256)));
  execFileSync('/usr/bin/mkfifo', [join(A, 'tuyau.txt')]); execFileSync('/usr/bin/mkfifo', [join(A, 'tuyau.jpg')]); symlinkSync('/nulle/part.jpg', join(A, 'raccourci mort.jpg')); symlinkSync(join(A, 'boucle.jpg'), join(A, 'boucle.jpg'));
  const F = d('Fermés'); for (const n of ['interdite.jpg', 'verrouillée.jpg', 'normale.jpg']) photo(join(F, n)); chmodSync(join(F, 'interdite.jpg'), 0); execFileSync('/usr/bin/chflags', ['uchg', join(F, 'verrouillée.jpg')]); d('Fermés', 'Dossier interdit'); photo(join(F, 'Dossier interdit/dedans.jpg')); chmodSync(join(F, 'Dossier interdit'), 0); d('Fermés', 'Lecture seule'); photo(join(F, 'Lecture seule/dedans.jpg')); chmodSync(join(F, 'Lecture seule'), 0o555);
  const M = d('Même nom'); for (const x of ['Un', 'Deux']) { d('Même nom', x); photo(join(M, x, 'photo.jpg'), x === 'Un' ? 'Plage' : 'Neige'); } photo(join(M, 'Plage.jpg')); photo(join(M, 'Plage.png'), 'Neige'); d('Même nom', 'Plage');
  let p = 'Profond'; for (let i = 0; i < 24; i++) p = join(p, `Un dossier dans un dossier ${i}`); photo(join(d(p), 'tout au fond.jpg'));
  const g = join(d('Gros'), 'énorme.mov'); writeFileSync(g, ''); truncateSync(g, 300e9);
  if (foule) { const c = d('Foule'), b = readFileSync(join(P, 'Neige.jpg')).subarray(0, 900); for (let i = 1; i <= foule; i++) writeFileSync(join(c, `image ${i}.jpg`), b); }
  d('Arrivée'); return ou;
}
/** Rend les pièges effaçables. */
export function depieger(ou) { for (const [c, ...a] of [['/bin/chmod', 'u+rwX'], ['/usr/bin/chflags', 'nouchg'], ['/bin/chmod', 'u+rwX']]) try { execFileSync(c, ['-R', ...a, ou], { stdio: 'ignore' }); } catch {} }
