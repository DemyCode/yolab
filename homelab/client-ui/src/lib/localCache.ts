const PREFIX = "yolab:cache:v1:";
export const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export interface Remembered<T> {
  data: T;
  savedAt: number;
}

const memory = new Map<string, Remembered<unknown>>();

export function remember<T>(key: string, data: T, savedAt: number): void {
  const prev = memory.get(key);
  if (prev && prev.savedAt > savedAt) return;
  const entry: Remembered<T> = { data, savedAt };
  memory.set(key, entry);
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(entry));
  } catch {
    forget(key);
    memory.set(key, entry);
  }
}

function stored<T>(key: string): Remembered<T> | null {
  try {
    const parsed = JSON.parse(
      String(localStorage.getItem(PREFIX + key)),
    ) as Remembered<T>;
    if (typeof parsed.savedAt !== "number" || !("data" in parsed)) return null;
    memory.set(key, parsed);
    return parsed;
  } catch {
    return null;
  }
}

export function recall<T>(key: string, now = Date.now()): Remembered<T> | null {
  const entry =
    (memory.get(key) as Remembered<T> | undefined) ?? stored<T>(key);
  if (entry && now - entry.savedAt > MAX_AGE_MS) {
    forget(key);
    return null;
  }
  return entry;
}

export function forget(key: string): boolean {
  memory.delete(key);
  try {
    localStorage.removeItem(PREFIX + key);
    return true;
  } catch {
    return false;
  }
}

export function forgetAll(): boolean {
  memory.clear();
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(PREFIX))
      .forEach((k) => localStorage.removeItem(k));
    return true;
  } catch {
    return false;
  }
}
