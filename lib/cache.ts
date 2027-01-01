import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dataDir, dataFile } from "./paths";

type CacheEntry<T> = {
  storedAt: number;
  value: T;
};

const memory = new Map<string, CacheEntry<unknown>>();

export async function readCache<T>(key: string, ttlSeconds: number): Promise<{ value: T; ageSeconds: number } | null> {
  const now = Date.now();
  const mem = memory.get(key) as CacheEntry<T> | undefined;
  if (mem && now - mem.storedAt < ttlSeconds * 1000) {
    return { value: mem.value, ageSeconds: Math.floor((now - mem.storedAt) / 1000) };
  }

  try {
    const raw = await readFile(dataFile("cache-" + key + ".json"), "utf8");
    const parsed = JSON.parse(raw) as CacheEntry<T>;
    if (!parsed || typeof parsed.storedAt !== "number") return null;
    memory.set(key, parsed);
    if (now - parsed.storedAt < ttlSeconds * 1000) {
      return { value: parsed.value, ageSeconds: Math.floor((now - parsed.storedAt) / 1000) };
    }
    return null;
  } catch {
    return null;
  }
}

export async function readStaleCache<T>(key: string): Promise<{ value: T; ageSeconds: number } | null> {
  const mem = memory.get(key) as CacheEntry<T> | undefined;
  if (mem) {
    return { value: mem.value, ageSeconds: Math.floor((Date.now() - mem.storedAt) / 1000) };
  }
  try {
    const raw = await readFile(dataFile("cache-" + key + ".json"), "utf8");
    const parsed = JSON.parse(raw) as CacheEntry<T>;
    if (!parsed || typeof parsed.storedAt !== "number") return null;
    memory.set(key, parsed);
    return { value: parsed.value, ageSeconds: Math.floor((Date.now() - parsed.storedAt) / 1000) };
  } catch {
    return null;
  }
}

export async function writeCache<T>(key: string, value: T): Promise<void> {
  const entry: CacheEntry<T> = { storedAt: Date.now(), value };
  memory.set(key, entry);
  await mkdir(dataDir(), { recursive: true });
  await writeFile(dataFile("cache-" + key + ".json"), JSON.stringify(entry), "utf8");
}

export function clearMemoryCache(): void {
  memory.clear();
}
