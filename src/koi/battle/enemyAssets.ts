import { ENEMY_PROFILES, VANGUARDS, resolveEnemyIdByName } from './combat-engine.generated.mjs';
import type { EnemyId, EnemyProfile } from './combat-engine.d.ts';

const ENEMY_CDN = 'https://cdn.jsdelivr.net/gh/rumawaqem57-ship-it/Tokyo@37ccc54/assets/enemies/';
export const ENEMY_ASSETS = {
  street: ENEMY_CDN + 'street.webp',
  flower: ENEMY_CDN + 'flower.webp',
  platform: ENEMY_CDN + 'platform.webp',
  mirror: ENEMY_CDN + 'mirror.webp',
  high: ENEMY_CDN + 'high.webp',
  hunter: ENEMY_CDN + 'hunter.webp',
} as const satisfies Record<EnemyId, string>;

export function resolveEnemyVisual(enemyNameOrId: string) {
  const id = resolveEnemyIdByName(enemyNameOrId);
  const profile: EnemyProfile | null = id ? ENEMY_PROFILES[id] : null;
  return {
    id,
    profile,
    src: ENEMY_ASSETS[id ?? 'street'],
    name: profile?.shortName ?? (enemyNameOrId.trim() || '未辨明的怪异'),
    traitSummary: profile?.traitSummary ?? '怪谈特性尚未辨明。',
  };
}

const ENEMY_MAIN_CDN = 'https://cdn.jsdelivr.net/gh/rumawaqem57-ship-it/Tokyo@f51b54b/assets/enemies/';
const enemyAssetRoot = typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname)
  ? '/assets/enemies/' : ENEMY_MAIN_CDN;

export const STREET_VARIANT_ASSETS = [
  { key: 'street', name: '街头秽鬼', src: ENEMY_ASSETS.street },
  { key: 'street-wither', name: '枯花食影鬼', src: enemyAssetRoot + 'street-wither.webp' },
  { key: 'street-alley', name: '巷口裂口影', src: enemyAssetRoot + 'street-alley.webp' },
] as const;

export function resolveStreetVariantVisual(enemyNameOrId: string, seed?: string) {
  const base = resolveEnemyVisual('street');
  const explicit = STREET_VARIANT_ASSETS.slice(1).find(v => enemyNameOrId.includes(v.name));
  if (explicit) return { ...base, src: explicit.src, name: explicit.name };
  let hash = 0;
  const token = seed ?? '';
  for (let i = 0; i < token.length; i++) hash = ((hash * 31) + token.charCodeAt(i)) >>> 0;
  const picked = token ? STREET_VARIANT_ASSETS[hash % STREET_VARIANT_ASSETS.length] : STREET_VARIANT_ASSETS[0];
  return { ...base, src: picked.src, name: picked.name };
}

export const VANGUARD_ASSETS = {
  flower: enemyAssetRoot + 'vanguard-flower.webp',
  platform: enemyAssetRoot + 'vanguard-platform.webp',
  mirror: enemyAssetRoot + 'vanguard-mirror.webp',
  high: enemyAssetRoot + 'vanguard-high.webp',
  hunter: enemyAssetRoot + 'vanguard-hunter.webp',
} as const satisfies Record<Exclude<EnemyId, 'street'>, string>;

export function resolveVanguardVisual(enemyId: EnemyId) {
  if (enemyId === 'street') return null;
  const vanguard = VANGUARDS[enemyId];
  return {
    ...resolveEnemyVisual(enemyId),
    src: VANGUARD_ASSETS[enemyId],
    name: vanguard.shortName,
    traitSummary: '击破前哨后，本体将入场。',
    weakness: vanguard.weaknesses.join(' / '),
  };
}
