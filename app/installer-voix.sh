#!/bin/bash
# Installe la voix d'Ana : Pocket TTS, de Kyutai. Elle parle sur ce Mac, sans Internet une fois installée. Facultatif : sans elle, Éclaireur écrit ses réponses au lieu de les dire.
# Environ 1,5 Go à télécharger, depuis pypi.org et huggingface.co. Pour tout enlever : effacer le dossier ~/.local/share/eclaireur/voix.
set -euo pipefail
OU="${ECLAIREUR_VOIX_DOSSIER:-$HOME/.local/share/eclaireur/voix}"
if ! "$OU/bin/python" -c "import pocket_tts" 2> /dev/null; then
  PY=""; for x in python3.14 python3.13 python3.12 python3.11 python3.10 python3; do x=$(command -v $x) && "$x" -c 'import sys; sys.exit(not (3, 10) <= sys.version_info < (3, 15))' && { PY=$x; break; }; done
  [ -n "$PY" ] || { echo "Il faut Python 3.10 ou plus (python.org)."; exit 1; }
  mkdir -p "$(dirname "$OU")"; "$PY" -m venv "$OU"; "$OU/bin/python" -m pip install --quiet "pocket-tts==4.0.1"
fi
# La première phrase va chercher la voix française ; les suivantes se passent d'Internet.
"$OU/bin/python" -I - <<'PY'
from pocket_tts import TTSModel
m = TTSModel.load_model(language="french_24l"); s = m.generate_audio(m.get_state_for_audio_prompt("estelle"), "Bonjour, je suis prête.")
print(f"Ana est prête : elle vient de fabriquer {s.shape[-1] / m.sample_rate:.1f} seconde(s) de voix.")
PY
