import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { HandleCanvas } from '../components/HandleCanvas';
import { Button, Card, colors } from '../components/ui';
import { CARD_LONG_MM, CARD_SHORT_MM, isConvexQuad, type Point } from '../lib/geometry';
import { useSession } from '../lib/session';

const MAX_SIDE = 3000;

type Photo = { uri: string; width: number; height: number };

/** Re-encode so EXIF rotation is baked in and very large photos are capped. */
async function normalize(asset: ImagePicker.ImagePickerAsset): Promise<Photo> {
  const ctx = ImageManipulator.manipulate(asset.uri);
  const longest = Math.max(asset.width, asset.height);
  if (longest > MAX_SIDE) {
    ctx.resize(asset.width >= asset.height ? { width: MAX_SIDE } : { height: MAX_SIDE });
  }
  const ref = await ctx.renderAsync();
  const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.95 });
  return { uri: out.uri, width: out.width, height: out.height };
}

function initialCorners(w: number, h: number): Point[] {
  const cw = w * 0.4;
  const ch = (cw * CARD_SHORT_MM) / CARD_LONG_MM;
  const x0 = (w - cw) / 2;
  const y0 = h * 0.6;
  return [
    { x: x0, y: y0 },
    { x: x0 + cw, y: y0 },
    { x: x0 + cw, y: y0 + ch },
    { x: x0, y: y0 + ch },
  ];
}

export default function CardScreen() {
  const { setShot } = useSession();
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [corners, setCorners] = useState<Point[]>([]);
  const [busy, setBusy] = useState(false);

  const pick = async (source: 'camera' | 'library') => {
    try {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Camera access needed', 'Allow camera access in Settings to take a photo.');
          return;
        }
      }
      const opts: ImagePicker.ImagePickerOptions = {
        mediaTypes: ['images'],
        quality: 1,
        allowsEditing: false,
      };
      const res =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync(opts)
          : await ImagePicker.launchImageLibraryAsync(opts);
      if (res.canceled) return;
      setBusy(true);
      const p = await normalize(res.assets[0]);
      setPhoto(p);
      setCorners(initialCorners(p.width, p.height));
    } catch (e) {
      Alert.alert('Could not load photo', String(e));
    } finally {
      setBusy(false);
    }
  };

  if (!photo) {
    return (
      <ScrollView contentContainerStyle={styles.page}>
        <Card style={{ gap: 10 }}>
          <Text style={styles.h2}>How to take the photo</Text>
          {[
            'Lay your hand flat on a table in good, even light.',
            'Put a standard bank / ID card right next to your fingertips, flat and fully visible. Raising it to nail height (e.g. resting it on a phone case) makes the result more accurate.',
            'Hold the phone directly above, parallel to the table, about 30 cm away. Use 2× zoom if your camera has it.',
            'Keep nails and card sharp. Photograph thumbs separately, turned so the nail faces the camera.',
          ].map((t, i) => (
            <View key={i} style={styles.step}>
              <Text style={styles.stepNum}>{i + 1}</Text>
              <Text style={styles.stepText}>{t}</Text>
            </View>
          ))}
        </Card>
        <Button title="Take photo" loading={busy} onPress={() => pick('camera')} />
        <Button
          title="Choose from library"
          variant="secondary"
          disabled={busy}
          onPress={() => pick('library')}
        />
      </ScrollView>
    );
  }

  const valid = isConvexQuad(corners);
  return (
    <View style={{ flex: 1 }}>
      <View style={styles.banner}>
        <Text style={styles.bannerText}>
          Drag the 4 handles onto the card’s corners. Pinch or double-tap to zoom. For rounded corners, aim
          where the straight edges would meet.
        </Text>
      </View>
      <HandleCanvas
        uri={photo.uri}
        imageWidth={photo.width}
        imageHeight={photo.height}
        handles={corners}
        onChange={setCorners}
        shape="quad"
      />
      <View style={styles.footer}>
        {!valid && (
          <Text style={styles.warn}>The outline is twisted. Keep the handles in order around the card.</Text>
        )}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Retake" variant="secondary" style={{ flex: 1 }} onPress={() => setPhoto(null)} />
          <Button
            title="Next: measure"
            style={{ flex: 2 }}
            disabled={!valid}
            onPress={() => {
              setShot({ method: 'card', ...photo, corners });
              router.push('/measure');
            }}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 14 },
  h2: { fontSize: 17, fontWeight: '700', color: colors.text },
  step: { flexDirection: 'row', gap: 10 },
  stepNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.accent,
    color: '#fff',
    textAlign: 'center',
    lineHeight: 22,
    fontWeight: '700',
    fontSize: 12,
    overflow: 'hidden',
  },
  stepText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.text },
  banner: { padding: 12, backgroundColor: colors.bg },
  bannerText: { fontSize: 14, color: colors.text, lineHeight: 19 },
  footer: { padding: 16, gap: 8, backgroundColor: colors.bg },
  warn: { color: colors.warn, fontSize: 13 },
});
