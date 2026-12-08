import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureDepthAsync, LidarDepthView, type DistanceEvent } from '../../modules/lidar-depth';
import { colors } from '../components/ui';
import { decodeCapture } from '../lib/depth';
import { useSession } from '../lib/session';

const IDEAL_MIN = 200;
const IDEAL_MAX = 350;

function guidance(d: DistanceEvent | null): { text: string; ok: boolean } {
  if (!d || d.distanceMm <= 0) return { text: 'Point at your nails', ok: false };
  if (d.tracking !== 'normal') return { text: 'Move the phone slowly…', ok: false };
  const cm = (d.distanceMm / 10).toFixed(0);
  if (d.distanceMm < IDEAL_MIN) return { text: `${cm} cm – move further away`, ok: false };
  if (d.distanceMm > IDEAL_MAX) return { text: `${cm} cm – move closer`, ok: false };
  return { text: `${cm} cm – hold still and capture`, ok: true };
}

export default function DepthScreen() {
  const { setShot } = useSession();
  const insets = useSafeAreaInsets();
  const [dist, setDist] = useState<DistanceEvent | null>(null);
  const [busy, setBusy] = useState(false);
  const g = guidance(dist);

  const capture = async () => {
    setBusy(true);
    try {
      const raw = await captureDepthAsync();
      const frame = decodeCapture(raw);
      setShot({ method: 'depth', uri: frame.uri, width: frame.width, height: frame.height, frame });
      router.push('/measure');
    } catch (e) {
      Alert.alert('Capture failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.fill}>
      <LidarDepthView style={StyleSheet.absoluteFill} onDistanceChange={(e) => setDist(e.nativeEvent)} />
      <View pointerEvents="none" style={styles.center}>
        <View style={[styles.reticle, { borderColor: g.ok ? '#7CFC9A' : '#fff' }]} />
      </View>
      <View style={[styles.top, { paddingTop: insets.top + 56 }]} pointerEvents="none">
        <Text style={styles.tip}>
          Hand flat on a table, nails facing up. Aim the circle at your middle nail.
        </Text>
        <Text style={[styles.status, { backgroundColor: g.ok ? 'rgba(46,125,50,0.85)' : 'rgba(0,0,0,0.6)' }]}>
          {g.text}
        </Text>
      </View>
      <View style={[styles.bottom, { paddingBottom: insets.bottom + 24 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Capture photo"
          disabled={busy}
          onPress={capture}
          style={({ pressed }) => [styles.shutter, (pressed || busy) && { opacity: 0.6 }]}
        >
          <View style={styles.shutterInner} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#000' },
  center: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reticle: { width: 56, height: 56, borderRadius: 28, borderWidth: 3 },
  top: { position: 'absolute', left: 16, right: 16, top: 0, gap: 10, alignItems: 'center' },
  tip: { color: '#fff', fontSize: 15, textAlign: 'center', textShadowColor: '#000', textShadowRadius: 4 },
  status: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    overflow: 'hidden',
  },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
  shutter: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 4,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: { width: 62, height: 62, borderRadius: 31, backgroundColor: colors.accent },
});
