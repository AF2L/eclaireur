"""L'icône d'Éclaireur : des papiers dans la nuit, un seul éclairé, et le passage utile surligné. Écrit les couches de Eclaireur.icon."""
import json, os
ICI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "Eclaireur.icon")
svg = lambda c: f'<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">{c}</svg>\n'
feuille = lambda x, y, l, h, a, coul: f'<rect x="{x}" y="{y}" width="{l}" height="{h}" rx="30" fill="{coul}" transform="rotate({a} {x + l / 2} {y + h / 2})"/>'
trait = lambda x, y, l, h, coul: f'<rect x="{x}" y="{y}" width="{l}" height="{h}" rx="{h / 2}" fill="{coul}"/>'
fond = feuille(168, 292, 400, 524, -15, "#2b6377") + feuille(456, 292, 400, 524, 15, "#8a4a35")
page = feuille(286, 200, 452, 612, 0, "#f7f5ef")
texte = trait(348, 276, 206, 34, "#14262c") + trait(348, 366, 328, 24, "#a9b2b3") + trait(348, 420, 286, 24, "#a9b2b3") + '<rect x="328" y="478" width="368" height="78" rx="16" fill="#ffe04d"/>' + trait(348, 505, 328, 26, "#14262c") + trait(348, 596, 328, 24, "#a9b2b3") + trait(348, 650, 300, 24, "#a9b2b3") + trait(348, 704, 190, 24, "#a9b2b3")
os.makedirs(os.path.join(ICI, "Assets"), exist_ok=True)
for n, c in (("fond", fond), ("page", page), ("texte", texte)): open(os.path.join(ICI, "Assets", n + ".svg"), "w").write(svg(c))
couche = lambda n: {"image-name": n + ".svg", "name": n, "glass": False}
groupe = lambda l, ombre: {"layers": l, "shadow": {"kind": "neutral", "opacity": ombre}, "translucency": {"enabled": False, "value": 0.5}}
json.dump({"fill": {"solid": "srgb:0.05210,0.10930,0.12740,1.00000"}, "groups": [groupe([couche("texte"), couche("page")], 0.6), groupe([couche("fond")], 0.4)], "supported-platforms": {"squares": ["macOS"]}}, open(os.path.join(ICI, "icon.json"), "w"), indent=1)
