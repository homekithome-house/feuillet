#!/usr/bin/env python3
"""Turn a PDF into a static page-turning book.

    python3 tools/pdf2book.py catalogue.pdf out/ --config book.config.json

Writes in out/:
    index.html, viewer/        the reader (copied from this repository)
    book.json                  pages, links, table of contents, theme
    text.json                  words of each page with their position (search)
    text.html                  plain text version (screen readers, search engines)
    pages/NNN.webp             reading definition
    zoom/NNN.webp              high definition, loaded only when the reader zooms
    thumbs/NNN.webp            thumbnails
    <name>.pdf                 the original file, if "download" is on

A PDF exported as double pages is split back into single pages.
"""
import argparse
import ctypes
import html
import json
import os
import re
import shutil
import statistics
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import pypdfium2 as pdfium
import pypdfium2.raw as c

ROOT = Path(__file__).resolve().parent.parent
SAFE_SCHEMES = ("http://", "https://", "mailto:", "tel:")
DEFAULTS = {
    "title": None,          # default: title of the PDF
    "description": "",
    "lang": "en",
    "download": True,       # offer the PDF
    "spreads": "auto",      # auto | split | single: are the PDF sheets double pages?
    "pageHeight": 1700,     # px, reading definition
    "zoomHeight": 3400,     # px, high definition
    "thumbHeight": 260,     # px
    "quality": 82,
    "zoomQuality": 78,
    "theme": {},            # CSS custom properties, see viewer/viewer.css
    "stylesheet": None,     # optional CSS file (fonts...), copied with its folder "fonts"
    # the book lands on a table and opens; false, or {"desk": "table.jpg", "open": false}
    "entrance": True,
    "invite": True,         # words beside the corner until a page is turned by hand; your own text, or false
    "home": None,           # optional {"label": "...", "url": "..."}: link back to your site
    "measure": None,        # address that receives the reading figures, e.g. "measure/collect.php"; see server/
    # offer to be contacted after a few pages: {"label", "title", "consent", "url", and if wanted "text", "thanks", "after"}
    "contact": None,
    "share": True,          # "Share" at the top: the address of the open page; a string gives another address for the book
    "action": None,         # optional {"label": "Contact us", "url": "..."}: the step you hope for, always in sight
    "ask": None,            # your own words on the screen that a personal link opens first; see server/
    # signature beside the closed book and at the foot of the contents, never on a page; false turns it off
    "credit": {"label": "Feuillet", "url": "https://github.com/homekithome-house/feuillet"},
}


def read_config(path):
    conf = dict(DEFAULTS)
    if path:
        given = json.loads(Path(path).read_text("utf-8"))
        unknown = set(given) - set(DEFAULTS)
        if unknown:
            sys.exit(f"Unknown setting(s) in {path}: {', '.join(sorted(unknown))}")
        conf.update(given)
    missing = {"label", "title", "consent", "url"} - set(conf["contact"] or {}) if conf["contact"] else set()
    if missing:
        sys.exit(f"contact: missing {', '.join(sorted(missing))}")
    return conf


def cut_sheets(doc, mode):
    """One entry per page of the book: (sheet index, x offset, width, height), in points."""
    sizes = [doc[i].get_size() for i in range(len(doc))]
    narrow = min(w for w, _ in sizes)
    pages = []
    for i, (w, h) in enumerate(sizes):
        double = mode == "split" or (mode == "auto" and w > h and w > 1.8 * narrow)
        if double:
            pages += [(i, 0.0, w / 2, h), (i, w / 2, w / 2, h)]
        else:
            pages.append((i, 0.0, w, h))
    return pages


def glyphs_of(page):
    """(character, box) in reading order, top-left origin; box None is a space written in the PDF."""
    h = page.get_size()[1]
    tp = page.get_textpage()
    out, box = [], c.FS_RECTF()
    for k in range(tp.count_chars()):
        if c.FPDFText_IsGenerated(tp.raw, k) == 1:
            continue  # guessed by the PDF engine: wrong on letterspaced text, geometry decides below
        ch = chr(c.FPDFText_GetUnicode(tp.raw, k))
        if ch.isspace():
            out.append((" ", None))
        elif ch.isprintable() and c.FPDFText_GetLooseCharBox(tp.raw, k, box):
            top, bottom = sorted((h - box.top, h - box.bottom))
            out.append((ch, (box.left, top, box.right, bottom)))
    return out


