// The decoder alone: avoids bundling the encoder and the root typings' Node `Buffer` types.
declare module 'jpeg-js/lib/decoder' {
  export default function decode(
    jpegData: Uint8Array | ArrayBuffer,
    opts: { useTArray: true; formatAsRGBA?: boolean; maxResolutionInMP?: number; maxMemoryUsageInMB?: number },
  ): { width: number; height: number; data: Uint8Array };
}
