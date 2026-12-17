import type { HeroId } from '../playback/characters';

export type { HeroId };
export type EnemyId = 'street' | 'flower' | 'platform' | 'mirror' | 'high' | 'hunter';
export type EngravingId = '破冰刃' | '断丝铭' | '镇魂纹' | '回响铃' | '引灯匣';
export type HeroMap<T> = Partial<Record<HeroId, T>>;
export type SealType = 'break' | 'guard' | 'arcane';
export type FusionCardId = 'starBreak' | 'starGuard' | 'starArcane';
export interface FusedCardEntry {
  readonly heroId: HeroId;
  readonly cardId: FusionCardId;
}
export type RegularCardId =
  | 'warmTea' | 'goldenWard' | 'bellPrayer' | 'wardBanner' | 'fortuneLantern'
  | 'frostTouch' | 'frostWard' | 'frostSpike' | 'shatterLance' | 'frostMirror'
  | 'darkThread' | 'silkCounter' | 'silkLure' | 'webConstrict' | 'shadowBind'
  | 'shadowStep' | 'twinClaw' | 'disarm' | 'phantomFlurry' | 'afterimageClaw'
  | 'quellFlame' | 'bloodBlade' | 'ogreMight' | 'heavyCleave' | 'bloodPactBlade';
export type RitualCardId = 'fortuneRitual' | 'blizzard' | 'webRitual' | 'twinSoul' | 'hannyaRitual';
type GeneratedCardId = 'luckySlip' | 'catClaw';
export type EphemeralCardId = GeneratedCardId | FusionCardId | 'erosionSpike';
export type CardId = RegularCardId | RitualCardId | EphemeralCardId;
export type CardKind = 'normal' | 'ritual' | 'ephemeral';
export type CardCost = 0 | 1 | 3 | 4 | 6 | 7 | 9 | 12;
export type DeckByHero = HeroMap<readonly [RegularCardId, RegularCardId, RegularCardId, RegularCardId]>;
export type SlotIndex = 0 | 1 | 2 | 3;
export type MimicTag = 'shield' | 'erosion';
export type DeviceMode = 'lock' | 'erosion';
export type BattleStatus = 'active' | 'lost' | 'won' | 'retreated';
export type IntentType = 'attack' | 'restore' | 'charge' | 'release' | 'device';
export type Intent = {
  name: string; type: IntentType; damage: number; shield?: number; erosion?: number;
  uncharged?: { damage: number; erosion: number };
};
export interface Enemy {
  readonly name: string;
  readonly worldbookNumber: number;
  readonly hp: number;
  readonly shield: number;
  readonly soloHp: number;
  readonly soloShield: number;
  readonly weaknesses: readonly string[];
  readonly ruleLock: boolean;
  readonly lockedShieldRegen?: number;
  readonly reflection?: { threshold: number; damage: number };
  readonly taboo?: { name: string; damage: number; erosion: number; target?: HeroId; restoreAll?: boolean };
  readonly periodicDamage?: { firstTurn: number; every: number; damage: number };
  readonly intents: readonly Intent[];
}
export interface EnemyProfile {
  readonly id: EnemyId;
  readonly name: string;
  readonly shortName: string;
  readonly aliases: readonly string[];
  readonly tier: '街头秽鬼' | '规则怪谈' | '高位恶妖' | '灰烬退魔师';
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
  readonly heroId: HeroId;
  readonly cardId: string;
  readonly stars?: 1 | 2 | null;
}
interface CardFace extends CardChoice {
  readonly cardId: CardId;
  readonly name: string;
  readonly category: CardCategory;
  readonly emblem: CardEmblem;
  readonly tagLine: string;
  readonly seal: SealType | null;
}
export type BattleCard = CardFace & {
  readonly effects: CardEffects;
  readonly awakened?: true;
  readonly fusion?: true;
  readonly corrupted?: true;
} & (
  | { readonly kind: 'normal'; readonly cardId: RegularCardId; readonly stars: 1; readonly cost: 3 | 6 | 9 }
  | { readonly kind: 'normal'; readonly cardId: RegularCardId; readonly stars: 2; readonly cost: 1 | 4 | 7;
      readonly awakened: true }
  | { readonly kind: 'ritual'; readonly cardId: RitualCardId; readonly stars: null; readonly cost: 12 }
  | ({ readonly kind: 'ephemeral'; readonly cost: 0; readonly copies: number } & (
      | { readonly cardId: GeneratedCardId; readonly stars: null }
      | { readonly cardId: FusionCardId; readonly stars: 2; readonly fusion: true }
      | { readonly cardId: 'erosionSpike'; readonly stars: null; readonly corrupted: true }
    ))
);
export type CardCategory = 'attack' | 'skill' | 'ritual';
export type CardEmblem = 'fortune' | 'frost' | 'silk' | 'speed' | 'hannya';
export type Keyword = '福运' | '吉签' | '寒霜' | '冻结' | '丝缚' | '易伤' | '连击' | '尾击' | '多段' | '虚弱' | '狂蚀' | '破防'
  | '协力' | '催化' | '真名仪式' | '三印合星' | '三才协力' | '浊念蚀牌' | '明镜灵光';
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
  description(effects: CardEffects, preview?: CardPreview): string;
}
export type CardMeta = CardMetaBase & (
  | { readonly kind: CardKind; readonly heroId: HeroId; readonly emblem: CardEmblem }
  | { readonly kind: 'ephemeral'; readonly heroId: null; readonly emblem: null }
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
}
export interface CardAvailabilityOptions extends Omit<BattleAction, 'slots' | 'retreat'> {
  priorSlots?: readonly (CardChoice | null)[];
}
export interface CardPreviewOptions extends CardAvailabilityOptions {
  slotIndex?: SlotIndex;
}
export interface CardPreview extends CardFace, CardCopy {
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
  heroId: HeroId; cardId: CardId; slotIndex: SlotIndex; stars: 1 | 2 | null; combo: number;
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
  | { type: 'deviceDamaged'; deviceHp: number }
  | { type: 'deviceBroken'; stunnedUntil: number }
  | { type: 'deviceDeployed'; intent: string; deviceHp: 2; lockedCard: RegularCardId | null }
  | { type: 'reflection'; damage: number }
  | { type: 'taboo'; name: string; damage: number }
  | { type: 'synergy'; mp: 2 }
  | { type: 'duoSynergy'; name: string; block: number; frost: number; heal: number;
    mp: number; damage: number; cleanse: number }
  | { type: 'engraving'; engraving: '引灯匣'; mp: number }
  | { type: 'engraving'; engraving: '回响铃'; heroId: HeroId; passion: number }
  | { type: 'unlockLock' | 'retreat' }
>;
export interface BattleState {
  party: HeroId[];
  deckByHero?: DeckByHero;
  enemyId: EnemyId;
  enemyHp: number;
  enemyMaxHp: number;
  enemyShield: number;
  enemyMaxShield: number;
  ruleLockActive: boolean;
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
  enemyId: EnemyId;
  hp?: number;
  mp?: number;
  erosionByHero?: HeroMap<number>;
  favorByHero?: HeroMap<number>;
  ruleLockActive?: boolean;
  engraving?: EngravingId | null;
  charmCount?: number;
  unlockedSynergies?: readonly string[];
}
type RuleKey =
  | 'maxHp' | 'maxMp' | 'openingMpFloor' | 'roundMp' | 'slots' | 'maxMergedCards'
  | 'ritualCost' | 'tuningCost' | 'retreatCost' | 'synergyMp' | 'maxPassion'
  | 'damageDivisor' | 'shieldPenalty' | 'breakBonus' | 'exposedBonus' | 'weaknessDamage' | 'weaknessShield'
  | 'fortuneDamage' | 'fortuneShield' | 'maxFrost' | 'freezeThreshold' | 'frostDamage' | 'shieldReturnDelay'
  | 'shadowShellLayers' | 'deviceMaxHp' | 'phaseTwoHpFraction'
  | 'purifyErosion' | 'criticalErosion' | 'erosionWarning' | 'charmErosion'
  | 'mirrorFavor' | 'mirrorErosion' | 'rampageErosion' | 'rampageHp' | 'rampageMp'
  | 'awakeningSafeErosion' | 'awakeningDiscount' | 'awakeningMp' | 'awakeningPassion'
  | 'strainCardHpCost' | 'strainCardCleanse' | 'strainCardAttack' | 'strainCardShield';
export const COMBAT_RULES: Readonly<Record<RuleKey, number> & {
  rest: Readonly<{ mp: number; erosion: number }>;
}>;
export const TUNING_ACTIONS: Readonly<Record<Tuning['type'], Readonly<{ name: string; cost: number }>>>;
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
export const UNLOCK_CATALOG: Readonly<{
  variantCards: readonly Readonly<CardCopy & {
    heroId: HeroId; cardId: RegularCardId; name: string; cost: 3 | 6 | 9; unlockCondition: string;
    ranks: readonly [Readonly<CardEffects & CardCopy & { stars: 1 }>, Readonly<CardEffects & CardCopy & { stars: 2 }>];
  }>[];
  engravings: readonly Readonly<(typeof ENGRAVINGS)[EngravingId] & { unlockCondition: string; description: string }>[];
  duoSynergies: readonly Readonly<{
    name: string; party: readonly [HeroId, HeroId]; block?: number; frost?: number; damage?: number; heal?: number; mp?: number;
    cleanse?: Readonly<{ heroId: HeroId; amount: number }>;
  }>[];
}>;
export const HEROES: Readonly<Record<HeroId, Hero>>;
export const ENEMIES: Readonly<Record<EnemyId, Enemy>>;
export const ENEMY_PROFILES: Readonly<Record<EnemyId, EnemyProfile>>;
export const CARD_META: Readonly<Record<CardId, CardMeta>>;
export function resolveEnemyIdByName(name: string): EnemyId | null;
export function previewCardEffect(state: BattleState, card: CardChoice, options?: CardPreviewOptions): CardPreview;
export function previewTurnOutcome(state: BattleState, action?: BattleAction): TurnPreview;
export function createBattleState(setup: BattleSetup): BattleState;
export function getAvailableCards(state: BattleState, options?: CardAvailabilityOptions | Tuning): BattleCard[];
export function getEnemyIntent(state: BattleState): (Intent & { erosion: number; focus: HeroId | null; interrupted: boolean }) | null;
export function resolveTurn(state: BattleState, action?: BattleAction): BattleState;
export function formatCompactCombatTag(state: BattleState): string;
export function compileTacticalPrompt(state: BattleState, action?: BattleAction): string;
export type RestCarry = Pick<BattleState, 'party' | 'hp' | 'mp' | 'erosionByHero'>;
export function applyStandardRest(carry: RestCarry): RestCarry;
export function runAiBattle(options: BattleSetup & {
  unlockTurn?: number; maxTurns?: number; useCharmOnFatal?: boolean;
  useCharmOnCritical?: boolean; useMirrorOnCritical?: boolean;
}): { won: boolean; turns: number; state: BattleState; history: { turn: number; action: BattleAction; state: BattleState }[] };
