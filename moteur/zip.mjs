// Regarder dans un ZIP sans le déballer : la liste vient de son sommaire, et un fichier demandé est lu seul, en mémoire.
import { open } from 'node:fs/promises';
import { inflateRaw } from 'node:zlib';
import { promisify } from 'node:util';
import { basename } from 'node:path';

const gonfler = promisify(inflateRaw), MAX_ENTREE = 300e6, MAX_TOTAL = 5e9;
/** Les vieux ZIP de Windows n'écrivent pas leurs noms en UTF-8. */
const nomDe = b => { try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return [...b].map(c => c < 128 ? String.fromCharCode(c) : ('ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»'[c - 128] ?? '_')).join(''); } };

/** Le sommaire : { entrees: [{ n, nom, dossier, taille }], applications, protege, sur }. « sur » : rien là-dedans ne peut sortir du dossier d'arrivée. */
export async function lireZip(chemin) {
  const h = await open(chemin, 'r'); try {
    const { size } = await h.stat(), q = Math.min(size, 65557), fin = Buffer.alloc(q); await h.read(fin, 0, q, size - q); let e = -1; for (let i = q - 22; i >= 0; i--) if (fin.readUInt32LE(i) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error('ce ZIP est abîmé'); const nb = fin.readUInt16LE(e + 10), t = fin.readUInt32LE(e + 12), ou = fin.readUInt32LE(e + 16); if (nb === 0xffff || ou === 0xffffffff || t > 60e6) throw new Error('ce ZIP est trop gros'); if (ou + t > size) throw new Error('ce ZIP est abîmé');
    const s = Buffer.alloc(t); await h.read(s, 0, t, ou); const entrees = [], apps = new Set(); let p = 0, total = 0, protege = false, sur = true;
    for (let n = 0; n < nb; n++) {
      if (p + 46 > t || s.readUInt32LE(p) !== 0x02014b50) throw new Error('ce ZIP est abîmé');
      const drapeaux = s.readUInt16LE(p + 8), methode = s.readUInt16LE(p + 10), serre = s.readUInt32LE(p + 20), taille = s.readUInt32LE(p + 24), ln = s.readUInt16LE(p + 28), lx = s.readUInt16LE(p + 30), lc = s.readUInt16LE(p + 32), mode = s.readUInt32LE(p + 38) >>> 16, place = s.readUInt32LE(p + 42), nom = nomDe(s.subarray(p + 46, p + 46 + ln)).replace(/\\/g, '/').normalize('NFC'); p += 46 + ln + lx + lc;
      total += taille; if (drapeaux & 1) protege = true; if (nom.startsWith('/') || nom.includes('\0') || nom.split('/').includes('..') || (mode & 0xf000) === 0xa000) sur = false;
      const app = /^(.*?\.app)\//i.exec(nom); if (app) { if (!nom.startsWith('__MACOSX/')) apps.add(app[1]); continue; }
      if (nom.endsWith('/') || nom.startsWith('__MACOSX/') || basename(nom).startsWith('.')) continue; entrees.push({ n, nom: basename(nom), dossier: nom.includes('/') ? nom.slice(0, nom.lastIndexOf('/')) : '', taille, serre, methode, place, ferme: !!(drapeaux & 1) });
    }
    return { entrees, applications: apps.size, protege, sur: sur && total < MAX_TOTAL };
  } finally { await h.close(); }
}
/** Un seul fichier du ZIP, en mémoire. */
export async function tirer(chemin, x) {
  if (x.ferme) throw new Error('ce ZIP est protégé par un mot de passe'); if (x.taille > MAX_ENTREE || x.serre > MAX_ENTREE) throw new Error('ce fichier est trop gros pour être montré depuis le ZIP'); if (x.methode !== 0 && x.methode !== 8) throw new Error('je ne sais pas lire ce ZIP');
  const h = await open(chemin, 'r'); try {
    const e = Buffer.alloc(30); await h.read(e, 0, 30, x.place); if (e.readUInt32LE(0) !== 0x04034b50) throw new Error('ce ZIP est abîmé'); const b = Buffer.alloc(x.serre); await h.read(b, 0, x.serre, x.place + 30 + e.readUInt16LE(26) + e.readUInt16LE(28));
    // La taille annoncée est tenue : un petit ZIP piégé ne peut pas remplir la mémoire.
    const r = x.methode ? await gonfler(b, { maxOutputLength: x.taille + 1 }).catch(() => { throw new Error('ce ZIP est abîmé'); }) : b; if (r.length !== x.taille) throw new Error('ce ZIP est abîmé'); return r;
  } finally { await h.close(); }
}
