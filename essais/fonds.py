"""Les bruits de fond des essais (essais/bruit.mjs), fabriqués sur ce Mac : une conversation à trois voix et une musique avec batterie. Argument : le dossier où les ranger."""
import os, sys, wave
import numpy as np
OU, F = sys.argv[1], 24000
def ecrire(nom, x):
    x = np.concatenate([x[:-1200], x[-1200:] * np.linspace(1, 0, 1200)]); x = x / np.abs(x).max() * .7
    with wave.open(os.path.join(OU, nom), "wb") as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(F); w.writeframes((x * 32767).astype("<i2").tobytes())
def musique():
    n, r = F * 32, np.random.default_rng(7); t, x = np.arange(n) / F, np.zeros(n)
    accords = [[220, 261.6, 329.6], [174.6, 220, 261.6], [261.6, 329.6, 392], [196, 246.9, 293.7]]
    for m in range(16):
        a, z = m * 2 * F, (m + 1) * 2 * F; s = t[a:z] - t[a]; ac = accords[m % 4]
        for f in ac: x[a:z] += .16 * np.exp(-s * .7) * sum(np.sin(2 * np.pi * f * k * s) / k for k in (1, 2, 3, 4))
        for b in range(4):  # basse et grosse caisse sur chaque temps, caisse claire un temps sur deux, charleston deux fois par temps
            d = a + b * F // 2; s2 = np.arange(F // 2) / F; x[d:d + F // 2] += .3 * np.exp(-s2 * 5) * np.sin(2 * np.pi * ac[0] / 2 * s2) + .55 * np.exp(-s2 * 22) * np.sin(2 * np.pi * (50 + 60 * np.exp(-s2 * 30)) * s2)
            if b % 2: x[d:d + F // 2] += .3 * np.exp(-s2 * 18) * r.standard_normal(F // 2)
            for e in (0, F // 4): k = np.arange(F // 8) / F; x[d + e:d + e + F // 8] += .09 * np.exp(-k * 60) * np.diff(r.standard_normal(F // 8 + 1))
        for i, f in enumerate([ac[2], ac[1] * 2, ac[2] * 2, ac[1] * 2]): d = a + i * F // 2; s2 = np.arange(F // 2) / F; x[d:d + F // 2] += .2 * np.exp(-s2 * 3) * np.sin(2 * np.pi * f * s2 + 2 * np.sin(2 * np.pi * 5 * s2))
    ecrire("fond-musique.wav", x)
DITS = [("estelle", "Tu as vu la météo pour demain ? Ils annoncent encore de la pluie toute la journée."), ("marius", "Oui, et moi qui voulais laver la voiture et tondre la pelouse avant le week-end."), ("eve", "On peut toujours aller au marché dimanche matin, il faudrait acheter des légumes et du pain."),
    ("estelle", "D'accord, mais il faut passer chez ma mère avant midi, elle nous attend pour le repas."), ("marius", "Je lui ai téléphoné hier soir, elle m'a parlé pendant une heure de ses voisins et de leur chien."), ("eve", "Il paraît que le petit supprime tous ses jeux, il n'ouvre même plus son ordinateur."),
    ("estelle", "C'est normal à cet âge-là, il préfère montrer ses photos de vacances à ses copains."), ("marius", "Bon, on mange quoi ce soir ? Il reste des pâtes et deux tomates dans le frigo."), ("eve", "Fais simple, ouvre une boîte de thon et range un peu la cuisine en attendant.")]
def conversation():
    os.environ["HF_HUB_OFFLINE"] = "1"; from pocket_tts import TTSModel
    m = TTSModel.load_model(language="french_24l"); v, l = {}, []
    for q, p in DITS:
        if q not in v: v[q] = m.get_state_for_audio_prompt(q)
        s = m.generate_audio(v[q], p).numpy().astype(float); l += [s / np.sqrt((s ** 2).mean()), np.zeros(F // 6)]
    assert m.sample_rate == F; ecrire("fond-conversation.wav", np.concatenate(l))
musique(); conversation()
