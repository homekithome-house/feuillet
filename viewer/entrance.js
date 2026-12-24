// The book lands on a table before it is read. One picture computed ray by ray: a table, a lamp of a certain
// size, the book as a solid block. The last frame is the reader's own cover, seen from straight above, so the
// scene can fade out without anything moving.
const VERTEX = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 size; uniform float focal, plain, sway, tile;
uniform vec3 eye, right, up, back, at, half_, ground; uniform vec2 away; uniform float reach, pencil;
uniform mat3 turn;
uniform sampler2D cover, desk;
out vec4 color;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float cloud(vec2 p) { return .55 * noise(p) + .28 * noise(p * 2.1 + 7.) + .17 * noise(p * 4.3 + 3.); }

// where a ray enters the book, and through which side
bool enters(vec3 o, vec3 d, out float t, out vec3 side) {
  vec3 lo = (o - at) * turn, ld = d * turn, inv = 1. / ld;
  vec3 a = (-half_ * sign(ld) - lo) * inv, b = (half_ * sign(ld) - lo) * inv;
  t = max(max(a.x, a.y), a.z);
  side = -sign(ld) * step(a.yzx, a.xyz) * step(a.zxy, a.xyz);
  return t < min(min(b.x, b.y), b.z) && t > 0.;
}

// share of the lamp and of the room seen from a point of the table
vec2 seen(vec3 p, float grain) {
  float lamp = 0., room = 0., t; vec3 s;
  for (int i = 0; i < 16; i++) {
    float k = (float(i) + .5) / 16., a = 2.39996 * float(i) + 6.2832 * grain, r = sqrt(k);
    vec3 l = vec3(-2.1, 1.5, 3.1) + r * .8 * (cos(a) * vec3(.83, .56, 0) + sin(a) * vec3(-.45, .67, .59));
    if (!enters(p, normalize(l), t, s)) lamp += 1.;
    if (!enters(p, vec3(r * cos(a), r * sin(a), sqrt(1. - k) + .02), t, s)) room += 1.;
  }
  return vec2(lamp, room) / 16.;
}

// sunlight through a window and the leaves in front of it
float sun(vec2 p) {
  vec2 q = mat2(.83, .56, -.56, .83) * p;
  float bars = smoothstep(.02, .16, abs(fract(q.x * .62 + .13) - .5)) * smoothstep(.02, .12, abs(fract(q.y * .5 + .3) - .5));
  float leaves = smoothstep(.36, .62, cloud(q * vec2(1.5, 3.4) + vec2(sway * .16, sin(sway) * .1)));
  return mix(.34, 1., bars * mix(.45, 1., leaves));
}

vec3 ray(vec2 at) { vec2 px = at - .5 * size; return normalize(right * px.x + up * px.y - back * focal); }

// the pencil left beside the book: a rod lying on the table, from A to A + B
const vec3 A = vec3(.6, -.3, .013), B = vec3(.2, .56, 0.);
bool rod(vec3 d, out float t, out vec3 n, out float along) {
  if (pencil < .5) return false;
  vec3 o = eye - A; float bb = dot(B, B), bd = dot(B, d), bo = dot(B, o);
  float a = bb - bd * bd, b = bb * dot(o, d) - bo * bd, c = bb * dot(o, o) - bo * bo - bb * A.z * A.z, h = b * b - a * c;
  if (h < 0.) return false;
  t = (-b - sqrt(h)) / a; along = (bo + t * bd) / bb;
  n = (o + d * t - B * along) / A.z;
  return along > 0. && along < 1.;
}
float rodShade(vec2 p) {
  vec2 q = p - A.xy - vec2(.68, -.48) * A.z, b = B.xy;
  return smoothstep(.004, .03, length(q - b * clamp(dot(q, b) / dot(b, b), 0., 1.)));
}

// where a ray meets the plane of the cover, and the plane of the table
vec2 onCover(vec3 d) {
  vec3 o = (eye - at) * turn, l = d * turn; vec3 q = o + l * ((half_.z - o.z) / l.z);
  return vec2(q.x / half_.x, -q.y / half_.y) * .5 + .5;
}
vec2 onTable(vec3 d) { return (eye - d * (eye.z / d.z)).xy; }

