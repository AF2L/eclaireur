"""La voix : Pocket TTS, « estelle », la voix d'Ana, installée par app/installer-voix.sh. Rien ne sort du Mac.

Entrée, une ligne par phrase : {"id": 3, "texte": "…"} ; {"stop": 3} coupe la phrase 3.
Sortie, des paquets : numéro, longueur (deux entiers), puis le son (16 bits, mono). Longueur 0 : fin. Le premier paquet, numéro 0, dit que la voix est prête.
"""
import json
import os
import queue
import re
import struct
import sys
import threading

os.environ["HF_HUB_OFFLINE"] = "1"  # le modèle est déjà là : aucune demande vers Internet
UNITES = ("zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize").split()
DIZAINES = {2: "vingt", 3: "trente", 4: "quarante", 5: "cinquante", 6: "soixante"}


def petit(n):
    if n < 17:
        return UNITES[n]
    if n < 20:
        return "dix-" + UNITES[n - 10]
    if n < 70:
        d, u = divmod(n, 10)
        return DIZAINES[d] + ("" if u == 0 else " et un" if u == 1 else "-" + UNITES[u])
    if n < 80:
        return "soixante et onze" if n == 71 else "soixante-" + petit(n - 60)
    return "quatre-vingts" if n == 80 else "quatre-vingt-" + petit(n - 80)


def lettres(n, feminin=False):
    n = int(n)
    if n < 100:
        mot = petit(n)
    elif n < 1000:
        c, r = divmod(n, 100)
        tete = "cent" if c == 1 else UNITES[c] + " cent" + ("s" if r == 0 else "")
        mot = tete if r == 0 else tete + " " + petit(r)
    elif n < 1_000_000:
        m, r = divmod(n, 1000)
        t = lettres(m)
        tete = "mille" if m == 1 else (t[:-1] if t.endswith(("cents", "vingts")) else t) + " mille"
        mot = tete if r == 0 else tete + " " + lettres(r)
    else:
        m, r = divmod(n, 1_000_000)
        mot = lettres(m) + (" million" if m == 1 else " millions") + (" " + lettres(r) if r else "")
    return mot[:-2] + "une" if feminin and (mot == "un" or mot.endswith((" un", "-un"))) else mot


def heure(h, m):
    tete = "minuit" if h == 0 else "midi" if h == 12 else lettres(h, True) + (" heure" if h == 1 else " heures")
    return tete if not m else f"{tete} {lettres(m, True)}"


# Ce qui s'écrit en abrégé et se dit en entier. Chaque choix a été écouté par une dictée : « Go » se disait « go », « SSD » sortait « CSD ».
OCTETS = {"o": "octet", "ko": "kilo-octet", "mo": "mégaoctet", "go": "gigaoctet", "to": "téraoctet", "po": "pétaoctet"}
OCTETS.update({"kb": "kilo-octet", "mb": "mégaoctet", "gb": "gigaoctet", "tb": "téraoctet"})
MESURES = {"kbit": "kilobit", "Mbit": "mégabit", "Gbit": "gigabit", "px": "pixel", "Mpx": "mégapixel", "ms": "milliseconde", "s": "seconde", "min": "minute", "i/s": "image par seconde", "ips": "image par seconde", "fps": "image par seconde", "ppp": "point par pouce", "dpi": "point par pouce",
           "km": "kilomètre", "m": "mètre", "cm": "centimètre", "mm": "millimètre", "m²": "mètre carré", "kg": "kilo", "g": "gramme", "°": "degré", "°C": "degré"}
MESURES.update({e: mot for o, mot in OCTETS.items() for e in ((o,) if o == "o" else (o, o.upper(), o.capitalize()))})
FREQUENCES = {"Hz": "hertz", "kHz": "kilohertz", "MHz": "mégahertz", "GHz": "gigahertz"}
FEMININS = ("seconde", "minute", "milliseconde", "image")
SIGLES = {"IA": "intelligence artificielle", "SSD": "S S D", "HEIC": "H E I C", "MOV": "M O V", "OVH": "O V H", "HT": "hors taxes", "TTC": "toutes taxes comprises", "DOC": "Word", "DOCX": "Word", "XLS": "Excel", "XLSX": "Excel", "PPT": "PowerPoint", "PPTX": "PowerPoint", "TXT": "texte"}
ABREGES = {"Mme": "madame", "Mlle": "mademoiselle", "etc.": "et cetera", "p. ex.": "par exemple", "tél.": "téléphone", "réf.": "référence", "env.": "environ", "max.": "maximum"}
EXTENSIONS = r"\.(pdf|jpe?g|png|heic|gif|zip|docx?|xlsx?|pptx?|csv|txt|rtf|mp[34]|mov|wav|m4a|html?|svg|webp|dmg)\b"
_mots = lambda d: "|".join(re.escape(x) for x in sorted(d, key=len, reverse=True))


