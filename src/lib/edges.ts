import type { Point } from './geometry';

export type RGBAImage = { width: number; height: number; data: Uint8Array | Uint8ClampedArray };

export type SnapResult =
  | { ok: true; a: Point; b: Point; confidence: number }
  | { ok: false; error: string };

/** How far beyond each handle to search, as a fraction of the handle spacing. */
export const SEARCH_MARGIN = 0.35;
/** Half-width of the band averaged across the line, as a fraction of spacing (clamped in px). */
const BAND = 0.06;
/** Edge strength must be this many times the profile's median gradient. */
const MIN_CONFIDENCE = 2.5;
/** Minimum estimated colour step (0–255, RGB distance) at an accepted edge. */
const MIN_EDGE_STEP = 12;
/** An edge counts as "strong" if it's at least this fraction of the strongest one in its window. */
const STRONG_FRACTION = 0.45;
const STEP = 0.5;

/** Band half-width in px for a given handle spacing. Shared with the cropper. */
export function bandHalfWidth(spacing: number): number {
  return Math.min(12, Math.max(2, spacing * BAND));
}

/**
 * Bilinear RGB sample. Pixel i covers [i, i+1), so its centre is at i + 0.5 —
 * the same convention as handle coordinates. Returns null outside the image.
 */
function sample(img: RGBAImage, x: number, y: number, out: number[]): boolean {
  const fx = x - 0.5;
  const fy = y - 0.5;
  if (fx < 0 || fy < 0 || fx > img.width - 1 || fy > img.height - 1) return false;
  const x0 = Math.min(Math.floor(fx), img.width - 2);
  const y0 = Math.min(Math.floor(fy), img.height - 2);
  const tx = fx - x0;
  const ty = fy - y0;
  for (let c = 0; c < 3; c++) {
    const i00 = (y0 * img.width + x0) * 4 + c;
    const i01 = i00 + 4;
    const i10 = i00 + img.width * 4;
    const i11 = i10 + 4;
    const top = img.data[i00] * (1 - tx) + img.data[i01] * tx;
    const bottom = img.data[i10] * (1 - tx) + img.data[i11] * tx;
    out[c] = top * (1 - ty) + bottom * ty;
  }
  return true;
}

function gaussianSmooth(v: Float64Array, sigma: number): Float64Array {
  if (sigma < 0.3) return v;
  const r = Math.ceil(sigma * 3);
  const k: number[] = [];
  for (let i = -r; i <= r; i++) k.push(Math.exp(-(i * i) / (2 * sigma * sigma)));
  const out = new Float64Array(v.length);
  for (let i = 0; i < v.length; i++) {
    let s = 0;
    let w = 0;
    for (let j = -r; j <= r; j++) {
      const idx = Math.min(v.length - 1, Math.max(0, i + j));
      s += v[idx] * k[j + r];
      w += k[j + r];
    }
    out[i] = s / w;
  }
  return out;
}

/**
 * Find the two lateral edges of a nail along the line from `a` to `b`, which the
 * user has placed roughly across it. Samples a colour profile along the line
 * (averaged across a thin band), then on each side takes the innermost strong
 * colour edge, measured out from the midpoint (assumed to be on the nail).
 */
