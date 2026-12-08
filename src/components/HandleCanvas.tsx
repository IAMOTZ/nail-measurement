import { useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react';
import {
  Image,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import Svg, { Circle, Line, Polygon } from 'react-native-svg';
import type { Point } from '../lib/geometry';
import { colors } from './ui';

export type HandleCanvasRef = {
  /** Move a 'pair' of handles to straddle the centre of what's currently on screen. */
  gatherHandles: () => void;
  /** Move handle `index` one screen point along the measuring line (sign -1 / +1). */
  nudge: (index: number, sign: number) => void;
};

type Props = {
  uri: string;
  imageWidth: number;
  imageHeight: number;
  /** Handle positions in image pixels. */
  handles: Point[];
  onChange: (handles: Point[]) => void;
  /** 'quad' draws a closed outline (card); 'pair' draws a calliper line (nail). */
  shape: 'quad' | 'pair';
  ref?: Ref<HandleCanvasRef>;
};

/** screen = image * S + T */
type View2D = { S: number; tx: number; ty: number };

const HIT_RADIUS = 44;
const LOUPE = 140;
/** Max zoom: this many screen points per image pixel. */
const MAX_PT_PER_PX = 4;
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_ZOOM = 4;

/**
 * Photo with draggable handles, pinch-zoom and pan.
 * - Drag near a handle: moves it by the finger's delta, so the finger needn't cover the point.
 * - Drag elsewhere: pans. Pinch: zooms around the fingers. Double-tap: zoom in / back to fit.
 * Handles stay a constant size on screen, so zooming in makes placement more precise.
 */
export function HandleCanvas({ uri, imageWidth, imageHeight, handles, onChange, shape, ref }: Props) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<View2D | null>(null);
  const [active, setActive] = useState<number | null>(null);

  const fitScale = size.w && size.h ? Math.min(size.w / imageWidth, size.h / imageHeight) : 0;
  const maxScale = Math.max(fitScale, MAX_PT_PER_PX);

  /** Keep the image covering the view (or centred when smaller than it). */
  const clampView = (v: View2D): View2D => {
    const S = Math.min(maxScale, Math.max(fitScale, v.S));
    const axis = (t: number, viewLen: number, imgLen: number) =>
      imgLen <= viewLen ? (viewLen - imgLen) / 2 : Math.min(0, Math.max(viewLen - imgLen, t));
    return { S, tx: axis(v.tx, size.w, imageWidth * S), ty: axis(v.ty, size.h, imageHeight * S) };
  };
  const fitView = (): View2D => clampView({ S: fitScale, tx: 0, ty: 0 });
  const v = view ?? (fitScale ? fitView() : null);

  // The PanResponder is created once; it reads live values through this ref.
  const live = useRef({ handles, onChange, v, clampView, fitView, imageWidth, imageHeight });
  useLayoutEffect(() => {
    live.current = { handles, onChange, v, clampView, fitView, imageWidth, imageHeight };
  });

  const gesture = useRef<{
    mode: 'none' | 'handle' | 'pan' | 'pinch';
    index: number;
    origin: Point; // canvas origin in page coords
    last: Point; // last single-touch page position
    pinch: { dist: number; mid: Point; view: View2D } | null;
    start: Point;
    startTime: number;
    moved: boolean;
  }>({ mode: 'none', index: -1, origin: { x: 0, y: 0 }, last: { x: 0, y: 0 }, pinch: null, start: { x: 0, y: 0 }, startTime: 0, moved: false });
  const lastTap = useRef<{ t: number; p: Point }>({ t: 0, p: { x: 0, y: 0 } });

  const end = () => {
    gesture.current.mode = 'none';
    gesture.current.pinch = null;
    setActive(null);
  };

  // The refs are only read inside gesture callbacks, never during render.
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() => {
    const touchesOf = (e: GestureResponderEvent) => e.nativeEvent.touches;

    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const L = live.current;
        const g = gesture.current;
        const { locationX, locationY, pageX, pageY } = e.nativeEvent;
        g.origin = { x: pageX - locationX, y: pageY - locationY };
        g.last = { x: pageX, y: pageY };
        g.start = { x: locationX, y: locationY };
        g.startTime = Date.now();
        g.moved = false;
        g.pinch = null;
        g.mode = 'pan';
        if (!L.v) return;
        let best = -1;
        let bestD = HIT_RADIUS;
        L.handles.forEach((p, i) => {
          const d = Math.hypot(p.x * L.v!.S + L.v!.tx - locationX, p.y * L.v!.S + L.v!.ty - locationY);
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        });
        if (best >= 0) {
          g.mode = 'handle';
          g.index = best;
          setActive(best);
        }
      },
      onPanResponderMove: (e) => {
        const L = live.current;
        const g = gesture.current;
        if (!L.v) return;
        const touches = touchesOf(e);

        if (touches.length >= 2) {
          const [a, b] = touches;
          const mid = { x: (a.pageX + b.pageX) / 2 - g.origin.x, y: (a.pageY + b.pageY) / 2 - g.origin.y };
          const dist = Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) || 1;
          if (g.mode !== 'pinch' || !g.pinch) {
            g.mode = 'pinch';
            g.pinch = { dist, mid, view: L.v };
            setActive(null);
          }
          const p0 = g.pinch;
          // Image point that was under the fingers' midpoint stays under it.
          const ix = (p0.mid.x - p0.view.tx) / p0.view.S;
          const iy = (p0.mid.y - p0.view.ty) / p0.view.S;
          const S = p0.view.S * (dist / p0.dist);
          const next = L.clampView({ S, tx: mid.x - ix * S, ty: mid.y - iy * S });
          setView(next);
          g.moved = true;
          return;
        }

        const t = touches[0] ?? e.nativeEvent;
        const dx = t.pageX - g.last.x;
        const dy = t.pageY - g.last.y;
        g.last = { x: t.pageX, y: t.pageY };
        if (g.mode === 'pinch') {
          // One finger lifted after a pinch: continue as a pan without jumping.
          g.mode = 'pan';
          g.pinch = null;
          return;
        }
        if (Math.abs(t.pageX - g.origin.x - g.start.x) + Math.abs(t.pageY - g.origin.y - g.start.y) > 6) {
          g.moved = true;
        }
        if (g.mode === 'handle') {
          const p = L.handles[g.index];
          const next = L.handles.slice();
          next[g.index] = {
            x: Math.min(L.imageWidth, Math.max(0, p.x + dx / L.v.S)),
            y: Math.min(L.imageHeight, Math.max(0, p.y + dy / L.v.S)),
          };
          L.handles = next; // keep consecutive moves consistent before re-render
          L.onChange(next);
        } else if (g.mode === 'pan') {
          const next = L.clampView({ ...L.v, tx: L.v.tx + dx, ty: L.v.ty + dy });
          L.v = next;
          setView(next);
        }
      },
      onPanResponderRelease: () => {
        const L = live.current;
        const g = gesture.current;
        const isTap = !g.moved && g.mode !== 'pinch' && Date.now() - g.startTime < 250;
        if (isTap && L.v) {
          const now = Date.now();
          const prev = lastTap.current;
          if (now - prev.t < DOUBLE_TAP_MS && Math.hypot(prev.p.x - g.start.x, prev.p.y - g.start.y) < 40) {
            const fit = L.fitView();
            if (L.v.S > fit.S * 1.5) {
              setView(fit);
            } else {
              const S = fit.S * DOUBLE_TAP_ZOOM;
              const ix = (g.start.x - L.v.tx) / L.v.S;
              const iy = (g.start.y - L.v.ty) / L.v.S;
              setView(L.clampView({ S, tx: g.start.x - ix * S, ty: g.start.y - iy * S }));
            }
            lastTap.current = { t: 0, p: g.start };
          } else {
            lastTap.current = { t: now, p: g.start };
          }
        }
        end();
      },
      onPanResponderTerminate: end,
    });
  });

  useImperativeHandle(ref, () => ({
    gatherHandles: () => {
      if (!v || handles.length !== 2) return;
      const cx = (size.w / 2 - v.tx) / v.S;
      const cy = (size.h / 2 - v.ty) / v.S;
      const half = (size.w * 0.2) / v.S;
      onChange([
        { x: cx - half, y: cy },
        { x: cx + half, y: cy },
      ]);
    },
    nudge: (index, sign) => {
      if (!v || handles.length !== 2) return;
      const [a, b] = handles;
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const step = 1 / v.S; // one screen point, in image pixels
      const next = handles.slice();
      next[index] = {
        x: handles[index].x + (sign * step * (b.x - a.x)) / len,
        y: handles[index].y + (sign * step * (b.y - a.y)) / len,
      };
      onChange(next);
    },
  }));

  const onLayout = (e: LayoutChangeEvent) => {
    setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
    setView(null); // re-fit on size change
  };

  const toScreen = (p: Point) => (v ? { x: p.x * v.S + v.tx, y: p.y * v.S + v.ty } : p);
  const vh = handles.map(toScreen);
  const activePoint = active != null ? handles[active] : null;
  const activeView = active != null ? vh[active] : null;
  // Loupe sits in the top corner away from the finger.
  const loupeLeft = activeView && activeView.x < size.w / 2 ? size.w - LOUPE - 12 : 12;
  // Loupe magnification: ~2.5x the current view, capped so pixels don't get silly.
  const loupeS = v ? Math.min(Math.max(v.S * 2.5, fitScale * 5), MAX_PT_PER_PX * 1.5) : 0;
  const zoomed = v && fitScale ? v.S / fitScale : 1;

  return (
    <View style={styles.fill} onLayout={onLayout} {...responder.panHandlers}>
      {v && (
        <>
          <Image
            source={{ uri }}
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: v.tx,
              top: v.ty,
              width: imageWidth * v.S,
              height: imageHeight * v.S,
            }}
          />
          <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
            {shape === 'quad' && vh.length === 4 && (
              <Polygon
                points={vh.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="rgba(255,64,129,0.12)"
                stroke={colors.accent}
                strokeWidth={2}
              />
            )}
            {shape === 'pair' && vh.length === 2 && <Calliper a={vh[0]} b={vh[1]} />}
            {vh.map((p, i) => (
              <Circle
                key={i}
                cx={p.x}
                cy={p.y}
                r={active === i ? 16 : 12}
                fill="rgba(255,255,255,0.15)"
                stroke={colors.accent}
                strokeWidth={2}
              />
            ))}
            {vh.map((p, i) => (
              <Circle key={`c${i}`} cx={p.x} cy={p.y} r={1.5} fill={colors.accent} />
            ))}
          </Svg>
          {activePoint && (
            <View pointerEvents="none" style={[styles.loupe, { left: loupeLeft }]}>
              <Image
                source={{ uri }}
                style={{
                  position: 'absolute',
                  width: imageWidth * loupeS,
                  height: imageHeight * loupeS,
                  left: LOUPE / 2 - activePoint.x * loupeS,
                  top: LOUPE / 2 - activePoint.y * loupeS,
                }}
              />
              <View style={[styles.cross, { width: 1, height: LOUPE, left: LOUPE / 2 }]} />
              <View style={[styles.cross, { height: 1, width: LOUPE, top: LOUPE / 2 }]} />
            </View>
          )}
          {zoomed > 1.05 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Zoom out to fit"
              onPress={() => setView(fitView())}
              style={styles.zoomPill}
            >
              <Text style={styles.zoomText}>{zoomed.toFixed(1)}× · Fit</Text>
            </Pressable>
          ) : (
            <View pointerEvents="none" style={styles.zoomPill}>
              <Text style={styles.zoomText}>Pinch or double-tap to zoom</Text>
            </View>
          )}
        </>
      )}
    </View>
  );
}

function Calliper({ a, b }: { a: Point; b: Point }) {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  // Unit normal, for short end ticks perpendicular to the measuring line.
  const nx = (-(b.y - a.y) / len) * 22;
  const ny = ((b.x - a.x) / len) * 22;
  return (
    <>
      <Line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={colors.accent} strokeWidth={1.5} />
      {[a, b].map((p, i) => (
        <Line
          key={i}
          x1={p.x - nx}
          y1={p.y - ny}
          x2={p.x + nx}
          y2={p.y + ny}
          stroke={colors.accent}
          strokeWidth={1.5}
        />
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#111', overflow: 'hidden' },
  loupe: {
    position: 'absolute',
    top: 12,
    width: LOUPE,
    height: LOUPE,
    borderRadius: LOUPE / 2,
    overflow: 'hidden',
    borderWidth: 3,
    borderColor: '#fff',
    backgroundColor: '#000',
  },
  cross: { position: 'absolute', backgroundColor: 'rgba(255,64,129,0.9)' },
  zoomPill: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  zoomText: { color: '#fff', fontSize: 12, fontWeight: '600' },
});
