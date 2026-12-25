import {
  AWAKENED_CARD_BY_HERO, BATTLE_FORMS, CARD_META, COMBAT_RULES as R, ENEMIES, ENEMY_AFFIXES, ENEMY_COMPANIONS, ENEMY_PROFILES, ENGRAVINGS, TACTIC_CARDS, VANGUARDS,
  createBattleState, formatCompactCombatTag, getAvailableCards, getEnemyIntent, getEnemyIntents,
  previewCardEffect, previewTurnOutcome, resolveEnemyIdByName, restoreCompactDeck,
} from './combat-engine.generated.mjs';
import type {
  AffixId, BattleAction, BattleCard, BattleSetup, BattleState, CompanionKind, CardAvailabilityOptions, CardChoice, CardId, CardPreview,
  CardPreviewOptions, EnemyId, EngravingId, EpiphanyBranchId, HeroId, RegularCardId,
} from './combat-engine.d.ts';
import { normalizeThreatClass, type StatData } from '../game/mvuState.ts';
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
export const DEMO_LOCK_CLUES = '已查清邮筒下的铁皮信盒、未寄旧信与花房母株三考线索。';

const COMBAT_TAG = /^(?:福运|丝线|易伤(?:×\d+)?|蓄力|破防待回盾|破防\d+轮后回满盾|寒霜\s*[×xX*]\s*\d+|冻结|冻裂待引爆|影壳×\d+|花雾|凋萎|释放被打断|拟态回盾|拟态侵蚀|镜记回盾|镜记侵蚀|(?:封妖铁索|引浊钉桩)×\d+|封牌 \w+|二阶段)$/;
const HERO_COMBAT_TAG = /^(.*?)\s*(明镜已用|逼近临界|蚀化|灵光(?::\w+)?)$/;
const LEGACY_TAG = /^(?:灵印 [破守秘]{1,2}|合星 .+?:\w+)$/;
const ENEMY_ACTION_TAG = /^敌动 (\d)\/(\d)$/;
const BREAKDOWN_TAG = /^崩溃 (.+?)\(剩([12])\)$/;
const EPIPHANY_TAG = /^灵光 ([^:]+):(swift|power|guard)$/;
const FORM_TAG = /^形态 (.+)$/;
const DECK_TAG = /^牌序 ([\w-]{1,8192})$/;
const TACTIC_TAG = /^策令 (.+)$/;
const WAVE_TAG = /^波次 ([12])\/2$/;
const COMPANION_TAG = /^伴生 ([^×]+)×(\d+)$/;
const AFFIX_TAG = /^词条 (.+)$/;

