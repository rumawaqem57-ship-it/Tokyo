import type { HeroId } from '../playback/characters';

export type { HeroId };
export type EnemyId = 'street' | 'flower' | 'platform' | 'mirror' | 'high' | 'hunter';
export type AffixId = 'thickShell' | 'erosionFog' | 'restless' | 'manaLeech' | 'thornWard' | 'ironWill';
export type CompanionKind = 'bud' | 'passenger' | 'mirror' | 'stake';
export type EngravingId = '破冰刃' | '断丝铭' | '镇魂纹' | '回响铃' | '引灯匣';
export type HeroMap<T> = Partial<Record<HeroId, T>>;
export type SealType = 'break' | 'guard' | 'arcane';
export type FusionCardId = 'starBreak' | 'starGuard' | 'starArcane';
export interface FusedCardEntry {
  readonly heroId: HeroId;
  readonly cardId: FusionCardId;
}
export type RegularCardId =
  | 'warmTea' | 'goldenWard' | 'bellPrayer' | 'wardBanner' | 'fortuneLantern' | 'teaDivination'
  | 'frostTouch' | 'frostWard' | 'frostSpike' | 'shatterLance' | 'frostMirror' | 'rimeFlash'
  | 'darkThread' | 'silkCounter' | 'silkLure' | 'webConstrict' | 'shadowBind' | 'silkWeave'
  | 'shadowStep' | 'twinClaw' | 'disarm' | 'phantomFlurry' | 'afterimageClaw' | 'nightPounce'
  | 'quellFlame' | 'bloodBlade' | 'ogreMight' | 'heavyCleave' | 'bloodPactBlade' | 'cinderOath';
export type RitualCardId = 'fortuneRitual' | 'blizzard' | 'webRitual' | 'twinSoul' | 'hannyaRitual';
type GeneratedCardId = 'luckySlip' | 'catClaw';
export type EphemeralCardId = GeneratedCardId | 'erosionSpike';
export type TacticCardId = 'tacticDraw' | 'tacticFocus' | 'tacticWard';
export type CardId = RegularCardId | RitualCardId | EphemeralCardId | TacticCardId;
export type CardKind = 'normal' | 'ritual' | 'ephemeral' | 'tactic';
export type CardCost = number;
export type FormId =
  | 'teaKettle' | 'wardAegis' | 'iceMirror' | 'permafrost' | 'silkNest' | 'loomFlow'
  | 'catStorm' | 'shadowFollow' | 'abyssalBreak' | 'emberBastion';
export type EpiphanyBranchId = 'swift' | 'power' | 'guard';
export type EpiphanyChoice = EpiphanyBranchId | HeroMap<EpiphanyBranchId> |
  { heroId: HeroId; cardId?: RegularCardId; branchId: EpiphanyBranchId };
