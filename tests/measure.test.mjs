import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyHomography,
  cardDistanceMm,
  cardHomography,
  CARD_LONG_MM,
  CARD_SHORT_MM,
  computeHomography,
  isConvexQuad,
} from '../src/lib/geometry.ts';
import { matchTip } from '../src/lib/sizing.ts';
import { base64ToBytes, decodeCapture, depthDistanceMm } from '../src/lib/depth.ts';

// A tilted-camera view of the table plane: plane mm -> image px with real perspective.
const PLANE_TO_IMAGE = computeHomography(
  [
    { x: 0, y: 0 },
    { x: 200, y: 0 },
    { x: 200, y: 150 },
    { x: 0, y: 150 },
  ],
  [
    { x: 400, y: 300 },
    { x: 2600, y: 380 },
    { x: 2450, y: 2300 },
    { x: 520, y: 2150 },
  ],
);
const img = (x, y) => applyHomography(PLANE_TO_IMAGE, { x, y });

function cardCornersInImage(ox, oy, rotated) {
  const [w, h] = rotated ? [CARD_SHORT_MM, CARD_LONG_MM] : [CARD_LONG_MM, CARD_SHORT_MM];
  return [img(ox, oy), img(ox + w, oy), img(ox + w, oy + h), img(ox, oy + h)];
}

test('card homography recovers true mm under perspective', () => {
  const H = cardHomography(cardCornersInImage(100, 60, false));
  // A 14.0 mm segment elsewhere on the plane, at an angle.
  const a = img(30, 40);
  const b = img(30 + 14 * Math.cos(0.5), 40 + 14 * Math.sin(0.5));
  assert.ok(Math.abs(cardDistanceMm(H, a, b) - 14) < 1e-6);
});

test('works for a portrait card, any starting corner, either winding', () => {
  const corners = cardCornersInImage(20, 10, true);
  const a = img(120, 100);
  const b = img(131.5, 100);
  for (let shift = 0; shift < 4; shift++) {
    const rot = [...corners.slice(shift), ...corners.slice(0, shift)];
    for (const order of [rot, [...rot].reverse()]) {
      const d = cardDistanceMm(cardHomography(order), a, b);
      assert.ok(Math.abs(d - 11.5) < 1e-6, `shift ${shift}: ${d}`);
    }
  }
});

test('1 px corner error keeps a 14 mm reading within ~0.1 mm', () => {
  const corners = cardCornersInImage(100, 60, false).map((p, i) => ({
    x: p.x + (i % 2 ? 1 : -1),
    y: p.y + (i < 2 ? 1 : -1),
  }));
  const d = cardDistanceMm(cardHomography(corners), img(30, 40), img(44, 40));
  assert.ok(Math.abs(d - 14) < 0.1, String(d));
});

test('isConvexQuad rejects crossed handles', () => {
  const c = cardCornersInImage(0, 0, false);
  assert.equal(isConvexQuad(c), true);
  assert.equal(isConvexQuad([c[0], c[2], c[1], c[3]]), false);
});

test('matchTip sizes up, tolerates 0.25 mm, applies allowance, flags oversize', () => {
  assert.equal(matchTip(14.0, 0).size, '4');
  assert.equal(matchTip(14.2, 0).size, '4');
  assert.equal(matchTip(14.4, 0).size, '3');
  assert.equal(matchTip(13.6, 1).size, '3');
  assert.equal(matchTip(5, 0).size, '11');
  assert.equal(matchTip(19.5, 0).note, 'wider than chart');
});

function fakeCapture({ depthM, fx, fy }) {
  const depthWidth = 256;
  const depthHeight = 192;
  const depth = new Float32Array(depthWidth * depthHeight).fill(depthM);
  const conf = new Uint8Array(depthWidth * depthHeight).fill(2);
  return {
    uri: 'file:///x.jpg',
    width: 1440,
    height: 1920,
    sensorWidth: 1920,
    sensorHeight: 1440,
    fx,
    fy,
    cx: 960,
    cy: 720,
    depthWidth,
    depthHeight,
    depth: Buffer.from(depth.buffer).toString('base64'),
    confidence: Buffer.from(conf).toString('base64'),
  };
}

test('depth width: 70 px at 0.3 m with f=1500 px is 14 mm', () => {
  const f = decodeCapture(fakeCapture({ depthM: 0.3, fx: 1500, fy: 1500 }));
  // Portrait-horizontal maps to sensor-vertical, so fy is the one that matters.
  const d = depthDistanceMm(f, { x: 685, y: 960 }, { x: 755, y: 960 });
  assert.ok(Math.abs(d - 14) < 1e-4, String(d));
  const f2 = decodeCapture(fakeCapture({ depthM: 0.3, fx: 1500, fy: 3000 }));
  assert.ok(Math.abs(depthDistanceMm(f2, { x: 685, y: 960 }, { x: 755, y: 960 }) - 7) < 1e-4);
});

test('depth ignores low-confidence samples and returns null when none usable', () => {
  const raw = fakeCapture({ depthM: 0.3, fx: 1500, fy: 1500 });
  raw.confidence = Buffer.from(new Uint8Array(256 * 192).fill(0)).toString('base64');
  const f = decodeCapture(raw);
  assert.equal(depthDistanceMm(f, { x: 685, y: 960 }, { x: 755, y: 960 }), null);
});

test('base64 decoder matches Buffer', () => {
  for (const n of [0, 1, 2, 3, 10, 257]) {
    const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 37 + 11) & 255);
    assert.deepEqual(base64ToBytes(Buffer.from(bytes).toString('base64')), bytes);
  }
});
