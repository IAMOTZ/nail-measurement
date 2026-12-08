import type { StyleProp, ViewStyle } from 'react-native';
import type { DepthCapture } from '../../../src/lib/depth';

export type DistanceEvent = {
  /** Distance to the object at screen centre in mm, or -1 when unknown. */
  distanceMm: number;
  tracking: 'normal' | 'limited' | 'notAvailable';
};

export type LidarDepthViewProps = {
  style?: StyleProp<ViewStyle>;
  onDistanceChange?: (e: { nativeEvent: DistanceEvent }) => void;
};

export type { DepthCapture };
