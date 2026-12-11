import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { HandleCanvas, type HandleCanvasRef } from '../components/HandleCanvas';
import { Button, colors } from '../components/ui';
import { depthDistanceMm } from '../lib/depth';
import { cardDistanceMm, cardHomography, type Point } from '../lib/geometry';
import { snapToNailEdges } from '../lib/snap';
import { FINGERS, HANDS, useSession, type Finger, type Hand, type NailId } from '../lib/session';
import { matchTip } from '../lib/sizing';

const PLAUSIBLE_MM = [5, 24];

export default function MeasureScreen() {
  const { shot, measurements, saveMeasurement, allowanceMm } = useSession();
  const [hand, setHand] = useState<Hand>('left');
  const [finger, setFinger] = useState<Finger>('index');
  const canvas = useRef<HandleCanvasRef>(null);
  const [handles, setHandles] = useState<Point[]>(() =>
    shot
      ? [
          { x: shot.width * 0.46, y: shot.height * 0.4 },
          { x: shot.width * 0.54, y: shot.height * 0.4 },
        ]
      : [],
  );

  const [snapping, setSnapping] = useState(false);
  const [snap, setSnap] = useState<{ ok: boolean; text: string; undo?: Point[] } | null>(null);

  /** Any manual change supersedes the last snap message. */
  const onHandlesChange = (next: Point[]) => {
    setHandles(next);
    setSnap(null);
  };

  const H = useMemo(
    () => (shot?.method === 'card' && shot.corners ? cardHomography(shot.corners) : null),
    [shot],
  );

  if (!shot) {
    return (
      <View style={styles.empty}>
        <Text>No photo yet.</Text>
        <Button title="Back" onPress={() => router.back()} />
      </View>
    );
  }

  const [a, b] = handles;
  const widthMm =
    shot.method === 'card' ? (H ? cardDistanceMm(H, a, b) : null) : depthDistanceMm(shot.frame, a, b);
  const plausible = widthMm != null && widthMm >= PLAUSIBLE_MM[0] && widthMm <= PLAUSIBLE_MM[1];
  const id = `${hand}-${finger}` as NailId;

  const snapEdges = async () => {
    setSnapping(true);
    try {
      const before = handles;
      const res = await snapToNailEdges(shot.uri, shot.width, shot.height, before[0], before[1]);
      if (res.ok) {
        setHandles([res.a, res.b]);
        setSnap({ ok: true, text: 'Snapped — check both edges, then save.', undo: before });
      } else {
        setSnap({ ok: false, text: res.error });
      }
    } catch (e) {
      setSnap({ ok: false, text: `Snap failed: ${e instanceof Error ? e.message : String(e)}` });
    } finally {
      setSnapping(false);
    }
  };

  const selectFinger = (f: Finger) => {
    setFinger(f);
    setSnap(null);
  };

  const save = () => {
    if (widthMm == null) return;
    saveMeasurement(id, { widthMm, method: shot.method, handles: [a, b] });
    // Advance to the next unmeasured nail on this hand.
    const next = FINGERS.find((f) => f !== finger && !measurements[`${hand}-${f}` as NailId]);
    if (next) selectFinger(next);
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.picker}>
        <View style={styles.row}>
          {HANDS.map((h) => (
            <Chip
              key={h}
              label={h === 'left' ? 'Left hand' : 'Right hand'}
              selected={hand === h}
              onPress={() => setHand(h)}
            />
          ))}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {FINGERS.map((f) => (
            <Chip
              key={f}
              label={f}
              selected={finger === f}
              done={!!measurements[`${hand}-${f}` as NailId]}
              onPress={() => selectFinger(f)}
            />
          ))}
        </ScrollView>
        <Text style={styles.help}>
          Zoom in on the {finger} nail, tap “Move handles here”, drag them roughly onto its edges at the
          widest point, then tap “Snap to edges”.
        </Text>
      </View>

      <HandleCanvas
        uri={shot.uri}
        imageWidth={shot.width}
        imageHeight={shot.height}
        handles={handles}
        onChange={onHandlesChange}
        shape="pair"
        ref={canvas}
      />

      <View style={styles.footer}>
        <View style={styles.tools}>
          <ToolButton label="Move handles here" onPress={() => canvas.current?.gatherHandles()} />
          <ToolButton label="Snap to edges" busy={snapping} onPress={snapEdges} strong />
        </View>
        <View style={styles.tools}>
          <Nudger label="Edge 1" onNudge={(sign) => canvas.current?.nudge(0, sign)} />
          <Text style={styles.nudgeHint}>fine-tune</Text>
          <Nudger label="Edge 2" onNudge={(sign) => canvas.current?.nudge(1, sign)} />
        </View>
        {snap && (
          <View style={styles.snapRow}>
            <Text style={[styles.snapText, !snap.ok && { color: colors.warn }]}>{snap.text}</Text>
            {snap.undo && (
              <Pressable
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => {
                  setHandles(snap.undo!);
                  setSnap(null);
                }}
              >
                <Text style={styles.undo}>Undo</Text>
              </Pressable>
            )}
          </View>
        )}
        <View style={styles.readout}>
          <Text style={styles.mm}>{widthMm == null ? '—' : `${widthMm.toFixed(1)} mm`}</Text>
          {widthMm != null && plausible && (
            <Text style={styles.size}>Tip size #{matchTip(widthMm, allowanceMm).size}</Text>
          )}
        </View>
        {widthMm == null && shot.method === 'depth' && (
          <Text style={styles.warn}>No reliable depth here. Retake closer to the nail, holding steady.</Text>
        )}
        {widthMm != null && !plausible && (
          <Text style={styles.warn}>That’s outside the normal nail range — check the handles.</Text>
        )}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button
            title="Done"
            variant="secondary"
            style={{ flex: 1 }}
            onPress={() => router.dismissTo('/')}
          />
          <Button title={`Save ${hand} ${finger}`} style={{ flex: 2 }} disabled={!plausible} onPress={save} />
        </View>
      </View>
    </View>
  );
}

