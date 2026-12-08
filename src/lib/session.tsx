import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import type { DepthFrame } from './depth';
import type { Point } from './geometry';

export type Hand = 'left' | 'right';
export type Finger = 'thumb' | 'index' | 'middle' | 'ring' | 'pinky';
export const FINGERS: Finger[] = ['thumb', 'index', 'middle', 'ring', 'pinky'];
export const HANDS: Hand[] = ['left', 'right'];
export type NailId = `${Hand}-${Finger}`;

export type Method = 'card' | 'depth';

/** The photo currently being measured, plus whatever gives it scale. */
export type Shot =
  | { method: 'card'; uri: string; width: number; height: number; corners: Point[] | null }
  | { method: 'depth'; uri: string; width: number; height: number; frame: DepthFrame };

export type Measurement = { widthMm: number; method: Method; handles: [Point, Point] };

type SessionState = {
  shot: Shot | null;
  setShot: (s: Shot | null) => void;
  measurements: Partial<Record<NailId, Measurement>>;
  saveMeasurement: (id: NailId, m: Measurement) => void;
  clearMeasurement: (id: NailId) => void;
  allowanceMm: number;
  setAllowanceMm: (n: number) => void;
  reset: () => void;
};

const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [shot, setShot] = useState<Shot | null>(null);
  const [measurements, setMeasurements] = useState<Partial<Record<NailId, Measurement>>>({});
  const [allowanceMm, setAllowanceMm] = useState(0);

  const value = useMemo<SessionState>(
    () => ({
      shot,
      setShot,
      measurements,
      saveMeasurement: (id, m) => setMeasurements((prev) => ({ ...prev, [id]: m })),
      clearMeasurement: (id) =>
        setMeasurements((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        }),
      allowanceMm,
      setAllowanceMm,
      reset: () => {
        setShot(null);
        setMeasurements({});
      },
    }),
    [shot, measurements, allowanceMm],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionState {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside SessionProvider');
  return ctx;
}

export function nailLabel(id: NailId): string {
  const [hand, finger] = id.split('-');
  return `${hand === 'left' ? 'Left' : 'Right'} ${finger}`;
}