export function splitCombatIntent(value: string): { intent: string; tags: string[] } {
  const match = /(?:^|[\s|｜;；])态\s*[:：]\s*/.exec(value);
  if (!match) return { intent: value.trim(), tags: [] };
  const tags = value.slice(match.index + match[0].length).split(/[、，,；;｜|\n]+/)
    .map(tag => tag.trim()).filter(tag => {
      const heroine = HERO_COMBAT_TAG.exec(tag)?.[1];
      return [COMBAT_TAG, LEGACY_TAG, ENEMY_ACTION_TAG, BREAKDOWN_TAG, EPIPHANY_TAG, FORM_TAG, DECK_TAG, TACTIC_TAG,
        WAVE_TAG, COMPANION_TAG, AFFIX_TAG]
        .some(pattern => pattern.test(tag)) || Boolean(heroine && canonicalHero(heroine));
    });
  return { intent: value.slice(0, match.index).replace(/[\s|｜;；]+$/, '').trim(),
    tags: [...new Set(tags)] };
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

export function applyCompactTags(state: BattleState, tags: readonly string[], intent?: string): void {
  const serialized = tags.map(tag => DECK_TAG.exec(tag)?.[1]).find(Boolean);
  if (serialized && restoreCompactDeck(state, serialized)) return;
  const wave = tags.map(tag => WAVE_TAG.exec(tag)?.[1]).find(Boolean);
  const vanguard = state.enemyId === 'street' ? undefined : VANGUARDS[state.enemyId];
  if (wave && vanguard) {
    state.hasVanguard = true;
    state.wave = wave === '1' ? 1 : 2;
    if (state.wave === 1) {
      state.ruleLockActive = false;
      state.flowerMist = state.withered = false;
      state.phase = 1;
    }
  }
  const affixNames = new Set(tags.map(tag => AFFIX_TAG.exec(tag)?.[1]));
  for (const affix of Object.values(ENEMY_AFFIXES)) {
    if (affixNames.has(affix.name) && !state.affixes.includes(affix.id)) state.affixes.push(affix.id);
  }
  const enemy = state.wave === 1 && vanguard ? vanguard : ENEMIES[state.enemyId];
  state.enemyMaxShield = Math.max(state.enemyShield, state.party.length === 1 ? enemy.soloShield : enemy.shield);
  state.enemyActionMax = state.affixes.includes('restless') ? Math.max(3, enemy.actionMax - 1) : enemy.actionMax;
  state.enemyActionCount = Math.min(state.enemyActionCount, state.enemyActionMax);
  for (const tag of tags) {
    const companion = COMPANION_TAG.exec(tag);
    if (companion && state.wave === 2 && Number(companion[2]) > 0) {
      const kind = (Object.keys(ENEMY_COMPANIONS) as CompanionKind[]).find(id => ENEMY_COMPANIONS[id].name === companion[1]);
      if (kind) {
        const { name, hp } = ENEMY_COMPANIONS[kind];
        Object.assign(state, { companionKind: kind, companionName: name, companionHp: Math.min(hp, Number(companion[2])), companionMaxHp: hp });
      }
      continue;
    }
    const count = ENEMY_ACTION_TAG.exec(tag);
    if (count && Number(count[2]) === state.enemyActionMax) {
      state.enemyActionCount = Math.max(1, Math.min(state.enemyActionMax, Number(count[1])));
      continue;
    }
    const breakdown = BREAKDOWN_TAG.exec(tag);
    if (breakdown) {
      const hero = canonicalHero(breakdown[1]);
      if (hero && state.breakdownByHero[hero]) state.breakdownByHero[hero]!.remaining = Number(breakdown[2]);
      continue;
    }
    const epiphany = EPIPHANY_TAG.exec(tag);
    if (epiphany) {
      const card = Object.values(CARD_META).find(meta => meta.kind === 'normal' && meta.heroId &&
        (meta.cardId === epiphany[1] || meta.name === epiphany[1]) &&
        state.deckByHero[meta.heroId]?.includes(meta.cardId as RegularCardId));
      if (card?.heroId) {
        const cardId = card.cardId as RegularCardId;
        const existing = state.deckByHero[card.heroId]?.filter(id => state.epiphanyByCard[id]);
        if (state.epiphanyByCard[cardId] || (existing?.length ?? 0) < 2) {
          state.epiphanyByCard[cardId] = epiphany[2] as EpiphanyBranchId;
          state.epiphanyChosenByHero[card.heroId] = true;
        }
      }
      continue;
    }
    const formName = FORM_TAG.exec(tag)?.[1];
    if (formName) {
      const form = Object.values(BATTLE_FORMS).find(entry => entry.name === formName && state.party.includes(entry.heroId));
      if (form && !state.activeForms.includes(form.id)) state.activeForms.push(form.id);
      continue;
    }
    const tactics = TACTIC_TAG.exec(tag);
    if (tactics) {
      for (const name of tactics[1].split('/')) {
        const id = Object.entries(TACTIC_CARDS).find(([, card]) => card.name === name)?.[0];
        const index = state.drawPile.findIndex(card => card.cardId === id);
        if (index < 0) continue;
        const evicted = state.hand.findIndex(card => !card.corrupted && card.heroId !== null);
        if (state.hand.length < R.handLimit) state.hand.push(state.drawPile.splice(index, 1)[0]);
        else if (evicted >= 0) [state.hand[evicted], state.drawPile[index]] = [state.drawPile[index], state.hand[evicted]];
      }
      continue;
    }
    if (tag === '福运') state.fortuneUntil = state.turn;
    else if (tag === '丝线') state.threadUntil = state.turn;
    else if (tag === '易伤') state.exposedUntil = state.turn;
    else if (tag === '冻结') state.frozenUntil = state.turn;
    else if (tag === '冻裂待引爆') state.frozenBurst = true;
    else if (tag === '蓄力') state.charged = true;
    else if (tag === '破防待回盾') state.shieldReturnTurn = state.turn + 1;
    else if (tag === '花雾' && state.ruleLockActive) state.flowerMist = true;
    else if (tag === '凋萎' && state.enemyId === 'flower' && !state.ruleLockActive) state.withered = true;
    else if (tag === '释放被打断') state.platformReleaseInterrupted = true;
    else if (tag === '拟态回盾') state.mimicTag = 'shield';
    else if (tag === '拟态侵蚀') state.mimicTag = 'erosion';
    else if (tag === '镜记回盾') state.lastHighCostTag = 'shield';
    else if (tag === '镜记侵蚀') state.lastHighCostTag = 'erosion';
    else if (tag === '二阶段' && state.wave === 2) {
      if (state.enemyId === 'high' || state.enemyId === 'hunter') state.phase = 2;
      if (state.enemyId === 'street') state.streetPhase2 = true;
    }
    else {
      const frost = /^寒霜\s*[×xX*]\s*(\d+)$/.exec(tag);
      if (frost) state.frost = Math.min(R.maxFrost, Number(frost[1]));
      const exposure = /^易伤×(\d+)$/.exec(tag);
      if (exposure) state.exposedUntil = state.turn + Number(exposure[1]) - 1;
      const shell = /^影壳×(\d+)$/.exec(tag);
      if (shell) state.shadowShell = Math.min(Number.MAX_SAFE_INTEGER, Number(shell[1]));
      const device = /^(封妖铁索|引浊钉桩)×(\d+)$/.exec(tag);
      if (device) {
        state.deviceHp = Math.min(R.deviceMaxHp, Number(device[2]));
        state.deviceMode = device[1] === '封妖铁索' ? 'lock' : 'erosion';
      }
      const locked = /^封牌 (\w+)$/.exec(tag)?.[1];
      if (locked && Object.hasOwn(CARD_META, locked)) {
        const meta = CARD_META[locked as CardId];
        if (meta.kind === 'normal' && meta.heroId && state.party.includes(meta.heroId)) state.deviceLockedCard = locked as RegularCardId;
      }
      const refill = /^破防(\d+)轮后回满盾$/.exec(tag);
      if (refill) state.shieldReturnTurn = state.turn + Number(refill[1]);
      const heroTag = HERO_COMBAT_TAG.exec(tag);
      const hero = heroTag ? canonicalHero(heroTag[1]) : undefined;
      if (heroTag && hero && state.party.includes(hero)) {
        const [effect, cardId] = heroTag[2].split(':');
        if (effect === '明镜已用') state.mirrorUsedByHero[hero] = true;
        if (effect === '灵光') {
          const id = cardId ?? AWAKENED_CARD_BY_HERO[hero];
          const meta = Object.hasOwn(CARD_META, id) ? CARD_META[id as CardId] : undefined;
          if (meta?.kind === 'normal' && meta.heroId === hero) {
            state.awakenedCardByHero[hero] = id as RegularCardId;
          }
        }
      }
    }
  }
  if (intent) {
    const intents = getEnemyIntents(state);
    const index = intents.findIndex(entry => intent.includes(entry.name));
    state.enemyIntentIndex = index >= 0 ? index : (state.turn - 1) % intents.length;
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
  const { intent, tags } = splitCombatIntent(battle.下回合意图);
  const actualErosion = Object.fromEntries(party.map(id => [id, data.女主[id].侵蚀度]));
  const taggedBreakdown = new Set(tags.map(tag => BREAKDOWN_TAG.exec(tag)?.[1]).filter(Boolean));
  const state = createBattleState({
    party, enemyId, hp: hunter.体力, mp: hunter.灵力,
    withVanguard: tags.includes('波次 1/2'),
    ruleLockActive: ENEMIES[enemyId].ruleLock && lock !== '已勘破' && lock !== '无需破锁',
    favorByHero: Object.fromEntries(party.map(id => [id, data.女主[id].好感度])),
    erosionByHero: Object.fromEntries(party.map(id => [id, taggedBreakdown.has(id) ?
      Math.max(R.erosionWarning, actualErosion[id]) : actualErosion[id]])),
    engraving: readEngraving(hunter.守境武装),
    charmCount: hunter.战利品与灵材['守境旧护符']?.数量 ?? 0,
  });
  const intentIndex = getEnemyIntents(state).findIndex(entry => intent.includes(entry.name));
  state.turn = readTurn(intent) ?? trackedTurn ?? (intentIndex >= 0 ? intentIndex + 1 : 1);
  state.erosionByHero = { ...state.erosionByHero, ...actualErosion };
  if (tags.some(tag => DECK_TAG.test(tag))) state.hp = hunter.体力;
  // 楼层灵力已经结算，保留合法的 0，不再套用引擎新开战时的提振。
  state.mp = Math.max(0, Math.min(R.maxMp, hunter.灵力));
  state.mpFloorApplied = false;
  state.enemyHp = battle.敌方生命;
  state.enemyMaxHp = battle.敌方最大生命;
  state.enemyShield = battle.敌方护盾;
  state.enemyMaxShield = Math.max(state.enemyMaxShield, state.enemyShield);
  state.passionByHero = Object.fromEntries(party.map(id => [id, data.女主[id].激情]));
  if (state.enemyHp === 0 && state.enemyMaxHp > 0 && state.hp > 0) state.status = 'won';
  if (state.wave === 2 && enemyId === 'high' && state.enemyMaxHp > 0 &&
      state.enemyHp <= state.enemyMaxHp * R.phaseTwoHpFraction) state.phase = 2;
  applyCompactTags(state, tags, intent);
  state.hp = Math.max(0, Math.min(state.hpCap, state.hp));
  return state;
}

export function availableCards(state: BattleState, options?: CardAvailabilityOptions | BattleAction['tuning']): BattleCard[] {
  return getAvailableCards(state, options ?? {});
}

export function cardKey(card: BattleCard): string {
  return card.uid;
}

const ERRORS: Readonly<Record<string, string>> = {
  'Battle is already over': '战斗已经结束',
  'Use at most six action slots': '每轮最多打出六张牌',
  'Retreat is a standalone action': '割页撤退须单独执行',
  'Not enough MP to retreat': '灵力不足，割页撤退需要 12 灵',
  'Unknown tuning action': '该守境律调已停用',
  'Tuning requires a present heroine': '守境律调需要选择在场搭档',
  'No free swap for this card': '这张牌当前不能免费换出',
  'No replacement card available': '牌堆里没有可用于交换的牌',
  'No matching epiphany choice': '这张牌当前没有可选的灵光分支',
  'Not enough MP to play the turn': '灵力不足，无法按顺序打出这些牌',
};

function describePlanError(message: string | null) {
  if (!message) return null;
  if (/^Card unavailable in slot \d+$/.test(message)) return '这张牌本轮不可用';
  return ERRORS[message] ?? '本轮行动无法结算';
}

export function tacticalPromptForDisplay(prompt: string): string {
  return prompt.split('\n')
    .filter(line => !/^【.*本回合战术排轴】|^- 第 \d+ 张：空$|^按 V7\.0|^请按 V[456]\.|^- 下轮战局|^更新楼层/.test(line))
    .join('\n');
}

export function planTurn(state: BattleState, action: BattleAction) {
  const outcome = previewTurnOutcome(state, action);
  return {
    outcome,
    cost: outcome.mpCost,
    remaining: outcome.mpAfterPlayerAction,
    synergy: outcome.willTriggerSynergy ? R.synergyMp : 0,
    prompt: outcome.valid ? outcome.promptText : null,
    error: describePlanError(outcome.error),
  };
}

/** 空槽仍能合法出牌时继续等候，包括刚刚生成的 0 灵牌。 */
export function hasPlayableFollowup(state: BattleState, action: BattleAction): boolean {
  const { slots = [], retreat, ...options } = action;
  if (retreat || slots.length > R.slots) return false;
  for (let index = 0; index < R.slots; index++) {
    if (slots[index] != null) continue;
    const priorSlots = slots.slice(0, index);
    const pool = availableCards(state, { ...options, priorSlots });
    for (const card of pool) {
      const nextSlots: (CardChoice | null)[] = [...slots];
      while (nextSlots.length < index) nextSlots.push(null);
      nextSlots[index] = card;
      const outcome = previewTurnOutcome(state, { ...action, slots: nextSlots });
      if (outcome.valid && outcome.perSlot[index]?.willPlay) return true;
    }
  }
  return false;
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
    if (cause.message === 'Not enough MP to play the turn' && state.mp < R.maxMp) {
      try {
        preview = previewCardEffect({ ...state, mp: R.maxMp }, card, options);
      } catch (fallbackError) {
        if (!(fallbackError instanceof RangeError)) throw fallbackError;
      }
    }
  }
  return {
    preview, error,
    shortLines: preview?.shortLines ?? meta.shortLines,
    keywords: preview?.keywords ?? meta.keywords,
  };
}

export function makeDemoBattle(
  data: StatData, ruleLockActive?: boolean, enemyId: EnemyId = 'flower', partyOverride?: readonly HeroId[],
  initialEpiphanyByCard?: Partial<Record<RegularCardId, EpiphanyBranchId>>,
  options?: Pick<BattleSetup, 'withVanguard' | 'affixes'>,
): BattleState {
  const party = [...(partyOverride?.length ? partyOverride : DEMO_PARTIES[enemyId])];
  return createBattleState({
    party, enemyId,
    hp: data.守境者.体力, mp: data.守境者.灵力, ruleLockActive,
    favorByHero: Object.fromEntries(party.map(id => [id, data.女主[id].好感度])),
    erosionByHero: Object.fromEntries(party.map(id => [id, data.女主[id].侵蚀度])),
    charmCount: data.守境者.战利品与灵材['守境旧护符']?.数量 ?? 0,
    initialEpiphanyByCard, ...options,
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
        怪异阶级: state.status === 'won' ? '已讨伐' : normalizeThreatClass(profile.tier),
        规则锁状态: (state.wave === 1 ? state.bossRuleLock : state.ruleLockActive) ? '线索收集中' : enemy.ruleLock ? '已勘破' : '无需破锁',
        核心规则与弱点: state.enemyId === 'flower' ? DEMO_LOCK_CLUES : profile.traitSummary,
        进度: state.status === 'active' ? (state.ruleLockActive && state.enemyId === 'flower' ? DEMO_LOCK_INTERACTION + '可唱名破锁' : '演练中') :
          ({ won: '讨伐完成', retreated: '已割页撤离', lost: '体力耗尽' } as const)[state.status],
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
