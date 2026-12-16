import type { BattleCard, CardId, HeroId, RitualCardId } from './combat-engine.d.ts';

const CARD_ART_CDN = 'https://testingcf.jsdelivr.net/gh/rumawaqem57-ship-it/Tokyo@f7a0fa1/assets/cards/';

const CARD_IDS_BY_HERO = {
  林栖: ['warmTea', 'goldenWard', 'bellPrayer', 'wardBanner', 'fortuneRitual', 'fortuneLantern', 'luckySlip'],
  谢霜序: ['frostTouch', 'frostWard', 'frostSpike', 'shatterLance', 'blizzard', 'frostMirror'],
  温绫: ['darkThread', 'silkCounter', 'silkLure', 'webConstrict', 'webRitual', 'shadowBind'],
  姜眠: ['shadowStep', 'twinClaw', 'disarm', 'phantomFlurry', 'twinSoul', 'afterimageClaw', 'catClaw'],
  江晚照: ['quellFlame', 'bloodBlade', 'ogreMight', 'heavyCleave', 'hannyaRitual', 'bloodPactBlade'],
} as const satisfies Record<HeroId, readonly CardId[]>;

const RITUAL_ART_BY_HERO = {
  林栖: 'fortuneRitual',
  谢霜序: 'blizzard',
  温绫: 'webRitual',
  姜眠: 'twinSoul',
  江晚照: 'hannyaRitual',
} satisfies Record<HeroId, RitualCardId>;

function artUrl(id: CardId): string {
  return CARD_ART_CDN + (id === 'catClaw' ? 'catShadowClaw' : id) + '.webp';
}

const urlsById = new Map<string, string>(Object.values(CARD_IDS_BY_HERO).flat().map(id => [id, artUrl(id)]));

export const CARD_ART_URLS: readonly string[] = Array.from(urlsById.values());

export function resolveCardArtUrl(card: Pick<BattleCard, 'cardId' | 'heroId' | 'kind'>): string {
  const url = urlsById.get(card.cardId);
  const ritualId = RITUAL_ART_BY_HERO[card.heroId];
  return url ?? (card.kind === 'ritual' && ritualId ? artUrl(ritualId) : '');
}

export function heroCardArtUrls(heroId: HeroId): string[] {
  return CARD_IDS_BY_HERO[heroId].map(artUrl);
}
