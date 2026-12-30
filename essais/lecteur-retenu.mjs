#!/usr/bin/env node
// Le vrai lecteur, retenu comme par une fenêtre d'autorisation du Mac : tant que le fichier ECL_RETENU existe, toute lecture d'un chemin qu'il cite attend.
// « refus » dans ce fichier : à la fin, le Mac dit non. La vraie fenêtre du Mac ne peut pas s'ouvrir dans un essai : elle attend un humain.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { BASE } from './faux-disque.mjs';
const vrai = spawn(BASE + '/donnees/lecteur', [], { stdio: ['pipe', 'inherit', 'inherit'] }), F = process.env.ECL_RETENU; vrai.on('exit', c => process.exit(c ?? 0)); process.stdin.on('end', () => vrai.stdin.end());
createInterface({ input: process.stdin }).on('line', async l => {
  const d = JSON.parse(l), lu = () => { try { return JSON.parse(readFileSync(F, 'utf8')); } catch { return null; } }, r = lu(); let refus = false;
  if (r && (r.quoi ?? d.quoi) === d.quoi && (d.c ?? d.f ?? '').startsWith(r.chemin)) { while (existsSync(F)) { refus = !!lu()?.refus; await new Promise(ok => setTimeout(ok, 20)); } }
  if (refus) process.stdout.write(JSON.stringify({ id: d.id, erreur: 'le Mac ne me laisse pas entrer ici', code: 'acces' }) + '\n'); else vrai.stdin.write(l + '\n');
});