export type EpiphanyBranch = Readonly<{
  title: string; description: string; effects: Partial<CardEffects>; costReduction?: number; swift?: true;
  tag?: string; form?: FormId;
}>;
export type PendingEpiphany = Readonly<{
  heroId: HeroId; cardId: RegularCardId; turn: number; branches: Readonly<Record<EpiphanyBranchId, EpiphanyBranch>>;
}>;
export type DeckByHero = HeroMap<readonly [RegularCardId, RegularCardId, RegularCardId, RegularCardId]>;
export type SlotIndex = 0 | 1 | 2 | 3 | 4 | 5;
export type MimicTag = 'shield' | 'erosion';
export type DeviceMode = 'lock' | 'erosion';
export type BattleStatus = 'active' | 'lost' | 'won' | 'retreated';
export type IntentType = 'attack' | 'restore' | 'charge' | 'release' | 'device';
export type Intent = {
  name: string; type: IntentType; damage: number; shield?: number; erosion?: number;
  uncharged?: { damage: number; erosion: number };
};
export interface Enemy {
  readonly actionMax: number;
  readonly name: string;
  readonly worldbookNumber: number;
  readonly hp: number;
  readonly shield: number;
  readonly soloHp: number;
  readonly soloShield: number;
  readonly trioHpFactor?: number;
  readonly weaknesses: readonly string[];
  readonly ruleLock: boolean;
  readonly lockedShieldRegen?: number;
  readonly reflection?: { threshold: number; damage: number };
  readonly taboo?: { name: string; damage: number; erosion: number; target?: HeroId; restoreAll?: boolean };
  readonly periodicDamage?: { firstTurn: number; every: number; damage: number };
  readonly intents: readonly Intent[];
  readonly altIntents?: readonly Intent[];
}
export interface Vanguard extends Pick<Enemy, 'name' | 'hp' | 'soloHp' | 'shield' | 'soloShield' | 'actionMax' | 'weaknesses' | 'intents'> {
  readonly id: 'vanguardFlower' | 'vanguardPlatform' | 'vanguardMirror' | 'vanguardHigh' | 'vanguardHunter';
  readonly enemyId: Exclude<EnemyId, 'street'>;
  readonly shortName: string;
  readonly openingShell?: number;
  readonly breakRewardMp?: number;
}
export interface EnemyAffix {
  readonly id: AffixId;
  readonly name: string;
  readonly shortLabel: string;
  readonly description: string;
}
export interface EnemyProfile {
  readonly id: EnemyId;
  readonly name: string;
  readonly shortName: string;
  readonly aliases: readonly string[];
  readonly tier: '街头秽鬼' | '规则怪谈' | '高位恶妖' | '篡录会' | '篡录会猎手';
  readonly traitSummary: string;
}
export interface CardEffects {
  readonly attack: number;
  readonly shield: number;
  readonly block?: number;
  readonly selfErosion?: number;
  readonly fortune?: boolean;
  readonly heal?: number;
  readonly mp?: number;
  readonly teamCleanse?: number;
  readonly frost?: number;
  readonly frostFloor?: number;
  readonly frostRefund?: number;
  readonly weak?: boolean;
  readonly detonate?: boolean;
  readonly shatter?: boolean;
  readonly trap?: number;
  readonly exposed?: number;
  readonly exposeAfter?: number;
  readonly thread?: number;
  readonly multiHit?: boolean;
  readonly shredShell?: boolean;
  readonly hpCost?: number;
  readonly passion?: number;
  readonly pursuit?: Readonly<{ attack: number; shield: number }>;
  readonly deviceErosionReduction?: number;
  readonly deviceDamage?: number;
  readonly executeBonus?: number;
  readonly erosionExecute?: boolean;
  readonly quellRefund?: number;
  readonly comboDamage?: number;
  readonly consumeCombo?: boolean;
  readonly consumeFortune?: boolean;
  readonly consumeSilk?: boolean;
  readonly generate?: Readonly<{ cardId: GeneratedCardId; count: number }>;
  readonly nextTeammateDiscount?: number;
  readonly draw?: number;
  readonly discount?: number;
  readonly conditionalFrost?: number;
  readonly swaps?: number;
  readonly swapAttack?: number;
  readonly nextAttack?: number;
  readonly delay?: number;
  readonly extraHits?: number;
  readonly blockToDamage?: number;
  readonly keepPartialFrost?: boolean;
  readonly frostToBlock?: number;
  readonly detonateDraw?: number;
  readonly detonateMp?: number;
  readonly conditionalDraw?: number;
  readonly keepSilkTrap?: number;
  readonly silkBonusDamage?: number;
  readonly silkBlock?: number;
  readonly silkHeal?: number;
  readonly keepCombo?: boolean;
  readonly comboBlock?: number;
  readonly teammateDiscounts?: number;
  readonly cleanseToNextAttack?: number;
  readonly erosionBonusRatio?: number;
  readonly breakMp?: number;
  readonly erosionDraw?: number;
  readonly erosionMp?: number;
  readonly erosionHeal?: number;
}
export interface RegularCardDefinition {
  readonly name: string;
  readonly cost: 3 | 6 | 9;
  readonly ranks: readonly [CardEffects, CardEffects];
}
export interface Hero {
  readonly name: string;
  readonly weakness: string;
  readonly favor: number;
  readonly erosion: number;
  readonly cards: Readonly<Partial<Record<RegularCardId, RegularCardDefinition>>>;
  readonly ritual: { readonly id: RitualCardId; readonly name: string; readonly cost: 12; readonly effects: CardEffects };
}
export interface CardChoice {
  readonly uid?: string;
  readonly heroId: HeroId | null;
  readonly cardId: string;
  readonly stars?: 1 | 2 | null;
}
interface CardFace extends CardChoice {
  readonly cardId: CardId;
  readonly name: string;
  readonly category: CardCategory;
  readonly emblem: CardEmblem | null;
  readonly tagLine: string;
  readonly seal: SealType | null;
}
export interface CardInstance extends CardChoice {
  readonly uid: string;
  readonly cardId: Exclude<CardId, RitualCardId>;
  readonly swift: boolean;
  readonly exhaust: boolean;
  readonly ethereal: boolean;
  readonly corrupted?: true;
}
interface CardFlags {
  readonly fixed: boolean;
  readonly swift: boolean;
  readonly ethereal: boolean;
  readonly exhaust: boolean;
  readonly spark: boolean;
  readonly branchId?: EpiphanyBranchId;
  readonly form?: FormId;
}
export type BattleCard = CardFace & CardFlags & {
  readonly uid: string;
  readonly effects: CardEffects;
  readonly awakened?: true;
  readonly fusion?: true;
  readonly corrupted?: true;
} & (
  | { readonly kind: 'normal'; readonly heroId: HeroId; readonly emblem: CardEmblem; readonly cardId: RegularCardId;
      readonly stars: 1 | 2; readonly cost: CardCost }
  | { readonly kind: 'ritual'; readonly heroId: HeroId; readonly emblem: CardEmblem; readonly cardId: RitualCardId;
      readonly stars: null; readonly cost: 6 | 12 }
  | { readonly kind: 'ephemeral'; readonly heroId: HeroId; readonly cardId: EphemeralCardId; readonly stars: null;
      readonly cost: 0; readonly copies: number }
  | { readonly kind: 'tactic'; readonly heroId: null; readonly emblem: null; readonly cardId: TacticCardId;
      readonly stars: null; readonly cost: 0 | 2 }
);
export type CardCategory = 'attack' | 'skill' | 'ritual';
export type CardEmblem = 'fortune' | 'frost' | 'silk' | 'speed' | 'hannya';
export type Keyword = '福运' | '吉签' | '寒霜' | '冻结' | '丝缚' | '易伤' | '连击' | '尾击' | '多段' | '虚弱' | '狂蚀' | '破防'
  | '协力' | '真名仪式' | '迅速' | '耗尽' | '虚无' | '常驻秘技' | '守境策令' | '灵光一闪' | '形态' | '浊念妄执' | '明镜灵光';
