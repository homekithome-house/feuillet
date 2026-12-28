# Feuillet

Turn a PDF into a book whose pages really turn, and host it yourself. By [Home Kit Home](https://home-kit-home.com).

![A page being turned in the example book](docs/turn.jpg)

[Lire en français](README.fr.md)

You give it a PDF. It writes a folder of static files that any web server can serve. There is no account, no server code, no tracking and no dependency in the browser.

## Try it

You need Python 3.10 or later.

```sh
python3 -m venv .venv
.venv/bin/pip install -r tools/requirements.txt
.venv/bin/python tools/pdf2book.py example/fables.pdf example/book --config example/book.config.json
python3 -m http.server -d example/book
```

Then open http://localhost:8000. To publish, copy the folder to your web host.

## What the reader does

- The sheet curls under the hand, with the next page visible behind it. Pull any corner or edge, click a margin, swipe, or use the arrow keys.
- One page at a time on a phone held upright, two pages everywhere else.
- Zoom loads a sharper image of the page, only when someone zooms.
- Search finds words in the whole book and frames them on the page.
- Links inside the PDF work. Hovering over one shows a preview of the page it leads to. On a touch screen, the first touch shows the preview and the second one goes there.
- The contents come from the bookmarks of the PDF.
- A reader who comes back is offered the page they had reached.
- `#page-12` in the address opens page 12, and `#page-12&q=word` also marks the word.
- Every page has a plain text version for screen readers. People who ask their system for less motion get a simple change of page.
- A PDF exported as double pages is cut back into single pages.

The interface is in English or French, following `lang`.

## Settings

Put them in a JSON file and pass it with `--config`. All are optional.

| Setting | Default | What it does |
|---|---|---|
| `title` | title of the PDF | Title of the book |
| `description` | empty | Description for search engines |
| `lang` | `"en"` | Language of the book and of the interface: `en` or `fr` |
| `download` | `true` | Offer the PDF for download |
| `spreads` | `"auto"` | `split` cuts double pages, `single` never does |
| `pageHeight`, `zoomHeight` | `1700`, `3400` | Height of the images in pixels, for reading and for zooming |
| `quality`, `zoomQuality` | `82`, `78` | WebP quality |
| `theme` | `{}` | Colours and typefaces, for example `{"ground": "#d8d2c4"}`. The names are at the top of `viewer/viewer.css` |
| `stylesheet` | none | Your own CSS file. A `fonts` folder beside it is copied too |
| `home` | none | Link back to your site: `{"label": "My site", "url": "https://…"}` |
| `entrance` | on | On the first page, the book lands on a table and opens. `{"desk": "table.jpg"}` lays your own picture of a table, `{"open": false}` leaves the book closed, `false` turns the scene off. A click or a key cuts it short |
| `invite` | on | The words "Catch me" beside the lifting corner, until a page has been turned by hand; then, on a phone held upright, the invitation to turn it and see two pages. Your own text, or `false` |
| `share` | on | "Share" at the top: the share sheet of the phone, or the address of the open page copied. An address in its place is shared instead of the current one, `false` removes the button |
| `action` | none | The step you hope for, always in sight at the top: `{"label": "Contact us", "url": "https://…"}` |
| `ask` | built-in text | Your own words on the screen that a personal link opens first. See below |
| `measure` | off | Address that receives the reading figures, for example `measure/collect.php`. See below |
| `contact` | off | An offer to be contacted, shown at the top after a few pages: `label`, `title`, `consent` and `url`, and if you want `text`, `thanks` and `after` (4 pages) |
| `credit` | on | The line "Read with Feuillet" beside the closed book and at the foot of the contents. `false` removes it |

After changing `theme`, `home`, `entrance`, `invite`, `share`, `action`, `ask`, `measure`, `contact` or `credit`, add `--viewer-only` to refresh a book without rendering its pages again.

## Listening to the reader

The page sends DOM events that you can connect to your own statistics. Nothing leaves the browser unless you write the code for it.

```js
document.addEventListener('book:page', e => console.log(e.detail));
```

The events are `book:page`, `book:zoom`, `book:link`, `book:search`, `book:share`, `book:action` and `book:download`.

## Limits

- Pages are images made in advance: a change in the PDF means running the command again.
- The curled sheet needs WebGL 2. Without it, pages change with no animation.
- All pages should have the same size.

## Working on it

`node --test` checks the geometry of the sheet. `python3 example/fables.py <path to Chrome>` rebuilds the example PDF.

## Measure the reading (optional)

The book works without it. If your host runs PHP 8.1 or later with SQLite, which most shared hosts do, copy `server/` next to the book as `measure/`, copy `config.sample.php` to `config.php`, set a data folder that the web cannot reach, and add `"measure": "measure/collect.php"` to the settings.

```sh
php measure/feuillet.php key                  # choose the key of the dashboard
php measure/feuillet.php invite "Label" 90    # a personal link, valid 90 days
```

The dashboard is at `measure/stats.php`: serious readings (two minutes, or ten pages) and contacts (contact link, phone, mail), time by chapter and by page with idle time left out, the parts of a page people zoom in on, links followed, shares, where readers come from, where they stop, and visits by personal link. A button there leaves your own device out of the count.

Add a label to each address you print or post, `?s=poster` or `?s=instagram`, and the dashboard tells them apart.

A personal link opens a screen that asks first. Nothing is sent before the answer, and a no opens the same book without any measure.

What it does not do: no cookie, no third party, no IP address kept, no fingerprint of the device, no search terms. A browser that sends Global Privacy Control or Do Not Track is not measured, nor one where a page of your site has run `localStorage.setItem('feuillet-measure', 'off')`, so you can offer a button to refuse. Old visits are erased by themselves (`keep`).

A personal link tells you what one named person read. Depending on your country, you may have to tell them, or ask them first. Check before you use it. The contact form needs your own consent text for the same reason. On a server other than Apache, block access to `config.php`, `common.php` and `feuillet.php` yourself.

## Licence

MIT, see [LICENSE](LICENSE). The fables of La Fontaine are in the public domain and the plates were drawn for this example. The Newsreader typeface in `example/fonts` is under the [SIL Open Font License](example/fonts/OFL.txt).