def lines_of(page):
    """Lines of words with boxes. Letterspaced capitals come out as whole words."""
    lines, cur, last = [], [], None
    for ch, b in glyphs_of(page):
        if b and last:
            size = max(b[3] - b[1], last[3] - last[1])
            moved = abs((b[1] + b[3]) - (last[1] + last[3])) / 2 > 0.5 * size
            if moved or b[0] - last[2] > 2.5 * size or b[0] < last[0] - 0.5 * size:
                lines.append(cur)
                cur = []
        cur.append((ch, b))
        last = b or last
    lines.append(cur)
    result = []
    for line in lines:
        boxes = [b for _, b in line if b]
        if not boxes:
            continue
        gaps = [b[0] - a[2] for a, b in zip(boxes, boxes[1:])]
        limit = (statistics.median(gaps) if len(gaps) > 3 else 0) + 0.13 * max(b[3] - b[1] for b in boxes)
        words, cur, last = [], [], None
        for ch, b in line + [(" ", None)]:
            if cur and (b is None or b[0] - last[2] > limit):
                words.append(("".join(x for x, _ in cur),
                              min(q[0] for _, q in cur), min(q[1] for _, q in cur),
                              max(q[2] for _, q in cur), max(q[3] for _, q in cur)))
                cur = []
            if b:
                cur.append((ch, b))
                last = b
        result.append(words)
    return result


def links_of(doc, page):
    """(left, top, right, bottom, target sheet or None, url or None)"""
    w, h = page.get_size()
    out = []
    pos, link = ctypes.c_int(0), c.FPDF_LINK()
    while c.FPDFLink_Enumerate(page.raw, pos, link):
        rect = c.FS_RECTF()
        if not c.FPDFLink_GetAnnotRect(link, rect):
            continue
        sheet = url = None
        dest = c.FPDFLink_GetDest(doc.raw, link)
        action = c.FPDFLink_GetAction(link)
        if not dest and action and c.FPDFAction_GetType(action) == c.PDFACTION_GOTO:
            dest = c.FPDFAction_GetDest(doc.raw, action)
        if dest:
            sheet = c.FPDFDest_GetDestPageIndex(doc.raw, dest)
        elif action and c.FPDFAction_GetType(action) == c.PDFACTION_URI:
            n = c.FPDFAction_GetURIPath(doc.raw, action, None, 0)
            buf = ctypes.create_string_buffer(n)
            c.FPDFAction_GetURIPath(doc.raw, action, buf, n)
            url = buf.value.decode("utf-8", "replace")
        top, bottom = sorted((h - rect.top, h - rect.bottom))
        left, right = sorted((rect.left, rect.right))
        out.append((left, top, right, bottom, sheet, url))
    return out


