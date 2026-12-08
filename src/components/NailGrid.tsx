import { StyleSheet, Text, View } from 'react-native';
import { FINGERS, HANDS, useSession, type NailId } from '../lib/session';
import { matchTip } from '../lib/sizing';
import { colors } from './ui';

/** Compact 2 x 5 overview of which nails have been measured. */
export function NailGrid() {
  const { measurements, allowanceMm } = useSession();
  return (
    <View style={{ gap: 10 }}>
      {HANDS.map((hand) => (
        <View key={hand}>
          <Text style={styles.hand}>{hand === 'left' ? 'Left hand' : 'Right hand'}</Text>
          <View style={styles.row}>
            {FINGERS.map((finger) => {
              const m = measurements[`${hand}-${finger}` as NailId];
              return (
                <View key={finger} style={[styles.cell, m && styles.done]}>
                  <Text style={styles.finger}>{finger}</Text>
                  <Text style={[styles.value, !m && { color: colors.muted }]}>
                    {m ? `#${matchTip(m.widthMm, allowanceMm).size}` : '–'}
                  </Text>
                  {m && <Text style={styles.mm}>{m.widthMm.toFixed(1)}mm</Text>}
                </View>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  hand: { fontSize: 13, fontWeight: '600', color: colors.muted, marginBottom: 6 },
  row: { flexDirection: 'row', gap: 6 },
  cell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#fff',
  },
  done: { borderColor: colors.accent, backgroundColor: '#FFEFF4' },
  finger: { fontSize: 11, color: colors.muted, textTransform: 'capitalize' },
  value: { fontSize: 17, fontWeight: '700', color: colors.text, marginTop: 2 },
  mm: { fontSize: 10, color: colors.muted },
});
