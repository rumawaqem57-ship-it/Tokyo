import {
  COMBAT_RULES as R, ENEMIES, ENGRAVINGS, HEROES,
  compileTacticalPrompt, createBattleState, formatCompactCombatTag, getAvailableCards, getEnemyIntent,
} from './combat-engine.generated.mjs';
import type { BattleAction, BattleCard, BattleState, EnemyId, EngravingId, HeroId } from './combat-engine.d.ts';
import type { StatData } from '../game/mvuState.ts';
import { canonicalHero } from '../playback/characters.ts';

const ENEMY_ALIASES: Record<EnemyId, string> = {
  street: '街头秽鬼', flower: '白桔梗花灵', platform: '末班报站灵',
  mirror: '镜廊替身', high: '高位狂化恶妖', hunter: '灰烬退魔师猎手',
};
const ENEMY_IDS = Object.keys(ENEMIES) as EnemyId[];

export const DEMO_PARTY: readonly HeroId[] = ['林栖', '谢霜序'];
export const DEMO_LOCATION = { path: '界境裂痕/白桔梗花境', displayName: '白桔梗花境', phase: '夜' } as const;
export const DEMO_LOCK_INTERACTION = '将信投进街尾邮筒';
export const DEMO_LOCK_CLUES = '已找到邮筒下的铁皮信盒、未寄出的信，以及花房里的母株。';

export function splitCombatIntent(value: string): { intent: string; tags: string[] } {
  const match = /(?:^|[\s|｜;；])态\s*[:：]\s*/.exec(value);
  if (!match) return { intent: value.trim(), tags: [] };
  const tags = value.slice(match.index + match[0].length).split(/[、，,；;｜|\n]+/)
    .map(tag => tag.trim()).filter(tag => tag && tag !== '无' && tag !== '非战斗');
  return { intent: value.slice(0, match.index).replace(/[\s|｜;；]+$/, '').trim(), tags: [...new Set(tags)] };
}

const CHINESE_DIGITS = '零一二三四五六七八九';
export function readTurn(text: string): number | undefined {
  const value = text.match(/第\s*(\d{1,5}|[一二三四五六七八九十两零]{1,3})\s*(?:回合|轮)/)?.[1];
  if (!value) return undefined;
  if (/^\d+$/.test(value)) return Number(value) || undefined;
  const number = value.replace(/两/g, '二');
  if (!number.includes('十')) return Math.max(1, CHINESE_DIGITS.indexOf(number));
  const [tens, ones] = number.split('十');
  return (tens ? CHINESE_DIGITS.indexOf(tens) : 1) * 10 + (ones ? CHINESE_DIGITS.indexOf(ones) : 0);
}

export function identifyEnemy(name: string): EnemyId | undefined {
  return ENEMY_IDS.find(id => name === ENEMIES[id].name || name.includes(ENEMY_ALIASES[id]));
}

