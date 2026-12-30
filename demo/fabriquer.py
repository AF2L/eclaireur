#!/usr/bin/env python3
"""Fabrique demo/Maison : une cinquantaine de papiers INVENTÉS (noms, montants et entreprises fictifs).
Le piège voulu : l'avenant qui change la franchise est un scan mal nommé, dans « À trier »."""
import os, threading, random, shutil, subprocess, sys, tempfile, time
from datetime import datetime
from pathlib import Path
from PIL import Image, ImageFilter, ImageDraw, ImageChops
import openpyxl
from openpyxl.styles import Font

ICI = Path(__file__).resolve().parent
D = ICI / "Maison"
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
random.seed(7)
TMP = Path(tempfile.mkdtemp(prefix="eclaireur-demo-"))
PROFIL = TMP / "profil"

CSS = """@page{size:A4;margin:20mm 21mm 22mm}*{box-sizing:border-box}body{font:11pt/1.5 'Helvetica Neue',Arial,sans-serif;color:#1c1f24;margin:0}
h1{font-size:21pt;line-height:1.15;margin:0 0 6mm}h2{font-size:13.5pt;margin:8mm 0 2.5mm;break-after:avoid}h3{font-size:11pt;margin:4mm 0 1mm;break-after:avoid}p{margin:0 0 2.6mm;text-align:left}
table{border-collapse:collapse;width:100%;margin:4mm 0}td,th{border-bottom:.3mm solid #c9cdd3;padding:2.2mm 1.5mm;text-align:left;vertical-align:top}th{font-size:9pt;color:#555c66}td.n,th.n{text-align:right;white-space:nowrap}
.tete{display:flex;justify-content:space-between;margin-bottom:12mm;font-size:9.5pt;color:#444}.marque{font-size:15pt;font-weight:700}.petit{font-size:9pt;color:#555}.total td{font-weight:700;border-bottom:0;font-size:12.5pt}"""

def chrome(*args):
    for n in range(3):   # sur un Mac très occupé, Chrome rate parfois son démarrage : on réessaie avec un profil neuf
        try: return subprocess.run([CHROME, "--headless=new", f"--user-data-dir={PROFIL}-{threading.get_ident()}-{n}", "--no-first-run", "--hide-scrollbars", *args],
                                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=60, check=True)
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired):
            if n == 2: raise
            time.sleep(2)

def page(corps, css=""):
    f = TMP / f"p{random.randrange(10**9)}.html"
    f.write_text(f"<!doctype html><html lang=fr><meta charset=utf-8><style>{CSS}{css}</style><body>{corps}</body></html>", "utf-8")
    return f

def pdf(dest, corps, css=""):
    dest.parent.mkdir(parents=True, exist_ok=True)
    chrome("--no-pdf-header-footer", f"--print-to-pdf={dest}", page(corps, css).as_uri())

def image_de(corps, css="", w=900, h=1273):
    f = TMP / f"i{random.randrange(10**9)}.png"
    chrome(f"--screenshot={f}", f"--window-size={w},{h}", "--force-device-scale-factor=2", page(corps, css).as_uri())
    return Image.open(f).convert("RGB")

def scanner(img, angle=.7, papier=(246, 244, 238)):
    img = ImageChops.multiply(img, Image.new("RGB", img.size, papier)).rotate(angle, expand=False, fillcolor=(228, 226, 220), resample=Image.BICUBIC)
    bruit = Image.effect_noise(img.size, 16).convert("RGB")
    return Image.blend(img, ImageChops.overlay(img, bruit), .35).filter(ImageFilter.GaussianBlur(.6))

