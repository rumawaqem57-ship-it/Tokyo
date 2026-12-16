import { ENEMY_PROFILES, resolveEnemyIdByName } from './combat-engine.generated.mjs';
import type { EnemyId, EnemyProfile } from './combat-engine.d.ts';

const ENEMY_CDN = 'https://testingcf.jsdelivr.net/gh/rumawaqem57-ship-it/Tokyo@37ccc54/assets/enemies/';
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
