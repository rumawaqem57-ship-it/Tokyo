import { HEROINES, type HeroId } from '../playback/characters.ts';

const BATTLE_ART_CDN = 'https://cdn.jsdelivr.net/gh/rumawaqem57-ship-it/Tokyo@f51b54b';

export function pendingBattleArtUrl(directory: 'cards' | 'cutins', slug: string): string {
  const host = typeof window === 'undefined' ? '' : window.location.hostname;
  const origin = host === 'localhost' || host === '127.0.0.1' ? '' : BATTLE_ART_CDN;
  return `${origin}/assets/${directory}/${slug}.webp`;
}

export function resolveCutinUrl(heroId: HeroId): string {
  return pendingBattleArtUrl('cutins', HEROINES[heroId].slug);
}
