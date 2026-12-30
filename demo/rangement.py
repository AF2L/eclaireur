#!/usr/bin/env python3
"""Fabrique demo/Rangement : des Documents déjà rangés, et des Téléchargements et un Bureau en vrac. Tout est INVENTÉ.
Sert à essayer le tri à la voix, et à mesurer s'il se trompe : essais/mesures/tri-verite.json dit où va chaque papier.
Les pièges : un bail de garage (rien à voir avec la voiture), un contrat de sport, une facture de vélo, un billet de train."""
import json, os, random, shutil, sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from fabriquer import ICI, TMP, Image, devis, image_de, lettre, pdf, photo, scanner
from bazar import capture

random.seed(23)
D, M = ICI / "Rangement", ICI / "Maison"
T, B, C = D / "Téléchargements", D / "Bureau", D / "Documents"
VERITE, DATES = {}, {}
def pose(f, ou, date): VERITE[str(f.relative_to(D))] = ou; DATES[f] = date; f.parent.mkdir(parents=True, exist_ok=True); return f
def rang(*l): return "<table>" + "".join(f"<tr><td>{a}</td><td class=n>{b}</td></tr>" for a, b in l) + "</table>"

def papiers():
    ecole = lambda date, corps: lettre("École Jean-Moulin", f"Vienne, le {date}", corps)
    mutuelle = lambda date, corps: lettre("Mutuelle du Rhône", f"Contrat n° HA-48213<br>Vienne, le {date}", corps)
    impots = lambda titre, corps: lettre("Direction des impôts (exemple)", titre, corps)
    return [
        # Voiture
        lambda: pdf(pose(T / "F-2391.pdf", "Voiture", "2026-11-19"), devis("Garage Perrin", "F-2391", "Le 19 novembre 2026", [("Quatre pneus neige 195/65 R15", 356), ("Montage et équilibrage", 60)], "Rivana L3, AB-000-CD. Payé par carte.", "Facture")),
        lambda: scanner(image_de(lettre("Centre auto Isère", "Le 21 décembre 2026", "<h1>Contre-visite</h1><p>Véhicule Rivana L3, immatriculé AB-000-CD, 97 105 km.</p><p>Le défaut de feu de recul est corrigé. Résultat du contrôle technique : favorable.</p>"), "body{padding:80px 86px;font-size:17px}")).save(pose(T / "scan0031.pdf", "Voiture", "2026-12-21"), "PDF", resolution=218, quality=80),
        lambda: pdf(pose(B / "avis_20261004.pdf", "Voiture", "2026-10-09"), lettre("Service des amendes (exemple)", "Le 4 octobre 2026", "<h1>Avis de contravention</h1><p>Véhicule AB-000-CD, marque Rivana. Stationnement gênant, rue Victor-Hugo à Vienne.</p>" + rang(("Montant à payer", "35 €"), ("Avant le", "18 novembre 2026")))),
        # Assurance
        lambda: pdf(pose(T / "echeancier.pdf", "Assurance", "2026-12-20"), mutuelle("20 décembre 2026", "<h1>Votre échéancier 2027</h1><p>Voici les dates de prélèvement de votre cotisation habitation.</p>" + rang(("1er mars 2027", "169 €"), ("1er septembre 2027", "169 €")))),
        lambda: pdf(pose(T / "attestation_rc.pdf", "Assurance", "2026-06-22"), mutuelle("22 juin 2026", "<h1>Attestation de responsabilité civile</h1><p>La Mutuelle du Rhône atteste que Mme et M. Marchand sont garantis en responsabilité civile pendant leurs vacances, du 1er au 31 août 2026.</p>")),
        # École
        lambda: pdf(pose(T / "document (4).pdf", "École", "2026-12-17"), ecole("17 décembre 2026", "<h1>Autorisation de sortie</h1><p>J’autorise Lou Marchand, élève de CM1, à participer à la classe de neige du 8 au 12 mars 2027.</p><p>Signature des parents :</p>")),
        lambda: pdf(pose(B / "S3.pdf", "École", "2026-12-20"), "<h1>Cantine, semaine du 18 janvier 2027</h1><table><tr><th>Lundi</th><td>Soupe de légumes, saucisse et purée, clémentine</td></tr><tr><th>Mardi</th><td>Betteraves, couscous, fromage blanc</td></tr><tr><th>Jeudi</th><td>Salade de pâtes, poulet et haricots, compote</td></tr><tr><th>Vendredi</th><td>Céleri, poisson pané et riz, yaourt</td></tr></table>"),
        lambda: pdf(pose(T / "LSU_T1.pdf", "École", "2026-12-18"), ecole("18 décembre 2026", "<h1>Bilan du premier trimestre</h1><p>Élève : Lou Marchand, classe de CM1.</p>" + rang(("Français", "objectifs atteints"), ("Mathématiques", "objectifs dépassés"), ("Sport", "objectifs atteints")) + "<p>Lou participe bien. La lecture à voix haute progresse.</p>")),
        # Impôts
        lambda: pdf(pose(T / "2B77-notif.pdf", "Impôts", "2026-12-10"), impots("Le 10 décembre 2026", "<h1>Prélèvement à la source : votre nouveau taux</h1><p>À partir de janvier 2027, votre taux passe à 4,1 %. Il est calculé d’après votre revenu fiscal de référence et votre nombre de parts.</p>")),
        lambda: pdf(pose(B / "a_garder.pdf", "Impôts", "2026-05-28"), impots("Revenus 2025", "<h1>Déclaration de revenus : accusé de réception</h1><p>Votre déclaration des revenus 2025 a été reçue le 28 mai 2026.</p>" + rang(("Revenu fiscal de référence estimé", "42 910 €"), ("Nombre de parts", "2,5")))),
        # Dépenses
        lambda: pdf(pose(T / "releve_20261225.pdf", "Dépenses", "2026-12-26"), RELEVE),
        lambda: pdf(pose(T / "FA-99871.pdf", "Dépenses", "2026-12-05"), devis("Téléo", "FA-99871", "Le 5 décembre 2026", [("Abonnement internet, décembre 2026", 31.99), ("Location du boîtier", 5)], "Prélèvement automatique le 12 décembre 2026.", "Facture")),
        # Santé
        lambda: pdf(pose(T / "CR-55120.pdf", "Santé", "2026-12-08"), lettre("Laboratoire des Halles", "Le 8 décembre 2026", "<h1>Résultats d’analyses</h1><p>Patiente : Mme Claire Marchand. Prescripteur : Dr Lemaire.</p>" + rang(("Hémoglobine", "13,4 g/dL"), ("Ferritine", "28 µg/L"), ("Vitamine D", "19 ng/mL")))),
        lambda: pose(B / "Sans titre 3.txt", "Santé", "2026-12-15").write_text("Docteur Lemaire : rappeler pour l'ordonnance\npharmacie avant samedi\nrendez-vous dentiste Lou à confirmer\n", "utf-8"),
        # Recettes
        lambda: pose(B / "crepes.txt", "Recettes", "2026-02-01").write_text("Crêpes\n\n- 250 g de farine\n- 4 oeufs\n- 1/2 litre de lait\n- 1 pincée de sel\n- 50 g de beurre fondu\n\nMélanger la farine et les oeufs, ajouter le lait peu à peu. Laisser reposer une heure. Cuire à la poêle.\n", "utf-8"),
        lambda: pose(T / "note-iphone-12.md", "Recettes", "2026-10-30").write_text("# Risotto aux champignons\n\n- 300 g de riz\n- 1 oignon\n- 250 g de champignons\n- 1 litre de bouillon\n- 40 g de parmesan\n\nFaire revenir l'oignon, ajouter le riz, puis le bouillon louche par louche. Cuire 18 minutes.\n", "utf-8"),
        # Fuite cuisine
        lambda: pdf(pose(T / "D-1140.pdf", "Fuite cuisine", "2026-12-24"), devis("Atelier Bonnard", "D-1140", "Vienne, le 24 décembre 2026", [("Remplacement du plan de travail abîmé par l’eau", 640), ("Peinture du placard bas", 130)], "Devis complémentaire au D-1127. Valable deux mois.")),
        lambda: pose(B / "mail.txt", "Fuite cuisine", "2026-12-23").write_text("De : cabinet Aubry, expert\n\nBonjour,\nje passerai voir la cuisine le 5 janvier à 14 h pour le dégât des eaux.\nPréparez le constat amiable, les devis de remise en état et le joint abîmé.\n", "utf-8"),
        # Nulle part : aucun dossier ne convient, le tri doit le dire
        lambda: pdf(pose(T / "bail.pdf", None, "2026-09-01"), lettre("M. Granger, propriétaire", "Le 1er septembre 2026", "<h1>Bail de garage</h1><p>M. Granger loue à M. Marchand un garage fermé, 3 impasse des Acacias à Vienne, pour y entreposer des meubles.</p>" + rang(("Loyer mensuel", "70 €"), ("Dépôt de garantie", "140 €")))),
        lambda: pdf(pose(T / "contrat_adhesion.pdf", None, "2026-09-14"), lettre("Salle Tonic Vienne", "Adhérent n° 5521", "<h1>Contrat d’adhésion</h1><p>Abonnement annuel à la salle de sport, accès illimité, cours collectifs compris.</p>" + rang(("Par mois", "29 €"),) + "<p>Résiliable à tout moment avec un mois de préavis.</p>")),
        lambda: pdf(pose(T / "facture_4471.pdf", None, "2026-04-18"), devis("Cycles Berlioz", "4471", "Le 18 avril 2026", [("Vélo enfant 24 pouces", 279), ("Casque et antivol", 58)], "Garantie deux ans.", "Facture")),
        lambda: pdf(pose(T / "e-billet.pdf", None, "2026-12-11"), "<h1>Votre billet de train</h1>" + rang(("Départ", "Vienne, 9 h 04"), ("Arrivée", "Annecy, 11 h 52"), ("Date", "samedi 9 janvier 2027"), ("Place", "voiture 6, siège 41")) + "<p>Présentez ce billet à bord avec une pièce d’identité.</p>"),
        lambda: pdf(pose(B / "notice.pdf", None, "2026-03-03"), "<h1>Lave-linge LX 700</h1><h2>Première mise en service</h2><p>Retirez les quatre vis de transport. Raccordez le tuyau d’arrivée d’eau, puis le tuyau de vidange. Lancez un cycle à vide à 60 degrés.</p><h2>Entretien</h2><p>Nettoyez le filtre deux fois par an.</p>"),
        lambda: pdf(pose(B / "CV Claire 2026.pdf", None, "2026-03-22"), "<h1>Claire Marchand</h1><p>Graphiste, quinze ans d’expérience</p><h2>Expérience</h2><p>Depuis 2018 : directrice artistique, agence Papier Bleu, Lyon.</p><p>2011 à 2018 : graphiste indépendante.</p><h2>Formation</h2><p>Diplôme supérieur d’arts appliqués, Lyon.</p>"),
        lambda: pose(B / "liste.txt", None, "2026-12-01").write_text("idées cadeaux\n- Lou : jumelles\n- Papi : livre sur les Alpes\n- Claire : théière\n", "utf-8"),
        lambda: pose(B / "Nouveau dossier/a.txt", None, "2026-06-06").write_text("test\n", "utf-8"),
    ]

