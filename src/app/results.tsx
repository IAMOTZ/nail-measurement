import { Platform, Share, ScrollView, StyleSheet, Text, View } from 'react-native';
import { NailGrid } from '../components/NailGrid';
import { Button, Card, colors } from '../components/ui';
import { FINGERS, HANDS, useSession, type NailId } from '../lib/session';
import { matchTip, TIP_CHART } from '../lib/sizing';

const STEP = 0.5;
const MAX_ALLOWANCE = 3;

export default function Results() {
  const { measurements, allowanceMm, setAllowanceMm } = useSession();

  const lines: string[] = [];
  for (const hand of HANDS) {
    const parts = FINGERS.flatMap((finger) => {
      const m = measurements[`${hand}-${finger}` as NailId];
      if (!m) return [];
      const tip = matchTip(m.widthMm, allowanceMm);
      return [`  ${finger}: size ${tip.size} (${m.widthMm.toFixed(1)} mm${tip.note ? `, ${tip.note}` : ''})`];
    });
    if (parts.length) lines.push(`${hand === 'left' ? 'Left' : 'Right'} hand`, ...parts);
  }
  const methods = new Set(Object.values(measurements).map((m) => m?.method));
  const message = [
    'Nail tip sizes',
    ...lines,
    '',
    `Measured nail width (flat) + ${allowanceMm.toFixed(1)} mm curve allowance.`,
    `Chart: ${TIP_CHART.map((t) => `${t.size}=${t.widthMm}mm`).join(', ')}`,
    `Method: ${[...methods].map((m) => (m === 'card' ? 'card reference' : 'LiDAR depth')).join(' + ')}`,
  ].join('\n');

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Card style={{ gap: 12 }}>
        <NailGrid />
      </Card>

      <Card style={{ gap: 10 }}>
        <Text style={styles.h2}>Curve allowance</Text>
        <Text style={styles.hint}>
          A photo measures the nail straight across; a tip has to wrap around its curve. Add a little if the
          client’s nails are very curved. Your nail tech can tell you what they prefer.
        </Text>
        <View style={styles.stepper}>
          <Button
            title="−"
            variant="secondary"
            style={styles.stepBtn}
            disabled={allowanceMm <= 0}
            onPress={() => setAllowanceMm(Math.max(0, allowanceMm - STEP))}
          />
          <Text style={styles.stepVal}>+{allowanceMm.toFixed(1)} mm</Text>
          <Button
            title="+"
            variant="secondary"
            style={styles.stepBtn}
            disabled={allowanceMm >= MAX_ALLOWANCE}
            onPress={() => setAllowanceMm(Math.min(MAX_ALLOWANCE, allowanceMm + STEP))}
          />
        </View>
      </Card>

      <Card>
        <Text style={styles.mono}>{message}</Text>
      </Card>

      <Button title="Send to my nail tech" onPress={() => Share.share({ message })} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 16 },
  h2: { fontSize: 17, fontWeight: '700', color: colors.text },
  hint: { fontSize: 13, lineHeight: 18, color: colors.muted },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 20 },
  stepBtn: { width: 56 },
  stepVal: { fontSize: 20, fontWeight: '700', color: colors.text, minWidth: 90, textAlign: 'center' },
  mono: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.text,
    fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }),
  },
});