def do_sheet(job):
    """Images, words and links of one PDF sheet. Runs in its own process."""
    pdf, out, conf, sheet, halves, first_of, pages_of = job
    doc = pdfium.PdfDocument(pdf)
    page = doc[sheet]
    lines, links = lines_of(page), links_of(doc, page)
    h = page.get_size()[1]
    picture = page.render(scale=conf["zoomHeight"] / h).to_pil().convert("RGB")
    k = picture.height / h
    result, warnings = [], []
    for n, x0, w in halves:
        im = picture.crop((round(x0 * k), 0, round((x0 + w) * k), picture.height))
        name = f"{n:03d}.webp"
        im.save(out / "zoom" / name, quality=conf["zoomQuality"], method=5)
        for folder, height, q in (("pages", conf["pageHeight"], conf["quality"]),
                                  ("thumbs", conf["thumbHeight"], 74)):
            small = im.resize((round(im.width * height / im.height), height), 1)
            small.save(out / folder / name, quality=q, method=5)

        def frac(l, t, r, b):
            l, r = max(l - x0, 0), min(r - x0, w)
            return [round(l / w, 4), round(t / h, 4), round((r - l) / w, 4), round((b - t) / h, 4)]

        words, plain = [], []
        for line in lines:
            mine = [wd for wd in line if x0 <= (wd[1] + wd[3]) / 2 < x0 + w]
            if mine:
                plain.append(" ".join(wd[0] for wd in mine))
                words += [[wd[0], *frac(*wd[1:])] for wd in mine]

        zones = []
        for l, t, r, b, target, url in links:
            if min(r, x0 + w) - max(l, x0) < 2:
                continue
            label = " ".join(wd[0] for line in lines for wd in line
                             if l - 1 <= (wd[1] + wd[3]) / 2 <= r + 1 and t - 1 <= (wd[2] + wd[4]) / 2 <= b + 1)
            zone = {"box": frac(l, t, r, b)}
            if target is not None and target >= 0:
                # a double page has one destination: trust the printed number when it names a half
                named = [int(x) for x in re.findall(r"\d+", label)]
                zone["page"] = next((x for x in reversed(named) if x in pages_of[target]), first_of[target])
            elif url and url.lower().startswith(SAFE_SCHEMES):
                zone["url"] = url
            else:
                warnings.append(f"page {n}: link without usable target ({url})")
                continue
            if label:
                zone["label"] = label[:120]
            zones.append(zone)
        entry = {"ratio": round(w / h, 5)}
        if zones:
            entry["links"] = zones
        result.append((entry, {"text": "\n".join(plain), "words": words}))
    return result, warnings


