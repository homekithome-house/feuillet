import { Leaf, LIFT, gutterCss, rise } from './leaf.js';
import { STRINGS } from './strings.js';

const $ = (tag, props = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k in node && k !== 'style') node[k] = v; else node.setAttribute(k, v);
  }
  node.append(...children);
  return node;
};
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const three = (n) => String(n).padStart(3, '0');
const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[’']/g, "'").toLowerCase();
const easeInOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t) => 1 - (1 - t) ** 3;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const weight = (bytes, t) => bytes < 1e6 ? `${Math.ceil(bytes / 1e3)} ${t.kb}` : `${Math.round(bytes / 1e6)} ${t.mb}`;
const MAX_ZOOM = 4;
const lying = matchMedia('(orientation: landscape) and (max-height: 520px) and (pointer: coarse)');
const NOTE = 68; // a note under the page: 24 px of air, 44 px of text

class Reader {
  constructor(root, book) {
    this.book = book;
    this.count = book.count;
    this.t = STRINGS[book.lang.slice(0, 2)] || STRINGS.en;
    this.page = 1;
    this.shift = 0;
    this.view = { z: 1, x: 0, y: 0 };
    for (const [k, v] of Object.entries(book.theme || {})) root.style.setProperty(`--${k}`, v);
    this.build(root);
    try {
      this.leaf = new Leaf(this.canvas, {
        url: (n) => `pages/${three(n)}.webp`,
        paper: this.paperColor(root),
        keep: matchMedia('(pointer: coarse)').matches ? 6 : 10,
      });
      this.leaf.onready = () => { if (this.turning) this.paint(); };
    } catch { this.leaf = null; }
    this.page = this.fromHash() || 1;
    const asked = new URLSearchParams(location.hash.slice(1)).get('q');
    if (asked) this.asked = { page: this.page, query: this.query = fold(asked.trim()) };
    this.layout();
    this.show();
    this.listen();
    this.resume();
    if (book.entrance !== false && this.page === 1 && !location.hash && this.leaf && !calm.matches && !document.hidden) this.enter();
    else this.invite();
  }

