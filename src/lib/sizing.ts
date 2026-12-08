/**
 * Nail-tip size chart: size label -> tip width in mm (measured across the tip).
 * Charts differ between brands; this default follows the common 1 mm-step
 * 0–11 chart. Replace it with the chart for the tips you stock.
 */
export const TIP_CHART: { size: string; widthMm: number }[] = [
  { size: '0', widthMm: 18 },
  { size: '1', widthMm: 17 },
  { size: '2', widthMm: 16 },
  { size: '3', widthMm: 15 },
  { size: '4', widthMm: 14 },
  { size: '5', widthMm: 13 },
  { size: '6', widthMm: 12 },
  { size: '7', widthMm: 11 },
  { size: '8', widthMm: 10 },
  { size: '9', widthMm: 9 },
  { size: '10', widthMm: 8 },
  { size: '11', widthMm: 7 },
];

export type TipMatch = { size: string; widthMm: number; note?: string };

/**
 * A photo measures the straight-line (chord) width of the nail, but a tip
 * wraps the curve, so techs usually add a small allowance. Picks the smallest
 * tip at least as wide as measured + allowance, with 0.25 mm tolerance for
 * measurement noise (sizing up is fixable by filing,
 * sizing down is not).
 */
export function matchTip(measuredMm: number, allowanceMm: number): TipMatch {
  const target = measuredMm + allowanceMm;
  const bySmallest = [...TIP_CHART].sort((a, b) => a.widthMm - b.widthMm);
  const fit = bySmallest.find((t) => t.widthMm >= target - 0.25);
  if (fit) return fit;
  const widest = bySmallest[bySmallest.length - 1];
  return { ...widest, note: 'wider than chart' };
}