vec3 shade(vec2 dot_) {
  vec3 d = ray(dot_), dx = ray(dot_ + vec2(1, 0)), dy = ray(dot_ + vec2(0, 1));
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  float t; vec3 side, c;
  if (enters(eye, d, t, side)) {
    vec3 w = eye + d * t, q = (w - at) * turn;
    vec2 uv = vec2(q.x / half_.x, -q.y / half_.y) * .5 + .5;
    vec3 n = turn * side;
    float light = mix(sun(w.xy), 1., plain);
    if (side.z > .5) {
      c = textureGrad(cover, uv, onCover(dx) - uv, onCover(dy) - uv).rgb;
      float facing = max(dot(n, normalize(vec3(-2.1, 1.5, 3.1))) / .77, 0.);
      vec3 h = normalize(normalize(vec3(-2.1, 1.5, 3.1)) - d);
      c = c * mix(.36 + .74 * light * facing, 1., plain) + (1. - plain) * .16 * light * pow(max(dot(n, h), 0.), 38.);
    } else {
      // the card of the cover above and below, the sheets set back between them, the spine all in card
      float level = q.z / half_.z, card = max(smoothstep(.66, .74, abs(level)), side.x < -.5 ? 1. : 0.);
      vec3 skin = textureLod(cover, clamp(uv, .012, .988), 3.).rgb;
      float sheets = .84 + .16 * noise(vec2(q.z * 420., (q.x + q.y) * 3.)), tuck = 1. - .5 * smoothstep(.3, .66, level);
      c = mix(vec3(.97, .94, .88) * sheets * tuck, skin, card);
      c *= .74 + .4 * max(dot(n, normalize(vec3(-2.1, 1.5, 3.1))), 0.) * light;
    }
  } else if (d.z < 0.) {
    vec2 p = onTable(d);
    float edge = dot(p, away) - reach;
    vec3 floor_ = vec3(.115, .1, .085) * (.75 + .9 * smoothstep(.3, .75, noise((eye - d * ((eye.z + 2.5) / d.z)).xy * .8)));
    if (edge > .012) c = floor_;
    else {
      c = tile > 0. ? textureGrad(desk, p / tile, (onTable(dx) - p) / tile, (onTable(dy) - p) / tile).rgb : ground * (.93 + .1 * cloud(p * 5.) + .05 * noise(p * 160.));
      vec2 s = seen(vec3(p, 0.), grain);
      if (pencil > .5) s.x = min(s.x, rodShade(p));
      c *= (vec3(.5, .5, .53) + vec3(.92, .86, .74) * s.x * sun(p)) * mix(.34, 1., s.y);
      c *= 1. - .34 * smoothstep(.9, 3.4, length(p - at.xy));
      c *= 1. + .3 * smoothstep(-.03, -.004, edge);
      c = mix(c, floor_, smoothstep(-.004, .012, edge));
      float along; vec3 n;
      if (rod(d, t, n, along)) {
        float lit = max(dot(n, vec3(-.52, .37, .77)), 0.), gleam = pow(max(dot(n, normalize(vec3(-.52, .37, .77) - d)), 0.), 40.);
        vec3 body = along > .93 ? vec3(.72, .47, .3) : along < .05 ? vec3(.8, .66, .48) : vec3(.09, .085, .08);
        c = body * (.45 + .9 * lit * sun(p)) + .4 * gleam;
      }
    }
    c = mix(c, ground, plain);
  } else c = ground;
  return c;
}

