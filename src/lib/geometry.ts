export type Point = { x: number; y: number };

/** ISO/IEC 7810 ID-1: bank cards, driver's licences, most ID cards. */
export const CARD_LONG_MM = 85.6;
export const CARD_SHORT_MM = 53.98;

/** 3x3 homography stored row-major as 9 numbers. */
export type Homography = number[];

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/** Solve A x = b (n x n) by Gaussian elimination with partial pivoting. */
function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    }
    if (Math.abs(M[pivot][col]) < 1e-12) throw new Error('Degenerate card corners');
    [M[col], M[pivot]] = [M[pivot], M[col]];
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = M[r][col] / M[col][col];
      for (let c = col; c <= n; c++) M[r][c] -= f * M[col][c];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

/** Homography mapping each src[i] to dst[i] (exactly 4 correspondences). */
export function computeHomography(src: Point[], dst: Point[]): Homography {
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = src[i];
    const { x: u, y: v } = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  return [...solve(A, b), 1];
}

export function applyHomography(H: Homography, p: Point): Point {
  const w = H[6] * p.x + H[7] * p.y + H[8];
  return { x: (H[0] * p.x + H[1] * p.y + H[2]) / w, y: (H[3] * p.x + H[4] * p.y + H[5]) / w };
}

/**
 * Build the image-pixel -> card-plane-millimetre homography from the four card
 * corners, given in cyclic order (either direction). The longer pair of
 * opposite edges in the image is assigned to the card's long side.
 */
export function cardHomography(corners: Point[]): Homography {
  if (corners.length !== 4) throw new Error('Need 4 corners');
  const e = (i: number) => distance(corners[i], corners[(i + 1) % 4]);
  const firstPairLonger = e(0) + e(2) >= e(1) + e(3);
  const w = firstPairLonger ? CARD_LONG_MM : CARD_SHORT_MM;
  const h = firstPairLonger ? CARD_SHORT_MM : CARD_LONG_MM;
  const dst = [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y: h },
    { x: 0, y: h },
  ];
  return computeHomography(corners, dst);
}

/** True if the 4 points form a convex quad with no crossed edges. */
export function isConvexQuad(pts: Point[]): boolean {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % 4];
    const c = pts[(i + 2) % 4];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < 1e-9) return false;
    const s = Math.sign(cross);
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}

/** Distance in mm between two image points, measured on the card plane. */
export function cardDistanceMm(H: Homography, a: Point, b: Point): number {
  return distance(applyHomography(H, a), applyHomography(H, b));
}
