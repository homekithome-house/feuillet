import test from 'node:test';
import assert from 'node:assert/strict';
import { EYE, LIFT, rise, roll } from '../viewer/leaf.js';

const W = 500, H = 700, near = (a, b) => Math.abs(a - b) < 1e-6;

test('a sheet that is not pulled lies flat', () => {
  assert.equal(roll(W, H, H, W, H).r, 0);
});

test('a sheet turned all the way lies flat on the other side', () => {
  const t = roll(W, H, H, -W, H);
  assert.ok(Math.abs(t.r) < 1e-6 && near(t.x, 0) && near(t.dx, 1));
});

test('paper does not stretch: the hand stays within reach of the spine', () => {
  for (const gy of [0, 350, H]) {
    for (let px = -900; px <= 900; px += 60) {
      for (let py = -600; py <= 1300; py += 100) {
        const t = roll(W, H, gy, px, py);
        for (const sy of [0, H]) assert.ok(Math.hypot(t.px, t.py - sy) <= Math.hypot(W, gy - sy) * 1.02);
        assert.ok(t.r >= 0 && t.r <= W * 0.26 && [t.x, t.y, t.dx, t.dy].every(Number.isFinite));
      }
    }
  }
});

test('the direction of the roll is a unit vector', () => {
  const { dx, dy } = roll(W, H, H, 120, 420);
  assert.ok(near(Math.hypot(dx, dy), 1));
});

test('a leaf turned by a click stays within the air kept above the page', () => {
  const H = 1000, far = EYE.far * H, eye = EYE.y * H;
  for (const ratio of [0.6, 0.707, 1, 1.414]) {
    const W = ratio * H;
    let top = 0;
    for (let e = 0; e <= 1; e += 0.02) {
      const f = roll(W, H, 0.9 * H, W - 2 * W * e, 0.9 * H - LIFT * H * Math.sin(Math.PI * e)), r = Math.max(f.r, 0.001);
      for (let u = 0; u <= 1; u += 0.05) {
        for (const v of [0, 1]) {
          const s = (u * W - f.x) * f.dx + (v * H - f.y) * f.dy;
          let y = v * H, z = 0;
          if (s > Math.PI * r) { y -= (2 * s - Math.PI * r) * f.dy; z = 2 * r; }
          else if (s > 0) { y += (r * Math.sin(s / r) - s) * f.dy; z = r * (1 - Math.cos(s / r)); }
          top = Math.min(top, eye + ((y - eye) * far) / (far - z));
        }
      }
    }
    assert.ok(-top <= rise(ratio) * H + 1, `ratio ${ratio}: ${-top}`);
  }
});

test('the book falls, touches the table twice and stays flat', async () => {
  const { fall } = await import('../viewer/entrance.js');
  let before = Infinity;
  for (let t = 0; t <= 0.72; t += 0.02) { const { height } = fall(t); assert.ok(height <= before && height >= 0); before = height; }
  assert.equal(fall(0.75).height, 0);
  assert.ok(fall(0.75).slope > 0 && fall(1.06).slope > 0.02, 'far edge still up, then a small rebound');
  assert.ok(Math.abs(fall(0.9).slope) < 1e-9 && fall(1.3).slope === 0);
});
