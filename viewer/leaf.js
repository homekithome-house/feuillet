// The turning leaf: one sheet of paper rolled around a moving cylinder, drawn with WebGL 2.
//
// The leaf is W x H, its spine on x = 0. It is held by a point G of its outer edge; the hand is at P.
// The paper lies flat before the roll, wraps it over half a turn, then lies face down above itself.
// The radius is as large as the geometry allows: zero when the leaf is flat on either side, so the
// first and last frames match the still pages exactly.

const PI = Math.PI;
const GRID_X = 190, GRID_Y = 270; // fine enough for a small, slanted roll; stays under 65,536 points

// Shade near the spine, shared with the still pages (see gutterCss).
const GUTTER = [[0, 0.24], [0.018, 0.115], [0.06, 0.035], [0.13, 0]];

// The paper rises out of the fold and catches the light: a thin bright line beside the dark one.
const GLINT = { at: 0.03, half: 0.012, force: 0.1 };

export function gutterCss(side, force) {
  const to = side === 'left' ? 'left' : 'right';
  const stops = GUTTER.map(([x, a]) => `rgba(30,24,16,${(a * force).toFixed(4)}) ${x * 100}%`).join(',');
  const { at, half } = GLINT, glint = (GLINT.force * force).toFixed(3);
  return `linear-gradient(to ${to},transparent ${(at - half) * 100}%,rgba(255,255,255,${glint}) ${at * 100}%,transparent ${(at + half) * 100}%),linear-gradient(to ${to},${stops})`;
}

const COMMON = `#version 300 es
precision highp float;
uniform vec2 size, fold, dir;
uniform float radius;
float box(vec2 p){ vec2 q = abs(p - size * .5) - size * .5; return length(max(q, 0.)) + min(max(q.x, q.y), 0.); }
float shadow(vec2 g){
  g -= vec2(.22, .4) * radius;
  float s = dot(g - fold, dir), r = radius;
  float above = max(box(g + (${PI} * r - 2. * s) * dir), s);
  float roll = max(box(g + (${PI} * .5 * r - s) * dir), max(-s, s - r));
  float soft = 6. + r * 1.32; // reaches .35 of the page width under the largest roll
  float far = clamp((min(above, roll) + soft * .3) / (soft * 1.3), 0., 1.);
  return .55 * smoothstep(0., size.x * .05, r) * (1. - far) * (1. - far);
}`;

const LEAF_VERTEX = `${COMMON}
in vec2 at;
uniform vec4 view;    // canvas left, top, width, height in book pixels
uniform vec3 eye;     // point under the eye, distance
out vec2 uv; out vec2 ground;
void main(){
  vec2 q = at * size; float s = dot(q - fold, dir), r = max(radius, .001), z = 0.;
  if (s > ${PI} * r) { q -= (2. * s - ${PI} * r) * dir; z = 2. * r; }
  else if (s > 0.) { float turn = s / r; q += (r * sin(turn) - s) * dir; z = r * (1. - cos(turn)); }
  uv = at; ground = q;
  q = eye.xy + (q - eye.xy) * eye.z / (eye.z - z);
  vec2 clip = (q - view.xy) / view.zw * 2. - 1.;
  gl_Position = vec4(clip.x, -clip.y, .5 - z / (size.x * 2.), 1.);
}`;

