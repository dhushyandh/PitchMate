import { useEffect, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { readPending, writePending } from './scoring-outbox';

const STORAGE_KEY = 'pitchmate:player-avatars';

let cache: Record<string, string> | null = null;
let loadPromise: Promise<Record<string, string>> | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const fn of listeners) fn();
}

export function normalizePlayerKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function isRenderablePhoto(uri?: string | null): uri is string {
  if (!uri || typeof uri !== 'string') return false;
  return (
    uri.startsWith('https://') ||
    uri.startsWith('http://') ||
    uri.startsWith('data:image/') ||
    uri.startsWith('file://') ||
    uri.startsWith('content://')
  );
}

export async function loadPlayerAvatars(): Promise<Record<string, string>> {
  if (cache) return cache;
  if (!loadPromise) {
    loadPromise = readPending<Record<string, string>>(STORAGE_KEY)
      .then((saved) => {
        cache = saved && typeof saved === 'object' ? { ...saved } : {};
        notify();
        return cache;
      })
      .catch(() => {
        cache = {};
        return cache;
      })
      .finally(() => {
        loadPromise = null;
      });
  }
  return loadPromise;
}

export function getPlayerAvatar(
  name: string,
  fallback?: string | null,
  aliases?: string[]
): string | undefined {
  if (cache) {
    const direct = cache[normalizePlayerKey(name)];
    if (isRenderablePhoto(direct)) return direct;
    if (aliases?.length) {
      for (const alias of aliases) {
        const stored = cache[normalizePlayerKey(alias)];
        if (isRenderablePhoto(stored)) return stored;
      }
    }
  }
  if (isRenderablePhoto(fallback)) return fallback;
  return undefined;
}

export async function setPlayerAvatar(name: string, uri: string | null): Promise<boolean> {
  const key = normalizePlayerKey(name);
  if (!key) return false;
  const current = await loadPlayerAvatars();
  const next = { ...current };
  if (uri && isRenderablePhoto(uri)) {
    next[key] = uri;
  } else {
    delete next[key];
  }
  try {
    await writePending(STORAGE_KEY, Object.keys(next).length ? next : null);
    cache = next;
    notify();
    return true;
  } catch {
    // Fallback: keep in memory for this session even if storage quota is tight
    cache = next;
    notify();
    return false;
  }
}

export async function renamePlayerAvatar(oldName: string, newName: string): Promise<void> {
  const oldKey = normalizePlayerKey(oldName);
  const newKey = normalizePlayerKey(newName);
  if (!oldKey || !newKey || oldKey === newKey) return;
  const current = await loadPlayerAvatars();
  if (!current[oldKey]) return;
  const next = { ...current, [newKey]: current[oldKey] };
  delete next[oldKey];
  cache = next;
  notify();
  await writePending(STORAGE_KEY, next).catch(() => undefined);
}

export function usePlayerAvatar(
  name: string,
  fallback?: string | null,
  aliases?: string[]
): string | undefined {
  const aliasSig = aliases?.join('\0') ?? '';
  const [uri, setUri] = useState<string | undefined>(() => getPlayerAvatar(name, fallback, aliases));

  useEffect(() => {
    let active = true;
    const sync = () => {
      if (active) setUri(getPlayerAvatar(name, fallback, aliases));
    };
    listeners.add(sync);
    if (!cache) {
      void loadPlayerAvatars().then(sync);
    } else {
      sync();
    }
    return () => {
      active = false;
      listeners.delete(sync);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, fallback, aliasSig]);

  return uri;
}

export type PickAvatarResult =
  | { status: 'picked'; uri: string }
  | { status: 'cancelled' }
  | { status: 'denied' };

export async function pickPlayerAvatar(): Promise<PickAvatarResult> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) return { status: 'denied' };
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.35,
    base64: true,
  });
  if (result.canceled || !result.assets?.[0]) return { status: 'cancelled' };
  const asset = result.assets[0];
  if (asset.base64) {
    const mime = asset.mimeType && asset.mimeType.startsWith('image/') ? asset.mimeType : 'image/jpeg';
    return { status: 'picked', uri: `data:${mime};base64,${asset.base64}` };
  }
  return { status: 'picked', uri: asset.uri };
}
