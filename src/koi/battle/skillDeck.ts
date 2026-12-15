import {
  CARD_META, COMBAT_RULES as R, ENEMIES, ENEMY_PROFILES, ENGRAVINGS,
  createBattleState, formatCompactCombatTag, getAvailableCards, getEnemyIntent,
  previewCardEffect, previewTurnOutcome, resolveEnemyIdByName,
} from './combat-engine.generated.mjs';
import type { BattleAction, BattleCard, BattleState, CardPreview, CardPreviewOptions, EnemyId, EngravingId, HeroId } from './combat-engine.d.ts';
import type { StatData } from '../game/mvuState.ts';
import { canonicalHero } from '../playback/characters.ts';

export const DEMO_PARTY: readonly HeroId[] = ['林栖', '谢霜序'];
export const DEMO_LOCATION = { path: '界境裂痕/白桔梗花境', displayName: '白桔梗花境', phase: '夜' } as const;
const DEMO_PARTIES: Readonly<Record<EnemyId, readonly HeroId[]>> = {
  street: ['林栖', '姜眠'],
  flower: DEMO_PARTY,
  platform: ['谢霜序', '姜眠'],
  mirror: ['温绫', '林栖'],
  high: ['江晚照', '谢霜序'],
  hunter: ['姜眠', '温绫', '江晚照'],
};
export const DEMO_LOCK_INTERACTION = '将信投进街尾邮筒';
export const DEMO_LOCK_CLUES = '已找到邮筒下的铁皮信盒、未寄出的信，以及花房里的母株。';

const COMBAT_TAG = /^(?:福运|丝线|易伤|蓄力|破防待回盾|破防\d+轮后回满盾|寒霜\s*[×xX*]\s*\d+)$/;
const HERO_COMBAT_TAG = /^(.*?)\s*(明镜已用|逼近临界)$/;

export function splitCombatIntent(value: string): { intent: string; tags: string[] } {
  const match = /(?:^|[\s|｜;；])态\s*[:：]\s*/.exec(value);
  if (!match) return { intent: value.trim(), tags: [] };
  const tags = value.slice(match.index + match[0].length).split(/[、，,；;｜|\n]+/)
    .map(tag => tag.trim()).filter(tag => {
      const heroine = HERO_COMBAT_TAG.exec(tag)?.[1];
      return COMBAT_TAG.test(tag) || Boolean(heroine && canonicalHero(heroine));
    });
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
  return resolveEnemyIdByName(name) ?? undefined;
}

