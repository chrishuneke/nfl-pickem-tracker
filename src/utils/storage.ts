import type { PickemStorageData } from "../types/nfl";

export const STORAGE_KEY = "nfl_pickem_data_v2";

const DEFAULT_STORAGE_DATA: PickemStorageData = {
  picks: {},
  spreads: {},
  atsMode: true,
};

/**
 * Persist picks, custom spread overrides, and ATS mode to localStorage,
 * falling back to a 180-day SameSite=Lax cookie if localStorage is unavailable
 * (e.g. restricted iframe contexts).
 */
export function saveStorage(data: PickemStorageData): void {
  const serialized = JSON.stringify(data);
  try {
    window.localStorage.setItem(STORAGE_KEY, serialized);
  } catch {
    try {
      const expires = new Date(Date.now() + 180 * 864e5).toUTCString();
      document.cookie = `${STORAGE_KEY}=${encodeURIComponent(serialized)}; expires=${expires}; path=/; SameSite=Lax`;
    } catch {
      // Ignore storage errors in completely restricted environments
    }
  }
}

/**
 * Load persisted state from localStorage first, then fall back to cookie storage.
 */
export function loadStorage(): PickemStorageData {
  try {
    const local = window.localStorage.getItem(STORAGE_KEY);
    if (local) {
      const parsed = JSON.parse(local) as Partial<PickemStorageData>;
      return {
        picks: parsed.picks ?? {},
        spreads: parsed.spreads ?? {},
        atsMode: parsed.atsMode !== undefined ? parsed.atsMode : true,
      };
    }
  } catch {
    // Fall through to cookie lookup
  }

  try {
    const match = document.cookie.match(
      new RegExp(`(^| )${STORAGE_KEY}=([^;]+)`)
    );
    if (match) {
      const parsed = JSON.parse(
        decodeURIComponent(match[2])
      ) as Partial<PickemStorageData>;
      return {
        picks: parsed.picks ?? {},
        spreads: parsed.spreads ?? {},
        atsMode: parsed.atsMode !== undefined ? parsed.atsMode : true,
      };
    }
  } catch {
    // Fall through to defaults
  }

  return { ...DEFAULT_STORAGE_DATA };
}