void main() {
  // four looks where an edge crosses the dot, one everywhere else
  float t, a, first = 0., same = 1.; vec3 s, c = vec3(0);
  vec2 o[4] = vec2[4](vec2(.125, .375), vec2(-.375, .125), vec2(.375, -.125), vec2(-.125, -.375));
  for (int i = 0; i < 4; i++) {
    vec3 d = ray(gl_FragCoord.xy + o[i]);
    float what = enters(eye, d, t, s) ? 4. + dot(s, vec3(1, 2, 3)) : rod(d, t, s, a) ? 20. : 0.;
    if (i == 0) first = what; else if (abs(what - first) > .5) same = 0.;
  }
  if (same > .5) c = shade(gl_FragCoord.xy);
  else for (int i = 0; i < 4; i++) c += .25 * shade(gl_FragCoord.xy + o[i]);
  color = vec4(c + (hash(gl_FragCoord.xy) - .5) / 255., 1.);
}`;

const mix = (a, b, t) => a + (b - a) * t;
const clamp = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => { x = clamp(x); return x * x * x * (x * (6 * x - 15) + 10); };
const HIT = 0.72, FLAT = 0.9, REST = 1.22, RISE = 1.85, END = 3.2;

/** Where the book is, t seconds after it was let go: height of its near edge, slope, angle on the table. */
export function fall(t) {
  const drop = clamp(t / HIT), slap = clamp((t - HIT) / (FLAT - HIT)), hop = clamp((t - FLAT) / (REST - FLAT));
  return {
    height: t < HIT ? 2 * (1 - drop ** 2) : 0,
    slope: t < FLAT ? 0.3 * (1 - slap ** 2) : 0.17 * hop * (1 - hop),
    yaw: mix(-0.75, -0.2, drop) + 0.04 * smooth((t - HIT) / 0.5),
    jolt: (t > HIT ? 0.011 * Math.exp(-(t - HIT) * 16) * Math.cos((t - HIT) * 75) : 0) + (t > FLAT ? 0.017 * Math.exp(-(t - FLAT) * 13) * Math.cos((t - FLAT) * 70) : 0),
  };
}

export class Entrance {
  /** frame: { x, y, W, H } centre and size of the cover on the screen, in px. */
  constructor(canvas, { cover, desk, ground, frame, pages }) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false });
    if (!gl) throw new Error('no WebGL 2');
    Object.assign(this, { canvas, gl, ground, frame, thick: 0.016 + Math.min(pages, 300) * 0.0002 });
    const program = gl.createProgram();
    for (const [kind, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const s = gl.createShader(kind);
      gl.shaderSource(s, code);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(program, s);
    }
    gl.linkProgram(program);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(p);
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    this.u = (name) => gl.getUniformLocation(program, name);
    [cover, desk].forEach((image, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      if (image) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
      const wrap = i ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
    });
    const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
    if (sharp) for (const unit of [0, 1]) { gl.activeTexture(gl.TEXTURE0 + unit); gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8); }
    gl.uniform1i(this.u('cover'), 0);
    gl.uniform1i(this.u('desk'), 1);
    gl.uniform1f(this.u('tile'), desk ? 2.6 : 0);
    gl.uniform3fv(this.u('ground'), ground);
    this.scale = Math.min(devicePixelRatio || 1, 1.5);
  }

  draw(t) {
    const { gl, canvas, frame, thick } = this, k = this.scale;
    const w = Math.round(canvas.clientWidth * k), h = Math.round(canvas.clientHeight * k);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    const ratio = frame.W / frame.H, { height, slope, yaw, jolt } = fall(t), rise = smooth((t - RISE) / (END - RISE));
    // the book, one page high; its near edge touches the table first
    const [cy, sy, cs, ss] = [Math.cos(yaw), Math.sin(yaw), Math.cos(slope), Math.sin(slope)];
    const turn = [cy, sy, 0, -sy * cs, cy * cs, ss, sy * ss, -cy * ss, cs];   // columns: across, along, out of the cover
    const half = [ratio / 2, 0.5, thick / 2];
    const at = [0, 1, 2].map((i) => turn[3 + i] * 0.5 + turn[6 + i] * thick / 2 + (i === 2 ? height : i === 1 ? -0.5 * cy : 0.5 * sy));
    // the eye: seated at the table, then straight above, in line with the book
    const far = 3.4, aside = canvas.clientHeight > canvas.clientWidth ? 0.36 : 0.62;
    const whole = far * 1.2 * (ratio * Math.cos(aside) + Math.sin(aside)) * frame.H / canvas.clientWidth;   // far enough for the four corners
    const az = mix(yaw + aside, yaw, rise), el = mix(0.62, Math.PI / 2, rise), dist = mix(Math.max(3.5, whole), far, rise);
    const back = [Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el)], right = [Math.cos(az), Math.sin(az), 0];
    const up = [back[1] * right[2] - back[2] * right[1], back[2] * right[0] - back[0] * right[2], back[0] * right[1] - back[1] * right[0]];
    const dx = (canvas.clientWidth / 2 - frame.x) / frame.H * rise, dy = (frame.y - canvas.clientHeight / 2) / frame.H * rise + jolt + 0.03 * (1 - rise);
    const eye = [0, 1, 2].map((i) => back[i] * dist + right[i] * dx + up[i] * dy + (i === 2 ? thick : 0));
    const set = (name, v) => gl.uniform3fv(this.u(name), v);
    set('eye', eye); set('right', right); set('up', up); set('back', back); set('at', at); set('half_', half);
    gl.uniformMatrix3fv(this.u('turn'), false, turn);
    gl.uniform2f(this.u('size'), w, h);
    const narrow = whole > 3.5;   // no room beside the book: the pencil stays away, the table goes further
    gl.uniform1f(this.u('pencil'), narrow ? 0 : 1);
    gl.uniform1f(this.u('reach'), narrow ? 1.7 : 1.02);
    gl.uniform2f(this.u('away'), -Math.sin(aside - 0.32), Math.cos(aside - 0.32));
    gl.uniform1f(this.u('focal'), frame.H * far * k);
    gl.uniform1f(this.u('plain'), smooth((t - RISE - 0.6) / (END - RISE - 0.6)));
    gl.uniform1f(this.u('sway'), t);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Resolves with true when the scene went to its end, false when the reader cut it short. */
  play() {
    return new Promise((done) => {
      const t0 = performance.now();
      let over = false, before = t0, slow = 0;
      const stop = (whole) => {
        if (over) return;
        over = true;
        for (const e of ['pointerdown', 'keydown', 'wheel']) removeEventListener(e, cut, true);
        done(whole);
      };
      const cut = () => stop(false);
      for (const e of ['pointerdown', 'keydown', 'wheel']) addEventListener(e, cut, { capture: true, passive: true });
      const step = (now) => {
        if (over) return;
        // a modest machine gets fewer dots rather than fewer frames
        if (now - before > 26 && ++slow > 4 && this.scale > 0.6) { this.scale *= 0.75; slow = 0; }
        before = now;
        const t = (now - t0) / 1000;
        this.draw(Math.min(t, END));
        if (t >= END) stop(true); else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  dispose() { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); this.canvas.remove(); }
}
