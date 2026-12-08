import LidarDepthModule from './src/LidarDepthModule';

export { default as LidarDepthView } from './src/LidarDepthView';
export type { DistanceEvent } from './src/LidarDepth.types';

/** Whether LiDAR depth measuring can be used on this device/build. */
export function isLidarAvailable(): boolean {
  try {
    return LidarDepthModule?.isSupported() ?? false;
  } catch {
    return false;
  }
}

export function captureDepthAsync() {
  if (!LidarDepthModule) throw new Error('LiDAR module not available in this build.');
  return LidarDepthModule.captureAsync();
}
