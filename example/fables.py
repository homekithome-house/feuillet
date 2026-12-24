"""Writes fables.html, then prints it to fables.pdf with Chrome: python3 example/fables.py [path to Chrome]
Text: Jean de La Fontaine, Fables (1668 and 1678), public domain. Plates drawn for this example, MIT like the rest."""
import math
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
INK, NIGHT, SAND, CLAY, MOSS, GOLD, SKY, SNOW = "#22303a", "#1d2a38", "#ead9bd", "#b4532f", "#4c5f43", "#d9a441", "#a9c0c4", "#f4efe4"


def circle(x, y, r, c, more=""):
    return f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="{c}" {more}/>'


def path(d, c, more=""):
    return f'<path d="{d}" fill="{c}" {more}/>'


def line(d, c, w):
    return f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'


def cicada():
    stalks = "".join(line(f"M{x} 600 Q{x + 6} 420 {x + b} {t}", MOSS, 3) for x, b, t in
                     [(40, 14, 330), (78, -10, 372), (118, 20, 300), (300, -16, 340), (342, 12, 290), (384, -8, 360)])
    wing = "M222 262 C300 300 356 410 330 540 C262 500 214 400 208 290Z"
    veins = line("M222 270 Q296 370 326 520 M216 290 Q250 400 318 512 M262 330 Q312 380 334 462", INK, 1.6)
    wings = "".join(f'<g transform="{t}">{path(wing, SNOW, "opacity=.9")}{veins}</g>' for t in ("", "translate(420 0) scale(-1 1)"))
    body = path("M176 256 H244 C258 330 244 430 210 486 C176 430 162 330 176 256Z", INK)
    rings = "".join(line(f"M{174 + i * 5} {330 + i * 26} Q210 {344 + i * 26} {246 - i * 5} {330 + i * 26}", GOLD, 3) for i in range(5))
    head = path("M150 206 C160 168 260 168 270 206 C274 236 262 262 210 268 C158 262 146 236 150 206Z", INK)
    return SAND, circle(210, 250, 168, CLAY) + stalks + line("M210 610 V440", MOSS, 8) + body + rings + wings + head \
        + line("M196 176 L176 138 M224 176 L244 138", INK, 3) + circle(152, 206, 15, GOLD) + circle(268, 206, 15, GOLD) + line("M180 226 Q210 240 240 226", GOLD, 3)


def crow():
    leaves = "".join(path(f"M{x} {y} q18 -26 44 -20 q-10 26 -44 20Z", MOSS) for x, y in [(60, 356), (300, 392), (352, 372), (24, 330)])
    return "#8fa5ae", circle(290, 170, 92, SNOW) + line("M-10 330 Q160 372 430 392", CLAY, 13) + leaves \
        + path("M96 452 L150 330 C150 236 196 176 262 176 C300 176 318 198 322 222 L378 246 L318 250 C312 330 250 372 178 366 Z", "#0d141c") \
        + circle(284, 210, 6, GOLD) + line("M196 366 l-4 26 M222 364 l0 28", "#0d141c", 5) \
        + path("M352 262 l56 22 l-10 34 l-56 -22Z", GOLD) + circle(372, 288, 4, CLAY) + circle(388, 300, 3, CLAY)


def frog():
    rings = "".join(f'<ellipse cx="210" cy="430" rx="{60 + i * 46}" ry="{16 + i * 15}" fill="none" stroke="{SNOW}" stroke-width="2" opacity="{.9 - i * .15}"/>' for i in range(6))
    swell = "".join(circle(210, 390 - r, r, MOSS, f'opacity="{o}"') for r, o in [(170, .25), (128, .4), (84, 1)])
    eyes = "".join(circle(x, 232, 20, MOSS) + circle(x, 230, 12, SNOW) + circle(x, 231, 6, INK) for x in (168, 252))
    return SKY, rings + swell + eyes + line("M168 290 Q210 316 252 290", INK, 4) + path("M126 392 q84 34 168 0 l26 18 q-110 40 -220 0Z", MOSS)


