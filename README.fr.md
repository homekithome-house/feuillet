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
- Les liens du PDF fonctionnent. Au survol, on voit un aperçu de la page visée. Sur un écran tactile, le premier toucher montre l'aperçu, le second y va.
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
| `entrance` | allumé | À la première page, le livre tombe sur une table et s'ouvre. `{"desk": "table.jpg"}` pose votre propre image de table, `{"open": false}` laisse le livre fermé, `false` éteint la scène. Un clic ou une touche la coupe |
| `invite` | allumé | Les mots « Attrapez-moi » à côté du coin qui se soulève, jusqu'à la première page tournée à la main ; puis, sur un téléphone tenu debout, l'invitation à le tourner pour voir deux pages. Votre propre texte, ou `false` |
| `share` | allumé | « Partager » en haut : la feuille de partage du téléphone, ou l'adresse de la page ouverte copiée. Une adresse à la place est partagée au lieu de l'adresse en cours, `false` retire le bouton |
| `action` | aucun | Le geste que vous espérez, toujours visible en haut : `{"label": "Nous contacter", "url": "https://…"}` |
| `ask` | texte fourni | Vos propres mots sur l'écran qu'un lien personnel ouvre d'abord. Voir plus bas |
| `measure` | éteint | Adresse qui reçoit les chiffres de lecture, par exemple `measure/collect.php`. Voir plus bas |
| `contact` | éteint | Une offre d'être recontacté, affichée en haut après quelques pages : `label`, `title`, `consent` et `url`, et si vous voulez `text`, `thanks` et `after` (4 pages) |
| `credit` | allumé | La ligne « Lu avec Feuillet » à côté du livre refermé et au pied du sommaire. `false` la retire |

Après un changement de `theme`, `home`, `entrance`, `invite`, `share`, `action`, `ask`, `measure`, `contact` ou `credit`, ajoutez `--viewer-only` pour mettre à jour un livre sans refaire ses pages.

## Écouter la liseuse

La page émet des événements DOM à relier à vos propres statistiques. Rien ne sort du navigateur tant que vous n'écrivez pas le code pour.

```js
document.addEventListener('book:page', e => console.log(e.detail));
```

Les événements sont `book:page`, `book:zoom`, `book:link`, `book:search`, `book:share`, `book:action` et `book:download`.

## Limites

- Les pages sont des images préparées d'avance : si le PDF change, on relance la commande.
- La feuille enroulée demande WebGL 2. Sans lui, les pages changent sans animation.
- Toutes les pages doivent avoir le même format.

## Y travailler

`node --test` contrôle la géométrie de la feuille. `python3 example/fables.py <chemin de Chrome>` refait le PDF d'exemple.

## Mesurer la lecture (facultatif)

Le livre marche sans. Si votre hébergeur propose PHP 8.1 ou plus avec SQLite, ce que font la plupart des hébergements mutualisés, copiez `server/` à côté du livre sous le nom `measure/`, copiez `config.sample.php` en `config.php`, indiquez un dossier de données que le web ne peut pas atteindre, et ajoutez `"measure": "measure/collect.php"` aux réglages.

```sh
php measure/feuillet.php key                   # choisir la clé du tableau de bord
php measure/feuillet.php invite "Libellé" 90   # un lien personnel, valable 90 jours
```

Le tableau de bord est à `measure/stats.php` : lectures sérieuses (deux minutes, ou dix pages) et prises de contact (lien de contact, téléphone, mail), temps par chapitre et par page sans les absences, parties de page regardées de près, liens suivis, partages, origine des lecteurs, pages où l'on s'arrête, visites par lien personnel. Un bouton y retire votre propre appareil du compte.

Ajoutez une étiquette à chaque adresse imprimée ou publiée, `?s=affiche` ou `?s=instagram`, et le tableau de bord les distingue.

Un lien personnel ouvre un écran qui demande d'abord l'accord. Rien n'est envoyé avant la réponse, et un non ouvre le même livre sans aucune mesure.

Ce que l'outil ne fait pas : aucun cookie, aucun tiers, aucune adresse IP gardée, aucune empreinte de l'appareil, aucun mot cherché. Un navigateur qui envoie Global Privacy Control ou Do Not Track n'est pas mesuré, ni celui où une page de votre site a lancé `localStorage.setItem('feuillet-measure', 'off')` : vous pouvez donc proposer un bouton de refus. Les anciennes visites s'effacent seules (`keep`).

Un lien personnel vous dit ce qu'une personne nommée a lu. Selon votre pays, il faut l'en informer, ou lui demander avant. Vérifiez-le avant de vous en servir. Le formulaire de contact exige votre propre texte de consentement pour la même raison. Sur un serveur autre qu'Apache, bloquez vous-même l'accès à `config.php`, `common.php` et `feuillet.php`.

## Licence

MIT, voir [LICENSE](LICENSE). Les fables de La Fontaine sont dans le domaine public et les planches ont été dessinées pour cet exemple. Le caractère Newsreader, dans `example/fonts`, est sous [licence SIL Open Font](example/fonts/OFL.txt).