interface CardCopy {
  readonly shortLines: readonly string[];
  readonly keywords: readonly Keyword[];
}
interface CardMetaBase extends Omit<CardFace, 'stars' | 'heroId' | 'emblem'>, CardCopy {
  readonly cost: CardCost;
  readonly subtype?: string;
  readonly isFusion?: true;
  readonly corrupted?: true;
  readonly stars?: 2;
  readonly swift: boolean;
  readonly ethereal: boolean;
  readonly exhaust: boolean;
  description(effects: CardEffects, preview?: CardPreview): string;
}
export type CardMeta = CardMetaBase & (
  | { readonly kind: CardKind; readonly heroId: HeroId; readonly emblem: CardEmblem }
  | { readonly kind: 'ephemeral' | 'tactic'; readonly heroId: null; readonly emblem: null }
);
export type Tuning =
  | { type: 'catalyze'; slotIndex: SlotIndex }
  | { type: 'inspire' | 'purify'; heroId: HeroId };
export interface BattleAction {
  slots?: readonly (CardChoice | null)[];
  tuning?: Tuning | null;
  unlockLock?: boolean;
  retreat?: boolean;
  useCharmOnFatal?: boolean;
  useCharmOnCritical?: boolean;
  useMirrorOnCritical?: boolean;
  violateTaboo?: boolean;
  swaps?: readonly (SwapTarget | { target: SwapTarget; beforeSlot: number })[];
  epiphanyChoice?: EpiphanyChoice;
}
export type SwapTarget = string | number;
export interface CardAvailabilityOptions extends Omit<BattleAction, 'slots' | 'retreat'> {
  priorSlots?: readonly (CardChoice | null)[];
}
export interface CardPreviewOptions extends CardAvailabilityOptions {
  slotIndex?: SlotIndex;
}
export interface CardPreview extends CardFace, CardCopy, CardFlags {
  readonly uid: string;
  readonly kind: CardKind;
  readonly stars: 1 | 2 | null;
  readonly effectiveStars: 1 | 2 | null;
  readonly willTriggerResonance: Readonly<
    | { mode: 'triple'; seal: SealType; generatedCardId: FusionCardId }
    | { mode: 'trinity' }
  > | null;
  readonly isFusion: boolean;
  readonly isCorrupted: boolean;
  readonly isAwakened: boolean;
  readonly cardCost: CardCost;
  readonly discount: number;
  readonly tuningExtraCost: number;
  readonly effectiveCost: number;
  readonly willPlay: boolean;
  readonly baseAttack: number;
  readonly projectedDamage: number;
  readonly enemyHpLoss: number;
  readonly damageDelta: 'boosted' | 'reduced' | 'normal';
  readonly baseShield: number;
  readonly projectedShieldBreak: number;
  readonly willBreakShield: boolean;
  readonly isWeaknessHit: boolean;
  readonly triggersPursuit: boolean;
  readonly pursuit: Readonly<{ damage: number; shieldDamage: number }> | null;
  readonly triggersSynergy: boolean;
  readonly frostDetonateDamage: number;
  readonly block: number;
  readonly heal: number;
  readonly mpGain: number;
  readonly selfErosion: number;
  readonly teamCleanse: number;
  readonly frostGain: number;
  readonly combo: number;
  readonly multiHitCount: number;
  readonly badges: readonly string[];
  readonly description: string;
}
export interface TurnPreview {
  readonly valid: boolean;
  readonly error: string | null;
  readonly mpCost: number;
  readonly tuningCost: number;
  readonly slotsCost: number;
  readonly retreatCost: number;
  readonly projectedMpAfter: number;
  readonly mpAfterPlayerAction: number;
  readonly mpNextTurn: number;
  readonly totalDamage: number;
  readonly enemyHpLoss: number;
  readonly totalShieldBreak: number;
  readonly projectedEnemyHp: number;
  readonly projectedEnemyShield: number;
  readonly projectedSealTrack: readonly SealType[];
  readonly projectedFusedCards: readonly FusedCardEntry[];
  readonly willBreakShield: boolean;
  readonly willDefeatEnemy: boolean;
  readonly willTriggerSynergy: boolean;
  readonly totalBlock: number;
  readonly projectedPlayerHpAfter: number;
  readonly perSlot: readonly (CardPreview | null)[];
  readonly promptText: string;
  readonly result: BattleState | null;
}
type HitFields = {
  baseDamage: number; coeff: number; damage: number; shieldDamage: number; multiHitCount: number;
};
type CardEventFields = {
  heroId: HeroId | null; cardId: CardId; uid: string; slotIndex: SlotIndex; stars: 1 | 2 | null; combo: number;
  fixed: boolean; swift: boolean;
};
export type BattleEvent = Readonly<
  | ({ type: 'card' } & CardEventFields & (HitFields & {
    weakPoint: boolean; fortune: boolean; threaded: boolean;
  } | { damage: 0; shieldDamage: 0; baseDamage?: undefined; weakPoint?: undefined }))
  | ({ type: 'pursuit' } & CardEventFields & HitFields)
  | ({ type: 'trinityPursuit'; heroId: HeroId; weakPoint: boolean } & HitFields)
  | ({ type: 'silkCounter'; intent: string; layers: number; mp: number } & HitFields)
  | { type: 'frostBurst'; layers: number; damage: number; multiplier: 1 | 1.5 | 2 }
  | { type: 'turnCost'; cost: number }
  | { type: 'cardCost'; slotIndex: SlotIndex; cost: number; discount: number }
  | { type: 'tuning'; tuningType: 'catalyze'; slotIndex: SlotIndex }
  | { type: 'tuning'; tuningType: 'inspire' | 'purify'; heroId: HeroId }
  | { type: 'erosion'; heroId: HeroId; source: string; amount: number; value: number }
  | { type: 'criticalCharm' | 'rampage'; heroId: HeroId; erosion: number }
  | { type: 'trueNameMirror'; heroId: HeroId; erosion: number; passion: number }
  | { type: 'erosionStrain'; heroId: HeroId; erosion: number }
  | { type: 'mirrorEpiphany'; heroId: HeroId; cardId: RegularCardId; mp: number; passion: number }
  | { type: 'sealResonance'; mode: 'triple'; seal: SealType; heroId: HeroId; generatedCardId: FusionCardId }
  | { type: 'sealResonance'; mode: 'trinity'; heroId: HeroId; partnerId: HeroId;
    damage: number; shieldDamage: number; mp: 3; discount: 3 }
  | { type: 'fatalCharm'; source: string }
  | { type: 'soulWard'; heroId: HeroId }
  | { type: 'enemyResponse'; intent: string; damage: number; block: number; erosion: number;
    focus: HeroId | null; charged: boolean; shield: number }
  | { type: 'intentInterrupted'; intent: string }
  | { type: 'break'; shieldReturnTurn: number }
  | { type: 'shieldRestored'; shield: number }
  | { type: 'freeze'; frozenUntil: number; layers: number }
  | { type: 'shadowShell'; layers: number }
  | { type: 'flowerMist'; mp: -3 }
  | { type: 'phaseChange'; phase: 2 }
  | { type: 'waveTransition'; fromName: string; toName: string; mpGain: 6; heal: 8 }
  | { type: 'companionBroken' | 'companionSummoned'; name: string; kind: CompanionKind }
  | { type: 'affixTrigger'; affix: AffixId }
  | { type: 'deviceDamaged'; deviceHp: number }
  | { type: 'deviceBroken'; stunnedUntil: number }
  | { type: 'deviceDeployed'; intent: string; deviceHp: 2; lockedCard: RegularCardId | null }
  | { type: 'reflection'; damage: number }
  | { type: 'taboo'; name: string; damage: number }
  | { type: 'synergy'; mp: 2 }
  | { type: 'duoSynergy'; name: string; block: number; frost: number; heal: number;
    mp: number; damage: number; cleanse: number; shieldDamage: number; multiHitCount?: number }
  | { type: 'formActivated'; heroId: HeroId; formId: FormId; name: string }
  | { type: 'iceMirrorCounter'; heroId: '谢霜序'; blocked: number; damage: number; shieldDamage: 0 }
  | { type: 'loomStrike'; heroId: '温绫'; turn: number; damage: number; shieldDamage: 0 }
  | { type: 'engraving'; engraving: '引灯匣'; mp: number }
  | { type: 'engraving'; engraving: '回响铃'; heroId: HeroId; passion: number }
  | { type: 'unlockLock' | 'retreat' }
  | { type: 'enemyCount'; before: number; after: number; source: 'card' | 'end' | 'reset' | 'tactic' }
  | { type: 'reshuffle' | 'mentalCollapse' }
  | { type: 'swap'; turn: number; uid: string; cardId: CardId; drawn: CardId }
  | { type: 'epiphanyOffered'; heroId: HeroId; cardId: RegularCardId }
  | { type: 'epiphanyChosen'; turn: number; heroId: HeroId; cardId: RegularCardId; branchId: EpiphanyBranchId }
  | { type: 'breakdown'; heroId: HeroId }
  | { type: 'breakdownCleared'; heroId: HeroId; erosion: number; ritualDiscount: 6 }
