import { NativeModule, requireOptionalNativeModule } from 'expo';
import type { DepthCapture } from './LidarDepth.types';

declare class LidarDepthModule extends NativeModule<{}> {
  isSupported(): boolean;
  captureAsync(): Promise<DepthCapture>;
}

/** null on Android, web and Expo Go (the module needs a development build). */
export default requireOptionalNativeModule<LidarDepthModule>('LidarDepth');
