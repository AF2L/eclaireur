#!/usr/bin/env python3
"""Fabrique demo/Bazar : Téléchargements, Bureau et Documents en désordre, comme chez tout le monde. Tout est INVENTÉ.
La question prévue : « Je vends ma voiture samedi. Sors-moi les papiers qu'il faut, et dis-moi ce qu'il manque. »
Les pièges : le contrôle technique bien nommé est l'ancien (2024), le bon s'appelle 8841207.pdf ; le certificat de situation a dépassé ses quinze jours ; aucun certificat de cession."""
import os, random, shutil, sys, time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from fabriquer import ICI, TMP, Image, ImageDraw, devis, image_de, lettre, pdf, photo, scanner
from PIL import ImageFont

random.seed(11)
D, M = ICI / "Bazar", ICI / "Maison"
T, B, C = D / "Téléchargements", D / "Bureau", D / "Documents"
DATES = {}

def note(f, date): DATES[f] = date; f.parent.mkdir(parents=True, exist_ok=True); return f

def voiture():
    ligne = lambda a, b: f"<tr><td style='width:46%'>{a}</td><td><b>{b}</b></td></tr>"
    carte = "<h1 style='font-size:32px'>Certificat d’immatriculation</h1><p>Exemple inventé, sans valeur</p><table style='font-size:20px'>" + ligne("A. Numéro d’immatriculation", "AB-000-CD") + ligne("B. Première immatriculation", "14/05/2018") + ligne("C.1 Titulaire", "MARCHAND CLAIRE") + ligne("D.1 Marque", "RIVANA") + ligne("D.3 Modèle", "L3") + ligne("P.3 Carburant", "ESSENCE") + "</table>"
    controle = lambda date, km, resultat, suite: lettre("Centre auto Isère", f"Le {date}", f"<h1>Contrôle technique</h1><table>{ligne('Véhicule', 'Rivana L3, AB-000-CD')}{ligne('Kilométrage', km)}{ligne('Résultat', resultat)}</table><p>{suite}</p>")
    return [
        lambda: photo(image_de(carte, "body{padding:80px 70px}", 900, 1180)).save(note(T / "IMG_2231.jpg", "2026-08-14"), quality=84),
        lambda: pdf(note(T / "8841207.pdf", "2026-12-09"), controle("9 décembre 2026", "96 412 km", "favorable", "Aucune défaillance majeure. Prochain contrôle à faire avant le 8 décembre 2028.")),
        lambda: pdf(note(B / "contrôle technique.pdf", "2024-06-11"), controle("11 juin 2024", "71 038 km", "favorable, défaillances mineures", "Usure des plaquettes avant. Prochain contrôle à faire avant le 10 juin 2026.")),
        lambda: pdf(note(T / "unnamed.pdf", "2026-10-02"), lettre("Service des véhicules (exemple)", "Le 2 octobre 2026", "<h1>Certificat de situation administrative</h1><p>Véhicule AB-000-CD, Rivana L3.</p><p>Aucune opposition au transfert du certificat d’immatriculation.</p><p>Ce certificat doit dater de moins de quinze jours au moment de la vente.</p>")),
        lambda: pdf(note(B / "Nouveau dossier/facture (2).pdf", "2026-03-18"), devis("Garage Perrin", "F-1984", "Le 18 mars 2026", [("Remplacement de la courroie de distribution et de la pompe à eau", 612), ("Vidange et filtres", 148)], "Rivana L3, AB-000-CD, 82 950 km. Payé par carte.", "Facture")),
        lambda: pdf(note(C / "vieux bureau/divers/F-2207.pdf", "2026-07-03"), devis("Garage Perrin", "F-2207", "Le 3 juillet 2026", [("Plaquettes de frein avant", 142), ("Ampoule de plaque", 9), ("Main-d’œuvre", 96)], "Rivana L3, AB-000-CD. Payé par carte.", "Facture")),
        lambda: scanner(image_de(lettre("Mutuelle du Rhône", "Contrat n° AU-20551", "<h1>Assurance automobile</h1><p>Véhicule AB-000-CD. En cas de vente, le contrat est suspendu le lendemain à minuit. Prévenez-nous de la date de la vente.</p>"), "body{padding:80px 86px;font-size:17px}")).save(note(C / "scan0012.pdf", "2026-02-02"), "PDF", resolution=218, quality=80),
        lambda: note(B / "truc à faire.txt", "2026-12-23").write_text("samedi 2 janvier 10 h : M. Lefort vient chercher la voiture\nprix convenu 7 400 €\nil veut la preuve que la courroie a été faite\npenser à résilier le parking\n", "utf-8"),
    ]

def capture(f, lignes):
    im = Image.new("RGB", (1280, 800), random.choice(["#f4f5f7", "#1e2430", "#ffffff"])); d = ImageDraw.Draw(im); clair = im.getpixel((0, 0))[0] > 120
    p = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", 34)
    for i, l in enumerate(lignes): d.text((90, 90 + i * 62), l, font=p, fill="#20242c" if clair else "#eef1f6")
    im.save(f)

