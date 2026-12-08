import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { colors } from '../components/ui';
import { SessionProvider } from '../lib/session';

export default function RootLayout() {
  return (
    <SessionProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerTintColor: colors.accentDark,
          headerStyle: { backgroundColor: colors.bg },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="index" options={{ title: 'Nail Sizer' }} />
        <Stack.Screen name="card" options={{ title: 'Card photo' }} />
        <Stack.Screen
          name="depth"
          options={{
            title: 'LiDAR photo',
            headerTransparent: true,
            headerTintColor: '#fff',
            headerTitle: '',
          }}
        />
        <Stack.Screen name="measure" options={{ title: 'Measure nails' }} />
        <Stack.Screen name="results" options={{ title: 'Tip sizes' }} />
      </Stack>
    </SessionProvider>
  );
}
