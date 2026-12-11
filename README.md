# Nail Sizer

Expo / React Native app that lets a client photograph their nails and send their nail tech
a tip size for each nail.

## How it measures

| Mode | Scale comes from | Runs on |
|---|---|---|
| **Card** | A standard ID-1 card (85.60 × 53.98 mm) in the photo. The user drags 4 handles onto its corners; a perspective homography converts pixels to mm on the card's plane. | Any phone, including Expo Go |
| **LiDAR** | ARKit scene depth + camera intrinsics. Depth is sampled (median, high-confidence only) at the centre of the nail and both edges are unprojected at that depth. | iPhone 12 Pro or later Pro / iPad Pro, **development build only** |

For each nail the user zooms in (pinch / double-tap / pan), taps **Move handles here** to bring
both calliper handles onto the visible nail, drags them to its edges at the widest point, and can
fine-tune with ‹ › nudge buttons (1 screen point per tap). Handles stay a fixed size on screen, so
zooming in makes them more precise. A magnifier shows the area under the active handle.

**Snap to edges** (`src/lib/edges.ts`, `src/lib/snap.ts`): crops a thin strip around the calliper
line, decodes it in JS (`jpeg-js`), builds a smoothed colour profile along the line, and on each side
takes the *innermost* strong colour edge measured out from the midpoint. Walking outward from the
middle of the nail, its own edge comes before the shadowed groove and the skin beyond, so this works
for pale, natural and dark-polished nails alike. It refuses to move the handles when no clear edge
is found, and every snap can be undone. The width is matched to the tip chart in `src/lib/sizing.ts`, plus an
optional curve allowance, and shared as text through the system share sheet.

## Run

```bash
npm install --legacy-peer-deps
npm test                     # measurement-math tests
npx expo start               # card mode in Expo Go
npx expo run:ios --device    # dev build with the LiDAR module (needs Xcode + CocoaPods)
# or: npx eas-cli@latest build --profile development --platform ios
```

## Layout

- `src/app/`: screens (Expo Router): `index`, `card`, `depth`, `measure`, `results`
- `src/lib/geometry.ts`: card homography; `depth.ts`: LiDAR unprojection; `sizing.ts`: tip chart
- `src/components/HandleCanvas.tsx`: photo with draggable handles and magnifier
- `modules/lidar-depth/`: local Expo native module (Swift, ARKit)

## Accuracy notes / known limits

- **Card height.** The card mode measures on the card's plane. Nails sit roughly 10–15 mm above
  the table, so a card lying flat on the table from 30 cm away reads nails about 4–5 % too wide
  (≈0.6 mm on a 14 mm nail). The capture tips tell users to raise the card to nail height and
  shoot from further away with 2× zoom. Automatic correction is a possible next step.
- **Chord vs. curve.** Photos measure the straight-line width; tips wrap the curve. The results
  screen has a curve allowance (default 0). Calibrate it against a few real fittings.
- **Tip chart.** `TIP_CHART` is a generic 0–11 chart in 1 mm steps. Replace it with your brand's chart.
- **LiDAR module is untested on device.** It was written against ExpoModulesCore / ARKit APIs and
  syntax-checked, but not compiled or run (no Xcode on the dev machine). Verify it on a Pro iPhone first.
- **Snap-to-edge** is tested on synthetic photos (including JPEG compression), not yet on real
  nails. Glossy highlight stripes near a nail's edge, or handles placed with the midpoint off the
  nail, can make it pick the wrong edge — hence Undo.
- Android has no depth mode yet (ARCore Depth API would be the route).