export function readEngraving(weapon: string): EngravingId | null {
  const names = Object.keys(ENGRAVINGS).join('|');
  const equipped = weapon.match(new RegExp(`(?:刻铭遗物(?:位)?|当前刻铭|已铭刻|已装备)[ \\t]*[：:=]?[ \\t]*[【「]?(${names})`))?.[1]
    ?? weapon.match(new RegExp(`^[^（(，。；\\n]{0,30}[·【「](${names})(?:[】」]|$)`))?.[1];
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
      const heroTag = /^(.*?)\s*明镜已用$/.exec(tag);
      const hero = heroTag ? canonicalHero(heroTag[1]) : undefined;
      if (hero && state.party.includes(hero)) state.mirrorUsedByHero[hero] = true;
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

const ERRORS: Readonly<Record<string, string>> = {
  'Battle is already over': '战斗已经结束',
  'Use at most two action slots': '每轮最多打出两张牌',
  'Retreat is a standalone action': '划裂撤退须单独执行',
  'Not enough MP to retreat': '灵力不足，划裂撤退需要 15 灵',
  'Catalyze requires a filled slot': '催化需要打出一张 1★ 牌',
  'Catalyze requires a 1-star card': '催化合星只适用于 1★ 牌',
  'Tuning requires a present heroine': '守境律调需要选择在场搭档',
  'The same card name may only be used once per turn': '同轮同名牌限用一张',
  'Only one 2-star card may be used per turn': '全队每轮限用一张 2★ 牌',
  'Not enough MP to prepay the turn': '灵力不足，无法预付本轮消耗',
};

function describePlanError(message: string | null) {
  if (!message) return null;
  if (/^Card unavailable in slot \d+$/.test(message)) return '这张牌本轮不可用';
  return ERRORS[message] ?? '本轮行动无法结算';
}

export function tacticalPromptForDisplay(prompt: string): string {
  return prompt.split('\n')
    .filter(line => !/^【本回合战术排轴】|^- 槽[12]：空$|^请按 V4\.[45]/.test(line))
    .map(line => line.replace(/^- 槽([12])/, '- 第 $1 张')
      .replace('2槽触发双尾追击', '第二张触发双尾追击')
      .replace('两槽均完成', '两张牌均打出')
      .replace('牌槽外应急', '应急行动'))
    .join('\n');
}

export function planTurn(state: BattleState, action: BattleAction) {
  const outcome = previewTurnOutcome(state, action);
  return {
    outcome,
    cost: outcome.mpCost,
    remaining: Math.max(0, state.mp - outcome.mpCost),
    synergy: outcome.willTriggerSynergy ? R.synergyMp : 0,
    prompt: outcome.valid ? outcome.promptText : null,
    error: describePlanError(outcome.error),
  };
}

/** 判断当前单槽已排牌后，是否还能往空槽合法打出第二张牌（用于决定是否直接自动出击）。 */
export function hasPlayableFollowup(state: BattleState, action: BattleAction): boolean {
  const slots = action.slots ?? [null, null];
  const emptyIndex: 0 | 1 | -1 = slots[0] == null ? 0 : slots[1] == null ? 1 : -1;
  if (emptyIndex === -1) return false;
  const pool = availableCards(state, action.tuning);
  return pool.some(card => {
    const nextSlots = [
      emptyIndex === 0 ? card : (slots[0] ?? null),
      emptyIndex === 1 ? card : (slots[1] ?? null),
    ];
    return previewTurnOutcome(state, { ...action, slots: nextSlots }).valid;
  });
}

export function previewHandCard(state: BattleState, card: BattleCard, options: CardPreviewOptions): {
  preview: CardPreview | null; error: string | null;
  shortLines: CardPreview['shortLines']; keywords: CardPreview['keywords'];
} {
  const meta = CARD_META[card.cardId];
  let preview: CardPreview | null = null;
  let error: string | null = null;
  try {
    preview = previewCardEffect(state, card, options);
  } catch (cause) {
    if (!(cause instanceof RangeError)) throw cause;
    error = describePlanError(cause.message);
    if (cause.message === 'Not enough MP to prepay the turn') {
      preview = previewCardEffect({ ...state, mp: R.maxMp }, card, options);
    } else if (options.priorSlots?.some(Boolean)) {
      const { slotIndex, tuning } = options;
      const singleTuning = tuning?.type === 'catalyze' && tuning.slotIndex !== slotIndex ? null : tuning;
      return {
        ...previewHandCard(state, card, { ...options, priorSlots: [], tuning: singleTuning }),
        error,
      };
    }
  }
  return {
    preview, error,
    shortLines: preview?.shortLines ?? meta.shortLines,
    keywords: preview?.keywords ?? meta.keywords,
  };
}

export function makeDemoBattle(data: StatData, ruleLockActive?: boolean, enemyId: EnemyId = 'flower'): BattleState {
  const party = [...DEMO_PARTIES[enemyId]];
  return createBattleState({
    party, enemyId,
    hp: data.守境者.体力, mp: data.守境者.灵力, ruleLockActive,
    favorByHero: Object.fromEntries(party.map(id => [id, data.女主[id].好感度])),
    erosionByHero: Object.fromEntries(party.map(id => [id, data.女主[id].侵蚀度])),
    charmCount: data.守境者.战利品与灵材['守境旧护符']?.数量 ?? 0,
  });
}

export function demoStatData(defaults: StatData, state: BattleState): StatData {
  const enemy = ENEMIES[state.enemyId];
  const profile = ENEMY_PROFILES[state.enemyId];
  const intent = getEnemyIntent(state);
  const loot = { ...defaults.守境者.战利品与灵材 };
  if (state.charmCount > 0 && loot.守境旧护符) loot.守境旧护符 = { ...loot.守境旧护符, 数量: state.charmCount };
  else delete loot.守境旧护符;

  const heroes = { ...defaults.女主 };
  for (const id of state.party) {
    heroes[id] = {
      ...heroes[id], 侵蚀度: state.erosionByHero[id] ?? heroes[id].侵蚀度,
      激情: state.passionByHero[id] ?? 0,
      当前状态: state.status === 'active' ? profile.shortName + '演练中' : '演练结束',
    };
  }
  return {
    世界: {
      ...defaults.世界,
      当前地点: state.status === 'active' ? DEMO_LOCATION.path : defaults.世界.当前地点,
      当前委托: {
        ...defaults.世界.当前委托,
        怪异阶级: state.status === 'won' ? '已讨伐' : profile.tier,
        规则锁状态: state.ruleLockActive ? '线索收集中' : enemy.ruleLock ? '已勘破' : '无需破锁',
        核心规则与弱点: state.enemyId === 'flower' ? DEMO_LOCK_CLUES : profile.traitSummary,
        进度: state.status === 'active' ? (state.ruleLockActive && state.enemyId === 'flower' ? DEMO_LOCK_INTERACTION + '可破锁' : '演练中') :
          ({ won: '讨伐完成', retreated: '已划裂撤离', lost: '体力耗尽' } as const)[state.status],
      },
    },
    战局: {
      战斗中: state.status === 'active', 敌方名称: profile.shortName, 敌方生命: state.enemyHp,
      敌方最大生命: state.enemyMaxHp, 敌方护盾: state.enemyShield,
      敌方弱点: enemy.weaknesses.join(' / '), 在场搭档: state.party,
      下回合意图: intent ? '第' + state.turn + '轮 · ' + intent.name + '（' + intent.damage + '伤' +
        (intent.shield ? ' / 回' + intent.shield + '盾' : '') + '）｜' + formatCompactCombatTag(state) : '非战斗状态',
    },
    守境者: { ...defaults.守境者, 体力: state.hp, 灵力: state.mp, 战利品与灵材: loot },
    女主: heroes,
  };
}
