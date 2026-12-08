import type { Point } from './geometry';

/** What the native LiDAR module returns for one captured frame. */
export type DepthCapture = {
  /** Portrait JPEG (sensor image rotated 90° clockwise). */
  uri: string;
  width: number;
  height: number;
  /** Sensor (landscape) image size that the intrinsics refer to. */
  sensorWidth: number;
  sensorHeight: number;
  fx: number;
  fy: number;
  cx: number;
  cy: number;
  depthWidth: number;
  depthHeight: number;
  /** base64 Float32 little-endian, metres, row-major, sensor orientation. */
  depth: string;
  /** base64 UInt8 ARConfidenceLevel (0 low, 1 medium, 2 high). */
  confidence: string;
};

export type DepthFrame = Omit<DepthCapture, 'depth' | 'confidence'> & {
  depthMap: Float32Array;
  confidenceMap: Uint8Array;
};

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_LOOKUP = new Uint8Array(256);
for (let i = 0; i < B64.length; i++) B64_LOOKUP[B64.charCodeAt(i)] = i;

export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const n =
      (B64_LOOKUP[clean.charCodeAt(i)] << 18) |
      (B64_LOOKUP[clean.charCodeAt(i + 1)] << 12) |
      (B64_LOOKUP[clean.charCodeAt(i + 2)] << 6) |
      B64_LOOKUP[clean.charCodeAt(i + 3)];
    if (o < out.length) out[o++] = (n >> 16) & 255;
    if (o < out.length) out[o++] = (n >> 8) & 255;
    if (o < out.length) out[o++] = n & 255;
  }
  return out;
}

export function decodeCapture(c: DepthCapture): DepthFrame {
  const { depth, confidence, ...rest } = c;
  const bytes = base64ToBytes(depth);
  return {
    ...rest,
    depthMap: new Float32Array(bytes.buffer, 0, c.depthWidth * c.depthHeight),
    confidenceMap: base64ToBytes(confidence),
  };
}

/** Portrait display pixel -> landscape sensor pixel (inverse of a 90° CW rotation). */
export function toSensor(f: DepthFrame, p: Point): Point {
  return { x: p.y, y: f.sensorHeight - p.x };
}

/**
 * Robust depth (metres) around a sensor-pixel point: median of the
 * best-confidence samples in a small window. Returns null if nothing usable.
 */
export function depthAt(f: DepthFrame, s: Point, radius = 2): number | null {
  const dx = Math.round((s.x * f.depthWidth) / f.sensorWidth);
  const dy = Math.round((s.y * f.depthHeight) / f.sensorHeight);
  for (const minConf of [2, 1]) {
    const vals: number[] = [];
    for (let y = dy - radius; y <= dy + radius; y++) {
      for (let x = dx - radius; x <= dx + radius; x++) {
        if (x < 0 || y < 0 || x >= f.depthWidth || y >= f.depthHeight) continue;
        const i = y * f.depthWidth + x;
        const d = f.depthMap[i];
        if (f.confidenceMap[i] >= minConf && Number.isFinite(d) && d > 0) vals.push(d);
      }
    }
    if (vals.length >= 3) {
      vals.sort((a, b) => a - b);
      return vals[Math.floor(vals.length / 2)];
    }
  }
  return null;
}

/**
 * Width in mm between two portrait-image points across a nail. Depth is taken
 * at the nail centre (edge pixels bleed into the background in a 256x192 depth
 * map) and both edges are assumed to lie at that depth.
 */
export function depthDistanceMm(f: DepthFrame, a: Point, b: Point): number | null {
  const sa = toSensor(f, a);
  const sb = toSensor(f, b);
  const z = depthAt(f, { x: (sa.x + sb.x) / 2, y: (sa.y + sb.y) / 2 });
  if (z == null) return null;
  const X = (s: Point) => ((s.x - f.cx) * z) / f.fx;
  const Y = (s: Point) => ((s.y - f.cy) * z) / f.fy;
  return Math.hypot(X(sa) - X(sb), Y(sa) - Y(sb)) * 1000;
}
