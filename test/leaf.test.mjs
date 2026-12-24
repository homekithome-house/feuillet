import test from 'node:test';
import assert from 'node:assert/strict';
import { roll } from '../viewer/leaf.js';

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
