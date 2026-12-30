// Pont vers la voix d'Ana (moteur/voix.py). Elle démarre quand on l'active, et s'arrête après cinq minutes sans parler : elle occupe environ 2 Go.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PYTHON = process.env.ECLAIREUR_VOIX || join(homedir(), '.local/share/eclaireur/voix/bin/python'), SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'voix.py');

export class Parole {
  constructor({ programme = PYTHON, args = ['-I', SCRIPT], repos = 300000 } = {}) { Object.assign(this, { programme, args, repos, faites: new Map(), file: [], n: 0, cours: null }); }
  get installee() { return existsSync(this.programme); }
  /** Démarre la voix si besoin ; rend le nombre d'échantillons par seconde. */
  prete() {
    clearTimeout(this.sommeil); this.sommeil = setTimeout(() => this.arreter(), this.repos); this.sommeil.unref();
    if (!this.installee) return Promise.reject(new Error('La voix d’Ana n’est pas sur ce Mac.'));
    return this.promesse ??= new Promise((ok, ko) => {
      const p = this.p = spawn(this.programme, this.args, { stdio: ['pipe', 'pipe', 'ignore'] }); let b = Buffer.alloc(0);
      const fin = () => { if (this.p !== p) return; this.p = this.promesse = null; const c = this.cours; this.cours = null; if (c) this.finir(c, false); for (const x of this.file.splice(0)) this.finir(x, false); ko(new Error('La voix s’est arrêtée.')); };
      p.on('exit', fin); p.on('error', fin); p.stdin.on('error', () => {});
      p.stdout.on('data', d => {
        b = Buffer.concat([b, d]);
        while (b.length >= 8) { const id = b.readUInt32LE(0), l = b.readUInt32LE(4); if (b.length < 8 + l) break; const x = b.subarray(8, 8 + l); b = b.subarray(8 + l); if (!id) { ok(this.taux = JSON.parse(x).taux); this.suivante(); } else this.recevoir(id, x); }
      });
    });
  }
  recevoir(id, x) {
    const c = this.cours; if (!c || c.id !== id) return;
    if (x.length) { c.sons.push(Buffer.from(x)); for (const a of c.abonnes) a.son(c.sons.at(-1)); return; }
    this.cours = null;
    if (c.coupee) { if (!this.file.some(x => x.texte === c.texte)) this.file.splice(1, 0, { texte: c.texte, sons: [], abonnes: new Set(), avance: c.avance }); } // coupée : refaite après la phrase pressée, « continue » la redira
    else this.finir(c, c.sons.length > 0);
    this.suivante();
  }
  finir(c, ok) { if (ok) { this.faites.set(c.texte, Buffer.concat(c.sons)); if (this.faites.size > 80) this.faites.delete(this.faites.keys().next().value); } for (const a of c.abonnes) a.fin(ok); c.abonnes.clear(); }
  suivante() { if (this.cours || !this.taux || !this.p) return; const c = this.cours = this.file.shift(); if (c) { c.id = ++this.n; c.sons = []; this.p.stdin.write(JSON.stringify({ id: c.id, texte: c.texte }) + '\n'); } else this.cours = null; }
  /** Fabrique d'avance les phrases d'un film, dans l'ordre. */
  preparer(textes) { this.file = this.file.filter(c => c.abonnes.size); for (const texte of textes) if (texte && !this.faites.has(texte) && this.cours?.texte !== texte && !this.file.some(c => c.texte === texte)) this.file.push({ texte, sons: [], abonnes: new Set(), avance: true }); this.prete().then(() => this.suivante(), () => {}); }
  /** Dit une phrase tout de suite : « son » reçoit les morceaux, « fin » est appelé une fois. Rend de quoi se désabonner. */
  dire(texte, son, fin) {
    const faite = this.faites.get(texte); if (faite) { son(faite); fin(true); return () => {}; }
    const a = { son, fin }; let c = this.cours?.texte === texte && !this.cours.coupee ? this.cours : this.file.find(c => c.texte === texte);
    if (c === this.cours && c) c.sons.forEach(son);
    else { this.file = this.file.filter(x => x !== c); this.file.unshift(c ??= { texte, sons: [], abonnes: new Set() }); this.couper(); }
    c.abonnes.add(a); this.prete().then(() => this.suivante(), () => { if (c.abonnes.delete(a)) fin(false); });
    return () => { if (c.abonnes.delete(a) && !c.abonnes.size) { if (this.cours === c) this.couper(); else if (!c.avance) this.file = this.file.filter(x => x !== c); /* préparée d'avance : elle garde sa place */ } };
  }
  /** La phrase en cours n'intéresse plus personne : on passe à la suivante. */
  couper() { const c = this.cours; if (c && !c.abonnes.size && !c.coupee) { c.coupee = true; this.p?.stdin.write(JSON.stringify({ stop: c.id }) + '\n'); } }
  arreter() { clearTimeout(this.sommeil); this.p?.kill(); }
}
