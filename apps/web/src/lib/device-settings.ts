import { useCallback, useSyncExternalStore } from "react";

/** Per-device recognition settings, the browser-side replacement for the legacy config.json. */
export interface DeviceSettings {
  cameraId: string | null;
  threshold: number;
  margin: number;
  framesRequired: number;
  aiFps: number;
  /** Check a member in for today as soon as their Face ID is saved, instead of asking. */
  markOnRegister: boolean;
}

export const DEFAULT_SETTINGS: DeviceSettings = {
  cameraId: null,
  threshold: 0.5,
  margin: 0.05,
  framesRequired: 4,
  aiFps: 8,
  markOnRegister: false,
};

const KEY = "tku-face-id:device-settings";
const clamp = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;

// localStorage is user-editable, so everything read back is re-validated and clamped to the legacy ranges.
export function parseSettings(raw: string | null): DeviceSettings {
  let value: Record<string, unknown> = {};
  try {
    value = raw ? JSON.parse(raw) : {};
  } catch {}
  return {
    cameraId: typeof value.cameraId === "string" && value.cameraId ? value.cameraId : null,
    threshold: clamp(value.threshold, 0.3, 0.9, DEFAULT_SETTINGS.threshold),
    margin: clamp(value.margin, 0, 0.3, DEFAULT_SETTINGS.margin),
    framesRequired: Math.round(clamp(value.framesRequired, 1, 15, DEFAULT_SETTINGS.framesRequired)),
    aiFps: Math.round(clamp(value.aiFps, 3, 15, DEFAULT_SETTINGS.aiFps)),
    markOnRegister: value.markOnRegister === true,
  };
}

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cached = DEFAULT_SETTINGS;

function read(): DeviceSettings {
  const raw = localStorage.getItem(KEY);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = parseSettings(raw);
  }
  return cached;
}

export function useDeviceSettings() {
  const settings = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    read,
    () => DEFAULT_SETTINGS
  );
  const update = useCallback((patch: Partial<DeviceSettings>) => {
    localStorage.setItem(KEY, JSON.stringify({ ...read(), ...patch }));
    listeners.forEach((listener) => listener());
  }, []);
  return [settings, update] as const;
}
