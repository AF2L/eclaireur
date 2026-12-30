"""Monte la vidéo : les six prises bout à bout, la vraie image, la vraie voix d'Ana, les phrases dites, la phrase écrite dessous et le titre de la partie au-dessus.  python3 video/monter.py [film.mp4]
Rien n'est accéléré ni refait : seules les attentes vides entre deux ordres, une fois la réponse affichée et dite, sont raccourcies."""
import base64, json, os, shutil, subprocess, sys, tempfile, wave
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ICI = os.path.dirname(os.path.abspath(__file__)); P = os.path.join(ICI, 'prises'); film = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ICI, 'eclaireur.mp4'); T = tempfile.mkdtemp(prefix='ecl-montage-'); S = 24000
PRISES = [x for x in ('voir', 'toucher', 'nom', 'chercher', 'ia', 'ranger') if os.path.exists(f'{P}/{x}.json')]
L, H, FOND, JAUNE, BLANC, GRIS, NOIR = 1920, 1080, (6, 11, 12), (255, 214, 10), (246, 244, 238), (150, 166, 166), (10, 14, 15); l, h = 1520, 854; X, Y = (L - l) // 2, 84

def police(t, g):
    f = f'{T}/{g}.ttf'
    if not os.path.exists(f): p = instancer.instantiateVariableFont(TTFont(os.path.join(ICI, '../page/polices/schibsted/schibsted-grotesk-latin-wght-normal.woff2')), {'wght': g}); p.flavor = None; p.save(f)
    return ImageFont.truetype(f, t)
def bande(nom, texte, autre):
    """La phrase dite, en grand ; « Ana » sur fond jaune. Une autre voix dans la pièce est annoncée en gris."""
    i = Image.new('RGBA', (L, 134), (0, 0, 0, 0)); d = ImageDraw.Draw(i); reste = texte[4:].strip(' ,') if texte.startswith('Ana') else ''; tete = 'Ana' if reste else texte; fond = JAUNE
    if autre: tete, reste, fond = 'Quelqu’un d’autre', f'« {texte} »', GRIS
    t = 60
    while True:
        a = police(t, 700); la, lb = d.textlength(tete, a), d.textlength(reste, a); large = la + 52 + (24 + lb if reste else 0)
        if large < L - 160: break
        t -= 2
    x = (L - large) / 2; d.rounded_rectangle((x, 67 - t * .72, x + la + 52, 67 + t * .72), 18, fill=fond); d.text((x + 26, 66), tete, font=a, fill=NOIR, anchor='lm')
    if reste: d.text((x + la + 76, 66), reste, font=a, fill=BLANC, anchor='lm')
    i.save(f'{T}/{nom}.png'); return f'{T}/{nom}.png'
def titre(nom, texte): i = Image.new('RGBA', (L, 84), (0, 0, 0, 0)); ImageDraw.Draw(i).text((L / 2, 45), texte, font=police(38, 600), fill=BLANC, anchor='mm'); i.save(f'{T}/{nom}.png'); return f'{T}/{nom}.png'
def debut(f):
    """Où la phrase commence vraiment dans son fichier : le silence d'avant ne compte pas."""
    o = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-f', 's16le', '-ac', '1', '-ar', str(S), '-'], capture_output=True, check=True).stdout, np.int16); return float(np.argmax(np.abs(o.astype(np.int32)) > 900)) / S

