import { getSillyTavernContext } from './game/api';

const KEY = 'koi-player-name';

export function readTavernUserName(): string {
  const ctx = getSillyTavernContext<{ name1?: string }>();
  const raw = typeof ctx?.name1 === 'string' ? ctx.name1.trim() : '';
  return raw;
}

export function readPlayerName(): string {
  try {
    const saved = (localStorage.getItem(KEY) || '').trim();
    if (saved) return saved;
  } catch {
    // ignore
  }
  return readTavernUserName();
}

export function writePlayerName(name: string): void {
  try {
    localStorage.setItem(KEY, name.trim());
  } catch {
    // 忽略
  }
}

export function clearPlayerName(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // 忽略
  }
}
