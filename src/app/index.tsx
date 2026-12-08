import { router } from 'expo-router';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { isLidarAvailable } from '../../modules/lidar-depth';
import { NailGrid } from '../components/NailGrid';
import { Button, Card, colors } from '../components/ui';
import { useSession } from '../lib/session';

export default function Home() {
  const { measurements, reset } = useSession();
  const count = Object.keys(measurements).length;
  const lidar = isLidarAvailable();

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.lead}>
        Measure each nail from a photo and get the press-on / tip size to send to your nail tech.
      </Text>

      <Card style={{ gap: 12 }}>
        <Text style={styles.h2}>1. Take a photo</Text>
        <Button title="Measure with a bank card" onPress={() => router.push('/card')} />
        <Text style={styles.hint}>
          Works on any phone. You need any standard-size card (bank, ID, loyalty).
        </Text>
        {lidar ? (
          <>
            <Button
              title="Measure with LiDAR (no card)"
              variant="secondary"
              onPress={() => router.push('/depth')}
            />
            <Text style={styles.hint}>Uses this iPhone’s depth sensor to get the scale.</Text>
          </>
        ) : null}
      </Card>

      <Card style={{ gap: 12 }}>
        <Text style={styles.h2}>2. Your nails ({count}/10)</Text>
        <NailGrid />
        <Text style={styles.hint}>
          Tip: you can measure several nails from one photo. Thumbs usually need their own photo, since they
          sit sideways when your hand is flat.
        </Text>
      </Card>

      <Button title="See sizes & share" disabled={count === 0} onPress={() => router.push('/results')} />
      {count > 0 && (
        <Button
          title="Start over"
          variant="secondary"
          onPress={() =>
            Alert.alert('Start over?', 'This clears all measurements.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Clear', style: 'destructive', onPress: reset },
            ])
          }
        />
      )}
      <View style={{ height: 24 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 16 },
  lead: { fontSize: 16, lineHeight: 22, color: colors.text },
  h2: { fontSize: 17, fontWeight: '700', color: colors.text },
  hint: { fontSize: 13, lineHeight: 18, color: colors.muted },
});
