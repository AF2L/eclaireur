#!/usr/bin/env python3
"""Fabrique demo/Sortes/Divers : une vidéo, deux sons, un ZIP et un fichier inconnu, à partir des images et des papiers inventés. Les sons sont une voix fabriquée (demo/sons)."""
import random, subprocess, sys, zipfile
from pathlib import Path
ICI = Path(__file__).resolve().parent; D, M = ICI / "Sortes/Divers", ICI / "Maison"; D.mkdir(parents=True, exist_ok=True)
if not M.exists(): sys.exit("Lance d'abord fabriquer.py")
# Trente secondes au bord du lac : l'image avance doucement, avec un bruit de vent.
subprocess.run(["ffmpeg", "-v", "error", "-y", "-loop", "1", "-i", str(ICI / "images/lac.jpg"), "-f", "lavfi", "-i", "anoisesrc=color=brown:amplitude=0.25:duration=30", "-vf", "scale=1920:-2,zoompan=z='1+0.0006*on':x='iw*0.08*on/900':y='ih*0.3*on/900':d=900:s=960x540:fps=30,format=yuv420p",
                "-t", "30", "-c:v", "libx264", "-crf", "28", "-c:a", "aac", "-b:a", "64k", "-movflags", "+faststart", str(D / "vacances.mov")], check=True)
for src, f, d in [("note", "note vocale.m4a", 7.72), ("memo", "mémo du garage.aiff", 5)]: subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(ICI / f"sons/{src}.wav"), "-af", f"loudnorm=I=-18,apad,atrim=0:{d}", "-ar", "24000", "-ac", "1", str(D / f)], check=True)
with zipfile.ZipFile(D / "papiers.zip", "w", zipfile.ZIP_DEFLATED) as z:
    for f in ["Voiture/assurance auto.pdf", "Voiture/contrôle technique.pdf", "Voiture/facture garage juillet.pdf", "Photos/Neige.jpg"]: z.write(M / f, f)
(D / "maquette.xyz").write_bytes(random.Random(5).randbytes(3000))
print(len(list(D.iterdir())), "fichiers dans", D)
