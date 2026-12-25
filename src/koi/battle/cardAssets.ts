import type { BattleCard, CardId, HeroId, RitualCardId } from './combat-engine.d.ts';

const CARD_ART_CDN = 'https://cdn.jsdelivr.net/gh/rumawaqem57-ship-it/Tokyo@f7a0fa1/assets/cards/';
const SPECIAL_CARD_CDN = 'https://cdn.jsdelivr.net/gh/rumawaqem57-ship-it/Tokyo@319d49a/assets/cards/';
const VARIANT_CARD_CDN = 'https://cdn.jsdelivr.net/gh/rumawaqem57-ship-it/Tokyo@f51b54b/assets/cards/';

function variantCardArtUrl(cardId: string): string {
  const host = typeof window === 'undefined' ? '' : window.location.hostname;
  const root = host === 'localhost' || host === '127.0.0.1' ? '/assets/cards/' : VARIANT_CARD_CDN;
  return `${root}${cardId}.webp`;
}

const CARD_IDS_BY_HERO = {
  林栖: ['warmTea', 'goldenWard', 'bellPrayer', 'wardBanner', 'fortuneRitual', 'fortuneLantern', 'teaDivination', 'luckySlip'],
  谢霜序: ['frostTouch', 'frostWard', 'frostSpike', 'shatterLance', 'blizzard', 'frostMirror', 'rimeFlash'],
  温绫: ['darkThread', 'silkCounter', 'silkLure', 'webConstrict', 'webRitual', 'shadowBind', 'silkWeave'],
  姜眠: ['shadowStep', 'twinClaw', 'disarm', 'phantomFlurry', 'twinSoul', 'afterimageClaw', 'nightPounce', 'catClaw'],
  江晚照: ['quellFlame', 'bloodBlade', 'ogreMight', 'heavyCleave', 'hannyaRitual', 'bloodPactBlade', 'cinderOath'],
} as const satisfies Record<HeroId, readonly CardId[]>;

const RITUAL_ART_BY_HERO = {
  林栖: 'fortuneRitual',
  谢霜序: 'blizzard',
  温绫: 'webRitual',
  姜眠: 'twinSoul',
  江晚照: 'hannyaRitual',
} satisfies Record<HeroId, RitualCardId>;

const SPECIAL_CARD_URLS = {
  tacticFocus: SPECIAL_CARD_CDN + 'starBreak.webp',
  tacticWard: SPECIAL_CARD_CDN + 'starGuard.webp',
  tacticDraw: SPECIAL_CARD_CDN + 'starArcane.webp',
  erosionSpike: SPECIAL_CARD_CDN + 'erosionSpike.webp',
} as const;

const REUSED_ART = {
  teaDivination: 'warmTea', rimeFlash: 'frostTouch', silkWeave: 'shadowBind',
  nightPounce: 'shadowStep', cinderOath: 'quellFlame',
} as const;

function artUrl(id: CardId): string {
  if (id in SPECIAL_CARD_URLS) return SPECIAL_CARD_URLS[id as keyof typeof SPECIAL_CARD_URLS];
  return CARD_ART_CDN + (id === 'catClaw' ? 'catShadowClaw' : REUSED_ART[id as keyof typeof REUSED_ART] ?? id) + '.webp';
}

const urlsById = new Map<string, string>([
  ...Object.values(CARD_IDS_BY_HERO).flat().map(id => [id, artUrl(id)] as const),
  ...Object.entries(SPECIAL_CARD_URLS),
]);

export const CARD_ART_URLS: readonly string[] = [...new Set(urlsById.values())];

type CardArtSource = Pick<BattleCard, 'cardId' | 'heroId' | 'kind'>;

export function resolveCardArtUrl(card: CardArtSource): string {
  const url = urlsById.get(card.cardId);
  if (url) return url;
  const ritualId = card.heroId ? RITUAL_ART_BY_HERO[card.heroId] : undefined;
  return card.kind === 'ritual' && ritualId ? artUrl(ritualId) : '';
}

export function resolveCardArtFallbackUrl(card: CardArtSource): string {
  return Object.hasOwn(REUSED_ART, card.cardId) ? resolveCardArtUrl(card) : '';
}

export function resolveCardArtCandidates(card: CardArtSource): readonly string[] {
  const fallback = resolveCardArtFallbackUrl(card);
  if (fallback) return [variantCardArtUrl(card.cardId), fallback];
  const url = resolveCardArtUrl(card);
  return url ? [url] : [];
}

export function heroCardArtUrls(heroId: HeroId): string[] {
  return CARD_IDS_BY_HERO[heroId].map(artUrl);
}
