import { requireNativeView } from 'expo';
import type { ComponentType } from 'react';
import type { LidarDepthViewProps } from './LidarDepth.types';

let NativeView: ComponentType<LidarDepthViewProps> | null = null;

export default function LidarDepthView(props: LidarDepthViewProps) {
  NativeView ??= requireNativeView<LidarDepthViewProps>('LidarDepth');
  return <NativeView {...props} />;
}
