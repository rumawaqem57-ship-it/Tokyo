import type { HeroId } from '../playback/characters';

export type { HeroId };
export type EnemyId = 'street' | 'flower' | 'platform' | 'mirror' | 'high' | 'hunter';
export type EngravingId = '破冰刃' | '断丝铭' | '镇魂纹' | '回响铃' | '引灯匣';
export type HeroMap<T> = Partial<Record<HeroId, T>>;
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
  readonly weak?: boolean;
  readonly detonate?: boolean;
  readonly trap?: number;
  readonly exposed?: number;
  readonly thread?: number;
  readonly multiHit?: boolean;
  readonly pursuit?: Readonly<{ attack: number; shield: number }>;
  readonly deviceErosionReduction?: number;
  readonly executeBonus?: number;
}
export interface Hero {
  readonly name: string;
  readonly weakness: string;
  readonly favor: number;
  readonly erosion: number;
  readonly cards: Readonly<Record<string, { readonly name: string; readonly ranks: readonly [CardEffects, CardEffects] }>>;
  readonly ritual: { readonly id: string; readonly name: string; readonly effects: CardEffects };
}
export interface CardChoice {
  readonly heroId: HeroId;
  readonly cardId: string;
  readonly stars?: 1 | 2 | null;
}
export interface BattleCard extends CardChoice {
  readonly name: string;
  readonly stars: 1 | 2 | null;
  readonly kind: 'normal' | 'ritual';
  readonly cost: number;
  readonly effects: CardEffects;
  readonly category: CardCategory;
  readonly emblem: CardEmblem;
  readonly tagLine: string;
}
export type CardCategory = 'attack' | 'skill' | 'ritual';
export type CardEmblem = 'fortune' | 'frost' | 'silk' | 'speed' | 'hannya';
export type Keyword = '福运' | '寒霜' | '丝缚' | '易伤' | '尾击' | '多段' | '虚弱' | '狂蚀' | '破防' | '协力' | '催化' | '真名仪式';
interface CardCopy {
  readonly shortLines: readonly string[];
  readonly keywords: readonly Keyword[];
}
export interface CardMeta extends Pick<BattleCard, 'cardId' | 'heroId' | 'name' | 'category' | 'emblem' | 'tagLine'>, CardCopy {
  readonly subtype?: string;
  description(effects: CardEffects, preview?: CardPreview): string;
}
export type Tuning =
  | { type: 'catalyze'; slotIndex: 0 | 1 }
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
export interface CardPreviewOptions extends Omit<BattleAction, 'slots' | 'retreat'> {
  slotIndex?: 0 | 1;
  priorSlots?: readonly (CardChoice | null)[];
}
export interface CardPreview extends Omit<BattleCard, 'cost' | 'effects'>, CardCopy {
  readonly effectiveStars: 1 | 2 | null;
  readonly cardCost: number;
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
  readonly willBreakShield: boolean;
  readonly willDefeatEnemy: boolean;
  readonly willTriggerSynergy: boolean;
  readonly totalBlock: number;
  readonly projectedPlayerHpAfter: number;
  readonly perSlot: readonly [CardPreview | null, CardPreview | null];
  readonly promptText: string;
  readonly result: BattleState | null;
}
export interface BattleEvent {
  readonly type: string;
  readonly [key: string]: unknown;
}
export interface BattleState {
  party: HeroId[];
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
  engraving: EngravingId | null;
  wardCharges: number;
  breakRewardUsed: boolean;
  unlockedSynergies: string[];
  charmCount: number;
  turn: number;
  status: BattleStatus;
  frost: number;
  fortuneUntil: number;
  threadUntil: number;
  exposedUntil: number;
  shieldReturnTurn: number;
  charged: boolean;
  events: BattleEvent[];
}
export interface BattleSetup {
  party: HeroId[];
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
  | 'normalCost' | 'catalyzeTotalCost' | 'mergedCost' | 'ritualCost' | 'tuningCost' | 'retreatCost' | 'synergyMp' | 'maxPassion'
  | 'damageDivisor' | 'shieldPenalty' | 'exposedBonus' | 'weaknessDamage' | 'weaknessShield'
  | 'fortuneDamage' | 'fortuneShield' | 'maxFrost' | 'frostDamage' | 'shieldReturnDelay'
  | 'purifyErosion' | 'criticalErosion' | 'erosionWarning' | 'charmErosion'
  | 'mirrorFavor' | 'mirrorErosion' | 'rampageErosion' | 'rampageHp' | 'rampageMp';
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
export const UNLOCK_CATALOG: Readonly<{
  variantCards: readonly Readonly<CardCopy & {
    heroId: HeroId; cardId: string; name: string; unlockCondition: string;
    ranks: readonly Readonly<CardEffects & CardCopy & { stars: 1 | 2 }>[];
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
export const CARD_META: Readonly<Record<string, CardMeta>>;
export function resolveEnemyIdByName(name: string): EnemyId | null;
export function previewCardEffect(state: BattleState, card: CardChoice, options?: CardPreviewOptions): CardPreview;
export function previewTurnOutcome(state: BattleState, action?: BattleAction): TurnPreview;
export function createBattleState(setup: BattleSetup): BattleState;
export function getAvailableCards(state: BattleState, options?: { tuning?: Tuning | null }): BattleCard[];
export function getEnemyIntent(state: BattleState): (Intent & { erosion: number; focus: HeroId | null }) | null;
export function resolveTurn(state: BattleState, action?: BattleAction): BattleState;
export function formatCompactCombatTag(state: BattleState): string;
export function compileTacticalPrompt(state: BattleState, action?: BattleAction): string;
export type RestCarry = Pick<BattleState, 'party' | 'hp' | 'mp' | 'erosionByHero'>;
export function applyStandardRest(carry: RestCarry): RestCarry;
export function runAiBattle(options: BattleSetup & {
  unlockTurn?: number; maxTurns?: number; useCharmOnFatal?: boolean;
  useCharmOnCritical?: boolean; useMirrorOnCritical?: boolean;
}): { won: boolean; turns: number; state: BattleState; history: { turn: number; action: BattleAction; state: BattleState }[] };