def photo(img):
    """Une feuille photographiée sur une table en bois, avec une ombre."""
    W, H = 2000, 2660
    table = Image.new("RGB", (W, H), (116, 84, 60)); d = ImageDraw.Draw(table)
    for y in range(0, H, 6):
        c = random.randint(-9, 9); d.line([(0, y), (W, y + random.randint(-14, 14))], fill=(116 + c, 84 + c, 60 + c), width=7)
    table = table.filter(ImageFilter.GaussianBlur(2.4))
    f = img.resize((1640, int(1640 * img.height / img.width)))
    f = ImageChops.multiply(f, Image.new("RGB", f.size, (250, 247, 238)))
    m = Image.new("L", f.size, 255)
    f, m = f.rotate(-2.2, expand=True, resample=Image.BICUBIC), m.rotate(-2.2, expand=True, resample=Image.BICUBIC)
    x, y = (W - f.width) // 2, (H - f.height) // 2
    ombre = Image.new("L", (W, H), 0); ombre.paste(m, (x + 18, y + 26)); ombre = ombre.filter(ImageFilter.GaussianBlur(26)).point(lambda v: int(v * .55))
    table.paste((40, 28, 20), (0, 0), ombre); table.paste(f, (x, y), m)
    voile = Image.linear_gradient("L").resize((W, H)).point(lambda v: 255 - v * 46 // 255)
    return ImageChops.multiply(table, voile.convert("RGB"))

def tete(marque, droite): return f"<div class=tete><div><div class=marque>{marque}</div></div><div style='text-align:right'>{droite}</div></div>"
CLIENT = "Mme et M. Marchand<br>14 rue des Tilleuls<br>38200 Vienne"

# ---------- Contrat d'assurance ----------
ARTICLES = [
 ("1. Objet du contrat", ["Le présent contrat garantit l’habitation désignée aux conditions particulières, ses dépendances et le mobilier qu’elle contient, contre les événements énumérés aux articles 3 à 7.", "Il garantit également la responsabilité civile de l’assuré et des personnes vivant habituellement au foyer, dans les limites fixées à l’article 8.", "Les conditions particulières complètent les présentes conditions générales. En cas de contradiction, les conditions particulières et leurs avenants l’emportent."]),
 ("2. Définitions", ["Assuré : le souscripteur, son conjoint, leurs enfants et toute personne vivant habituellement au foyer.", "Sinistre : toute conséquence dommageable d’un événement garanti par le contrat. Constitue un seul sinistre l’ensemble des dommages ayant la même cause.", "Franchise : somme restant à la charge de l’assuré pour chaque sinistre, déduite du montant de l’indemnité.", "Vétusté : dépréciation d’un bien due à l’usage ou à l’ancienneté. Elle est estimée par l’expert au jour du sinistre.", "Embellissements : peintures, papiers peints, parquets, placards intégrés et cuisines aménagées."]),
 ("3. Incendie et événements assimilés", ["Sont garantis les dommages causés par l’incendie, l’explosion, l’implosion, la chute directe de la foudre et les fumées accidentelles.", "Sont exclus les dommages causés par un excès de chaleur sans embrasement, notamment les brûlures de cigarette ou de fer à repasser.", "Les frais de déblai et de démolition imposés par les autorités sont remboursés dans la limite de dix pour cent de l’indemnité versée au titre du bâtiment."]),
 ("4. Dégâts des eaux", ["4.1 Événements garantis. Sont garantis les dommages causés par les fuites, ruptures et débordements accidentels des conduites d’eau non enterrées, des appareils à effet d’eau et des installations de chauffage.", "4.2 Étendue de la garantie. La garantie couvre la remise en état des embellissements et du mobilier endommagés par l’eau, y compris les peintures, les sols et les placards intégrés.", "4.3 Ce qui n’est pas garanti. La réparation de la conduite, du joint ou de l’appareil à l’origine de la fuite reste à la charge de l’assuré.", "4.4 Franchise. Une franchise de 150 € est déduite de chaque indemnité versée au titre des dégâts des eaux.", "4.5 Prévention. En période de gel, l’assuré vidange les conduites des locaux non chauffés. À défaut, l’indemnité est réduite de moitié."]),
 ("5. Tempête, grêle et neige", ["Sont garantis les dommages causés par l’action directe du vent, le choc d’un corps renversé ou projeté par le vent, la grêle sur les toitures et le poids de la neige.", "L’intensité de l’événement est appréciée au vu des dommages causés aux bâtiments de bonne construction situés dans un rayon de cinq kilomètres, ou d’une attestation de la station météorologique la plus proche.", "Les stores, antennes et clôtures sont garantis lorsqu’ils sont endommagés en même temps que le bâtiment."]),
 ("6. Vol et vandalisme", ["Sont garantis la disparition, la destruction ou la détérioration des biens assurés à la suite d’un vol commis par effraction, par escalade ou avec violence.", "Les bijoux et objets de valeur sont garantis dans la limite de trente pour cent du capital mobilier.", "Pendant une absence de plus de quatre-vingt-dix jours consécutifs par an, la garantie vol est suspendue pour les objets de valeur.", "L’assuré dépose plainte dans les vingt-quatre heures et transmet le récépissé à la mutuelle."]),
 ("7. Bris de glace", ["Sont garantis les bris accidentels des vitres, baies, vérandas, miroirs fixes, plaques de cuisson et parois de douche.", "Les frais de clôture provisoire sont remboursés sur présentation d’une facture acquittée."]),
 ("8. Responsabilité civile", ["La mutuelle garantit les conséquences financières de la responsabilité que l’assuré peut encourir en raison des dommages corporels, matériels et immatériels causés à des tiers.", "La garantie s’étend aux dommages causés par les animaux domestiques, à l’exclusion des chiens de première et de deuxième catégorie.", "Sont exclus les dommages causés à l’occasion d’une activité professionnelle, ou par un véhicule terrestre à moteur soumis à l’obligation d’assurance."]),
 ("9. Déclaration du sinistre", ["9.1 Délai. L’assuré déclare tout dégât des eaux dans les cinq jours ouvrés à compter du jour où il en a connaissance.", "9.2 Vol. Ce délai est ramené à deux jours ouvrés en cas de vol.", "9.3 Pièces à joindre. La déclaration est accompagnée du constat amiable signé, des photographies des dommages et des devis de remise en état.", "9.4 Retard. Si le retard cause un préjudice à la mutuelle, l’assuré peut perdre son droit à indemnité pour ce sinistre."]),
 ("10. Expertise et indemnisation", ["Les dommages sont évalués de gré à gré ou, à défaut, par expertise. Chaque partie supporte les frais de son expert.", "L’indemnité est versée dans les trente jours suivant l’accord des parties.", "La vétusté n’est pas appliquée aux embellissements de moins de dix ans."]),
 ("11. Vie du contrat", ["Le contrat est conclu pour un an et se renouvelle par tacite reconduction à son échéance.", "L’assuré peut le résilier à tout moment après la première année, sans frais ni pénalité. La résiliation prend effet un mois après la réception de la demande.", "La cotisation est payable d’avance. À défaut de paiement dans les dix jours suivant l’échéance, la mutuelle peut suspendre les garanties après mise en demeure."]),
 ("12. Réclamations et données personnelles", ["Toute réclamation est adressée au service relations sociétaires, qui répond sous deux mois. En cas de désaccord persistant, l’assuré peut saisir le médiateur.", "Les données recueillies servent à la gestion du contrat. L’assuré dispose d’un droit d’accès, de rectification et d’effacement."]),
]
COMPL = "Les montants et plafonds applicables à cet article figurent aux conditions particulières. Ils sont revus chaque année à l’échéance principale, en fonction de l’indice du coût de la construction publié au premier trimestre. L’assuré est informé de leur évolution sur son avis d’échéance."

def contrat():
    c = tete("Mutuelle du Rhône", "Contrat n° HA-48213<br>Prise d’effet : 1er mars 2023")
    c += "<h1 style='font-size:30pt;margin-top:46mm'>Assurance habitation<br>Conditions générales</h1><p style='font-size:13pt'>Formule Confort, résidence principale</p><p>Souscripteurs : Mme et M. Marchand, 14 rue des Tilleuls, 38200 Vienne</p><p class=petit style='margin-top:74mm'>Document à conserver pendant toute la durée du contrat. Mutuelle du Rhône est une entreprise fictive.</p><div style='break-after:page'></div>"
    for t, ps in ARTICLES:
        c += f"<h2>Article {t}</h2>" + "".join(f"<p>{p}</p>" for p in ps) + f"<p>{COMPL}</p>"
        if t.startswith(("2.", "3.", "5.", "6.", "8.", "10.")): c += "<p>Pour l’application de cet article, l’assuré conserve tous les justificatifs utiles : factures, photographies, certificats de garantie et relevés de compte. La mutuelle peut demander la présentation des originaux et la visite des lieux par un représentant. Un refus injustifié peut entraîner la suspension du règlement jusqu’à la production des pièces demandées.</p>"
    pdf(D / "Assurance/contrat-habitation-2023.pdf", c, "body{font-size:12.5pt;line-height:1.62}h2{margin-top:11mm;font-size:15pt}p{margin-bottom:3.6mm}")

def lettre(marque, droite, corps): return tete(marque, droite) + f"<p style='margin:0 0 12mm 95mm'>{CLIENT}</p>" + corps

def devis(marque, num, date, lignes, note, titre="Devis"):
    tot = sum(m for _, m in lignes)
    f = lambda m: f"{m:,.2f} €".replace(",", " ").replace(".", ",")
    return lettre(marque, f"{titre} n° {num}<br>{date}", f"<h1>{titre}</h1><table><tr><th>Prestation</th><th class=n>Montant TTC</th></tr>" + "".join(f"<tr><td>{a}</td><td class=n>{f(b)}</td></tr>" for a, b in lignes) + f"<tr class=total><td>Total TTC</td><td class=n>{f(tot)}</td></tr></table><p>{note}</p>")

def tout():
    if D.exists(): shutil.rmtree(D)
    for x in ["Assurance", "Fuite cuisine", "À trier", "École", "Impôts", "Dépenses", "Voiture", "Recettes", "Photos", "Santé"]: (D / x).mkdir(parents=True)
    contrat()
    pdf(D / "Assurance/attestation 2026.pdf", lettre("Mutuelle du Rhône", "Vienne, le 12 février 2026", "<h1>Attestation d’assurance</h1><p>La Mutuelle du Rhône atteste que Mme et M. Marchand sont assurés pour leur résidence principale sous le contrat n° HA-48213.</p><p>Garanties acquises : incendie, dégâts des eaux, tempête, vol, bris de glace, responsabilité civile.</p><p>Attestation valable du 1er mars 2026 au 28 février 2027.</p>"))
    h = page("<h1>Votre cotisation 2026</h1><p>Vienne, le 20 janvier 2026</p><p>Madame, Monsieur,</p><p>À compter du 1er mars 2026, votre cotisation annuelle passe de 312 € à 338 €. Cette hausse suit l’évolution du coût de la construction.</p><p>Vos garanties évoluent également. Le détail figure dans l’avenant n° 2 qui vous est adressé par courrier séparé.</p><p>Le service sociétaires, Mutuelle du Rhône</p>")
    subprocess.run(["textutil", "-convert", "docx", "-output", str(D / "Assurance/courrier cotisation.docx"), str(h)], check=True)

    # Le piège : l'avenant scanné, mal nommé, rangé ailleurs
    av = lettre("Mutuelle du Rhône", "Contrat n° HA-48213<br>Vienne, le 28 janvier 2026", "<h1>Avenant n° 2</h1><p>Le présent avenant modifie les conditions de votre contrat habitation à compter du 1er mars 2026.</p><h2>Dégâts des eaux</h2><p>La franchise prévue à l’article 4.4 est portée de 150 € à 290 € par sinistre.</p><p>En contrepartie, les frais de recherche de fuite sont désormais remboursés, dans la limite de 1 500 € par sinistre.</p><h2>Autres garanties</h2><p>Les autres dispositions du contrat restent inchangées.</p><p style='margin-top:16mm'>Pour la Mutuelle du Rhône,<br>le directeur des contrats</p>")
    scanner(image_de(av, "body{padding:80px 86px;font-size:17px}")).save(D / "À trier/scan_0007.pdf", "PDF", resolution=218, quality=80)

    ecrit = "font-family:'Bradley Hand','Noteworthy',cursive;font-weight:700;font-size:25px;color:#1f3d8f"
    champ = lambda a, b: f"<tr><td style='width:44%'>{a}</td><td><span style=\"{ecrit}\">{b}</span></td></tr>"
    ct = "<h1 style='font-size:34px'>Constat amiable de dégât des eaux</h1><table style='font-size:19px'>" + champ("Date du sinistre", "lundi 21 décembre 2026") + champ("Adresse", "14 rue des Tilleuls, Vienne") + champ("Pièce touchée", "cuisine, sous l'évier") + champ("Origine de la fuite", "joint de la conduite d'eau") + champ("Dommages constatés", "placard bas, peinture, plinthes") + champ("Assureur", "Mutuelle du Rhône HA-48213") + champ("Signature", "C. Marchand") + "</table><p style='font-size:16px'>À transmettre à votre assureur avec les photographies et les devis.</p>"
    photo(image_de(ct, "body{padding:80px 70px}", 900, 1180)).save(D / "Fuite cuisine/IMG_4471.jpg", quality=86)
    pdf(D / "Fuite cuisine/devis Rossi plomberie.pdf", devis("Rossi Plomberie", "2026-318", "Vienne, le 22 décembre 2026", [("Recherche de fuite sous évier, avec caméra", 320), ("Remplacement du joint et de 1,20 m de conduite", 460)], "Intervention réalisée le 22 décembre. Règlement à réception."))
    pdf(D / "Fuite cuisine/devis remise en état.pdf", devis("Atelier Bonnard", "D-1127", "Vienne, le 23 décembre 2026", [("Dépose et remplacement du placard bas", 1180), ("Reprise des plinthes", 210), ("Peinture du mur, deux couches", 480)], "Devis valable deux mois. Délai d’intervention : trois semaines après accord."))
    (D / "Fuite cuisine/message du plombier.txt").write_text("Rossi, 22/12, 18 h 40\n\nBonsoir Mme Marchand,\nla fuite venait bien du joint sous l'évier, la conduite était fendue sur une petite longueur.\nC'est réparé, vous pouvez rouvrir l'eau.\nGardez le joint abîmé, l'expert peut le demander.\nBonne soirée\n", "utf-8")

    pdf(D / "À trier/document (3).pdf", lettre("École Jean-Moulin", "Vienne, le 4 septembre 2026", "<h1>Attestation de scolarité</h1><p>La directrice certifie que Lou Marchand est inscrite en classe de CM1 pour l’année scolaire 2026-2027.</p>"))
    pdf(D / "À trier/facture_box_11-2026.pdf", devis("Téléo", "FA-99120", "Le 5 novembre 2026", [("Abonnement internet, novembre 2026", 31.99), ("Location du boîtier", 5)], "Prélèvement automatique le 12 novembre 2026.", "Facture"))
    (D / "À trier/sans titre.txt").write_text("rappeler le garage pour les pneus neige\nanniversaire Papi : 14 janvier\ncode du portail : demander à Claire\n", "utf-8")
    scanner(image_de("<div style='width:360px;margin:0 auto;font:19px/1.5 Menlo,monospace'><center><b>LE FOURNIL DES HALLES</b><br>Vienne<br>24/12/2026 09:12</center><br>2 BAGUETTE TRAD    2,70<br>1 BUCHE CHOCOLAT  28,00<br>6 CROISSANT        7,20<br><br><b>TOTAL EUR         37,90</b><br>CARTE BANCAIRE    37,90<br><br><center>Merci et bonnes fêtes</center></div>", "body{padding:40px 0}", 520, 620), -1.4).save(D / "À trier/IMG_4480.jpg", quality=82)

    pdf(D / "École/menu cantine janvier.pdf", "<h1>Cantine, semaine du 4 janvier 2027</h1><table><tr><th>Lundi</th><td>Velouté de courge, gratin de pâtes, compote</td></tr><tr><th>Mardi</th><td>Carottes râpées, poisson et riz, yaourt</td></tr><tr><th>Jeudi</th><td>Lentilles, omelette, fromage, poire</td></tr><tr><th>Vendredi</th><td>Salade verte, hachis de légumes, crème vanille</td></tr></table>")
    (D / "École/fournitures CM1.txt").write_text("Fournitures CM1\n\n- 4 stylos à bille\n- 1 règle plate de 30 cm\n- 2 cahiers grand format 96 pages\n- 1 compas\n- 1 paire de baskets pour le gymnase\n", "utf-8")
    h = page("<h1>Réunion de parents</h1><p>Jeudi 14 janvier 2027 à 18 h, salle polyvalente.</p><p>Ordre du jour : classe de neige, étude du soir, élection des délégués.</p><p>Le coût de la classe de neige est de 285 €, payable en trois fois.</p>")
    subprocess.run(["textutil", "-convert", "docx", "-output", str(D / "École/réunion de parents.docx"), str(h)], check=True)

    for an, rev, imp in [(2025, "41 380", "1 604"), (2026, "42 910", "1 742")]:
        pdf(D / f"Impôts/avis impôt {an}.pdf", lettre("Direction des impôts (exemple)", f"Avis {an}<br>Revenus {an-1}", f"<h1>Avis d’impôt {an}</h1><table><tr><td>Revenu fiscal de référence</td><td class=n>{rev} €</td></tr><tr><td>Nombre de parts</td><td class=n>2,5</td></tr><tr class=total><td>Impôt sur le revenu</td><td class=n>{imp} €</td></tr></table><p>Le montant est déjà prélevé à la source. Il ne vous reste rien à payer.</p>"))
    pdf(D / "Impôts/taxe foncière 2026.pdf", lettre("Direction des impôts (exemple)", "Taxe foncière 2026", "<h1>Taxe foncière 2026</h1><table><tr><td>Part communale</td><td class=n>874 €</td></tr><tr><td>Enlèvement des ordures</td><td class=n>126 €</td></tr><tr class=total><td>À payer avant le 15 octobre 2026</td><td class=n>1 000 €</td></tr></table>"))

    wb = openpyxl.Workbook(); ws = wb.active; ws.title = "2026"
    ws.append(["Date", "Catégorie", "Quoi", "Montant (€)", "Payé par"])
    cats = [("Courses", "Supermarché", 60, 190), ("Voiture", "Essence", 45, 82), ("Maison", "Électricité", 88, 141), ("École", "Cantine", 38, 64), ("Loisirs", "Cinéma", 18, 46), ("Santé", "Pharmacie", 8, 37), ("Maison", "Internet", 36.99, 36.99)]
    for mois in range(1, 13):
        for k, (c, q, a, b) in enumerate(cats):
            j = min(3 + k * 4, 24); ws.append([f"{j:02d}/{mois:02d}/2026", c, q, round(random.uniform(a, b), 2), random.choice(["Claire", "Marc"])])
    ws.append(["22/12/2026", "Maison", "Rossi Plomberie, fuite cuisine", 780, "Claire"])
    for c in ws[1]: c.font = Font(bold=True)
    for l, w in zip("ABCDE", (13, 14, 34, 14, 12)): ws.column_dimensions[l].width = w
    wb.save(D / "Dépenses/dépenses 2026.xlsx")
    for m, s in [("octobre", "2 184,20"), ("novembre", "1 932,75")]:
        lig = "".join(f"<tr><td>{random.randint(1,28):02d}/{10 if m=='octobre' else 11}</td><td>{q}</td><td class=n>{random.uniform(8,190):.2f}</td></tr>".replace(".", ",") for q in ["Carte, supermarché", "Prélèvement Téléo", "Carte, station-service", "Virement cantine", "Carte, librairie", "Prélèvement électricité", "Carte, boulangerie", "Carte, cinéma", "Retrait"])
        pdf(D / f"Dépenses/relevé {m} 2026.pdf", lettre("Banque des Deux Rives", f"Relevé de {m} 2026", f"<h1>Compte commun</h1><table><tr><th>Date</th><th>Opération</th><th class=n>Débit (€)</th></tr>{lig}<tr class=total><td></td><td>Solde en fin de mois</td><td class=n>{s} €</td></tr></table>"))

    pdf(D / "Voiture/contrôle technique.pdf", lettre("Centre auto Isère", "Le 9 juin 2026", "<h1>Contrôle technique</h1><p>Résultat : favorable avec défaillances mineures.</p><p>Usure des plaquettes de frein avant. Feu de plaque à remplacer.</p><p>Prochain contrôle avant le 9 juin 2028.</p>"))
    pdf(D / "Voiture/facture garage juillet.pdf", devis("Garage Perrin", "F-2207", "Le 3 juillet 2026", [("Plaquettes de frein avant", 142), ("Ampoule de plaque", 9), ("Main-d’œuvre", 96)], "Payé par carte.", "Facture"))
    pdf(D / "Voiture/assurance auto.pdf", lettre("Mutuelle du Rhône", "Contrat n° AU-20551", "<h1>Assurance automobile</h1><p>Formule tous risques. Franchise dommages : 350 €. Franchise bris de glace : 75 €.</p><p>Échéance annuelle : 1er juillet.</p>"))
    for n, ing in {"Tarte aux pommes": "6 pommes, 1 pâte brisée, 80 g de sucre, 40 g de beurre", "Curry de lentilles": "250 g de lentilles, 40 cl de lait de coco, 1 oignon, curry", "Pain au levain": "500 g de farine, 350 g d'eau, 100 g de levain, 10 g de sel", "Soupe de courge": "1 courge, 2 carottes, 1 oignon, 1 l de bouillon", "Gâteau au yaourt": "1 yaourt, 3 pots de farine, 2 pots de sucre, 3 œufs"}.items():
        (D / f"Recettes/{n}.md").write_text(f"# {n}\n\n## Ingrédients\n\n" + "\n".join("- " + x.strip() for x in ing.split(",")) + "\n\n## Préparation\n\nPréchauffer le four ou la casserole. Mélanger, laisser reposer, puis cuire doucement.\n", "utf-8")
    pdf(D / "Santé/ordonnance.pdf", lettre("Dr. A. Exemple", "Le 2 décembre 2026", "<h1>Ordonnance</h1><p>Document personnel inventé.</p>"))
    (D / "Santé/rendez-vous.txt").write_text("Dentiste : 12 janvier, 17 h\nOphtalmo : 3 février, 9 h 30\n", "utf-8")
    # Des images 3D faites pour la démonstration (demo/images), recadrées : aucune vraie photo. Où regarder dans l'image : gauche, haut, largeur, de 0 à 1 ; la hauteur suit la forme voulue.
    for n, (src, x, y, l), r in [("Sentier du lac", ("lac", 0, 0, 1), 1.5), ("Balcon en mai", ("erable", .40, .10, .42), .75), ("Plage", ("mer", 0, .08, 1), 1.78), ("Pique-nique", ("pomme", .17, 0, .66), 1), ("Crête au matin", ("lac", .38, .04, .60), 1.33),
                                 ("Le port", ("mer", .30, .06, .40), .8), ("Neige", ("phoque", 0, .04, 1), 1.5), ("Vignes", ("erable", 0, .16, 1), 1.9), ("Coucher de soleil", ("lac", .08, .12, .36), .7)]:
        im = Image.open(ICI / f"images/{src}.jpg").convert("RGB"); w, h = im.size; nw = l * w; nh = nw / r
        if nh > h: nw, nh = h * r, h
        g, t = min(x * w, w - nw), min(y * h, h - nh); im = im.crop((int(g), int(t), int(g + nw), int(t + nh))); im.thumbnail((1400, 1400), Image.LANCZOS); im.save(D / f"Photos/{n}.jpg", quality=88)
    # Dates vraisemblables
    dates = {"contrat-habitation-2023.pdf": "2023-02-20", "scan_0007.pdf": "2026-02-03", "attestation 2026.pdf": "2026-02-12", "courrier cotisation.docx": "2026-01-22", "IMG_4471.jpg": "2026-12-21", "devis Rossi plomberie.pdf": "2026-12-22", "message du plombier.txt": "2026-12-22", "devis remise en état.pdf": "2026-12-23", "avis impôt 2025.pdf": "2025-08-04", "avis impôt 2026.pdf": "2026-08-03", "taxe foncière 2026.pdf": "2026-09-14", "IMG_4480.jpg": "2026-12-24", "dépenses 2026.xlsx": "2026-12-24"}
    for f in D.rglob("*"):
        if f.is_file():
            t = datetime.fromisoformat(dates[f.name]).timestamp() + 36000 if f.name in dates else time.mktime((2026, random.randint(4, 11), random.randint(1, 28), 11, 0, 0, 0, 0, -1))
            os.utime(f, (t, t))
    n = sum(1 for f in D.rglob("*") if f.is_file()); print(n, "fichiers dans", D)

if __name__ == "__main__":
    try: tout()
    finally: shutil.rmtree(TMP, ignore_errors=True)