const LEAF_FRAGMENT = `${COMMON}
in vec2 uv; in vec2 ground;
uniform sampler2D front, back;
uniform vec2 has;      // are the textures there yet?
uniform vec3 paper;
uniform float gutter, fade, ghost; // ghost: how much of the front shows through a blank back
uniform bool rim;              // second pass: only the softened edge
out vec4 color;
float grain(vec2 p){ return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453) - .5; }
float spine(float x){
  float a = mix(.24, .115, clamp(x / .018, 0., 1.));
  a = mix(a, .035, clamp((x - .018) / .042, 0., 1.));
  return mix(a, 0., clamp((x - .06) / .07, 0., 1.));
}
void main(){
  // bounded: at the crest of the roll the derivatives run wild
  vec2 most = 2. / size, dx = clamp(dFdx(uv), -most, most), dy = clamp(dFdy(uv), -most, most);
  vec2 px = min(abs(dx) + abs(dy), most);
  float edge = clamp(min(min(uv.y, 1. - uv.y) / px.y, (1. - uv.x) / px.x) / 1.5, 0., 1.);
  if (rim == (edge >= 1.)) discard;
  // measured here and not on the grid, whose cells would show along the fold
  float turn = clamp(dot(uv * size - fold, dir) / max(radius, .001), 0., ${PI});
  bool face = turn < ${PI / 2};
  vec3 c = paper;
  if (face && has.x > .5) c = textureGrad(front, uv, dx, dy).rgb;
  if (!face && has.y > .5) c = textureGrad(back, vec2(1. - uv.x, uv.y), dx * vec2(-1., 1.), dy * vec2(-1., 1.)).rgb;
  else if (!face && ghost > 0. && has.x > .5) c = mix(c, textureGrad(front, uv, dx, dy).rgb, ghost);
  c = mix(c, vec3(.118, .094, .063), spine(uv.x) * gutter);
  c = mix(c, vec3(1.), max(0., 1. - abs(uv.x - ${GLINT.at.toFixed(3)}) / ${GLINT.half.toFixed(3)}) * ${GLINT.force.toFixed(3)} * gutter);
  vec3 n = vec3(-sin(turn) * dir, cos(turn)); if (!face) n = -n;
  float light = dot(n, vec3(-.34, -.22, .9)) / .9;
  c *= clamp(.5 + .5 * light, .42, 1.045);
  float bent = sin(turn);
  c += .07 * pow(max(dot(n, normalize(vec3(-.3, -.2, 1.))), 0.), 30.) * bent + .02 * grain(uv * size * 1.5) * bent;
  c *= 1. - shadow(ground) * (1. - smoothstep(0., .6, turn));
  color = vec4(c, 1.) * fade * edge;
}`;

const SHADOW_VERTEX = `#version 300 es
in vec2 at; uniform vec4 view; out vec2 g;
void main(){ g = view.xy + at * view.zw; gl_Position = vec4(at.x * 2. - 1., 1. - at.y * 2., 0., 1.); }`;

const SHADOW_FRAGMENT = `${COMMON}
in vec2 g; uniform vec4 pages; uniform float fade; out vec4 color;
void main(){
  if (g.x < pages.x || g.y < pages.y || g.x > pages.z || g.y > pages.w) discard;
  color = vec4(vec3(.09, .07, .045), 1.) * shadow(g) * fade;
}`;

// Where the roll sits when the hand holding G is at P. Pure function, tested in test/leaf.test.mjs.
export function roll(W, H, gy, px, py) {
  // the paper does not stretch: the hand stays within reach of both ends of the spine
  for (let i = 0; i < 4; i++) {
    for (const sy of [0, H]) {
      const reach = Math.hypot(W, gy - sy), far = Math.hypot(px, py - sy);
      if (far > reach) { px *= reach / far; py = sy + (py - sy) * (reach / far); }
    }
  }
  let dx = W - px, dy = gy - py;
  const pull = Math.hypot(dx, dy);
  if (pull < 0.01) return { x: W, y: gy, dx: 1, dy: 0, r: 0, px, py };
  dx /= pull; dy /= pull;
  const slack = Math.max(0, Math.min(...[0, H].map((y) => W * dx + (gy - y) * dy - pull / 2)));
  const r = Math.min(W * 0.26, pull / PI, (2 * slack) / PI);
  const s = (pull + PI * r) / 2;
  return { x: W - s * dx, y: gy - s * dy, dx, dy, r, px, py };
}

function program(gl, vertex, fragment) {
  const p = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.bindAttribLocation(p, 0, 'at');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const at = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
    const { name } = gl.getActiveUniform(p, i);
    at[name] = gl.getUniformLocation(p, name);
  }
  return { p, at };
}