function ToolButton({
  label,
  onPress,
  busy,
  strong,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  strong?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [styles.tool, strong && styles.toolStrong, pressed && { opacity: 0.7 }]}
    >
      {busy ? (
        <ActivityIndicator color={strong ? '#fff' : colors.accentDark} />
      ) : (
        <Text style={[styles.toolText, strong && { color: '#fff' }]}>{label}</Text>
      )}
    </Pressable>
  );
}

/** ‹ › buttons step one handle 1 pt along the measuring line; long-press steps 5. */
function Nudger({ label, onNudge }: { label: string; onNudge: (sign: number) => void }) {
  return (
    <View style={styles.nudger}>
      {[-1, 1].map((sign) => (
        <Pressable
          key={sign}
          accessibilityRole="button"
          accessibilityLabel={`${label} ${sign < 0 ? 'back' : 'forward'}`}
          onPress={() => onNudge(sign)}
          onLongPress={() => onNudge(sign * 5)}
          delayLongPress={300}
          hitSlop={6}
          style={({ pressed }) => [styles.nudgeBtn, pressed && { opacity: 0.6 }]}
        >
          <Text style={styles.nudgeText}>{sign < 0 ? '‹' : '›'}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function Chip({
  label,
  selected,
  done,
  onPress,
}: {
  label: string;
  selected: boolean;
  done?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipOn]}
    >
      <Text style={[styles.chipText, selected && { color: '#fff' }]}>
        {done ? '✓ ' : ''}
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 16 },
  picker: { paddingHorizontal: 12, paddingVertical: 8, gap: 8, backgroundColor: colors.bg },
  row: { flexDirection: 'row', gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: colors.accent,
    backgroundColor: '#fff',
  },
  chipOn: { backgroundColor: colors.accent },
  chipText: { color: colors.accentDark, fontWeight: '600', textTransform: 'capitalize' },
  help: { fontSize: 13, color: colors.muted },
  tools: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  nudger: { flexDirection: 'row', gap: 4 },
  nudgeBtn: {
    width: 40,
    height: 36,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.accent,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nudgeText: { fontSize: 22, lineHeight: 24, color: colors.accentDark, fontWeight: '600' },
  tool: {
    flex: 1,
    minHeight: 38,
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: '#FFE3EC',
    alignItems: 'center',
  },
  toolStrong: { backgroundColor: colors.accentDark },
  toolText: { color: colors.accentDark, fontWeight: '700', fontSize: 13 },
  nudgeHint: { fontSize: 12, color: colors.muted },
  snapRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  snapText: { flex: 1, fontSize: 13, color: colors.ok },
  undo: { fontSize: 14, fontWeight: '700', color: colors.accentDark },
  footer: { padding: 16, gap: 10, backgroundColor: colors.bg },
  readout: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  mm: { fontSize: 28, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
  size: { fontSize: 17, fontWeight: '700', color: colors.accentDark },
  warn: { color: colors.warn, fontSize: 13 },
});
