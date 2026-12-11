import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findNailEdges } from '../src/lib/edges.ts';

/** Deterministic noise so tests are repeatable. */
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32) - 0.5;
}

/**
 * Synthetic finger photo. `inNail(x, y)` returns the signed distance from the
 * nail's left edge along the measuring axis and the nail width, so edges can be
 * anti-aliased by supersampling each pixel.
 */
function render({ w, h, nail, skin, groove, grooveWidth = 3, noise = 6, seed = 1, axis }) {
  const data = new Uint8Array(w * h * 4);
  const n = rng(seed);
  const SS = 4;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const acc = [0, 0, 0];
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const t = axis(x + (sx + 0.5) / SS, y + (sy + 0.5) / SS);
          let c = skin;
          if (t.along >= 0 && t.along < t.width) c = nail;
          else if (t.along > -grooveWidth && t.along < t.width + grooveWidth) c = groove;
          for (let k = 0; k < 3; k++) acc[k] += c[k];
        }
      }
      const i = (y * w + x) * 4;
      for (let k = 0; k < 3; k++) data[i + k] = Math.max(0, Math.min(255, acc[k] / (SS * SS) + n() * 2 * noise));
      data[i + 3] = 255;
    }
  }
  return { width: w, height: h, data };
}

const SKIN = [205, 150, 128];
const GROOVE = [150, 100, 85];

test('snaps to a bare nail’s edges, not the dark groove beside them', () => {
  const left = 100.3;
  const width = 112.4;
  const img = render({
    w: 320, h: 80, nail: [238, 200, 196], skin: SKIN, groove: GROOVE,
    axis: (x) => ({ along: x - left, width }),
  });
  // Rough placement: one handle outside, one inside the nail.
  const r = findNailEdges(img, { x: 88, y: 40 }, { x: 205, y: 40 });
  assert.ok(r.ok, r.error);
  assert.ok(Math.abs(r.a.x - left) < 0.6, `left ${r.a.x}`);
  assert.ok(Math.abs(r.b.x - (left + width)) < 0.6, `right ${r.b.x}`);
  assert.ok(Math.abs(r.a.y - 40) < 1e-9 && Math.abs(r.b.y - 40) < 1e-9);
});

test('handles dark polish (reversed polarity)', () => {
  const left = 60.7;
  const width = 140;
  const img = render({
    w: 280, h: 60, nail: [55, 20, 35], skin: SKIN, groove: GROOVE,
    axis: (x) => ({ along: x - left, width }),
  });
  const r = findNailEdges(img, { x: 70, y: 30 }, { x: 212, y: 30 });
  assert.ok(r.ok, r.error);
  assert.ok(Math.abs(r.a.x - left) < 0.6, `left ${r.a.x}`);
  assert.ok(Math.abs(r.b.x - (left + width)) < 0.6, `right ${r.b.x}`);
});

test('works along a tilted measuring line', () => {
  const ang = 0.6;
  const [ux, uy] = [Math.cos(ang), Math.sin(ang)];
  const origin = { x: 80, y: 60 };
  const width = 120;
  const img = render({
    w: 300, h: 240, nail: [240, 205, 200], skin: SKIN, groove: GROOVE,
    axis: (x, y) => ({ along: (x - origin.x) * ux + (y - origin.y) * uy, width }),
  });
  const at = (t) => ({ x: origin.x + t * ux, y: origin.y + t * uy });
  const r = findNailEdges(img, at(-10), at(width + 12));
  assert.ok(r.ok, r.error);
  const along = (p) => (p.x - origin.x) * ux + (p.y - origin.y) * uy;
  assert.ok(Math.abs(along(r.a)) < 0.7, `left ${along(r.a)}`);
  assert.ok(Math.abs(along(r.b) - width) < 0.7, `right ${along(r.b)}`);
});

test('refuses to snap when there is no real edge', () => {
  const img = render({
    w: 200, h: 60, nail: SKIN, skin: SKIN, groove: SKIN, noise: 8,
    axis: (x) => ({ along: x - 50, width: 100 }),
  });
  const r = findNailEdges(img, { x: 50, y: 30 }, { x: 150, y: 30 });
  assert.equal(r.ok, false);
});

test('refuses when handles are too close together', () => {
  const img = render({ w: 50, h: 50, nail: SKIN, skin: SKIN, groove: SKIN, axis: () => ({ along: -99, width: 1 }) });
  assert.equal(findNailEdges(img, { x: 20, y: 20 }, { x: 23, y: 20 }).ok, false);
});

test('pale nail + deep groove: picks the nail side of the groove, not the skin side', () => {
  const left = 90;
  const width = 110;
  const img = render({
    w: 300, h: 60, nail: [215, 170, 158], skin: [200, 150, 130], groove: [70, 45, 40], grooveWidth: 5,
    axis: (x) => ({ along: x - left, width }),
  });
  // Handles dropped just outside the grooves, where the skin-side edge is closest.
  const r = findNailEdges(img, { x: 84, y: 30 }, { x: 206, y: 30 });
  assert.ok(r.ok, r.error);
  assert.ok(Math.abs(r.a.x - left) < 0.6, `left ${r.a.x}`);
  assert.ok(Math.abs(r.b.x - (left + width)) < 0.6, `right ${r.b.x}`);
});

test('skin brighter than the nail + dark groove: still the nail side', () => {
  const left = 95.5;
  const width = 108;
  const img = render({
    w: 300, h: 60, nail: [200, 158, 150], skin: [232, 185, 165], groove: [60, 40, 35], grooveWidth: 4,
    axis: (x) => ({ along: x - left, width }),
  });
  const r = findNailEdges(img, { x: 88, y: 30 }, { x: 208, y: 30 });
  assert.ok(r.ok, r.error);
  assert.ok(Math.abs(r.a.x - left) < 0.6, `left ${r.a.x}`);
  assert.ok(Math.abs(r.b.x - (left + width)) < 0.6, `right ${r.b.x}`);
});