>;
export interface BattleState {
  party: HeroId[];
  deckByHero: DeckByHero;
  fixedCardByHero: HeroMap<RegularCardId>;
  fixedUsedByHero: HeroMap<boolean>;
  ritualUsedByHero: HeroMap<boolean>;
  deckSeed: number;
  deckRng: number;
  cardSerial: number;
  hand: CardInstance[];
  drawPile: CardInstance[];
  discardPile: CardInstance[];
  exhaustPile: CardInstance[];
  swapsLeft: number;
  swapsUsedThisTurn: number;
  enemyActionCount: number;
  enemyActionMax: number;
  enemyIntentIndex: number;
  platformReleaseInterrupted: boolean;
  block: number;
  hpCap: number;
  breakdownByHero: HeroMap<{ remaining: number } | null>;
  breakdownProtectedUntil: HeroMap<number>;
  ritualDiscountByHero: HeroMap<number>;
  activeForms: FormId[];
  carryBlock: number;
  carriedTrap: number;
  pendingSwapDiscount: number;
  emberNextAttack: number;
  formTriggersThisTurn: Partial<Record<'teaKettle' | 'catStorm', number>>;
  epiphanySparkByHero: HeroMap<RegularCardId>;
  epiphanyByCard: Partial<Record<RegularCardId, EpiphanyBranchId>>;
  epiphanyChosenByHero: HeroMap<boolean>;
  cardsPlayedByHero: HeroMap<number>;
  pendingEpiphany: PendingEpiphany | null;
  epiphanyQueue: PendingEpiphany[];
  enemyId: EnemyId;
  enemyHp: number;
  enemyMaxHp: number;
  enemyShield: number;
  enemyMaxShield: number;
  ruleLockActive: boolean;
  wave: 1 | 2;
  hasVanguard: boolean;
  bossRuleLock: boolean;
  companionKind: CompanionKind | null;
  companionName: string | null;
  companionHp: number;
  companionMaxHp: number;
  affixes: AffixId[];
  ironWillUsed: boolean;
  streetPhase2: boolean;
  hp: number;
  mp: number;
  mpFloorApplied: boolean;
  erosionByHero: HeroMap<number>;
  favorByHero: HeroMap<number>;
  passionByHero: HeroMap<number>;
  mirrorUsedByHero: HeroMap<boolean>;
  strainedByHero: HeroMap<boolean>;
  awakenedCardByHero: HeroMap<RegularCardId | null>;
  sealTrack: SealType[];
  fusedCards: FusedCardEntry[];
  engraving: EngravingId | null;
  wardCharges: number;
  breakRewardUsed: boolean;
  unlockedSynergies: string[];
  charmCount: number;
  turn: number;
  status: BattleStatus;
  frost: number;
  frozenUntil: number;
  frozenBurst: boolean;
  combo: number;
  fortuneUntil: number;
  threadUntil: number;
  exposedUntil: number;
  shieldReturnTurn: number;
  charged: boolean;
  shadowShell: number;
  flowerMist: boolean;
  withered: boolean;
  stunnedUntil: number;
  mimicTag: MimicTag | null;
  lastHighCostTag: MimicTag | null;
  deviceHp: number;
  deviceMode: DeviceMode | null;
  deviceLockedCard: RegularCardId | null;
  phase: 1 | 2;
  events: BattleEvent[];
}
export interface BattleSetup {
  party: readonly HeroId[];
  deckByHero?: DeckByHero;
  fixedCardByHero?: HeroMap<RegularCardId>;
  deckSeed?: number | string;
  initialEpiphanyByCard?: Partial<Record<RegularCardId, EpiphanyBranchId>>;
  enemyId: EnemyId;
  hp?: number;
  mp?: number;
  erosionByHero?: HeroMap<number>;
  favorByHero?: HeroMap<number>;
  ruleLockActive?: boolean;
  withVanguard?: boolean;
  affixes?: readonly AffixId[];
  engraving?: EngravingId | null;
  charmCount?: number;
  unlockedSynergies?: readonly string[];
}
type RuleKey =
  | 'maxHp' | 'maxMp' | 'openingMpFloor' | 'roundMp' | 'slots' | 'handLimit'
  | 'ritualCost' | 'tuningCost' | 'retreatCost' | 'synergyMp' | 'maxPassion'
  | 'damageDivisor' | 'shieldPenalty' | 'breakBonus' | 'exposedBonus' | 'weaknessDamage' | 'weaknessShield'
  | 'fortuneDamage' | 'fortuneShield' | 'maxFrost' | 'freezeThreshold' | 'frostDamage' | 'shieldReturnDelay'
  | 'shadowShellLayers' | 'deviceMaxHp' | 'phaseTwoHpFraction'
  | 'purifyErosion' | 'criticalErosion' | 'erosionWarning' | 'charmErosion'
  | 'maxFavor' | 'romanceLockFavor'
  | 'mirrorFavor' | 'mirrorErosion' | 'rampageErosion' | 'rampageHp' | 'rampageMp'
  | 'awakeningSafeErosion' | 'awakeningDiscount' | 'awakeningMp' | 'awakeningPassion'
  | 'breakdownHpLock' | 'breakdownCleanse' | 'breakdownCardHpCost';