  // the book lands on a table, then opens; any gesture puts it straight into the reader's hands
  async enter() {
    const { root, book } = this, own = book.entrance || {};
    const canvas = $('canvas', { className: 'entrance', 'aria-hidden': 'true' });
    root.classList.add('entering');
    let scene, whole = false;
    try {
      const picture = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i; };
      const late = new Promise((_, no) => setTimeout(no, 4000, new Error('too slow')));
      const [{ Entrance }, cover, desk] = await Promise.race([late, Promise.all([import('./entrance.js'), picture(`pages/${three(1)}.webp`), own.desk ? picture(own.desk) : null])]);
      root.append(canvas);
      const make = () => ({ x: this.box.left + this.centre.x + this.shift + this.W / 2, y: this.box.top + this.top + this.H / 2, W: this.W, H: this.H });
      scene = new Entrance(canvas, { cover, desk, ground: this.paperColor(root, '--ground') || [.86, .85, .82], frame: make(), pages: this.count });
      this.relaid = () => { scene.frame = make(); };
      whole = await scene.play();
    } catch (error) { console.warn(error); }
    this.relaid = null;
    root.classList.remove('entering');
    canvas.classList.add('gone');
    setTimeout(() => (scene ? scene.dispose() : canvas.remove()), 400);
    if (whole && own.open !== false && !this.back?.isConnected && this.page === 1) setTimeout(() => { if (this.page === 1 && !this.turning) this.step(1); }, 420);
    else this.invite();
  }

  paperColor(root, name = '--paper') {
    const m = getComputedStyle(this.stage).getPropertyValue(name).trim().match(/^#(..)(..)(..)$/);
    return m ? m.slice(1).map((h) => parseInt(h, 16) / 255) : undefined;
  }

  // ---- structure -------------------------------------------------------------------------------

  build(root) {
    const { t, book } = this;
    root.className = 'reader';
    const button = (label, act, extra = {}) => $('button', { type: 'button', onclick: act, ...extra }, label);

    const slot = (side) => {
      const s = $('div', { className: `page ${side}` });
      s.still = $('img', { alt: '', draggable: false, decoding: 'sync' });
      s.sharp = $('img', { alt: '', draggable: false, className: 'sharp' });
      s.over = $('div', { className: 'over' });
      s.gutter = $('div', { className: 'gutter' });
      s.append(s.still, s.sharp, s.gutter, s.over);
      return s;
    };
    this.left = slot('left');
    this.right = slot('right');
    this.canvas = $('canvas', { 'aria-hidden': 'true' });
    this.canvas.hidden = true;
    this.edgeL = $('div', { className: 'edge left' });
    this.edgeR = $('div', { className: 'edge right' });
    this.bookEl = $('div', { className: 'book' }, this.edgeL, this.edgeR, this.left, this.right);
    this.zoomEl = $('div', { className: 'zoomed' }, this.bookEl);
    // the leaf flies above everything on the screen, bar and title included
    this.air = $('div', { className: 'air' }, this.canvas);
    this.lure = $('div', { className: 'lure', 'aria-hidden': 'true' }, $('span', {}, typeof book.invite === 'string' ? book.invite : t.catchMe));
    this.lure.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 44 34"><path class="aside" d="M36 2C38 18 26 27 8 26M15 19L7 26L16 32"/><path class="under" d="M4 27C20 30 31 22 32 7M25 14L32 6L39 14"/></svg>');
    this.tilt = $('p', { className: 'tilt' });
    this.tilt.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 34 34" aria-hidden="true"><rect x="10.5" y="4.5" width="13" height="25" rx="2.5"/></svg>');
    this.tilt.append($('span', {}, t.tilt));
    this.tilt.hidden = true;
    this.stage = $('main', { className: 'stage', tabIndex: 0, 'aria-label': t.book }, this.zoomEl, this.lure, this.tilt);
    this.words = $('div', { className: 'unseen' });
    this.live = $('div', { className: 'unseen', 'aria-live': 'polite' });

    this.prev = button('', () => this.step(-1), { className: 'side prev', 'aria-label': t.previous });
    this.next = button('', () => this.step(1), { className: 'side next', 'aria-label': t.next });

    this.head = $('header', { className: 'head' }, book.home
      ? $('a', { href: book.home.url }, book.home.label) : $('span', {}, book.title));
    if (book.contact) {
      this.tabs0 = button(book.contact.label, () => this.toggle('contact'), { 'aria-expanded': 'false' });
      this.offer = $('div', { className: 'offer' }, this.tabs0,
        button('×', () => { this.offered = 'no'; this.offer.hidden = true; if (this.open === 'contact') this.closePanel(); this.stage.focus(); }, { className: 'dismiss', 'aria-label': t.dismiss }));
      this.offer.hidden = true;
    }
    const { action } = book;
    this.head.append($('div', { className: 'ends' }, ...[this.offer,
      book.share !== false && (this.share = button(t.share, () => this.sharePage())),
      action && $('a', { href: action.url, onclick: () => this.emit('action', { on: this.spread(this.page).find(Boolean), url: action.url }) }, action.label)].filter(Boolean)));

    this.tabs = {
      contents: button(t.contents, () => this.toggle('contents'), { 'aria-expanded': 'false' }),
      pages: button(t.pages, () => this.toggle('pages'), { 'aria-expanded': 'false' }),
      search: button(t.search, () => this.toggle('search'), { 'aria-expanded': 'false' }),
    };
    this.tabs.text = button(t.text, () => this.toggle('text'), { 'aria-expanded': 'false', className: 'wide' });
    if (this.tabs0) Object.defineProperty(this.tabs, 'contact', { value: this.tabs0 }); // opened from the top line, not from the bar
    if (!book.toc.length) this.tabs.contents.hidden = true;
    this.counter = button('', () => this.toggle('pages'), { className: 'counter', title: t.openPages });
    this.minus = button('−', () => this.zoomBy(1 / 1.5), { 'aria-label': t.zoomOut, className: 'sign' });
    this.plus = button('+', () => this.zoomBy(1.5), { 'aria-label': t.zoomIn, className: 'sign' });
    this.zoomLabel = button(t.zoom, () => (this.view.z > 1 ? this.unzoom() : this.zoomBy(2.2)), { className: 'zoom-label', 'aria-pressed': 'false' });
    this.full = button(t.fullscreen, () => this.fullscreen(), { className: 'full' });
    if (!document.fullscreenEnabled) this.full.hidden = true;
    const pdf = () => book.download && $('a', { href: encodeURI(book.download.file), download: '', className: 'pdf', onclick: () => this.emit('download'),
      'aria-label': `${t.download}, ${weight(book.download.bytes, t)}` }, 'PDF');
    this.bar = $('nav', { className: 'bar', 'aria-label': t.toolbar },
      $('div', { className: 'group' }, ...Object.values(this.tabs)),
      this.counter,
      $('div', { className: 'group end' }, $('div', { className: 'group zoom', role: 'group', 'aria-label': t.zoom }, this.minus, this.zoomLabel, this.plus), this.full, ...(book.download ? [pdf()] : [])));

    this.panel = $('aside', { className: 'panel', tabIndex: -1 });
    this.panel.hidden = true;
    this.colophon = this.credit('colophon');
    this.glance = $('div', { className: 'glance', 'aria-hidden': 'true' });
    this.glance.hidden = true;
    root.append(this.head, this.stage, this.prev, this.next, this.colophon, this.glance, this.panel, this.bar, this.air, this.words, this.live);
    this.root = root;
  }

  // ---- geometry --------------------------------------------------------------------------------

  layout() {
    const box = this.stage.getBoundingClientRect();
    this.box = box;
    const { ratio } = this.book;
    const style = getComputedStyle(this.stage);
    const pad = (s) => parseFloat(style.getPropertyValue(`padding-${s}`));
    const w = box.width - pad('left') - pad('right'), h = box.height - pad('top') - pad('bottom');
    // room for the turning leaf above the page, and for a note under a page that is alone
    // on a phone laid on its side the book takes the whole height, and the turning leaf may pass the edge of the screen
    this.lying = lying.matches;
    const most = this.lying ? h : Math.min(h, (pad('top') + h / 2 - 8) / (0.5 + rise(ratio)));
    const alone = Math.min(most, h - NOTE, w / ratio), double = Math.min(most, w / 2 / ratio);
    this.single = double < alone * 0.72 && box.width < 1000;
    this.H = Math.floor(this.single ? alone : double);
    this.W = Math.round(this.H * ratio);
    this.centre = { x: pad('left') + w / 2, y: pad('top') + h / 2 };
    this.root.classList.toggle('single', this.single);
    this.root.classList.toggle('lying', this.lying);
    if (this.lying) try { localStorage.setItem('book-tilted', '1'); } catch { /* private window */ }
    const force = this.single ? 0 : 1;
    this.gutter = force;
    this.left.gutter.style.background = gutterCss('left', force);
    this.right.gutter.style.background = gutterCss('right', force);
    Object.assign(this.bookEl.style, { width: `${this.W}px`, height: `${this.H}px` });
    this.leaf?.resize(this.W, this.H, box.width, box.height, 2);
  }

  // [left page, right page] visible when the book is open at page n
  spread(n) {
    if (this.single) return [0, n];
    const l = n - (n % 2);
    return [l, l + 1 <= this.count ? l + 1 : 0];
  }

  // the spine is on x = 0 of the book; the closed book is centred on its cover
  restShift([l, r]) {
    if (this.single || (!l && r)) return -this.W / 2;
    return l && !r ? this.W / 2 : 0;
  }

  // a page that is alone makes room for the note under it: both are centred together
  restLift(n) {
    return this.single && ((n === this.count && this.book.credit) || (n === 1 && this.back?.isConnected)) ? NOTE / 2 : 0;
  }

  place(shift, lift) {
    this.shift = shift;
    this.lift = lift;
    this.top = this.centre.y - this.H / 2 - lift;
    this.bookEl.style.transform = `translate3d(${this.centre.x + shift}px,${this.top}px,0)`;
    this.lure.style.transform = `translateX(${shift - (this.lureAt ?? shift)}px)`; // the words follow the corner
  }

  // ---- still pages -----------------------------------------------------------------------------

  // `on` is the page whose links lie on top: under a lifted corner, still those of the page one reads
  fill(slot, n, on = n) {
    this.image(slot, n);
    this.links(slot, on);
  }

  image(slot, n) {
    if (slot.n === n) return;
    slot.n = n;
    slot.classList.toggle('empty', !n);
    slot.sharp.removeAttribute('src');
    slot.classList.remove('is-sharp');
    if (!n) { slot.still.removeAttribute('src'); return; }
    slot.still.style.backgroundImage = `url(thumbs/${three(n)}.webp)`;
    slot.still.src = `pages/${three(n)}.webp`;
    slot.still.alt = `${this.t.page} ${n}`;
  }

  links(slot, n) {
    if (slot.linked === n) return;
    slot.linked = n;
    slot.over.replaceChildren();
    if (!n) return;
    // the links of a page show themselves once, not at every visit
    this.told ??= new Set();
    slot.over.classList.toggle('told', this.told.has(n));
    this.told.add(n);
    if (this.book.pages[n - 1].links?.some((l) => l.page)) this.spread(this.page).forEach((p) => p && this.plate(p));
    for (const link of this.book.pages[n - 1].links || []) {
      const [x, y, w, h] = link.box;
      const a = $('a', { draggable: false });
      a.style.cssText = `left:${x * 100}%;top:${y * 100}%;width:${w * 100}%;height:${h * 100}%`;
      if (link.page) {
        a.href = `#page-${link.page}`;
        a.setAttribute('aria-label', link.label || this.t.goTo(link.page));
        a.title = this.t.goTo(link.page);
      } else {
        a.href = link.url;
        const web = /^https?:/i.test(link.url);
        if (web) { a.target = '_blank'; a.rel = 'noopener'; }
        const name = link.url.replace(/^(https?:\/\/|mailto:|tel:)/i, '').replace(/\/$/, '');
        a.title = name;
        a.setAttribute('aria-label', `${link.label || name}${web ? ` (${this.t.newWindow})` : ''}`);
      }
      a.link = link;
      slot.over.append(a);
    }
  }

  show() {
    const [l, r] = this.spread(this.page);
    this.peek();
    if (this.asked && this.asked.page !== this.page) { if (this.query === this.asked.query) this.query = null; this.asked = null; }
    this.fill(this.left, l);
    this.fill(this.right, r);
    this.remember();
    this.place(this.restShift([l, r]), this.restLift(this.page));
    this.edges(this.page);
    this.root.classList.toggle('closed-front', !l);
    this.root.classList.toggle('closed-back', !r);
    this.canvas.hidden = true;
    const seen = [l, r].filter(Boolean);
    const span = seen.join('–');
    this.counter.replaceChildren($('span', { className: 'now' }, span), $('span', { className: 'all' }, ` / ${this.count}`));
    this.counter.setAttribute('aria-label', `${this.t.page} ${span} ${this.t.of} ${this.count}. ${this.t.openPages}`);
    this.live.textContent = `${this.t.page} ${span} ${this.t.of} ${this.count}`;
    this.prev.disabled = !this.neighbour(-1);
    this.next.disabled = !this.neighbour(1);
    const hash = `#page-${this.page}`;
    if (location.hash !== hash && (this.page > 1 || location.hash)) history.replaceState(null, '', hash);
    if (this.view.z > 1) this.sharpen();
    this.mark();
    this.panel.refresh?.();
    this.turns = (this.turns ?? -1) + 1;
    if (this.offer && !this.offered && this.turns >= (this.book.contact.after ?? 4)) this.offer.hidden = false;
    this.sign();
    this.emit('page', { pages: seen });
    clearTimeout(this.ahead);
    this.ahead = setTimeout(() => this.prepare(), 60);
  }

  prepare() {
    const after = this.neighbour(1), stride = this.single ? 1 : 2;
    const near = [after, this.neighbour(-1), after && after + stride <= this.count ? after + stride : 0].filter(Boolean).map((n) => this.spread(n));
    for (const n of [...this.spread(this.page), ...near.flat()].filter(Boolean)) {
      if (this.leaf) this.leaf.prepare(n);
      const i = new Image();
      i.src = `pages/${three(n)}.webp`;
    }
    if (!this.textLoading) {
      this.textLoading = fetch('text.json').then((r) => r.json()).then((d) => {
        // the printed page number is not part of the sentence
        this.text = d.pages.map((p, i) => ({ ...p, text: p.text.trimEnd().replace(new RegExp(`\\s${[...String(i + 1)].join(' ?')}$|^${[...String(i + 1)].join(' ?')}$`), '') }));
        this.mark(); this.panel.refresh?.(); }).catch(() => {});
    }
  }

  // thickness of the paper on each side, as in a real book
  edges(n) {
    if (this.single) { this.edgeL.style.width = this.edgeR.style.width = 0; return; }
    const all = clamp(Math.round(this.count / 9), 2, 10), done = (n - 1) / Math.max(1, this.count - 1);
    const [l, r] = this.spread(n), part = (x) => Math.max(1, Math.round(all * x));
    this.edgeL.style.width = `${l ? part(r ? done : 1) : 0}px`;
    this.edgeR.style.width = `${r ? part(l ? 1 - done : 1) : 0}px`;
  }

  // ---- turning ---------------------------------------------------------------------------------

  neighbour(way) {
    if (this.single) { const n = this.page + way; return n >= 1 && n <= this.count ? n : 0; }
    const l = this.page - (this.page % 2) + way * 2;
    if (l < 0 || l > this.count) return 0;
    return l || 1;
  }

  step(way) { if (this.turning?.complete) this.finish(); const n = this.neighbour(way); if (n) this.go(n); }

  go(n) {
    n = clamp(Math.round(n), 1, this.count);
    if (this.pinned) this.peek();
    this.finish();
    const same = String(this.spread(n)) === String(this.spread(this.page));
    if (same) { this.page = n; this.mark(); return; }
    if (this.view.z > 1 || !this.leaf || calm.matches) {
      this.page = n;
      if (this.view.z > 1) { this.view.y = 0; this.applyZoom(); }
      this.zoomEl.classList.remove('soft'); void this.zoomEl.offsetWidth; this.zoomEl.classList.add('soft');
      this.show();
      return;
    }
    const hurried = performance.now() - (this.lastGo || 0) < 700;
    this.lastGo = performance.now();
    this.begin(n, this.H * 0.9);
    this.release(true, hurried ? 420 : 760, easeInOut, this.H * LIFT);
  }

  begin(n, gy, peel = false) {
    const now = this.spread(this.page), then = this.spread(n), ahead = n > this.page;
    const start = ahead ? now : then, end = ahead ? then : now;
    // one leaf: its front is the right page of the earlier spread, its back the left page of the later one
    this.turning = {
      n, ahead, gy, front: start[1], back: end[0],
      from: this.restShift(start), to: this.restShift(end),
      low: this.restLift(ahead ? this.page : n), high: this.restLift(ahead ? n : this.page),
      px: ahead ? this.W : -this.W, py: gy,
      pages: [this.single ? 0 : (start[0] ? -this.W : 0), 0, end[1] ? this.W : 0, this.H],
    };
    this.leaf.prepare(this.turning.front);
    this.leaf.prepare(this.turning.back);
    this.paint();
    this.canvas.hidden = false;
    this.fill(this.left, start[0], peel ? now[0] : start[0]);
    this.fill(this.right, end[1], peel ? now[1] : end[1]);
    this.root.classList.add('turning');
  }

  paint() {
    const T = this.turning;
    const done = clamp((this.W - T.px) / (2 * this.W), 0, 1);
    this.place(T.from + (T.to - T.from) * done, T.low + (T.high - T.low) * done);
    this.leaf.draw({ ...T, x: this.centre.x + this.shift, y: this.top, gutter: this.gutter, fade: this.single ? clamp((1 - done) * 5, 0, 1) : 1, ghost: this.single ? 0.06 : 0 });
  }

  // let go of the leaf: it falls on the side of `complete`
  release(complete, time, ease = easeOut, lift = 0) {
    const T = this.turning;
    if (!T) return;
    T.complete = complete;
    const x0 = T.px, y0 = T.py, x1 = T.ahead === complete ? -this.W : this.W, t0 = performance.now();
    const frame = (now) => {
      if (this.turning !== T) return;
      const t = clamp((now - t0) / time, 0, 1), e = ease(t);
      T.px = x0 + (x1 - x0) * e;
      T.py = y0 + (T.gy - y0) * e - lift * Math.sin(Math.PI * e);
      this.paint();
      if (t < 1) requestAnimationFrame(frame); else this.finish();
    };
    requestAnimationFrame(frame);
  }

  finish() {
    const T = this.turning;
    if (!T) return;
    this.turning = null;
    this.root.classList.remove('turning', 'peeling');
    if (T.complete) {
      this.page = T.n;
      this.hideHint();
      if (this.luring) this.invite(2600, 1);
    }
    if (T.complete || !T.peel) this.show();
    else { this.canvas.hidden = true; const [l, r] = this.spread(this.page); this.fill(this.left, l); this.fill(this.right, r); this.place(this.restShift([l, r]), this.restLift(this.page)); this.mark(); }
    // the leaf stays on screen until the still image under it is decoded
    if (T.complete) {
      const slots = [this.left, this.right].filter((s) => s.n && !s.still.complete);
      if (slots.length) {
        this.canvas.hidden = false;
        Promise.all(slots.map((s) => s.still.decode().catch(() => {}))).then(() => { if (!this.turning) this.canvas.hidden = true; });
      }
    }
  }

  // the corner lifts under the pointer
  peel(way, top) {
    const T = this.turning;
    if (T) { if (T.peel && !T.out && T.way === way && T.top === top) return; if (!T.peel) return; this.finish(); }
    const n = this.neighbour(way);
    if (!n || !this.leaf || calm.matches || this.view.z > 1) return;
    this.begin(n, top ? 0 : this.H, true);
    Object.assign(this.turning, { peel: true, way, top, complete: false });
    this.root.classList.add('peeling');
    const reach = this.W * 0.13, S = this.turning, t0 = performance.now(), x0 = S.px;
    const frame = (now) => {
      if (this.turning !== S || S.out || !S.peel) return;
      const e = easeOut(clamp((now - t0) / 320, 0, 1));
      S.px = x0 - Math.sign(x0) * reach * e;
      S.py = S.gy + (top ? 1 : -1) * reach * 0.62 * e;
      this.paint();
      if (e < 1) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  unpeel() {
    const T = this.turning;
    if (T?.peel && !T.out) { T.out = true; this.release(false, 260); }
  }

  // the words beside the corner stay until a page has been turned by hand, or three pages in any other way
  get luring() { return this.book.invite !== false && !this.caught && this.turns < 3 && !!this.leaf && !calm.matches && !!this.neighbour(1); }

  // once the first invitation has done its work, a phone held upright is invited to lie down; never again once it has
  get tilting() {
    if (this.book.invite === false || !this.single || this.luring || this.turns < 1 || this.turns > 8 || this.count < 3) return false;
    if (!matchMedia('(orientation: portrait) and (pointer: coarse) and (max-width: 600px)').matches) return false;
    try { return !localStorage.getItem('book-tilted'); } catch { return true; }
  }

  // meanwhile the corner lifts by itself, three times at most: the page can be caught
  invite(wait = 1400, left = 3) {
    if (this.book.invite === false && this.page !== 1) return;
    this.hint = setTimeout(() => {
      const free = !this.turning && this.view.z === 1 && !document.hidden && this.panel.hidden && this.glance.hidden;
      if (free) this.peel(1, false);
      this.hint = setTimeout(() => {
        if (free) this.unpeel();
        if (left > 1 && this.luring) this.invite(4200, left - 1);
      }, 1300);
    }, wait);
  }

  hideHint() { clearTimeout(this.hint); }

  // the reader comes back: offer the page they left, kept in this browser only
  get place0() { return `book:${location.pathname}`; }

  remember() {
    try { if (this.page > 2) localStorage.setItem(this.place0, this.page); else if (this.moved) localStorage.removeItem(this.place0); } catch { /* private window */ }
    if (this.moved) this.back?.remove();
    this.moved = true;
  }

  resume() {
    let n = 0;
    try { n = Number(localStorage.getItem(this.place0)); } catch { /* private window */ }
    if (this.page !== 1 || !(n > 2 && n <= this.count)) return;
    this.back = $('button', { type: 'button', className: 'back', onclick: () => { this.go(n); this.stage.focus(); } }, this.t.resume(n));
    this.bar.before(this.back);
    this.place(this.shift, this.restLift(1));
    this.sign();
  }

  // a reference to a page shows that page before the click; under a finger the preview stays, and leads to the page
  peek(a, stay = false) {
    this.pinned?.classList.remove('pinned');
    this.pinned = a && stay ? a : null;
    this.glance.classList.toggle('stays', !!this.pinned);
    this.glance.hidden = !a;
    if (!a) return;
    const n = a.link.page, r = a.getBoundingClientRect(), { ratio } = this.book.pages[n - 1];
    // a phone on its side, under the bars of its browser, leaves little height: the preview shrinks to stay whole
    const w = stay ? Math.min(160, Math.max(84, Math.floor((innerHeight - 106) * ratio))) : 132, h = w / ratio;
    const image = $('img', { alt: '', src: `${stay ? 'pages' : 'thumbs'}/${three(n)}.webp` });
    if (stay) {
      image.style.cssText = `aspect-ratio:${ratio};background:url(thumbs/${three(n)}.webp) center/100% 100%`;
      a.classList.add('pinned');
      this.live.textContent = this.t.goTo(n);
    }
    this.glance.replaceChildren(image, $('span', {}, w > 139 ? this.t.goTo(n) : `${this.t.page} ${n}`));
    const { x, y } = this.clearing(r, w, h + 34);
    this.glance.style.cssText = `width:${w}px;left:${x}px;top:${y}px`;
  }

  follow(a) {
    this.emit('link', { on: a.closest('.page').linked, ...a.link });
    if (!a.link.page) return;
    if (this.pinned) this.peek();
    if (this.view.z > 1) this.unzoom();
    this.go(a.link.page);
  }

  // the emptiest place for a w x h note near the zone r: beside it, above, below, or off the page
  clearing(r, w, h) {
    const near = (a, b, size) => [a, (a + b - size) / 2, b - size], out = 14;
    const left = this.centre.x + this.shift - (this.left.n ? this.W : 0), right = this.centre.x + this.shift + (this.right.n ? this.W : 0);
    const spots = [];
    for (const x of [r.right + out, r.left - w - out, left - w - out, right + out]) for (const y of near(r.top, r.bottom, h)) spots.push([x, y]);
    for (const y of [r.top - h - out, r.bottom + out]) for (const x of near(r.left, r.right, w)) spots.push([x, y]);
    let best = null;
    for (const [x0, y0] of spots) {
      const x = clamp(x0, 8, innerWidth - w - 8), y = clamp(y0, 8, innerHeight - h - 64);
      if (x < r.right && x + w > r.left && y < r.bottom && y + h > r.top) continue;
      const far = Math.hypot(Math.max(r.left - x - w, x - r.right, 0), Math.max(r.top - y - h, y - r.bottom, 0));
      const cost = far + 12 * this.ink(x, y, w, h);
      if (!best || cost < best.cost) best = { x, y, cost };
    }
    return best || { x: clamp(r.left, 8, innerWidth - w - 8), y: clamp(r.bottom + out, 8, innerHeight - h - 64) };
  }

  // how much is printed under a rectangle of the screen, read on the thumbnails: 0 for plain paper
  ink(x, y, w, h) {
    let worst = 0;
    if (this.view.z > 1) return worst; // the thumbnails no longer lie under the enlarged page
    for (const s of [this.left, this.right]) {
      const at = s.n && this.plate(s.n);
      if (!at) continue;
      const x0 = this.centre.x + this.shift - (s === this.left ? this.W : 0), k = at.width / this.W;
      const a = clamp(Math.floor((x - x0) * k), 0, at.width), b = clamp(Math.ceil((x + w - x0) * k), 0, at.width);
      const c = clamp(Math.floor((y - this.top) * k), 0, at.height), d = clamp(Math.ceil((y + h - this.top) * k), 0, at.height);
      let n = 0, sum = 0, square = 0;
      for (let j = c; j < d; j++) for (let i = a; i < b; i++) { const v = at.data[(j * at.width + i) * 4 + 1]; n++; sum += v; square += v * v; }
      if (n) worst = Math.max(worst, Math.sqrt(Math.max(0, square / n - (sum / n) ** 2)));
    }
    return worst;
  }

  plate(n) {
    this.plates ??= new Map();
    if (this.plates.has(n)) return this.plates.get(n);
    const image = new Image();
    this.plates.set(n, null);
    image.onload = () => {
      const c = new OffscreenCanvas(image.naturalWidth, image.naturalHeight).getContext('2d', { willReadFrequently: true });
      c.drawImage(image, 0, 0);
      try { this.plates.set(n, c.getImageData(0, 0, c.canvas.width, c.canvas.height)); } catch { /* another origin: every place looks empty */ }
    };
    image.src = `thumbs/${three(n)}.webp`;
    return null;
  }

  // ---- zoom ------------------------------------------------------------------------------------

  applyZoom() {
    const v = this.view, { width, height } = this.box;
    if (v.z <= 1.02) { v.z = 1; v.x = v.y = 0; } else {
      const bw = (this.single ? 1 : 2) * this.W * v.z, bh = this.H * v.z;
      const cx = this.centre.x * v.z, cy = (this.centre.y - this.lift) * v.z, air = 24;
      const range = (size, c, room) => (size + 2 * air <= room ? [room / 2 - c, room / 2 - c] : [room - air - size / 2 - c, air + size / 2 - c]);
      const [x0, x1] = range(bw, cx, width), [y0, y1] = range(bh, cy, height);
      v.x = clamp(v.x, x0, x1); v.y = clamp(v.y, y0, y1);
    }
    this.zoomEl.style.transform = v.z === 1 ? '' : `translate(${v.x}px,${v.y}px) scale(${v.z})`;
    this.root.classList.toggle('is-zoomed', v.z > 1);
    this.zoomLabel.setAttribute('aria-pressed', String(v.z > 1));
    this.zoomLabel.textContent = v.z > 1 ? `${Math.round(v.z * 100)} %` : this.t.zoom;
    this.minus.disabled = v.z <= 1;
    this.plus.disabled = v.z >= MAX_ZOOM;
  }

  zoomAt(z, x, y, glide = false) {
    this.finish();
    this.canvas.hidden = true;
    const v = this.view, before = v.z;
    z = clamp(z, 1, MAX_ZOOM);
    v.x = x - ((x - v.x) * z) / v.z;
    v.y = y - ((y - v.y) * z) / v.z;
    v.z = z;
    this.zoomEl.classList.toggle('glide', glide);
    this.applyZoom();
    if (v.z > 1.15) this.sharpen();
    if (before === 1 && v.z > 1) this.emit('zoom', { pages: this.spread(this.page).filter(Boolean) });
  }

  zoomBy(f) { this.zoomAt(this.view.z * f, this.box.width / 2, this.box.height / 2, true); }
  unzoom() { this.zoomAt(1, 0, 0, true); }

  sharpen() {
    for (const s of [this.left, this.right]) {
      if (!s.n || s.sharp.getAttribute('src')) continue;
      const { n } = s;
      s.sharp.src = `zoom/${three(n)}.webp`;
      s.sharp.decode().then(() => { if (s.n === n) s.classList.add('is-sharp'); }).catch(() => {});
    }
  }

  // ---- input -----------------------------------------------------------------------------------

  listen() {
    const { stage } = this;
    const held = new Map();
    let press = null, pinch = null, lastTap = 0, tapTimer, wheel = 0, wheelRest;
    const at = (e) => ({ x: e.clientX - this.box.left, y: e.clientY - this.box.top });
    // position relative to the spine
    const inBook = (p) => ({ x: p.x - this.centre.x - this.shift, y: p.y - this.top });

    // a finger has no hover: its first touch on a reference shows the page, the second one goes, a touch elsewhere only closes
    let finger = false, shut = false;
    this.root.addEventListener('pointerdown', (e) => {
      finger = e.pointerType !== 'mouse';
      shut = !!this.pinned && !this.glance.contains(e.target) && !this.pinned.contains(e.target);
      if (shut) this.peek();
    }, true);
    this.glance.addEventListener('click', () => { if (this.pinned) this.follow(this.pinned); });

    stage.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      this.closePanel();
      const p = at(e);
      held.set(e.pointerId, p);
      this.zoomEl.classList.remove('glide');
      if (held.size === 2) {
        if (this.turning && !this.turning.peel && press?.drag) this.release(false, 200);
        const [a, b] = [...held.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: this.view.z };
        press = null;
        if (this.pinned) this.peek();
      } else if (held.size === 1) {
        press = { p, last: p, time: performance.now(), touch: e.pointerType !== 'mouse', link: e.target.closest?.('a'), shut, v: 0 };
      }
    });

    addEventListener('pointermove', (e) => {
      this.wake(e.pointerType === 'mouse');
      if (!held.has(e.pointerId)) { if (e.pointerType === 'mouse') this.hover(e, inBook(at(e))); return; }
      const p = at(e);
      held.set(e.pointerId, p);
      if (pinch && held.size === 2) {
        const [a, b] = [...held.values()];
        this.zoomAt((pinch.z * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.d, (a.x + b.x) / 2, (a.y + b.y) / 2);
        return;
      }
      if (!press) return;
      const dx = p.x - press.p.x, dy = p.y - press.p.y;
      if (!press.drag && !press.pan && Math.hypot(dx, dy) > 7) {
        stage.setPointerCapture?.(e.pointerId);
        if (this.pinned) this.peek();
        if (this.view.z > 1) press.pan = true;
        else if (Math.abs(dx) > Math.abs(dy) * 0.6) this.grab(press, dx < 0 ? 1 : -1, inBook(press.p));
        else press.pan = true;
      }
      if (press.drag && this.turning) {
        const T = this.turning;
        T.px = clamp(press.from + dx * press.gain, -this.W, this.W);
        T.py = T.gy + dy;
        this.paint();
      } else if (press.pan && this.view.z > 1) {
        this.view.x += p.x - press.last.x;
        this.view.y += p.y - press.last.y;
        this.applyZoom();
      }
      const now = performance.now();
      press.v = (p.x - press.last.x) / Math.max(1, now - (press.at || press.time));
      press.at = now;
      press.last = p;
    });

    const up = (e) => {
      if (!held.delete(e.pointerId)) return;
      if (held.size < 2) pinch = null;
      const was = press;
      press = null;
      if (!was || e.type === 'pointercancel') { if (was?.drag) this.release(false, 300); return; }
      if (was.drag) {
        const T = this.turning;
        if (!T) return;
        const flick = Math.abs(was.v) > 0.35 && performance.now() - was.at < 80;
        const complete = flick ? (was.v < 0) === T.ahead : (T.px < 0) === T.ahead;
        const left = Math.abs((T.ahead === complete ? -this.W : this.W) - T.px) / (2 * this.W);
        if (complete) this.caught = true;
        this.release(complete, 260 + 420 * left);
        this.muteClick = performance.now();
        return;
      }
      if (was.pan) { this.muteClick = performance.now(); return; }
      if (was.link || was.shut) return;
      const p = at(e), q = inBook(p);
      const half = this.single ? this.W : (this.spread(this.page)[1] ? this.W : 0);
      const min = this.single ? 0 : (this.spread(this.page)[0] ? -this.W : 0);
      const inside = q.x >= min && q.x <= half && q.y >= 0 && q.y <= this.H;
      const rim = this.W * (this.single ? 0.2 : 0.16);
      if (was.touch) {
        if (this.view.z === 1 && q.x > half - rim && this.neighbour(1)) { this.step(1); return; }
        if (this.view.z === 1 && q.x < min + rim && this.neighbour(-1)) { this.step(-1); return; }
        const now = performance.now();
        if (now - lastTap < 320) {
          clearTimeout(tapTimer); lastTap = 0;
          if (this.view.z > 1) this.unzoom(); else this.zoomAt(2.5, p.x, p.y, true);
        } else {
          lastTap = now;
          tapTimer = setTimeout(() => {
            // the bars cover a lying book: they leave again by themselves
            if (this.lying && this.root.classList.contains('quiet')) this.wake(true); else this.root.classList.toggle('quiet');
          }, 330);
        }
      } else if (this.view.z > 1) this.unzoom();
      else if (!inside) { if (q.x > half) this.step(1); else if (q.x < min) this.step(-1); }
      else if (q.x > half - rim && this.neighbour(1)) this.step(1);
      else if (q.x < min + rim && this.neighbour(-1)) this.step(-1);
      else this.zoomAt(2.2, p.x, p.y, true);
    };
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);

    stage.addEventListener('click', (e) => {
      const a = e.target.closest('a');
      if (!a) return;
      if (performance.now() - (this.muteClick || 0) < 60) { e.preventDefault(); return; }
      if (a.link.page) e.preventDefault();
      // e.detail is 0 when a key follows the link
      if (a.link.page && finger && e.detail && this.pinned !== a) this.peek(a, true);
      else this.follow(a);
    }, true);

    stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      const p = at(e);
      this.zoomEl.classList.remove('glide');
      if (e.ctrlKey || e.metaKey) this.zoomAt(this.view.z * Math.exp(-e.deltaY * 0.01), p.x, p.y);
      else if (this.view.z > 1) { this.view.x -= e.deltaX; this.view.y -= e.deltaY; this.applyZoom(); }
      else {
        if (!wheelRest) wheel += e.deltaX;
        if (Math.abs(wheel) > 70) { this.step(Math.sign(wheel)); wheel = 0; wheelRest = true; }
        clearTimeout(this.wheelEnd);
        this.wheelEnd = setTimeout(() => { wheel = 0; wheelRest = false; }, 160);
      }
    }, { passive: false });

    addEventListener('keydown', (e) => {
      if (e.key === 'Tab') this.root.classList.remove('leafing');
      if (e.target.closest?.('input') && e.key !== 'Escape') return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const onButton = e.target.closest?.('button, a');
      const act = {
        ArrowRight: () => this.step(1), PageDown: () => this.step(1), ArrowLeft: () => this.step(-1), PageUp: () => this.step(-1),
        ' ': () => this.step(e.shiftKey ? -1 : 1), Home: () => this.go(1), End: () => this.go(this.count),
        '+': () => this.zoomBy(1.5), '=': () => this.zoomBy(1.5), '-': () => this.zoomBy(1 / 1.5), 0: () => this.unzoom(),
        f: () => this.fullscreen(), t: () => this.toggle('text'),
        Escape: () => (this.pinned ? this.peek() : this.panel.hidden ? this.unzoom() : this.closePanel(true)),
      }[e.key];
      if (!act || (e.key === ' ' && onButton)) return;
      e.preventDefault();
      this.wake(true);
      this.root.classList.add('leafing'); // the frame of the keyboard steps back while one reads
      act();
    });

    addEventListener('hashchange', () => { const n = this.fromHash(); if (n) this.go(n); });
    let settle;
    addEventListener('resize', () => {
      clearTimeout(settle);
      settle = setTimeout(() => {
        this.finish(); this.layout(); this.relaid?.();
        this.view = { z: 1, x: 0, y: 0 }; this.applyZoom();
        this.show();
      }, 80);
    });
    document.addEventListener('fullscreenchange', () => {
      this.full.textContent = document.fullscreenElement ? this.t.exitFullscreen : this.t.fullscreen;
    });
    document.addEventListener('mouseleave', () => this.unpeel());
    stage.addEventListener('focusin', (e) => this.pinned || this.peek(e.target.link?.page && e.target.matches(':focus-visible') ? e.target : null));
    stage.addEventListener('focusout', () => this.pinned || this.peek());
    this.applyZoom();
    this.wake(true);
  }

  hover(e, q) {
    if (e.target.closest?.('.lure')) { this.hideHint(); this.peel(1, false); this.stage.classList.add('turnable'); return; }
    const over = e.target.closest?.('.over a');
    this.peek(over?.link.page && this.view.z === 1 && (!this.turning?.way || this.turning.peel) ? over : null);
    if (this.single || this.view.z > 1 || !e.target.closest?.('.stage') || e.target.closest('a')) { this.unpeel(); return; }
    const zone = this.W * 0.17;
    const top = q.y < zone, corner = q.y > -10 && q.y < this.H + 10 && (top || q.y > this.H - zone);
    const [l, r] = this.spread(this.page);
    if (corner && r && q.x > this.W - zone && q.x < this.W + 12) this.peel(1, top);
    else if (corner && l && q.x < -this.W + zone && q.x > -this.W - 12) this.peel(-1, top);
    else this.unpeel();
    const rim = this.W * 0.16;
    const turnable = (r && q.x > this.W - rim && this.neighbour(1)) || (l && q.x < rim - this.W && this.neighbour(-1));
    this.stage.classList.toggle('turnable', !!turnable);
  }

  grab(press, way, q) {
    if (this.turning?.peel && this.turning.way === way) {
      // the lifted corner is already in the hand
      Object.assign(this.turning, { peel: false, complete: false });
      this.root.classList.remove('peeling');
    } else {
      this.finish();
      const n = this.neighbour(way);
      if (!n || !this.leaf || calm.matches) {
        if (n) { this.go(n); }
        press.pan = true;
        return;
      }
      this.begin(n, clamp(q.y, 0, this.H));
      this.turning.complete = false;
    }
    press.drag = true;
    press.from = this.turning.px;
    // grabbed in the middle of the page, the leaf still travels all the way
    const room = way > 0 ? q.x + (this.single ? 0 : this.W) : this.W - q.x;
    press.gain = clamp((2 * this.W) / Math.max(room, 1), 1, 2.6);
  }

  wake(seen) {
    if (!seen) return;
    this.root.classList.remove('quiet');
    clearTimeout(this.idle);
    this.idle = setTimeout(() => {
      if (this.panel.hidden && !this.bar.matches(':hover, :focus-within')) this.root.classList.add('quiet');
    }, 3200);
  }

  fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {});
  }

  // the address of the open page: the share sheet of a phone, the clipboard elsewhere
  async sharePage() {
    const { t } = this, page = this.spread(this.page).find(Boolean);
    const url = (typeof this.book.share === 'string' ? this.book.share : location.origin + location.pathname) + (this.book.measure ? `?s=${t.shareTag}` : '') + (page > 1 ? `#page-${page}` : '');
    const say = (words) => { this.share.textContent = this.live.textContent = words; clearTimeout(this.said); this.said = setTimeout(() => { this.share.textContent = t.share; }, 2400); };
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: document.title, url });
      else { await navigator.clipboard.writeText(url); say(t.copied); }
      this.emit('share', { on: page });
    } catch (error) { if (error?.name !== 'AbortError') say(t.notCopied); }
  }

  fromHash() {
    const n = Number(location.hash.match(/^#(?:page-)?(\d+)(?:&|$)/)?.[1]);
    return n >= 1 && n <= this.count ? n : 0;
  }

  // Everything a measuring module would need. Nothing leaves the page by itself.
  emit(what, detail) { document.dispatchEvent(new CustomEvent(`book:${what}`, { detail })); }

  // ---- panels ----------------------------------------------------------------------------------

  toggle(name) {
    if (this.open === name) { this.closePanel(true); return; }
    this.closePanel();
    this.open = name;
    this.tabs[name].setAttribute('aria-expanded', 'true');
    this.panel.className = `panel ${name}`;
    this.panel.setAttribute('aria-label', name === 'contact' ? this.book.contact.title : this.t[name]);
    const close = $('button', { type: 'button', className: 'close', onclick: () => this.closePanel(true) }, this.t.close);
    this.panel.replaceChildren($('div', { className: 'panel-head' }, $('h2', {}, name === 'contact' ? this.book.contact.title : this.t[name]), close));
    this.panel.refresh = this[`${name}Panel`]();
    this.panel.hidden = false;
    this.panel.refresh?.();
    (this.panel.querySelector('input') || this.panel.querySelector('[aria-current]') || this.panel).focus({ preventScroll: true });
    this.panel.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' });
    this.wake(true);
  }

  closePanel(back) {
    if (!this.open) return;
    this.tabs[this.open].setAttribute('aria-expanded', 'false');
    if (back) this.tabs[this.open].focus();
    this.open = null;
    this.panel.hidden = true;
    this.panel.refresh = null;
    if (this.query) { this.query = null; this.mark(); }
    this.wake(true);
  }

  leaveFor(n) {
    if (this.root.clientWidth < 700) this.closePanel();
    this.go(n);
  }

  // who made the reader: never on the book, only beside it once it is closed, and at the foot of the contents
  credit(className) {
    const c = this.book.credit;
    const p = $('p', { className }, ...(c ? [`${this.t.madeWith} `, $('a', { href: c.url, target: '_blank', rel: 'noopener nofollow' }, c.label)] : []));
    p.hidden = !c;
    return p;
  }

  sign() {
    this.colophon.hidden = !this.book.credit || this.page < this.count;
    // both notes stand beside the closed book, or under the page when it is alone
    const { x } = this.centre, foot = this.top + this.H;
    this.colophon.style.cssText = this.single ? `left:0;right:0;top:${foot + 24}px;text-align:center` : `left:${x + this.W / 2 + 36}px;top:${foot - 48}px`;
    if (this.back) this.back.style.cssText = this.single ? `left:50%;transform:translateX(-50%);top:${foot + 24}px` : `left:${x + this.W / 2 + 36}px;top:${foot - 44}px`;
    // beside the corner that lifts; under the page when it is alone, unless a note is already there
    this.lure.hidden = false;
    const edge = x + this.shift + this.W, margin = this.box.width - edge;
    const room = this.single ? this.box.height - foot > 96 && !this.restLift(this.page) : margin > this.lure.firstChild.offsetWidth + 34;
    this.lure.hidden = !this.luring || !room || !!this.back?.isConnected; // one invitation at a time
    this.tilt.hidden = !this.tilting || this.box.height - foot < 92 || !!this.restLift(this.page) || !!this.back?.isConnected;
    this.tilt.style.top = `${foot + clamp((this.box.height - foot - 92) / 2, 0, 14)}px`;
    this.lureAt = this.shift;
    this.lure.style.cssText = this.single ? `right:${Math.max(4, margin - 4)}px;top:${foot + 2}px` : `left:${edge + 18}px;bottom:${this.box.height - foot - 4}px`;
  }

  contentsPanel() {
    const { toc } = this.book;
    const rows = toc.map((entry) => $('button', { type: 'button', className: `row level-${Math.min(entry.level, 2)}`, onclick: () => this.leaveFor(entry.page) },
      $('span', {}, entry.title), $('span', { className: 'number' }, entry.page)));
    const foot = $('p', { className: 'foot' }, $('button', { type: 'button', onclick: () => this.toggle('text') }, this.t.readText));
    if (this.book.download) foot.prepend($('a', { href: encodeURI(this.book.download.file), download: '' }, `${this.t.download} (${weight(this.book.download.bytes, this.t)})`));
    this.panel.append($('div', { className: 'scroll' }, ...rows, foot, this.credit('foot by')));
    return () => {
      const last = Math.max(...this.spread(this.page));
      let here = -1;
      toc.forEach((entry, i) => { if (entry.page <= last && (here < 0 || entry.page >= toc[here].page)) here = i; });
      rows.forEach((row, i) => (i === here ? row.setAttribute('aria-current', 'page') : row.removeAttribute('aria-current')));
    };
  }

  pagesPanel() {
    const groups = [];
    if (this.single) for (let n = 1; n <= this.count; n++) groups.push([n]);
    else for (let l = 0; l <= this.count; l += 2) groups.push([l, l + 1].filter((n) => n >= 1 && n <= this.count));
    const rows = groups.map((g) => {
      const b = $('button', { type: 'button', className: `thumb of-${g.length}`, 'aria-label': `${this.t.page} ${g.join('–')}`, onclick: () => this.leaveFor(g[0]) });
      b.append($('span', { className: 'pair' }, ...g.map((n) => {
        const i = $('img', { alt: '', loading: 'lazy', draggable: false, src: `thumbs/${three(n)}.webp` });
        i.style.aspectRatio = this.book.pages[n - 1].ratio;
        return i;
      })), $('span', { className: 'number' }, g.join('–')));
      return b;
    });
    this.panel.append($('div', { className: 'scroll' }, ...rows));
    return () => rows.forEach((row, i) => (groups[i].includes(this.page) ? row.setAttribute('aria-current', 'page') : row.removeAttribute('aria-current')));
  }

  // the reader leaves a name and a way to be reached, only if they want to
  contactPanel() {
    const { t } = this, c = this.book.contact;
    const field = (label, props) => $('label', {}, $('span', {}, label), $('input', { required: true, ...props }));
    const agree = $('input', { type: 'checkbox', required: true });
    const trap = $('input', { name: 'website', tabIndex: -1, autocomplete: 'off', className: 'unseen', 'aria-hidden': 'true' });
    const name = field(t.yourName, { autocomplete: 'name', maxLength: 120 }), reach = field(t.yourReach, { autocomplete: 'email', maxLength: 160 });
    const status = $('p', { className: 'status', role: 'status' }), send = $('button', { type: 'submit', className: 'send' }, t.send);
    const form = $('form', { className: 'scroll contact-form' }, ...(c.text ? [$('p', {}, c.text)] : []), name, reach, trap,
      $('label', { className: 'agree' }, agree, $('span', {}, c.consent)), send, status);
    form.onsubmit = async (e) => {
      e.preventDefault();
      send.disabled = true;
      status.textContent = '';
      try {
        const answer = await fetch(c.url, { method: 'POST', credentials: 'omit', body: JSON.stringify({ name: name.lastChild.value, reach: reach.lastChild.value, website: trap.value, agreed: agree.checked, token: this.measure?.token }) });
        if (answer.status === 422) { status.textContent = t.checkReach; reach.lastChild.focus(); return; }
        if (!answer.ok) throw new Error(answer.status);
        this.offered = 'yes';
        this.offer.hidden = true;
        form.replaceChildren($('p', { className: 'thanks', role: 'status', tabIndex: -1 }, c.thanks || t.thanks));
        form.firstChild.focus();
      } catch { status.textContent = t.notSent; } finally { send.disabled = false; }
    };
    this.panel.append(form);
    return null;
  }

  searchPanel() {
    const input = $('input', { type: 'search', 'aria-label': this.t.searchLabel, placeholder: this.t.searchLabel, autocomplete: 'off', spellcheck: false });
    const status = $('p', { className: 'status', role: 'status' });
    const list = $('div', { className: 'scroll' });
    this.panel.append(input, status, list);
    let done = null;
    const run = () => {
      if (!this.text) return;
      const query = fold(input.value.trim());
      if (query === done) return;
      done = query;
      this.query = query.length > 1 ? query : null;
      this.mark();
      list.replaceChildren();
      status.textContent = '';
      if (!this.query) return;
      const found = [];
      this.text.forEach((p, i) => {
        const line = p.text.replace(/\s+/g, ' '), k = fold(line).indexOf(query);
        if (k >= 0) found.push([i + 1, line, k]);
      });
      status.textContent = found.length ? this.t.results(found.length) : this.t.noResult;
      this.emit('search', { results: found.length });
      list.append(...found.map(([n, line, k]) => {
        const a = Math.max(0, line.lastIndexOf(' ', Math.max(0, k - 34)) + 1), z = k + query.length;
        return $('button', { type: 'button', className: 'row found', onclick: () => this.leaveFor(n) },
          $('span', {}, (a ? '… ' : '') + line.slice(a, k), $('mark', {}, line.slice(k, z)), `${line.slice(z, z + 60)} …`), $('span', { className: 'number' }, n));
      }));
    };
    input.addEventListener('input', run);
    return run;
  }

  // the words of the open pages, at a size that suits the reader
  textPanel() {
    const body = $('div', { className: 'scroll prose' });
    this.panel.append(body);
    let shown = '';
    return () => {
      const seen = this.spread(this.page).filter(Boolean);
      if (!this.text || shown === String(seen)) return;
      shown = String(seen);
      body.replaceChildren(...seen.flatMap((n) => [$('h3', {}, `${this.t.page} ${n}`),
        ...(this.text[n - 1].text.trim() ? this.text[n - 1].text.trim().split(/\n\s*\n/) : [this.t.noText]).map((p) => $('p', {}, p.trim()))]),
      $('p', { className: 'foot' }, $('a', { href: 'text.html' }, this.t.textVersion)));
      body.scrollTop = 0;
    };
  }

  // text of the open pages for screen readers, and frames around the words found
  mark() {
    if (!this.text) return;
    const seen = this.spread(this.page).filter(Boolean);
    this.words.replaceChildren(...seen.map((n) => $('section', { 'aria-label': `${this.t.page} ${n}` }, this.text[n - 1].text)));
    for (const s of [this.left, this.right]) {
      s.querySelectorAll('.hit').forEach((h) => h.remove());
      if (!s.n || !this.query) continue;
      const { words } = this.text[s.n - 1];
      let all = '';
      const starts = words.map((w) => { const k = all.length; all += `${fold(w[0])} `; return k; });
      for (let k = all.indexOf(this.query); k >= 0; k = all.indexOf(this.query, k + 1)) {
        words.forEach(([w, x, y, ww, h], i) => {
          if (starts[i] < k + this.query.length && starts[i] + w.length > k) {
            const hit = $('span', { className: 'hit' });
            hit.style.cssText = `left:${x * 100}%;top:${y * 100}%;width:${ww * 100}%;height:${h * 100}%`;
            s.over.append(hit);
          }
        });
      }
    }
  }
}

// A personal link says who reads. Nothing is sent, and nobody is named, before this reader agrees.
const agree = (root, book) => new Promise((done) => {
  const t = STRINGS[book.lang.slice(0, 2)] || STRINGS.en;
  for (const [k, v] of Object.entries(book.theme || {})) root.style.setProperty(`--${k}`, v);
  root.className = 'reader';
  const answer = (yes) => () => { box.remove(); done(yes); };
  const box = $('section', { className: 'ask', role: 'dialog', 'aria-labelledby': 'ask', tabIndex: -1 }, $('h1', {}, ...book.title.split(/(?<=,) /).flatMap((part) => [$('span', {}, part), ' '])), $('p', { id: 'ask' }, book.ask || t.ask),
    $('div', {}, $('button', { type: 'button', onclick: answer(true) }, t.agree), $('button', { type: 'button', onclick: answer(false) }, t.refuse)));
  root.append(box);
  box.focus();
});

const root = document.getElementById('reader');
try {
  const answer = await fetch('book.json');
  if (!answer.ok) throw new Error(answer.status);
  const data = await answer.json(), { measure } = data;
  // a reader who asks not to be followed is not measured: by the browser, or by a button on your site that stores this word
  let refused = navigator.globalPrivacyControl || navigator.doNotTrack === '1';
  try { refused ||= localStorage.getItem('feuillet-measure') === 'off'; } catch { /* storage closed */ }
  // "#c=…": this part of an address is never sent to a server; it leaves the bar at once, so a copied address names nobody
  const token = location.hash.match(/[#&]c=([\w-]{22})(?:&|$)/)?.[1];
  if (token) history.replaceState(null, '', location.pathname + location.search);
  if (token && measure && !refused && !await agree(root, data)) {
    refused = true;
    try { localStorage.setItem('feuillet-measure', 'off'); } catch { /* storage closed */ }
  }
  window.book = new Reader(root, data);
  if (measure && !refused) {
    import('./measure.js').then(({ Measure }) => { window.book.measure = new Measure(window.book, measure, token); }, () => {});
  }
} catch (error) {
  console.error(error);
  const t = STRINGS[document.documentElement.lang.slice(0, 2)] || STRINGS.en;
  root.replaceChildren($('p', { className: 'failed' }, t.failed));
}
