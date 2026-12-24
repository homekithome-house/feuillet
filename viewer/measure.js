// What is read, for how long, and where the reader looks closer. No cookie, nothing kept on the device,
// no fingerprint: the visit number is drawn at random and dies with the tab.
// Loaded only when the book says where to send the figures ("measure" in the settings).
const IDLE = 30e3, LONGEST = 300, EVERY = 15e3, COLS = 4, ROWS = 6;

export class Measure {
  constructor(reader, url, token) {
    this.reader = reader;
    this.url = new URL(url, location.href).href;
    this.visit = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
    this.token = token; // given only after the reader agreed
    this.tag = new URLSearchParams(location.search).get('s')?.match(/^[\w-]{1,40}$/)?.[0]; // "?s=poster": where the link was printed or posted, the same for everybody
    this.touch = matchMedia('(pointer: coarse)').matches;
    this.seq = 0;
    this.last = performance.now();
    this.events = [];
    this.cells = {};
    this.look();
    const on = (what, act) => document.addEventListener(`book:${what}`, act);
    on('page', () => { this.settle(); this.look(); });
    on('zoom', (e) => this.note({ k: 'zoom', p: e.detail.pages[0] }));
    on('link', (e) => { const l = e.detail; this.note({ k: 'link', p: l.on, to: l.page ? `#${l.page}` : String(l.url).split(/[?#]/)[0].slice(0, 300) }); });
    on('search', () => { clearTimeout(this.typing); this.typing = setTimeout(() => this.note({ k: 'search' }), 1500); });
    on('download', () => this.note({ k: 'download' }));
    on('share', () => this.note({ k: 'share' }));
    on('action', (e) => this.note({ k: 'link', p: e.detail.on, to: new URL(e.detail.url, location.href).href.split(/[?#]/)[0].slice(0, 300) }));
    for (const e of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart']) addEventListener(e, () => { this.last = performance.now(); }, { passive: true, capture: true });
    setInterval(() => this.tick(), 1000);
    setInterval(() => this.send(), EVERY);
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.send(true); });
    addEventListener('pagehide', () => this.send(true));
  }

  look() { this.seen = this.reader.spread(this.reader.page).filter(Boolean); this.time = 0; this.sent = 0; this.first = true; }

  note(event) { this.last = performance.now(); this.events.push(event); }

  // a second counts when the book is on screen and somebody is there
  tick() {
    if (document.hidden || performance.now() - this.last > IDLE || this.time >= LONGEST) return;
    this.time += 1;
    const { view, box } = this.reader;
    if (view.z <= 1.15) return;
    for (const slot of [this.reader.left, this.reader.right]) {
      if (!slot.n) continue;
      const r = slot.getBoundingClientRect(), cells = this.cells[slot.n] ||= new Array(COLS * ROWS).fill(0);
      const cw = r.width / COLS, ch = r.height / ROWS, shown = [];
      for (let i = 0; i < COLS * ROWS; i++) {
        const x = r.left + (i % COLS + .5) * cw, y = r.top + (Math.floor(i / COLS) + .5) * ch;
        if (x > box.left && x < box.right && y > box.top && y < box.bottom) shown.push(i);
      }
      for (const i of shown) cells[i] += 1;
    }
  }

  // the time spent since the last call, on the pages that are open
  settle() {
    const s = this.time - this.sent;
    if (s || this.first) this.events.push({ k: 'page', p: this.seen, s, first: this.first });
    this.sent = this.time;
    this.first = false;
  }

  send(leaving) {
    this.settle();
    const cells = Object.entries(this.cells).map(([p, c]) => ({ k: 'look', p: Number(p), c }));
    const events = [...this.events, ...cells].filter((e) => e.k !== 'page' || e.s || e.first);
    if (!events.length) return;
    this.events = [];
    this.cells = {};
    const body = JSON.stringify({ visit: this.visit, seq: this.seq++, token: this.token, tag: this.tag, touch: this.touch,
      from: document.referrer && new URL(document.referrer).host !== location.host ? new URL(document.referrer).host : '', events });
    if (leaving && navigator.sendBeacon?.(this.url, body)) return;
    fetch(this.url, { method: 'POST', body, keepalive: true, credentials: 'omit' }).catch(() => {});
  }
}