m = Image.new('L', (l * 2, h * 2), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, l * 2 - 1, h * 2 - 1), 36, fill=255); m.resize((l, h), Image.LANCZOS).save(f'{T}/masque.png')
entrees = ['-loop', '1', '-i', f'{T}/masque.png']; n = 1; f = []; t = 0; K = 0; voix, bandes, titres, dites = [], [], [], []
for x in PRISES:
    j = json.load(open(f'{P}/{x}.json')); ana = json.load(open(f'{P}/{x}-ana.json')); dits = j['dits']; piste = np.zeros(int((j['fin'] + 5) * S), np.float32)
    # La voix d'Ana arrive par petits bouts, et s'arrête net quand on lui parle (« coupe ») : une seule piste, à l'heure exacte.
    for a in ana:
        if a.get('coupe'): piste[max(0, int(a['t'] * S)):] = 0; continue
        o = np.frombuffer(base64.b64decode(a['son']), np.int16).astype(np.float32); assert a['taux'] == S; q = int(a['t'] * S); c = max(0, -q)
        if len(o) > c: piste[q + c:q + len(o)] = o[c:]
    with wave.open(f'{T}/{x}.wav', 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(S); w.writeframes(piste.astype(np.int16).tobytes())
    entrees += ['-i', f'{P}/{x}.mp4', '-i', f'{T}/{x}.wav']; iv, ia = n, n + 1; n += 2
    for d in dits: d['voix'] = d['t'] + debut(d['son'])
    fins = []
    for k, d in enumerate(dits):
        # Les morceaux gardés : chaque phrase commence un peu avant d'être dite ; quand plus rien ne bouge ni ne se dit, on garde un quart de seconde après Ana, huit dixièmes après une image.
        dernier = k + 1 == len(dits); a = d['voix'] - (.6 if k == 0 else .15); suite = j['fin'] if dernier else dits[k + 1]['voix'] - .15; o = np.nonzero(np.abs(piste[int(d['voix'] * S):int(suite * S)]) > 500)[0]; parle = d['voix'] + o[-1] / S if len(o) else 0
        bouge = max(d['vu'], d['t'] + d['duree']); b = min(suite, max(bouge, parle) + (1.8 if dernier else .25 if parle > bouge + .5 else .8)); D = b - a
        for c in j['chapitres']:
            if c['avant'] == k: entrees += ['-loop', '1', '-i', titre(f't{n}', c['titre'])]; titres.append([n, t]); n += 1
        f.append(f'[{iv}:v]trim={a:.3f}:{b:.3f},setpts=PTS-STARTPTS,fps=30,scale={l}:{h}:flags=lanczos,setsar=1[v{K}];[{ia}:a]atrim={a:.3f}:{b:.3f},asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo,afade=t=in:d=0.02,afade=t=out:st={D - .04:.3f}:d=0.04[a{K}]')
        entrees += ['-loop', '1', '-i', bande(f'b{K}', d['texte'], d.get('qui') == 'marius'), '-i', d['son']]; bandes.append((n, t + max(0, d['voix'] - a - .1), t + D)); voix.append((n + 1, t + d['voix'] - a - .05, d['voix'] - d['t'] - .05)); n += 2; dites.append(f"{t + d['voix'] - a:.1f} {d['texte']}"); t += D; K += 1
f.append(''.join(f'[v{k}][a{k}]' for k in range(K)) + f'concat=n={K}:v=1:a=1[vv][ana]'); f.append(f'[vv]format=rgba[ecran];[0:v]format=gray,fps=30[m];[ecran][m]alphamerge=shortest=1[rond];color=c=0x{FOND[0]:02x}{FOND[1]:02x}{FOND[2]:02x}:s={L}x{H}:r=30:d={t:.3f}[fond];[fond][rond]overlay={X}:{Y}:shortest=1[c0]')
# La phrase et le titre montent de quelques pixels en arrivant.
q = 0; poses = [(i, a, b, Y + h + 4) for i, a, b in bandes] + [(i, a, titres[k + 1][1] if k + 1 < len(titres) else t, 0) for k, (i, a) in enumerate(titres)]
for i, a, b, y in poses: f.append(f"[c{q}][{i}:v]overlay=x=0:y='{y}+{34 if y else 16}*pow(max(0,1-(t-{a:.3f})/0.16),3)':enable='between(t,{a:.3f},{b - .02:.3f})':shortest=0:eof_action=pass[c{q + 1}]"); q += 1
f.append(f'[c{q}]trim=0:{t:.3f},format=yuv420p,setsar=1,fade=t=in:d=0.15,fade=t=out:st={t - .3:.3f}:d=0.3[video]')
f += [f'[{i}:a]aresample=48000,aformat=channel_layouts=stereo,atrim=start={max(0, c):.3f},asetpts=PTS-STARTPTS,adelay={int(s * 1000)}:all=1[h{k}]' for k, (i, s, c) in enumerate(voix)]
f.append('[ana]' + ''.join(f'[h{k}]' for k in range(len(voix))) + f'amix=inputs={len(voix) + 1}:normalize=0:duration=longest,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,apad[son]')
r = subprocess.run(['ffmpeg', '-v', 'error', '-y', *entrees, '-filter_complex', ';'.join(f), '-map', '[video]', '-map', '[son]', '-t', f'{t:.3f}', '-c:v', 'libx264', '-preset', 'slow', '-crf', os.environ.get('CRF', '23'), '-pix_fmt', 'yuv420p', '-r', '30', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', film]); shutil.rmtree(T); r.returncode and sys.exit(r.returncode)
print(f'{t:.1f} s, {os.path.getsize(film) / 1e6:.1f} Mo\n' + '\n'.join(dites))