export function findNailEdges(img: RGBAImage, a: Point, b: Point): SnapResult {
  const L = Math.hypot(b.x - a.x, b.y - a.y);
  if (L < 8) return { ok: false, error: 'Spread the handles across the nail first.' };
  const ux = (b.x - a.x) / L;
  const uy = (b.y - a.y) / L;
  const nx = -uy;
  const ny = ux;
  const M = SEARCH_MARGIN * L;
  const w = bandHalfWidth(L);
  const offsets = [-w, -w / 2, 0, w / 2, w];

  // Colour profile along t ∈ [-M, L + M].
  const N = Math.floor((L + 2 * M) / STEP) + 1;
  const tAt = (i: number) => -M + i * STEP;
  const R = new Float64Array(N);
  const G = new Float64Array(N);
  const B = new Float64Array(N);
  const valid = new Uint8Array(N);
  const px = [0, 0, 0];
  for (let i = 0; i < N; i++) {
    const t = tAt(i);
    let r = 0;
    let g = 0;
    let bl = 0;
    let n = 0;
    for (const s of offsets) {
      if (sample(img, a.x + t * ux + s * nx, a.y + t * uy + s * ny, px)) {
        r += px[0];
        g += px[1];
        bl += px[2];
        n++;
      }
    }
    if (n) {
      R[i] = r / n;
      G[i] = g / n;
      B[i] = bl / n;
      valid[i] = 1;
    } else if (i > 0) {
      R[i] = R[i - 1];
      G[i] = G[i - 1];
      B[i] = B[i - 1];
    }
  }

  // Smooth a little relative to nail size (noise, JPEG blocks, skin texture).
  const sigmaSamples = Math.max(1, L / 120) / STEP;
  const sR = gaussianSmooth(R, sigmaSamples);
  const sG = gaussianSmooth(G, sigmaSamples);
  const sB = gaussianSmooth(B, sigmaSamples);

  const grad = new Float64Array(N);
  for (let i = 1; i < N - 1; i++) {
    if (!valid[i - 1] || !valid[i + 1]) continue;
    const dr = (sR[i + 1] - sR[i - 1]) / 2;
    const dg = (sG[i + 1] - sG[i - 1]) / 2;
    const db = (sB[i + 1] - sB[i - 1]) / 2;
    grad[i] = Math.hypot(dr, dg, db);
  }

  const idx = (t: number) => Math.round((t + M) / STEP);
  const sorted = Array.from(grad).sort((x, y) => x - y);
  const median = sorted[Math.floor(sorted.length / 2)] + 1e-3;

  /**
   * Innermost strong edge in [tFrom, tTo], searching outward from `tInner`.
   * Walking out from the middle of the nail, the nail's own edge comes before
   * the groove/shadow beside it and the skin beyond, whichever way the colours
   * step, so the first strong edge is the right one.
   */
  const innermost = (tFrom: number, tTo: number, tInner: number) => {
    const peaks: number[] = [];
    for (let i = Math.max(1, idx(tFrom)); i <= Math.min(N - 2, idx(tTo)); i++) {
      if (grad[i] > 0 && grad[i] >= grad[i - 1] && grad[i] > grad[i + 1]) peaks.push(i);
    }
    if (!peaks.length) return null;
    const strongest = Math.max(...peaks.map((i) => grad[i]));
    const strong = peaks.filter((i) => grad[i] >= STRONG_FRACTION * strongest);
    const i = strong.reduce((p, c) => (Math.abs(tAt(c) - tInner) < Math.abs(tAt(p) - tInner) ? c : p));
    // Sub-sample peak by fitting a parabola through the three samples.
    const g0 = grad[i - 1];
    const g1 = grad[i];
    const g2 = grad[i + 1];
    const denom = g0 - 2 * g1 + g2;
    const off = denom < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (g0 - g2)) / denom)) : 0;
    return { t: tAt(i) + off * STEP, strength: g1 };
  };

  const left = innermost(-M, 0.4 * L, L / 2);
  const right = innermost(0.6 * L, L + M, L / 2);
  if (!left || !right) return { ok: false, error: noEdgesMessage };
  const confidence = Math.min(left.strength, right.strength) / median;
  // A step edge of height H blurred by a Gaussian (σ samples) peaks at H / (σ√(2π)) per sample.
  const edgeStep = Math.min(left.strength, right.strength) * sigmaSamples * Math.sqrt(2 * Math.PI);
  if (confidence < MIN_CONFIDENCE || edgeStep < MIN_EDGE_STEP) return { ok: false, error: noEdgesMessage };

  return {
    ok: true,
    a: { x: a.x + left.t * ux, y: a.y + left.t * uy },
    b: { x: a.x + right.t * ux, y: a.y + right.t * uy },
    confidence,
  };
}

const noEdgesMessage =
  'Couldn’t find clear nail edges. Zoom in, place the handles closer to the edges, and try again — or adjust by hand.';
