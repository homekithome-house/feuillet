# Feuillet

Transforme un PDF en livre dont les pages se tournent vraiment, à héberger chez soi. Par [Home Kit Home](https://home-kit-home.com).

![Une page tournée dans le livre d'exemple](docs/turn.jpg)

[Read in English](README.md)

On lui donne un PDF, il écrit un dossier de fichiers que n'importe quel hébergement web sait servir. Ni compte, ni programme côté serveur, ni pistage, ni dépendance dans le navigateur.

## Essayer

Il faut Python 3.10 ou plus récent.

```sh
python3 -m venv .venv
.venv/bin/pip install -r tools/requirements.txt
.venv/bin/python tools/pdf2book.py example/fables.pdf example/book --config example/book.config.json
python3 -m http.server -d example/book
```

Ouvrez ensuite http://localhost:8000. Pour publier, copiez le dossier chez votre hébergeur.

## Ce que fait la liseuse

- La feuille s'enroule sous la main et laisse voir la page suivante. On tire un coin ou un bord, on clique dans la marge, on balaie du doigt ou on prend les flèches du clavier.
- Une page à la fois sur un téléphone tenu droit, deux partout ailleurs.
- Le zoom charge une image plus fine de la page, seulement quand on zoome.
- La recherche trouve un mot dans tout le livre et l'encadre sur la page.
- Les liens du PDF fonctionnent. Au survol, on voit un aperçu de la page visée.
- Le sommaire vient des signets du PDF.
- Un lecteur qui revient se voit proposer la page où il s'était arrêté.
- `#page-12` dans l'adresse ouvre la page 12, et `#page-12&q=mot` marque aussi le mot.
- Chaque page a une version en texte simple pour les lecteurs d'écran. Qui demande moins d'animations à son système a un simple changement de page.
- Un PDF exporté en doubles pages est recoupé en pages simples.

L'interface est en français ou en anglais, selon `lang`.

## Réglages

Dans un fichier JSON passé par `--config`. Tous sont facultatifs.

| Réglage | Par défaut | Effet |
|---|---|---|
| `title` | titre du PDF | Titre du livre |
| `description` | vide | Description pour les moteurs de recherche |
| `lang` | `"en"` | Langue du livre et de l'interface : `en` ou `fr` |
| `download` | `true` | Proposer le PDF au téléchargement |
| `spreads` | `"auto"` | `split` recoupe les doubles pages, `single` jamais |
| `pageHeight`, `zoomHeight` | `1700`, `3400` | Hauteur des images en pixels, pour la lecture et pour le zoom |
| `quality`, `zoomQuality` | `82`, `78` | Qualité WebP |
| `theme` | `{}` | Couleurs et caractères, par exemple `{"ground": "#d8d2c4"}`. Les noms sont en tête de `viewer/viewer.css` |
| `stylesheet` | aucun | Votre feuille CSS. Un dossier `fonts` placé à côté est copié aussi |
| `home` | aucun | Lien vers votre site : `{"label": "Mon site", "url": "https://…"}` |
| `invite` | allumé | Les mots « Attrapez-moi » à côté du coin qui se soulève, jusqu'à la première page tournée à la main. Votre propre texte, ou `false` |
| `credit` | allumé | La ligne « Lu avec Feuillet » à côté du livre refermé et au pied du sommaire. `false` la retire |

Après un changement de `theme`, `home`, `invite` ou `credit`, ajoutez `--viewer-only` pour mettre à jour un livre sans refaire ses pages.

## Écouter la liseuse

La page émet des événements DOM à relier à vos propres statistiques. Rien ne sort du navigateur tant que vous n'écrivez pas le code pour.

```js
document.addEventListener('book:page', e => console.log(e.detail));
```

Les événements sont `book:page`, `book:zoom`, `book:link` et `book:search`.

## Limites

- Les pages sont des images préparées d'avance : si le PDF change, on relance la commande.
- La feuille enroulée demande WebGL 2. Sans lui, les pages changent sans animation.
- Toutes les pages doivent avoir le même format.

## Y travailler

`node --test` contrôle la géométrie de la feuille. `python3 example/fables.py <chemin de Chrome>` refait le PDF d'exemple.

## Licence

MIT, voir [LICENSE](LICENSE). Les fables de La Fontaine sont dans le domaine public et les planches ont été dessinées pour cet exemple. Le caractère Newsreader, dans `example/fonts`, est sous [licence SIL Open Font](example/fonts/OFL.txt).