def reste():
    for d in (T, B, C): d.mkdir(parents=True, exist_ok=True)
    # Les papiers de la famille, avec les noms que donnent les sites et les scanners
    for src, dest, date in [("Assurance/attestation 2026.pdf", T / "attestation.pdf", "2026-02-12"), ("Assurance/contrat-habitation-2023.pdf", C / "CG_v4_def.pdf", "2023-02-20"), ("À trier/scan_0007.pdf", C / "scan0007.pdf", "2026-02-03"),
        ("À trier/document (3).pdf", T / "document (3).pdf", "2026-09-04"), ("À trier/facture_box_11-2026.pdf", T / "FA-99120.pdf", "2026-11-05"), ("Impôts/avis impôt 2026.pdf", T / "2A41-avis_7731.pdf", "2026-08-01"),
        ("Impôts/avis impôt 2025.pdf", C / "vieux bureau/avis.pdf", "2025-08-02"), ("Impôts/taxe foncière 2026.pdf", B / "à payer.pdf", "2026-09-20"), ("École/menu cantine janvier.pdf", T / "menu.pdf", "2026-12-18"),
        ("École/réunion de parents.docx", T / "Document sans titre.docx", "2026-12-15"), ("Dépenses/dépenses 2026.xlsx", B / "Classeur1.xlsx", "2026-12-22"), ("Dépenses/relevé octobre 2026.pdf", T / "releve_20261031.pdf", "2026-11-02"),
        ("Dépenses/relevé novembre 2026.pdf", T / "releve_20261130.pdf", "2026-12-02"), ("Fuite cuisine/devis Rossi plomberie.pdf", B / "devis.pdf", "2026-12-22"), ("Fuite cuisine/devis remise en état.pdf", T / "devis (1).pdf", "2026-12-23"),
        ("Fuite cuisine/IMG_4471.jpg", B / "IMG_4471.jpg", "2026-12-21"), ("Santé/ordonnance.pdf", T / "doc.pdf", "2026-12-02"), ("Recettes/Pain au levain.md", B / "pain.md", "2025-11-08")]:
        dest.parent.mkdir(parents=True, exist_ok=True); shutil.copy(M / src, dest); DATES[dest] = date
    # Les doublons du navigateur
    for f, n in [(T / "8841207.pdf", "8841207 (1).pdf"), (T / "attestation.pdf", "attestation (1).pdf"), (T / "attestation.pdf", "attestation (2).pdf"), (T / "menu.pdf", "menu (1).pdf"), (T / "releve_20261130.pdf", "releve_20261130 (1).pdf")]:
        shutil.copy(f, f.with_name(n)); DATES[f.with_name(n)] = DATES[f]
    # Ce qui encombre : installateurs, archives, captures, photos
    for n in ["Installer Zoom.dmg", "LogicielPhoto-12.4.dmg", "pilote-imprimante.pkg", "photos-mariage.zip", "archive.zip", "archive (1).zip", "police.zip"]: note(T / n, "2026-05-10").write_bytes(random.randbytes(20000))
    for i in range(16):
        j = f"2026-{random.randint(3, 12):02d}-{random.randint(1, 23):02d}"
        capture(note((B if i % 3 else T) / f"Capture d’écran {j} à {random.randint(8, 22)}.{random.randint(10, 59)}.{random.randint(10, 59)}.png", j), random.choice([["Votre colis arrive demain", "Suivi 6A 1187"], ["Billet de train", "Vienne, Annecy, 9 h 04"], ["Recette de crêpes", "250 g de farine", "4 œufs"], ["Mot de passe oublié ?", "Cliquez ici"], ["Annonce", "Rivana L3 essence, 2018", "Prix demandé 7 900 €"]]))
    ph = sorted((M / "Photos").glob("*.jpg"))
    for i in range(27): f = note((T, B, C / "vieux bureau")[i % 3] / f"IMG_{3000 + i * 37}.jpg", f"2026-{random.randint(1, 9):02d}-14"); Image.open(ph[i % len(ph)]).resize((700, 500)).rotate(i % 4).save(f, quality=70)
    for n, t in [("Sans titre.txt", "wifi du gîte : demander à l'accueil\n"), ("Sans titre 2.txt", "liste courses\n- lait\n- piles\n"), ("a.txt", "test\n"), ("lettre.rtf", r"{\rtf1\ansi Brouillon de lettre au syndic.}")]: note(B / n, "2026-06-06").write_text(t, "utf-8")
    # Un vieux projet de site : beaucoup de fichiers, aucun papier
    P = C / "mon-site"; (P / "node_modules/x").mkdir(parents=True); (P / "node_modules/x/README.md").write_text("module\n")
    note(P / "package.json", "2025-04-01").write_text('{"name":"mon-site"}\n')
    for i in range(60): note(P / ("docs" if i % 2 else "src") / f"page-{i}.{'md' if i % 2 else 'js'}", "2026-12-24").write_text(f"page {i} du site, voiture et contrôle\n", "utf-8")

def tout():
    if not M.exists(): sys.exit("Lance d'abord fabriquer.py")
    if D.exists(): shutil.rmtree(D)
    with ThreadPoolExecutor(4) as e: [f.result() for f in [e.submit(x) for x in voiture()]]
    reste()
    for f, d in DATES.items(): t = datetime.fromisoformat(d).timestamp() + 36000; os.utime(f, (t, t))
    print(sum(1 for f in D.rglob("*") if f.is_file()), "fichiers dans", D)

if __name__ == "__main__":
    try: tout()
    finally: shutil.rmtree(TMP, ignore_errors=True)