export class Leaf {
  constructor(canvas, { url, paper = [0.98, 0.97, 0.95], keep = 8 }) {
    this.canvas = canvas;
    this.url = url;
    this.paper = paper;
    this.keep = keep;
    this.textures = new Map();
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.gl = null; this.textures.clear(); });
    canvas.addEventListener('webglcontextrestored', () => this.setup());
    this.setup();
  }

  setup() {
    const gl = this.canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true });
    if (!gl) throw new Error('WebGL 2 is not available');
    this.leaf = program(gl, LEAF_VERTEX, LEAF_FRAGMENT);
    this.shade = program(gl, SHADOW_VERTEX, SHADOW_FRAGMENT);
    const points = [], index = [];
    for (let y = 0; y <= GRID_Y; y++) for (let x = 0; x <= GRID_X; x++) points.push(x / GRID_X, y / GRID_Y);
    for (let y = 0; y < GRID_Y; y++) {
      for (let x = 0; x < GRID_X; x++) {
        const a = y * (GRID_X + 1) + x, b = a + GRID_X + 1;
        index.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    const buffer = (target, data) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, gl.STATIC_DRAW); return b; };
    this.grid = buffer(gl.ARRAY_BUFFER, new Float32Array(points));
    this.quad = buffer(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]));
    buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index));
    this.count = index.length;
    gl.enableVertexAttribArray(0);
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    this.gl = gl;
  }

  // width and height of a page, canvas margin around the double page, in CSS pixels
  resize(W, H, margin, ratio) {
    Object.assign(this, { W, H, margin });
    this.view = [-W - margin, -margin, 2 * (W + margin), H + 2 * margin];
    this.canvas.width = Math.round(this.view[2] * ratio);
    this.canvas.height = Math.round(this.view[3] * ratio);
  }

  // Decode and upload ahead of time, so that the first frame of a turn is ready.
  prepare(page) {
    if (!page || !this.gl) return;
    const known = this.textures.get(page);
    if (known) { this.textures.delete(page); this.textures.set(page, known); return; }
    const entry = { ready: false };
    this.textures.set(page, entry);
    for (const [k, old] of this.textures) {
      if (this.textures.size <= this.keep) break;
      if (k === this.front || k === this.back) continue;
      if (old.texture) this.gl.deleteTexture(old.texture);
      this.textures.delete(k);
    }
    fetch(this.url(page)).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); }).then((b) => createImageBitmap(b)).then((image) => {
      const { gl } = this;
      if (!gl || this.textures.get(page) !== entry) { image.close(); return; }
      entry.texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, entry.texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
      image.close();
      entry.ready = true;
      this.onready?.();
    }).catch(() => this.textures.delete(page));
  }

  // pages: rectangle [left, top, right, bottom] that receives the shadow
  draw({ front, back, gy, px, py, pages, gutter, fade = 1, ghost = 0 }) {
    const { gl, W, H } = this;
    if (!gl) return;
    this.front = front; this.back = back;
    const f = roll(W, H, gy, px, py);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const common = ({ p, at }) => {
      gl.useProgram(p);
      gl.uniform2f(at.size, W, H);
      gl.uniform2f(at.fold, f.x, f.y);
      gl.uniform2f(at.dir, f.dx, f.dy);
      gl.uniform1f(at.radius, f.r);
      gl.uniform4fv(at.view, this.view);
      gl.uniform1f(at.fade, fade);
    };
    common(this.shade);
    gl.disable(gl.DEPTH_TEST);
    gl.uniform4fv(this.shade.at.pages, pages);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    common(this.leaf);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    const { at } = this.leaf;
    gl.uniform3f(at.eye, 0, H * 0.45, H * 3.2);
    gl.uniform3fv(at.paper, this.paper);
    gl.uniform1f(at.gutter, gutter);
    gl.uniform1f(at.ghost, ghost);
    const pair = [front, back].map((n) => this.textures.get(n));
    pair.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t?.ready ? t.texture : null); });
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(at.front, 0);
    gl.uniform1i(at.back, 1);
    gl.uniform2f(at.has, pair[0]?.ready ? 1 : 0, pair[1]?.ready ? 1 : 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.grid);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    // the solid paper first, then its softened edge over it
    for (const rim of [0, 1]) {
      gl.uniform1i(at.rim, rim);
      gl.depthMask(!rim);
      gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
    }
    gl.depthMask(true);
  }
}