def grapes():
    bunch = "".join(circle(210 + (i - (5 - row) / 2) * 38, 170 + row * 34, 20, "#5b3a56" if (i + row) % 3 else "#7d5272")
                    for row in range(6) for i in range(6 - row))
    slats = "".join(line(f"M{x} -10 V130", CLAY, 6) for x in range(30, 420, 72)) + line("M-10 60 H430 M-10 108 H430", CLAY, 6)
    leaf = path("M210 146 C150 150 128 112 138 74 C170 82 180 60 210 58 C240 60 250 82 282 74 C292 112 270 150 210 146Z", MOSS)
    fox = path("M96 600 C96 520 128 486 150 476 L142 410 L186 452 Q210 446 234 452 L278 410 L270 476 C292 486 324 520 324 600Z", "#c4622d")
    return SAND, slats + bunch + leaf + fox + path("M150 520 Q210 610 270 520 L210 584Z", SNOW) + circle(180, 506, 5, INK) + circle(240, 506, 5, INK) + circle(210, 582, 8, INK)


def hen():
    straw = "".join(line(f"M{210 + 170 * math.cos(a):.0f} {440 + 34 * math.sin(a * 3):.0f} L{210 - 150 * math.cos(a * 1.7):.0f} {470 + 30 * math.sin(a * 5):.0f}", c, 3)
                    for a, c in [(i * .37, [GOLD, SAND, "#8a6a2f"][i % 3]) for i in range(26)])
    return "#5a2a22", circle(210, 300, 178, "#6f372b") + path("M210 150 C282 150 318 262 318 330 C318 402 270 446 210 446 C150 446 102 402 102 330 C102 262 138 150 210 150Z", GOLD) \
        + path("M176 188 C140 226 128 286 130 326 C146 268 158 224 190 190Z", "#f1cf86") + straw


def wolf():
    water = "".join(line(f"M-10 {y} Q{100 + k} {y - 10} 210 {y} T430 {y}", SNOW, 2) for k, y in enumerate(range(400, 600, 28)))
    trees = "".join(path(f"M{x} 330 L{x + 26} {t} L{x + 52} 330Z", MOSS) for x, t in [(-6, 130), (30, 90), (290, 110), (330, 60), (376, 140)])
    beast = path("M40 380 L58 262 L42 206 L78 232 L100 200 L108 240 L176 276 L166 294 L112 296 C150 320 160 350 160 380Z", INK)
    lamb = "".join(circle(x, y, r, SNOW) for x, y, r in [(306, 346, 24), (330, 338, 26), (354, 348, 22), (330, 360, 24)])
    return SKY, trees + path("M-10 330 H430 V384 H-10Z", "#8d9b78") + path("M-10 380 H430 V610 H-10Z", "#5f8288") + water + beast + circle(98, 248, 4, GOLD) \
        + lamb + line("M316 376 v14 M344 376 v14", INK, 4) + path("M286 326 q-22 6 -24 24 q20 6 32 -8Z", INK)