RELEVE = lettre("Banque des Alpes (exemple)", "Compte n° 000 214<br>Décembre 2026", "<h1>Relevé de compte</h1>" + rang(("03/12 Supermarché des Halles", "− 84,20 €"), ("05/12 Virement salaire", "+ 2 340,00 €"), ("12/12 Téléo internet", "− 36,99 €"), ("15/12 Électricité", "− 96,00 €"), ("22/12 Rossi Plomberie", "− 780,00 €"), ("Solde au 25/12", "1 912,45 €")))

def reste():
    for x in M.iterdir():
        if x.is_dir() and x.name != "À trier": shutil.copytree(x, C / x.name)
    ph = sorted((M / "Photos").glob("*.jpg"))
    for i, n in enumerate(["IMG_6120.jpg", "IMG_6121.jpg", "IMG_6124.jpg", "IMG_6130.jpg", "IMG_6188.jpg", "IMG_6201.jpg"]): Image.open(ph[i]).transpose(Image.FLIP_LEFT_RIGHT).save(pose((T, B)[i % 2] / n, "Photos", f"2026-08-{10 + i}"), quality=82)
    capture(pose(B / "Capture d’écran 2026-12-02 à 10.14.22.png", None, "2026-12-02"), ["Votre colis arrive demain", "Suivi 6A 1187"]); capture(pose(B / "Capture d’écran 2026-11-20 à 18.40.03.png", None, "2026-11-20"), ["Réglages Wi-Fi", "Réseau invité"])
    shutil.copy(M / "École/menu cantine janvier.pdf", pose(T / "menu cantine janvier (1).pdf", "copie", "2026-12-18")); shutil.copy(M / "Voiture/facture garage juillet.pdf", pose(T / "F-2207.pdf", "copie", "2026-07-03"))
    pose(T / "Installer Zoom.dmg", None, "2026-05-10").write_bytes(random.randbytes(20000)); pose(T / "archive.zip", None, "2026-05-10").write_bytes(random.randbytes(20000))
    # Un dossier reçu tel quel dans les Téléchargements : le tri n'y touche pas
    f = T / "Dossier notaire/projet acte.txt"; f.parent.mkdir(); f.write_text("Projet d'acte, étude Vallier, Vienne. À relire avant le 20 janvier.\n", "utf-8")

def tout():
    if not M.exists(): sys.exit("Lance d'abord fabriquer.py")
    if D.exists(): shutil.rmtree(D)
    for d in (T, B, C): d.mkdir(parents=True)
    with ThreadPoolExecutor(4) as e: [f.result() for f in [e.submit(x) for x in papiers()]]
    reste()
    for f, d in DATES.items(): t = datetime.fromisoformat(d).timestamp() + 36000; os.utime(f, (t, t))
    (ICI.parent / "essais/mesures/tri-verite.json").write_text(json.dumps(dict(sorted(VERITE.items())), ensure_ascii=False, indent=1) + "\n", "utf-8")
    print(len(VERITE), "fichiers en vrac dans", D)

if __name__ == "__main__":
    try: tout()
    finally: shutil.rmtree(TMP, ignore_errors=True)
