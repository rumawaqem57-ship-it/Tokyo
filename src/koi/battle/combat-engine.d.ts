import type { HeroId } from '../playback/characters';

export type { HeroId };
export type EnemyId = 'street' | 'flower' | 'platform' | 'mirror' | 'high' | 'hunter';
export type EngravingId = '破冰刃' | '断丝铭' | '镇魂纹';
export type HeroMap<T> = Partial<Record<HeroId, T>>;
export type BattleStatus = 'active' | 'lost' | 'won' | 'retreated';
export type IntentType = 'attack' | 'restore' | 'charge' | 'release' | 'device';
export type Intent = {
  name: string; type: IntentType; damage: number; shield?: number; erosion?: number;
  uncharged?: { damage: number; erosion: number }; pressure?: boolean;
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
  readonly devicePressureThreshold?: number;
  readonly intents: readonly Intent[];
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
  readonly clearPressure?: boolean;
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
  pressureByHero: HeroMap<number>;
  mirrorUsedByHero: HeroMap<boolean>;
  engraving: EngravingId | null;
  wardCharges: number;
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
}
type RuleKey =
  | 'maxHp' | 'maxMp' | 'openingMpFloor' | 'roundMp' | 'slots' | 'maxMergedCards'
  | 'normalCost' | 'mergedCost' | 'ritualCost' | 'tuningCost' | 'retreatCost' | 'synergyMp' | 'maxPassion'
  | 'damageDivisor' | 'shieldPenalty' | 'exposedBonus' | 'weaknessDamage' | 'weaknessShield'
  | 'fortuneDamage' | 'fortuneShield' | 'maxFrost' | 'frostDamage' | 'shieldReturnDelay' | 'maxPressure'
  | 'pressureErosion' | 'purifyErosion' | 'criticalErosion' | 'erosionWarning' | 'charmErosion'
  | 'mirrorFavor' | 'mirrorErosion' | 'rampageErosion' | 'rampageHp' | 'rampageMp';
export const COMBAT_RULES: Readonly<Record<RuleKey, number> & {
  rest: Readonly<{ mp: number; erosion: number }>;
  upgradedRest: Readonly<{ mp: number; erosion: number }>;
}>;
export const TUNING_ACTIONS: Readonly<Record<Tuning['type'], Readonly<{ name: string; cost: number }>>>;
export const ENGRAVINGS: Readonly<{
  破冰刃: Readonly<{ name: string; attack: number; shield: number }>;
  断丝铭: Readonly<{ name: string; block: number; intents: readonly IntentType[] }>;
  镇魂纹: Readonly<{ name: string; charges: number; erosionReduction: number }>;
}>;
export const HEROES: Readonly<Record<HeroId, Hero>>;
export const ENEMIES: Readonly<Record<EnemyId, Enemy>>;
export function createBattleState(setup: BattleSetup): BattleState;
export function getAvailableCards(state: BattleState, options?: { tuning?: Tuning | null }): BattleCard[];
export function getEnemyIntent(state: BattleState): (Intent & { erosion: number; focus: HeroId | null }) | null;
export function resolveTurn(state: BattleState, action?: BattleAction): BattleState;
export function formatCompactCombatTag(state: BattleState): string;
export function compileTacticalPrompt(state: BattleState, action?: BattleAction): string;
export type RestCarry = Pick<BattleState, 'party' | 'hp' | 'mp' | 'erosionByHero'>;
export function applyStandardRest(carry: RestCarry, options?: { upgraded?: boolean }): RestCarry;
export function runAiBattle(options: BattleSetup & {
  unlockTurn?: number; maxTurns?: number; useCharmOnFatal?: boolean;
  useCharmOnCritical?: boolean; useMirrorOnCritical?: boolean;
}): { won: boolean; turns: number; state: BattleState; history: { turn: number; action: BattleAction; state: BattleState }[] };
