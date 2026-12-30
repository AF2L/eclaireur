// Images des pages : chargées d'avance (le film connaît la suite), gardées dans la limite de la mémoire.
const TAILLES = [160, 480, 1000, 2000, 3000], LIMITE = 420e6;
const cache = new Map(), file = []; let enCours = 0, poids = 0, horloge = 0, reveil = () => {};
export const surArrivee = f => { reveil = f; };
const cle = (f, p, l) => `${f.id}/${f.sig}/${p}/${l}`;
function avancer() {
  while (enCours < 6 && file.length) {
    const j = file.pop(); if (j.e.bmp || j.e.rate) continue; enCours++;
    fetch(`/api/page?f=${j.f.id}&p=${j.p}&l=${j.l}&v=${encodeURIComponent(j.f.sig)}`).then(r => { if (!r.ok) throw 0; return r.blob(); }).then(b => createImageBitmap(b)).then(b => { j.e.bmp = b; j.e.t = ++horloge; poids += b.width * b.height * 4; menage(); reveil(); }, () => { j.e.rate = true; setTimeout(() => cache.delete(cle(j.f, j.p, j.l)), 3000); /* serveur relancé : on réessaiera */ }).finally(() => { enCours--; j.e.fini?.(); avancer(); });
  }
}
function menage() {
  if (poids < LIMITE) return;
  const l = [...cache].filter(([, e]) => e.bmp && e.t < horloge - 40).sort((a, b) => a[1].t - b[1].t);
  for (const [k, e] of l) { if (poids < LIMITE * .8) break; poids -= e.bmp.width * e.bmp.height * 4; e.bmp.close(); cache.delete(k); }
}
/** Demande une image ; urgent = passe devant les autres. */
export function charger(f, p, l, urgent = false) {
  const k = cle(f, p, l); let e = cache.get(k);
  if (!e) { cache.set(k, e = {}); e.attente = new Promise(r => { e.fini = r; }); urgent ? file.push({ f, p, l, e }) : file.unshift({ f, p, l, e }); avancer(); }
  return e.attente;
}
export const taille = px => TAILLES.find(t => t >= px * .92) ?? 3000;
/** La meilleure image déjà là pour cette largeur ; demande la bonne si elle manque. */
export function meilleure(f, p, px, demander = true) {
  const v = taille(px), e = cache.get(cle(f, p, v));
  if (e?.bmp) { e.t = ++horloge; return e.bmp; }
  if (demander && !e) charger(f, p, v, true);
  for (const l of [...TAILLES.filter(t => t > v), ...TAILLES.filter(t => t < v).reverse()]) { const x = cache.get(cle(f, p, l)); if (x?.bmp) { x.t = ++horloge; return x.bmp; } }
  return null;
}
export const memoire = () => ({ images: cache.size, mo: Math.round(poids / 1e6), attente: file.length + enCours });