export function readEngraving(weapon: string): EngravingId | null {
  const equipped = weapon.match(/(?:刻铭遗物(?:位)?|当前刻铭|已铭刻|已装备)[ \t]*[：:=]?[ \t]*[【「]?(破冰刃|断丝铭|镇魂纹)/)?.[1]
    ?? weapon.match(/^[^（(，。；\n]{0,30}[·【「](破冰刃|断丝铭|镇魂纹)(?:[】」]|$)/)?.[1];
  return equipped && Object.hasOwn(ENGRAVINGS, equipped) ? equipped as EngravingId : null;
}

function applyCompactTags(state: BattleState, tags: readonly string[]): void {
  for (const tag of tags) {
    if (tag === '福运') state.fortuneUntil = state.turn;
    else if (tag === '丝线') state.threadUntil = state.turn;
    else if (tag === '易伤') state.exposedUntil = state.turn;
    else if (tag === '蓄力') state.charged = true;
    else if (tag === '破防待回盾') state.shieldReturnTurn = state.turn + 1;
    else {
      const frost = /^寒霜\s*[×xX*]\s*(\d+)$/.exec(tag);
      if (frost) state.frost = Math.min(R.maxFrost, Number(frost[1]));
      const refill = /^破防(\d+)轮后回满盾$/.exec(tag);
      if (refill) state.shieldReturnTurn = state.turn + Number(refill[1]);
      const heroTag = /^(.*?)\s*(?:压迫\s*[×xX*]\s*(\d+)|(明镜已用))$/.exec(tag);
      const hero = heroTag ? canonicalHero(heroTag[1]) : undefined;
      if (heroTag && hero && state.party.includes(hero)) {
        if (heroTag[3]) state.mirrorUsedByHero[hero] = true;
        else state.pressureByHero[hero] = Math.min(R.maxPressure, Number(heroTag[2]));
      }
    }
  }
}

/** 将只读楼层面板还原为排轴快照。实时战斗仍由宿主推进。 */
export function battleStateFromStatData(data: StatData, trackedTurn?: number): BattleState | null {
  const battle = data.战局;
  const enemyId = identifyEnemy(battle.敌方名称);
  if (!battle.战斗中 || !enemyId || battle.在场搭档.length === 0) return null;

  const party = [...battle.在场搭档];
  const hunter = data.守境者;
  const lock = data.世界.当前委托.规则锁状态;
  const state = createBattleState({
    party, enemyId, hp: hunter.体力, mp: hunter.灵力,
    ruleLockActive: ENEMIES[enemyId].ruleLock && lock !== '已勘破' && lock !== '无需破锁',
    favorByHero: Object.fromEntries(party.map(id => [id, data.女主[id].好感度])),
    erosionByHero: Object.fromEntries(party.map(id => [id, data.女主[id].侵蚀度])),
    engraving: readEngraving(hunter.守境武装),
    charmCount: hunter.战利品与灵材['守境旧护符']?.数量 ?? 0,
  });
  const { intent, tags } = splitCombatIntent(battle.下回合意图);
  const intentIndex = ENEMIES[enemyId].intents.findIndex(entry => intent.includes(entry.name));
  state.turn = readTurn(intent) ?? trackedTurn ?? (intentIndex >= 0 ? intentIndex + 1 : 1);
  // 楼层灵力已经结算，保留合法的 0，不再套用引擎新开战时的提振。
  state.mp = hunter.灵力;
  state.mpFloorApplied = false;
  state.enemyHp = battle.敌方生命;
  state.enemyMaxHp = battle.敌方最大生命;
  state.enemyShield = battle.敌方护盾;
  state.enemyMaxShield = Math.max(state.enemyMaxShield, state.enemyShield);
  state.passionByHero = Object.fromEntries(party.map(id => [id, data.女主[id].激情]));
  if (state.enemyHp === 0 && state.enemyMaxHp > 0 && state.hp > 0) state.status = 'won';
  applyCompactTags(state, tags);
  return state;
}

export function availableCards(state: BattleState, tuning?: BattleAction['tuning']): BattleCard[] {
  return getAvailableCards(state, { tuning });
}

export function cardKey(card: BattleCard): string {
  return [card.heroId, card.cardId, card.stars ?? '仪式'].join('/');
}

export function hitsWeakness(state: BattleState, card: BattleCard): boolean {
  const weaknesses = ENEMIES[state.enemyId].weaknesses;
  return card.effects.attack > 0 && (weaknesses.includes(HEROES[card.heroId].weakness) ||
    (state.fortuneUntil >= state.turn && weaknesses.includes('福运')));
}

const ERRORS: Readonly<Record<string, string>> = {
  'Battle is already over': '战斗已经结束',
  'Use at most two action slots': '每轮最多使用两个行动槽',
  'Retreat is a standalone action': '划裂撤退须单独执行',
  'Not enough MP to retreat': '灵力不足，划裂撤退需要 15 灵',
  'Catalyze requires a filled slot': '请先把一张 1★ 牌排入槽位',
  'Catalyze requires a 1-star card': '催化合星只适用于 1★ 牌',
  'Tuning requires a present heroine': '守境律调需要选择在场搭档',
  'The same card name may only be used once per turn': '同轮同名牌限用一张',
  'Only one 2-star card may be used per turn': '全队每轮限用一张 2★ 牌',
  'Not enough MP to prepay the turn': '灵力不足，无法预付本轮消耗',
};

export function planTurn(state: BattleState, action: BattleAction) {
  const cards = availableCards(state, action.tuning);
  const placed = action.slots?.flatMap(choice => {
    if (!choice) return [];
    const card = cards.find(entry => entry.heroId === choice.heroId && entry.cardId === choice.cardId &&
      entry.stars === (choice.stars === undefined ? (entry.kind === 'ritual' ? null : 1) : choice.stars));
    return card ? [card] : [];
  }) ?? [];
  const cost = action.retreat ? R.retreatCost : placed.reduce((sum, card) => sum + card.cost, action.tuning ? R.tuningCost : 0);
  const synergy = placed.length === R.slots && new Set(placed.map(card => card.heroId)).size === R.slots ? R.synergyMp : 0;
  let prompt: string | null = null;
  let error: string | null = null;
  try {
    prompt = compileTacticalPrompt(state, action);
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : '';
    const slot = /^Card unavailable in slot (\d+)$/.exec(message)?.[1];
    error = slot ? '槽' + slot + '的牌本轮不可用' : ERRORS[message] ?? '当前排轴无法结算';
  }
  return { cost, remaining: Math.max(0, state.mp - cost), synergy, prompt, error };
}

export function makeDemoBattle(data: StatData, ruleLockActive = true): BattleState {
  return createBattleState({
    party: [...DEMO_PARTY], enemyId: 'flower',
    hp: data.守境者.体力, mp: data.守境者.灵力, ruleLockActive,
    favorByHero: Object.fromEntries(DEMO_PARTY.map(id => [id, data.女主[id].好感度])),
    erosionByHero: Object.fromEntries(DEMO_PARTY.map(id => [id, data.女主[id].侵蚀度])),
    charmCount: data.守境者.战利品与灵材['守境旧护符']?.数量 ?? 0,
  });
}

export function demoStatData(defaults: StatData, state: BattleState): StatData {
  const enemy = ENEMIES[state.enemyId];
  const intent = getEnemyIntent(state);
  const loot = { ...defaults.守境者.战利品与灵材 };
  if (state.charmCount > 0 && loot.守境旧护符) loot.守境旧护符 = { ...loot.守境旧护符, 数量: state.charmCount };
  else delete loot.守境旧护符;

  const heroes = { ...defaults.女主 };
  for (const id of state.party) {
    heroes[id] = {
      ...heroes[id], 侵蚀度: state.erosionByHero[id] ?? heroes[id].侵蚀度,
      激情: state.passionByHero[id] ?? 0,
      当前状态: state.status === 'active' ? '白桔梗花境演练中' : '演练结束',
    };
  }
  return {
    世界: {
      ...defaults.世界,
      当前地点: state.status === 'active' ? DEMO_LOCATION.path : defaults.世界.当前地点,
      当前委托: {
        ...defaults.世界.当前委托,
        怪异阶级: state.status === 'won' ? '已讨伐' : '规则怪谈',
        规则锁状态: state.ruleLockActive ? '线索收集中' : '已勘破',
        核心规则与弱点: DEMO_LOCK_CLUES,
        进度: state.status === 'active' ? DEMO_LOCK_INTERACTION + '可破锁' :
          ({ won: '讨伐完成', retreated: '已划裂撤离', lost: '体力耗尽' } as const)[state.status],
      },
    },
    战局: {
      战斗中: state.status === 'active', 敌方名称: enemy.name, 敌方生命: state.enemyHp,
      敌方最大生命: state.enemyMaxHp, 敌方护盾: state.enemyShield,
      敌方弱点: enemy.weaknesses.join(' / '), 在场搭档: state.party,
      下回合意图: intent ? '第' + state.turn + '轮 · ' + intent.name + '（' + intent.damage + '伤' +
        (intent.shield ? ' / 回' + intent.shield + '盾' : '') + '）｜' + formatCompactCombatTag(state) : '非战斗状态',
    },
    守境者: { ...defaults.守境者, 体力: state.hp, 灵力: state.mp, 战利品与灵材: loot },
    女主: heroes,
  };
}
