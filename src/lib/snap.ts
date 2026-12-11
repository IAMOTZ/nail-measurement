import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import decodeJpeg from 'jpeg-js/lib/decoder';
import { base64ToBytes } from './base64';
import { bandHalfWidth, findNailEdges, SEARCH_MARGIN, type SnapResult } from './edges';
import type { Point } from './geometry';

/** Longest side of the strip we decode: plenty for sub-pixel edges, fast in JS. */
const MAX_STRIP_PX = 640;

/**
 * Snap a pair of calliper handles (image px) to the nail's lateral edges.
 * Crops just the search strip around the line natively, decodes it in JS and
 * runs the edge finder on it.
 */
export async function snapToNailEdges(
  uri: string,
  imageWidth: number,
  imageHeight: number,
  a: Point,
  b: Point,
): Promise<SnapResult> {
  const L = Math.hypot(b.x - a.x, b.y - a.y);
  if (L < 8) return findNailEdges({ width: 0, height: 0, data: new Uint8Array() }, a, b);
  const ux = (b.x - a.x) / L;
  const uy = (b.y - a.y) / L;
  const M = SEARCH_MARGIN * L;
  const pad = bandHalfWidth(L) + 6;
  const xs = [a.x - M * ux, b.x + M * ux];
  const ys = [a.y - M * uy, b.y + M * uy];

  const x0 = Math.max(0, Math.floor(Math.min(...xs) - pad));
  const y0 = Math.max(0, Math.floor(Math.min(...ys) - pad));
  const x1 = Math.min(imageWidth, Math.ceil(Math.max(...xs) + pad));
  const y1 = Math.min(imageHeight, Math.ceil(Math.max(...ys) + pad));
  const width = x1 - x0;
  const height = y1 - y0;
  if (width < 4 || height < 4) return { ok: false, error: 'The handles are off the photo.' };

  const k = Math.min(1, MAX_STRIP_PX / Math.max(width, height));
  const ctx = ImageManipulator.manipulate(uri).crop({ originX: x0, originY: y0, width, height });
  if (k < 1) ctx.resize({ width: Math.max(4, Math.round(width * k)) });
  const ref = await ctx.renderAsync();
  // Max quality: JPEG artefacts are exactly the kind of fake edge we want to avoid.
  const saved = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 1, base64: true });
  if (!saved.base64) return { ok: false, error: 'Could not read the photo.' };
  const strip = decodeJpeg(base64ToBytes(saved.base64), { useTArray: true, formatAsRGBA: true });

  const kx = strip.width / width;
  const ky = strip.height / height;
  const toStrip = (p: Point) => ({ x: (p.x - x0) * kx, y: (p.y - y0) * ky });
  const toImage = (p: Point) => ({ x: p.x / kx + x0, y: p.y / ky + y0 });

  const res = findNailEdges(strip, toStrip(a), toStrip(b));
  return res.ok ? { ...res, a: toImage(res.a), b: toImage(res.b) } : res;
}