def mesure(m):
    """« 65,3 Go » : le nombre reste, l'unité se dit en entier. Au pluriel à partir de deux."""
    n, u, seconde = m[1], m[2], " par seconde" if m[3] else ""
    if u in FREQUENCES:
        return f"{n} {FREQUENCES[u]}"
    un, *suite = MESURES[u].split(" ", 1)
    mot = " ".join([un + ("s" if float(n.replace(",", ".")) >= 2 else ""), *(["carrés" if suite == ["carré"] and float(n.replace(",", ".")) >= 2 else suite[0]] if suite else [])])
    return f"{lettres(n, True) if un in FEMININS and n.isdigit() and len(n) < 10 else n} {mot}{seconde}"


def abreges(t):
    t = re.sub(EXTENSIONS, lambda m: " " + m[1].upper(), t, flags=re.I)
    t = re.sub(rf"(?<![\w,])(\d+(?:,\d+)?) ?({_mots({**MESURES, **FREQUENCES})})(/s)?(?![\w²/])", mesure, t)
    t = re.sub(r"\b(en|de|des|les|par) (ko|Mo|Go|To)\b", lambda m: f"{m[1]} {OCTETS[m[2].lower()]}s", t)
    t = re.sub(rf"(?<!\w)({_mots(SIGLES)})(?!\w)", lambda m: SIGLES[m[1]], t)
    t = re.sub(rf"(?<!\w)({_mots(ABREGES)})(?!\w)", lambda m: ABREGES[m[1]], t)
    return re.sub(r"\bM\. (?=[A-ZÀ-Ý])", "monsieur ", t).replace("&", " et ")


def oral(t):
    """Une phrase écrite, telle qu'on la dit : « 1 344,33 € » devient « mille trois cent quarante-quatre euros trente-trois »."""
    t = re.sub(r"[\u00a0\u202f\u2009]", " ", t).replace("’", "'")
    t = re.sub(r"[*#`_•«»\"“”]", " ", t)
    t = re.sub(r"(?<=\d) (?=\d{3}(?!\d))", "", t)  # « 1 344 » devient « 1344 »
    t = re.sub(r"\bn° ?", "numéro ", t, flags=re.I)
    t = re.sub(r"\b1er\b", "premier", t)
    t = re.sub(r"(?<=à )(\d{1,2}):(\d{2})\b", r"\1 h \2", t)
    t = re.sub(r"\b(\d{1,2}) ?h(?: ?(\d{2}))?\b", lambda m: heure(int(m[1]), int(m[2] or 0)), t)
    t = abreges(t)
    t = re.sub(r"(?<=[A-Za-zÀ-ÿ])(?=\d)|(?<=\d)(?=[A-Za-zÀ-ÿ])(?!(?:er|re|e|ème|nde?)\b)", " ", t)  # « MP3 », « 4K »
    t = re.sub(r"(\d+),(\d{2}) ?€", lambda m: f"{m[1]} euro{'' if m[1] in '01' else 's'}" + (f" {m[2]}" if int(m[2]) else ""), t)
    t = re.sub(r"(\d+),(\d+)", lambda m: f"{m[1]} virgule " + "zéro " * (len(m[2]) - len(m[2].lstrip("0"))) + (m[2].lstrip("0") or ""), t)
    t = re.sub(r"(?<=\d)\.(?=\d)", " point ", t)
    t = re.sub(r"\b1 ?€", "1 euro", t).replace("€", " euros").replace("%", " pour cent")
    return " ".join(re.sub(r"\d+", lambda m: lettres(m[0]) if len(m[0]) < 10 else " ".join(UNITES[int(c)] for c in m[0]), t).split())


def principal():
    son, sys.stdout = os.fdopen(os.dup(1), "wb"), sys.stderr  # rien d'autre que le son ne doit sortir par là
    os.dup2(2, 1)
    demandes, coupees = queue.Queue(), set()

    def recevoir():
        for ligne in sys.stdin:
            d = json.loads(ligne)
            coupees.add(d["stop"]) if "stop" in d else demandes.put(d)
        os._exit(0)  # Éclaireur est fermé, même pendant qu'Ana se prépare

    threading.Thread(target=recevoir, daemon=True).start()

    from pocket_tts import TTSModel
    modele = TTSModel.load_model(language="french_24l")
    voix = modele.get_state_for_audio_prompt("estelle")
    list(modele.generate_audio_stream(voix, "Bonjour."))

    def paquet(numero, donnees=b""):
        son.write(struct.pack("<II", numero, len(donnees)) + donnees)
        son.flush()

    paquet(0, json.dumps({"taux": modele.sample_rate}).encode())
    while True:
        d = demandes.get()
        try:
            if d["id"] not in coupees:
                for x in modele.generate_audio_stream(voix, oral(d["texte"])):
                    if d["id"] in coupees:
                        break
                    paquet(d["id"], (x.clamp(-1, 1) * 32767).short().numpy().tobytes())
        except Exception as e:  # noqa: BLE001 - une phrase ratée ne rend pas l'écran muet
            print("voix :", e, file=sys.stderr)
        coupees.discard(d["id"])
        paquet(d["id"])


if __name__ == "__main__":
    principal()