def build(pdf, out, conf):
    doc = pdfium.PdfDocument(pdf)
    first_of, pages_of, sheets = {}, {}, {}
    for n, (sheet, x0, w, _h) in enumerate(cut_sheets(doc, conf["spreads"]), 1):
        first_of.setdefault(sheet, n)
        pages_of.setdefault(sheet, []).append(n)
        sheets.setdefault(sheet, []).append((n, x0, w))

    for folder in ("pages", "zoom", "thumbs", "viewer"):
        shutil.rmtree(out / folder, ignore_errors=True)
        (out / folder).mkdir(parents=True)

    pages, texts, warnings = [], [], []
    jobs = [(pdf, out, conf, s, halves, first_of, pages_of) for s, halves in sheets.items()]
    with ProcessPoolExecutor(max(1, min(6, (os.cpu_count() or 2) // 2))) as pool:
        for done, (result, warn) in enumerate(pool.map(do_sheet, jobs), 1):
            for entry, text in result:
                pages.append(entry)
                texts.append(text)
            warnings += warn
            print(f"\r{done}/{len(jobs)}", end="", flush=True)
    print()

    toc = []
    for bm in doc.get_toc():
        dest = bm.get_dest()
        if dest is not None and dest.get_index() is not None:
            page = first_of[dest.get_index()]
            toc.append({"title": respace(bm.get_title(), texts[page - 1]["text"]), "level": bm.level, "page": page})

    title = conf["title"] or doc.get_metadata_dict().get("Title") or Path(pdf).stem
    book = {"title": title, "lang": conf["lang"], "count": len(pages), "ratio": pages[0]["ratio"],
            "pages": pages, "toc": toc, "theme": conf["theme"], "home": conf["home"], "entrance": lay_desk(conf, out), "invite": conf["invite"], "measure": conf["measure"], "contact": conf["contact"], "share": conf["share"], "action": conf["action"], "ask": conf["ask"], "credit": conf["credit"], "download": None}
    if conf["download"]:
        shutil.copy2(pdf, out / Path(pdf).name)
        book["download"] = {"file": Path(pdf).name, "bytes": Path(pdf).stat().st_size}

    dump = lambda name, data: (out / name).write_text(
        json.dumps(data, ensure_ascii=False, separators=(",", ":")), "utf-8")
    dump("book.json", book)
    dump("text.json", {"pages": texts})
    write_html(out, conf, book, texts)
    for w in warnings:
        print("warning:", w)
    n_links = sum(len(p.get("links", [])) for p in pages)
    size = lambda f: sum(p.stat().st_size for p in (out / f).iterdir()) / 1e6
    print(f"{len(pages)} pages, {n_links} link zones, {len(toc)} entries in the contents; "
          f"pages {size('pages'):.1f} MB, zoom {size('zoom'):.1f} MB, thumbs {size('thumbs'):.1f} MB")


def lay_desk(conf, out):
    """The picture of the table travels with the book."""
    entrance = conf["entrance"]
    if not isinstance(entrance, dict) or not entrance.get("desk"):
        return entrance
    source = Path(conf["_dir"]) / entrance["desk"]
    shutil.copy2(source, out / f"desk{source.suffix}")
    return {**entrance, "desk": f"desk{source.suffix}"}


def respace(title, text):
    """Chrome drops the space where a heading wraps ("Sixfables"): take the spacing from the page itself."""
    title = " ".join(title.split())
    found = re.search(r"\s*".join(map(re.escape, title.replace(" ", ""))), text)
    return " ".join(found.group().split()) if found else title


def write_html(out, conf, book, texts):
    for f in (ROOT / "viewer").iterdir():
        if f.is_file() and f.name != "index.html":
            shutil.copy2(f, out / "viewer" / f.name)
    extra = ""
    if conf["stylesheet"]:
        css = Path(conf["_dir"]) / conf["stylesheet"]
        shutil.copy2(css, out / "theme.css")
        extra = '<link rel="stylesheet" href="theme.css">'
        if (css.parent / "fonts").is_dir():
            shutil.copytree(css.parent / "fonts", out / "fonts", dirs_exist_ok=True)
    e = html.escape
    fill = {"{{lang}}": e(book["lang"]), "{{title}}": e(book["title"]),
            "{{description}}": e(conf["description"]), "{{stylesheet}}": extra}
    page = (ROOT / "viewer" / "index.html").read_text("utf-8")
    for k, v in fill.items():
        page = page.replace(k, v)
    (out / "index.html").write_text(page, "utf-8")
    body = "\n".join(f'<section id="page-{i}"><h2>{i}</h2>\n'
                     + "\n".join(f"<p>{e(l)}</p>" for l in t["text"].splitlines()) + "</section>"
                     for i, t in enumerate(texts, 1) if t["text"])
    (out / "text.html").write_text(
        f'<!doctype html><html lang="{e(book["lang"])}"><meta charset="utf-8">'
        f'<meta name="viewport" content="width=device-width"><title>{e(book["title"])}</title>'
        '<style>body{font:18px/1.6 Georgia,serif;max-width:38em;margin:3em auto;padding:0 1em}'
        'h2{font-size:.8em;font-weight:400;margin-top:3em}p{margin:.3em 0}</style>'
        f'<h1>{e(book["title"])}</h1>\n{body}</html>\n', "utf-8")


def main():
    ap = argparse.ArgumentParser(description="Turn a PDF into a static page-turning book.")
    ap.add_argument("pdf", type=Path)
    ap.add_argument("out", type=Path)
    ap.add_argument("--config", type=Path)
    ap.add_argument("--viewer-only", action="store_true", help="refresh index.html, viewer/ and theme only")
    a = ap.parse_args()
    conf = read_config(a.config)
    conf["_dir"] = a.config.resolve().parent if a.config else Path.cwd()
    a.out.mkdir(parents=True, exist_ok=True)
    if a.viewer_only:
        book = json.loads((a.out / "book.json").read_text("utf-8"))
        book.update({k: conf[k] for k in ("theme", "home", "invite", "measure", "contact", "share", "action", "ask", "credit")})
        book["entrance"] = lay_desk(conf, a.out)
        (a.out / "book.json").write_text(json.dumps(book, ensure_ascii=False, separators=(",", ":")), "utf-8")
        write_html(a.out, conf, book, json.loads((a.out / "text.json").read_text("utf-8"))["pages"])
    else:
        build(a.pdf, a.out, conf)


if __name__ == "__main__":
    main()
