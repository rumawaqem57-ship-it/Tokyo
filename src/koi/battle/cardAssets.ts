import type { BattleCard, CardId, HeroId, RitualCardId } from './combat-engine.d.ts';

const CARD_ART_CDN = 'https://testingcf.jsdelivr.net/gh/rumawaqem57-ship-it/Tokyo@f7a0fa1/assets/cards/';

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
  tacticFocus: 'https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAXZrIz9JU7S_xMeEzZxaEEcfT3H5LgACNBNrG9Y-IFW2uQg2C8YVcAEAAwIAA3gAAz0E.webp',
  tacticWard: 'https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAXdrIz964JsffMr0ufUV9EWnHlY6BwACNRNrG9Y-IFVHRHVIZC5uLwEAAwIAA3gAAz0E.webp',
  tacticDraw: 'https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAXhrIz-robIrxmh7XNdZU-67AAHwlhcAAjYTaxvWPiBVxKFmBLNLXp8BAAMCAAN4AAM9BA.webp',
  erosionSpike: 'https://telegraph-image-c54.pages.dev/file/AgACAgUAAyEGAAMBBRAKogACAXlrIz_cBCOustjNy4Ri4IdPl85F1gACNxNrG9Y-IFUauFsYLlTIMQEAAwIAA3gAAz0E.webp',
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

export function resolveCardArtUrl(card: Pick<BattleCard, 'cardId' | 'heroId' | 'kind'>): string {
  const url = urlsById.get(card.cardId);
  if (url) return url;
  const ritualId = card.heroId ? RITUAL_ART_BY_HERO[card.heroId] : undefined;
  return card.kind === 'ritual' && ritualId ? artUrl(ritualId) : '';
}

export function heroCardArtUrls(heroId: HeroId): string[] {
  return CARD_IDS_BY_HERO[heroId].map(artUrl);
}