FABLES = [
    ("La Cigale et la Fourmi", "Livre I, fable 1", cicada, """La Cigale, ayant chanté
>Tout l’été,
Se trouva fort dépourvue
Quand la bise fut venue :
Pas un seul petit morceau
De mouche ou de vermisseau.
Elle alla crier famine
Chez la Fourmi sa voisine,
La priant de lui prêter
Quelque grain pour subsister
Jusqu’à la saison nouvelle.
« Je vous paierai, lui dit-elle,
Avant l’août, foi d’animal,
Intérêt et principal. »
La Fourmi n’est pas prêteuse :
C’est là son moindre défaut.
« Que faisiez-vous au temps chaud ?
Dit-elle à cette emprunteuse.
— Nuit et jour à tout venant
Je chantais, ne vous déplaise.
— Vous chantiez ? j’en suis fort aise :
Eh bien ! dansez maintenant. »"""),
    ("Le Corbeau et le Renard", "Livre I, fable 2", crow, """Maître Corbeau, sur un arbre perché,
>Tenait en son bec un fromage.
Maître Renard, par l’odeur alléché,
>Lui tint à peu près ce langage :
>« Hé ! bonjour, Monsieur du Corbeau.
Que vous êtes joli ! que vous me semblez beau !
>Sans mentir, si votre ramage
>Se rapporte à votre plumage,
Vous êtes le Phénix des hôtes de ces bois. »
À ces mots le Corbeau ne se sent pas de joie ;
>Et pour montrer sa belle voix,
Il ouvre un large bec, laisse tomber sa proie.
Le Renard s’en saisit, et dit : « Mon bon Monsieur,
>Apprenez que tout flatteur
Vit aux dépens de celui qui l’écoute :
Cette leçon vaut bien un fromage, sans doute. »
>Le Corbeau, honteux et confus,
Jura, mais un peu tard, qu’on ne l’y prendrait plus."""),
    ("La Grenouille qui se veut faire aussi grosse que le Bœuf", "Livre I, fable 3", frog, """>Une Grenouille vit un Bœuf
>Qui lui sembla de belle taille.
Elle, qui n’était pas grosse en tout comme un œuf,
Envieuse, s’étend, et s’enfle, et se travaille,
>Pour égaler l’animal en grosseur,
>Disant : « Regardez bien, ma sœur ;
Est-ce assez ? dites-moi ; n’y suis-je point encore ?
— Nenni. — M’y voici donc ? — Point du tout. — M’y voilà ?
— Vous n’en approchez point. » La chétive pécore
>S’enfla si bien qu’elle creva.
Le monde est plein de gens qui ne sont pas plus sages :
Tout bourgeois veut bâtir comme les grands seigneurs,
>Tout petit prince a des ambassadeurs,
>Tout marquis veut avoir des pages."""),
    ("Le Renard et les Raisins", "Livre III, fable 11", grapes, """Certain Renard gascon, d’autres disent normand,
Mourant presque de faim, vit au haut d’une treille
>Des raisins mûrs apparemment,
>Et couverts d’une peau vermeille.
Le galand en eût fait volontiers un repas ;
>Mais comme il n’y pouvait atteindre :
« Ils sont trop verts, dit-il, et bons pour des goujats. »
>Fit-il pas mieux que de se plaindre ?"""),
    ("La Poule aux œufs d’or", "Livre V, fable 13", hen, """L’avarice perd tout en voulant tout gagner.
>Je ne veux, pour le témoigner,
Que celui dont la Poule, à ce que dit la Fable,
>Pondait tous les jours un œuf d’or.
Il crut que dans son corps elle avait un trésor.
Il la tua, l’ouvrit, et la trouva semblable
À celles dont les œufs ne lui rapportaient rien,
S’étant lui-même ôté le plus beau de son bien.
>Belle leçon pour les gens chiches :
Pendant ces derniers temps, combien en a-t-on vus
Qui du soir au matin sont pauvres devenus
>Pour vouloir trop tôt être riches ?"""),
    ("Le Loup et l’Agneau", "Livre I, fable 10", wolf, """La raison du plus fort est toujours la meilleure :
>Nous l’allons montrer tout à l’heure.
>Un Agneau se désaltérait
>Dans le courant d’une onde pure.
Un Loup survient à jeun, qui cherchait aventure,
>Et que la faim en ces lieux attirait.
« Qui te rend si hardi de troubler mon breuvage ?
>Dit cet animal plein de rage :
Tu seras châtié de ta témérité.
— Sire, répond l’Agneau, que Votre Majesté
>Ne se mette pas en colère ;
>Mais plutôt qu’elle considère
>Que je me vas désaltérant
>>Dans le courant,
>Plus de vingt pas au-dessous d’Elle ;
Et que par conséquent, en aucune façon,
>Je ne puis troubler sa boisson.
— Tu la troubles, reprit cette bête cruelle ;
Et je sais que de moi tu médis l’an passé.
— Comment l’aurais-je fait si je n’étais pas né ?
>Reprit l’Agneau, je tette encor ma mère.
>— Si ce n’est toi, c’est donc ton frère.
— Je n’en ai point. — C’est donc quelqu’un des tiens :
>Car vous ne m’épargnez guère,
>Vous, vos bergers, et vos chiens.
On me l’a dit : il faut que je me venge. »
>Là-dessus, au fond des forêts
>Le Loup l’emporte, et puis le mange,
>Sans autre forme de procès."""),
]

PAGE = 22  # verses on a page: 13 px at least on a phone

