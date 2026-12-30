"""Fabrique les phrases enregistrées de essais/oreille.mjs avec les voix naturelles de Pocket TTS, sur ce Mac. Entrée : [["voix", "phrase", "fichier.wav"], …]"""
import json, os, sys, wave
os.environ["HF_HUB_OFFLINE"] = "1"
from pocket_tts import TTSModel
m, voix = TTSModel.load_model(language="french_24l"), {}
for v, t, f in json.load(sys.stdin):
    if v not in voix: voix[v] = m.get_state_for_audio_prompt(v)
    s = (m.generate_audio(voix[v], t).clamp(-1, 1) * 32767).short().numpy().tobytes()
    with wave.open(f, "wb") as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(m.sample_rate); w.writeframes(s)