export const COMBAT_RULES: Readonly<Record<RuleKey, number> & {
  rest: Readonly<{ mp: number; erosion: number }>;
}>;
export const TUNING_ACTIONS: Readonly<Record<'inspire' | 'purify', Readonly<{ name: string; cost: number }>>>;
export const ENGRAVINGS: Readonly<{
  破冰刃: Readonly<{ name: string; attack: number; shield: number }>;
  断丝铭: Readonly<{ name: string; block: number; intents: readonly IntentType[] }>;
  镇魂纹: Readonly<{ name: string; charges: number; erosionReduction: number }>;
  回响铃: Readonly<{ name: string; secondHeroPassion: number }>;
  引灯匣: Readonly<{ name: string; firstBreakMp: number }>;
}>;
export const KEYWORD_GLOSSARY: Readonly<Record<Keyword, string>>;
export const SEAL_LABELS: Readonly<Record<SealType, '破' | '守' | '秘'>>;
export const AWAKENED_CARD_BY_HERO: Readonly<Record<HeroId, RegularCardId>>;
export const DEFAULT_FIXED_CARD_BY_HERO: Readonly<Record<HeroId, RegularCardId>>;
export const UNLOCK_CATALOG: Readonly<{
  variantCards: readonly Readonly<CardCopy & {
    heroId: HeroId; cardId: RegularCardId; name: string; cost: 3 | 6 | 9; unlockCondition: string;
    ranks: readonly [Readonly<CardEffects & CardCopy & { stars: 1 }>, Readonly<CardEffects & CardCopy & { stars: 2 }>];
  }>[];
  engravings: readonly Readonly<(typeof ENGRAVINGS)[EngravingId] & { unlockCondition: string; description: string }>[];
  duoSynergies: readonly Readonly<{
    name: string; party: readonly [HeroId, HeroId]; block?: number; frost?: number; damage?: number; heal?: number; mp?: number;
    cleanse?: Readonly<{ heroId: HeroId; amount: number }>;
    mechanicSummary?: string;
  }>[];
}>;
export const HEROES: Readonly<Record<HeroId, Hero>>;
export const ENEMIES: Readonly<Record<EnemyId, Enemy>>;
export const VANGUARDS: Readonly<Record<Exclude<EnemyId, 'street'>, Vanguard>>;
export const ENEMY_AFFIXES: Readonly<Record<AffixId, EnemyAffix>>;
export const ENEMY_COMPANIONS: Readonly<Record<CompanionKind, Readonly<{ name: string; hp: number; description: string }>>>;
export const ENEMY_PROFILES: Readonly<Record<EnemyId, EnemyProfile>>;
export const CARD_META: Readonly<Record<CardId, CardMeta>>;
export const TACTIC_CARDS: Readonly<Record<TacticCardId, Readonly<{
  name: string; cost: 0 | 2; swift: true; exhaust: true; effects: CardEffects;
}>>>;
export const BATTLE_FORMS: Readonly<{
  [Id in FormId]: Readonly<{ id: Id; heroId: HeroId; name: string; shortLabel: string; description: string }>;
}>;
export const EPIPHANY_BRANCHES: Readonly<Record<EpiphanyBranchId, Readonly<{
  title: string; description?: string; costReduction?: number; swift?: true;
}>>>;
export const EPIPHANY_BY_CARD: Readonly<Record<RegularCardId, Readonly<Record<EpiphanyBranchId, EpiphanyBranch>>>>;
export function resolveEnemyIdByName(name: string): EnemyId | null;
export function previewCardEffect(state: BattleState, card: CardChoice, options?: CardPreviewOptions): CardPreview;
export function previewTurnOutcome(state: BattleState, action?: BattleAction): TurnPreview;
export function createBattleState(setup: BattleSetup): BattleState;
export function getAvailableCards(state: BattleState, options?: CardAvailabilityOptions | Tuning): BattleCard[];
export function getEnemyIntents(state: BattleState): readonly Intent[];
export function getEnemyIntent(state: BattleState): (Intent & { erosion: number; focus: HeroId | null; interrupted: boolean }) | null;
export function resolveTurn(state: BattleState, action?: BattleAction): BattleState;
export function swapHandCard(state: BattleState, target: SwapTarget): BattleState;
export function chooseEpiphany(state: BattleState, heroId: HeroId, cardId: RegularCardId, branchId: EpiphanyBranchId): BattleState;
export function restoreCompactDeck(state: BattleState, token: string): boolean;
export function formatCompactCombatTag(state: BattleState): string;
export function compileTacticalPrompt(state: BattleState, action?: BattleAction): string;
export type RestCarry = Pick<BattleState, 'party' | 'hp' | 'mp' | 'erosionByHero'>;
export function applyStandardRest(carry: RestCarry): RestCarry;
interface AiOptions { epiphanyBranch?: EpiphanyBranchId; beamWidth?: number }
export function pickAiTurn(state: BattleState, emergency?: BattleAction, options?: AiOptions):
  { action: BattleAction; result: BattleState };
export function runAiBattle(options: BattleSetup & {
  unlockTurn?: number; maxTurns?: number; useCharmOnFatal?: boolean;
  useCharmOnCritical?: boolean; useMirrorOnCritical?: boolean;
} & AiOptions): {
  won: boolean; turns: number; state: BattleState; initialState: BattleState;
  history: { turn: number; action: BattleAction; state: BattleState }[];
};