CSS = """
@font-face{font-family:News;src:url(fonts/FONT);font-weight:200 800}
@page{size:140mm 200mm;margin:0} *{box-sizing:border-box;margin:0}
body{font:400 13.9pt/1.32 News,Georgia,serif;color:#22303a}
section{width:140mm;height:200mm;position:relative;overflow:hidden;break-after:page;background:#fbf8f1}
section:last-child{break-after:auto} svg{position:absolute;inset:0;width:100%;height:100%}
.text{padding:13mm 6mm 0 13mm} h1{font-weight:300;font-size:46pt;line-height:.98;letter-spacing:-.02em}
h2{font-weight:300;font-size:22pt;line-height:1.08;letter-spacing:-.01em;margin-bottom:2mm}
.from{color:#6b665b;margin-bottom:6mm} .v1{padding-left:6mm} .v2{padding-left:12mm}
.no{position:absolute;bottom:8mm;right:13mm;font-size:13.9pt;color:#6b665b}
.cover{background:#b4532f;color:#fbf8f1} .cover h1{position:absolute;left:14mm;top:16mm} .cover p{position:absolute;left:14mm;bottom:14mm;font-size:16pt}
.toc{padding-right:13mm} .toc a{display:flex;justify-content:space-between;gap:8mm;padding:3.4mm 0;border-bottom:.25mm solid #cfc7b6;color:inherit;text-decoration:none}
.small{position:absolute;left:14mm;right:18mm;bottom:14mm;color:#6b665b;text-wrap:pretty} .small a{color:inherit}
"""


def build():
    font = next(p.name for p in (HERE / "fonts").iterdir() if p.suffix in (".ttf", ".woff2"))
    sun = circle(330, 380, 210, GOLD) + path("M-10 470 Q200 420 430 480 V610 H-10Z", NIGHT) + "".join(
        line(f"M{x} 600 Q{x + 4} 500 {x + b} {t}", NIGHT, 3) for x, b, t in [(60, 14, 392), (84, -8, 420), (120, 18, 372), (300, -14, 400), (352, 10, 360)])
    svg = lambda ground, art: f'<svg viewBox="0 0 420 600" aria-hidden="true"><rect width="420" height="600" fill="{ground}"/>{art}</svg>'
    pages = [f'<section class="cover">{svg(CLAY, sun)}<h1>Six <br>fables</h1><p style="color:#fbf8f1">Jean de La Fontaine</p></section>',
             f'<section>{svg(SAND, "".join(circle(35 + 70 * (k % 6), 50 + 100 * (k // 6), 9, CLAY if (k + k // 6) % 3 else GOLD) for k in range(36)))}</section>']
    colophon = ('<section><p class="small">Texte du domaine public. Planches dessinées pour cet exemple, sous licence MIT. Caractère Newsreader, licence OFL.<br>'
             '<a href="https://fr.wikisource.org/wiki/Fables_de_La_Fontaine">Les Fables sur Wikisource</a></p></section>')
    rows = "".join(f'<a href="#f{i}"><span>{t}</span><span>{5 + 2 * i}</span></a>' for i, (t, *_) in enumerate(FABLES))
    pages.append(f'<section class="text toc"><h2 style="margin-bottom:9mm">Table</h2>{rows}<span class="no">3</span></section>')
    for i, (title, source, plate, verse) in enumerate(FABLES):
        verses = [f'<div class="v{len(l) - len(l.lstrip(">"))}">{l.lstrip(">")}</div>' for l in verse.splitlines()]
        here, rest = verses[:PAGE], verses[PAGE:]
        pages.append(f"<section>{svg(*plate())}</section>")
        pages.append(f'<section class="text" id="f{i}"><h2>{title.replace("veut faire", "veut <br>faire")}</h2><p class="from">{source}</p>{"".join(here)}<span class="no">{5 + 2 * i}</span></section>')
        if rest:
            pages.append(f'<section class="text">{"".join(rest)}<span class="no">{6 + 2 * i}</span></section>')
    pages.append(colophon)
    pages.append(f'<section class="cover">{svg(CLAY, circle(210, 300, 60, GOLD))}</section>')
    (HERE / "fables.html").write_text(f'<!doctype html><html lang="fr"><meta charset="utf-8"><title>Six fables</title><style>{CSS.replace("FONT", font)}</style>{"".join(pages)}</html>\n', "utf-8")
    chrome = sys.argv[1] if len(sys.argv) > 1 else "google-chrome"
    subprocess.run([chrome, "--headless=new", "--no-pdf-header-footer", "--generate-pdf-document-outline",
                    f"--print-to-pdf={HERE / 'fables.pdf'}", (HERE / "fables.html").as_uri()], check=True, stderr=subprocess.DEVNULL)


if __name__ == "__main__":
    build()
