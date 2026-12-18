import { getSillyTavernContext } from './game/api.ts';

const KEY = 'koi-player-name';
const MACRO_LITERAL_RE = /^(?:<\s*user\s*>|\{\{\s*(?:user|name)\s*\}\}|\[玩家名\])$/i;

export function sanitizePlayerName(raw: unknown): string {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value || MACRO_LITERAL_RE.test(value)) return '';
  return value;
}

/**
 * 把文本里的玩家名占位宏（<user> / {{user}} / {{name}} / [玩家名]）替换为当前玩家名。
 * 未提供有效玩家名时使用 fallback（默认为空字符串，保留原文）。
 */
export function resolvePlayerMacro(text: string, playerName?: string, fallback = ''): string {
  if (!text) return text;
  const resolved = sanitizePlayerName(playerName) || fallback;
  if (!resolved) return text;
  return text
    .replace(/<\s*user\s*>/gi, resolved)
    .replace(/\{\{\s*user\s*\}\}/gi, resolved)
    .replace(/\{\{\s*name\s*\}\}/gi, resolved)
    .replace(/\[玩家名\]/g, resolved);
}

export function readTavernUserName(): string {
  const ctx = getSillyTavernContext<{ name1?: string }>();
  return sanitizePlayerName(ctx?.name1);
}

export function readPlayerName(): string {
  try {
    const saved = sanitizePlayerName(localStorage.getItem(KEY));
    if (saved) return saved;
  } catch {
    // ignore
  }
  return readTavernUserName();
}

export function writePlayerName(name: string): void {
  try {
    const clean = sanitizePlayerName(name);
    if (clean) localStorage.setItem(KEY, clean);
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
