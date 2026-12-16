import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  COMBAT_RULES as RULES, ENEMY_PROFILES, KEYWORD_GLOSSARY, UNLOCK_CATALOG,
  applyStandardRest, resolveTurn, createBattleState, compileTacticalPrompt,
} from './combat-engine.generated.mjs';
import { ENEMY_ASSETS, resolveEnemyVisual } from './enemyAssets.ts';
import type { BattleState, CardId } from './combat-engine.d.ts';
import { DEFAULT_STAT_DATA, normalizeStatData } from '../game/mvuState.ts';
import { HEROINES, HERO_IDS, portraitFor } from '../playback/characters.ts';
import {
  availableCards, battleStateFromStatData, cardKey, demoStatData, hasPlayableFollowup,
  makeDemoBattle, planTurn, previewHandCard, readEngraving, readTurn, splitCombatIntent, tacticalPromptForDisplay,
} from './skillDeck.ts';

function card(state: BattleState, id: CardId, options?: Parameters<typeof availableCards>[1]) {
  const result = availableCards(state, options).find(entry => entry.cardId === id);
  assert.ok(result, id);
  return result;
}

test('牌组每位搭档默认四张牌，明确费用，满激情额外开放仪式', () => {
  const state = makeDemoBattle(DEFAULT_STAT_DATA);
  assert.equal(state.mp, RULES.maxMp);
  const hand = availableCards(state);
  assert.equal(hand.length, 8);
  for (const hero of state.party) {
    assert.deepEqual(hand.filter(entry => entry.heroId === hero).map(entry => entry.cost).sort(), [3, 6, 6, 9]);
  }
  const next = resolveTurn(state, { slots: [hand[0]] });
  assert.deepEqual(availableCards(next), hand);
  next.passionByHero.谢霜序 = RULES.maxPassion;
  const ritual = card(next, 'blizzard');
  assert.equal(ritual.kind, 'ritual');
  assert.equal(ritual.cost, 12);
  assert.match(cardKey(ritual), /仪式$/);
});

test('同名限一、上限四张、灵力不足、撤退与催化错误显示为中文', () => {
  const state = makeDemoBattle(DEFAULT_STAT_DATA);
  const ward = card(state, 'goldenWard');
  const frost = card(state, 'frostSpike');
  assert.match(planTurn(state, { slots: [ward, ward] }).error ?? '', /同名/);
  assert.equal(planTurn(state, { slots: [{ ...frost, stars: 2 }] }).error, '这张牌本轮不可用');
  assert.match(planTurn({ ...state, mp: 0 }, { slots: [ward] }).error ?? '', /灵力不足/);
  assert.match(planTurn(state, { slots: [ward, frost, null, null, null] }).error ?? '', /最多打出四张牌/);
  assert.equal(planTurn(state, { slots: [ward], tuning: { type: 'catalyze', slotIndex: 3 } }).prompt, null);
  assert.equal(planTurn(state, { retreat: true }).cost, 12);
  assert.match(planTurn(state, { retreat: true, slots: [ward] }).error ?? '', /单独/);
  assert.match(planTurn({ ...state, mp: 11 }, { retreat: true }).error ?? '', /12 灵/);
});

test('四槽预估、手牌预估、实际结算和排轴文案用同一组数值', () => {
  const state = makeDemoBattle(DEFAULT_STAT_DATA);
  const tuning = { type: 'catalyze', slotIndex: 3 } as const;
  const tea = card(state, 'warmTea');
  const slip = card(state, 'luckySlip', { priorSlots: [tea] });
  const bell = card(state, 'bellPrayer');
  const frost = card(state, 'frostTouch');
  const priorSlots = [tea, slip, bell];
  const action = { slots: [...priorSlots, frost], unlockLock: true, tuning };
  const { outcome, prompt, cost, remaining, synergy } = planTurn(state, action);
  assert.ok(prompt);
  assert.equal(prompt, compileTacticalPrompt(state, action));
  assert.equal(cost, 13);
  assert.equal(synergy, 2);
  assert.equal(remaining, outcome.mpAfterPlayerAction);
  assert.equal(outcome.perSlot.length, 4);
  assert.deepEqual(outcome.perSlot[3], previewHandCard(state, frost, { priorSlots, tuning, unlockLock: true }).preview);
  assert.equal(outcome.perSlot[3]?.effectiveStars, 2);
  assert.equal(outcome.perSlot[3]?.discount, 3);
  assert.equal(JSON.stringify(outcome.result), JSON.stringify(resolveTurn(state, action)));
  const text = tacticalPromptForDisplay(prompt);
  assert.match(text, /第 4 张.*凝霜指/);
  assert.match(text, /应急行动：破锁互动/);
  assert.doesNotMatch(text, /槽|V5\.0/);
  const one = planTurn(state, { slots: [tea] }).prompt;
  assert.ok(one);
  assert.doesNotMatch(tacticalPromptForDisplay(one), /第 [234] 张/);
});

test('缺灵时仍可展示牌面估算，超过满灵可支付的排轴也有退路', () => {
  const state = makeDemoBattle(DEFAULT_STAT_DATA);
  const spike = card(state, 'frostSpike');
  const poor = previewHandCard({ ...state, mp: 0 }, spike, {});
  assert.match(poor.error ?? '', /灵力不足/);
  assert.deepEqual(poor.shortLines, previewHandCard(state, spike, {}).shortLines);
  const jiang = createBattleState({ enemyId: 'high', party: ['江晚照', '谢霜序'] });
  jiang.passionByHero.江晚照 = 5;
  jiang.passionByHero.谢霜序 = 5;
  const priorSlots = [card(jiang, 'hannyaRitual'), card(jiang, 'blizzard'), card(jiang, 'heavyCleave')];
  const result = previewHandCard(jiang, card(jiang, 'shatterLance'), { priorSlots });
  assert.equal(result.preview, null);
  assert.match(result.error ?? '', /灵力不足/);
  assert.ok(result.shortLines.length);
});

test('自动续牌在剩 0 灵时仍收取新生成的吉签和猫影爪，第四槽满后停止', () => {
  const start = createBattleState({ enemyId: 'high', party: ['林栖', '姜眠'] });
  const state = { ...start, mp: 3 };
  const tea = card(state, 'warmTea');
  const step = card(state, 'shadowStep');
  assert.equal(planTurn(state, { slots: [tea] }).remaining, 0);
  assert.equal(hasPlayableFollowup(state, { slots: [tea, null, null, null] }), true);
  assert.equal(hasPlayableFollowup(state, { slots: [step] }), true);
  const slip = card(state, 'luckySlip', { priorSlots: [tea] });
  assert.equal(cardKey(slip), '林栖/luckySlip/临时');
  assert.equal(hasPlayableFollowup(state, { slots: [tea, slip] }), true);
  const cat = card(state, 'catClaw', { priorSlots: [tea, slip, step] });
  assert.equal(hasPlayableFollowup(state, { slots: [tea, slip, step] }), true);
  assert.equal(hasPlayableFollowup(state, { slots: [tea, slip, step, cat] }), false);
  const f = { ...makeDemoBattle(DEFAULT_STAT_DATA), mp: 6 };
  const frost = card(f, 'frostSpike');
  assert.equal(hasPlayableFollowup(f, { slots: [frost, null] }), false);
  assert.equal(hasPlayableFollowup(f, { retreat: true }), false);
  assert.equal(hasPlayableFollowup({ ...f, ruleLockActive: false, enemyHp: 1 }, { slots: [frost] }), false);
});

test('适配器既接收独立律调，也接收已排好的前缀和自选牌组', () => {
  const state = createBattleState({
    enemyId: 'flower', party: ['林栖'],
    deckByHero: { 林栖: ['fortuneLantern', 'goldenWard', 'bellPrayer', 'wardBanner'] },
  });
  state.passionByHero.林栖 = 4;
  const tuning = { type: 'inspire', heroId: '林栖' } as const;
  const ritual = card(state, 'fortuneRitual', tuning);
  assert.ok(card(state, 'fortuneLantern'));
  assert.ok(!availableCards(state).some(entry => entry.cardId === 'warmTea'));
  const slip = card(state, 'luckySlip', { tuning, priorSlots: [ritual] });
  assert.equal(slip.kind === 'ephemeral' && slip.copies, 2);
  const last = card(state, 'luckySlip', { tuning, priorSlots: [ritual, slip] });
  assert.equal(last.kind === 'ephemeral' && last.copies, 1);
  assert.equal(planTurn(state, { tuning, slots: [ritual, slip, last] }).outcome.valid, true);
});

test('V5 休整封顶与刻铭图鉴可以从前端读取', () => {
  assert.deepEqual(Object.values(UNLOCK_CATALOG).map(group => group.length), [5, 5, 5]);
  assert.equal(readEngraving('镇境短刀｜刻铭遗物：回响铃'), '回响铃');
  assert.equal(readEngraving('镇境短刀·引灯匣'), '引灯匣');
  const state = createBattleState({ party: ['林栖', '谢霜序'], enemyId: 'street', mp: 12 });
  assert.equal(applyStandardRest(state).mp, 30);
  for (const heroId of HERO_IDS) {
    const start = createBattleState({ enemyId: 'high', party: [heroId] });
    start.passionByHero[heroId] = RULES.maxPassion;
    for (const entry of availableCards(start)) {
      const model = previewHandCard(start, entry, {});
      assert.ok(model.shortLines.length);
      assert.deepEqual(model.shortLines, model.preview?.shortLines);
      assert.ok(model.keywords.every(keyword => KEYWORD_GLOSSARY[keyword].length > 0));
    }
    const hero = HEROINES[heroId];
    assert.equal(portraitFor(hero, '开心', { trueForm: true, backView: true }), hero.backPortrait);
  }
});

test('MVU 同步状态保留合法零值，初值与空库存分开处理', () => {
  const missing = normalizeStatData(undefined);
  assert.equal(missing.ready, false);
  assert.equal(missing.battleSignal, undefined);
  assert.equal(missing.statData.世界.事务所资金, 1800);
  const raw = {
    世界: { 事务所资金: 0 }, 战局: { 战斗中: false },
    守境者: { 体力: 0, 灵力: '0', 战利品与灵材: {} },
    女主: { 林栖: { 好感度: 0, 侵蚀度: 0, 激情: 0, 契约阶段: '血脉定契' } },
  };
  const before = structuredClone(raw);
  const snapshot = normalizeStatData(raw);
  assert.deepEqual(raw, before);
  assert.equal(snapshot.ready, true);
  assert.equal(snapshot.battleSignal, false);
  assert.equal(snapshot.statData.世界.事务所资金, 0);
  assert.equal(snapshot.statData.守境者.体力, 0);
  assert.equal(snapshot.statData.守境者.灵力, 0);
  assert.deepEqual(snapshot.statData.守境者.战利品与灵材, {});
  assert.equal(snapshot.statData.女主.林栖.好感度, 0);
  assert.equal(snapshot.statData.女主.林栖.契约阶段, '血脉定契');
});

test('MVU 还原花境、别名、紧凑态与合法 0，保留显式轮次优先级', () => {
  const match = normalizeStatData({
    ...DEFAULT_STAT_DATA,
    世界: { 当前委托: { 规则锁状态: '已勘破' } },
    守境者: { 体力: 45, 灵力: 0, 守境武装: '镇境短刀｜刻铭遗物：镇魂纹', 战利品与灵材: {} },
    战局: {
      战斗中: true, 敌方名称: '白桔梗花灵', 敌方生命: 90, 敌方最大生命: 190, 敌方护盾: 0,
      在场搭档: ['阿栖', '霜序', '谢小姐', '<user>'],
      下回合意图: '第八轮 · 养根｜态：福运、寒霜×2、丝线、易伤、破防1轮后回满盾、蓄力、旧版标记、林栖明镜已用',
    },
  });
  assert.equal(match.canPlan, true);
  const state = battleStateFromStatData(match.statData, 7);
  assert.ok(state);
  assert.deepEqual(state.party, ['林栖', '谢霜序']);
  assert.equal(state.turn, 8);
  assert.equal(state.mp, 0);
  assert.equal(state.enemyShield, 0);
  assert.equal(state.ruleLockActive, false);
  assert.equal(state.frost, 2);
  assert.equal(state.fortuneUntil, 8);
  assert.equal(state.threadUntil, 8);
  assert.equal(state.exposedUntil, 8);
  assert.equal(state.shieldReturnTurn, 9);
  assert.equal(state.mirrorUsedByHero.林栖, true);
  assert.equal(state.charged, true);
  assert.equal(state.engraving, '镇魂纹');
  assert.equal(state.charmCount, 0);
});

test('缺少回合号时识别敌方意图，空置刻铭不把可选列表误认为装备', () => {
  const start = makeDemoBattle(DEFAULT_STAT_DATA);
  const data = demoStatData(DEFAULT_STAT_DATA, start);
  assert.equal(readEngraving(DEFAULT_STAT_DATA.守境者.守境武装), null);
  assert.equal(readTurn('第二十二轮'), 22);
  assert.deepEqual(splitCombatIntent('花雾\n态：福运、寒霜×2、旧版标记、阿栖逼近临界'),
    { intent: '花雾', tags: ['福运', '寒霜×2', '阿栖逼近临界'] });
  assert.equal(battleStateFromStatData({ ...data, 战局: { ...data.战局, 下回合意图: '养根｜态：无' } })?.turn, 2);
  assert.equal(battleStateFromStatData({ ...data, 战局: { ...data.战局, 敌方名称: '新怪异' } }), null);
});

test('六类怪异接受引擎 ID、全名、短名与别名，未知怪异保留名称和雾化街头怪影', () => {
  for (const profile of Object.values(ENEMY_PROFILES)) {
    for (const input of [profile.id, profile.name, profile.shortName, ...profile.aliases]) {
      const visual = resolveEnemyVisual(input);
      assert.equal(visual.id, profile.id);
      assert.equal(visual.name, profile.shortName);
      assert.equal(visual.src, ENEMY_ASSETS[profile.id]);
      assert.equal(visual.traitSummary, profile.traitSummary);
    }
    const demo = makeDemoBattle(DEFAULT_STAT_DATA, undefined, profile.id);
    assert.equal(demo.enemyId, profile.id);
    assert.equal(demoStatData(DEFAULT_STAT_DATA, demo).战局.敌方名称, profile.shortName);
  }
  const unknown = resolveEnemyVisual('长夜无名客');
  assert.equal(unknown.id, null);
  assert.equal(unknown.profile, null);
  assert.equal(unknown.name, '长夜无名客');
  assert.equal(unknown.src, ENEMY_ASSETS.street);
});


test('紧凑态保留 V5 怪物和冻结标记，旧楼层仍按规则锁及血线还原', () => {
  const examples = [
    { enemyId: 'street', state: { shadowShell: 2 }, fields: ['shadowShell'] },
    { enemyId: 'flower', state: { flowerMist: true, frozenUntil: 2, frozenBurst: true, exposedUntil: 3 },
      fields: ['flowerMist', 'frozenUntil', 'frozenBurst', 'exposedUntil'] },
    { enemyId: 'platform', state: { stunnedUntil: 2, turn: 3 }, fields: ['stunnedUntil'] },
    { enemyId: 'mirror', state: { mimicTag: 'shield', lastHighCostTag: 'erosion' }, fields: ['mimicTag', 'lastHighCostTag'] },
    { enemyId: 'hunter', state: { deviceHp: 2, deviceMode: 'lock', deviceLockedCard: 'twinClaw' },
      fields: ['deviceHp', 'deviceMode', 'deviceLockedCard'] },
    { enemyId: 'high', state: { phase: 2, enemyHp: 250 }, fields: ['phase'] },
  ] as const;
  for (const { enemyId, state: values, fields } of examples) {
    const source = { ...makeDemoBattle(DEFAULT_STAT_DATA, undefined, enemyId), turn: 2, ...values };
    const restored = battleStateFromStatData(demoStatData(DEFAULT_STAT_DATA, source));
    assert.ok(restored);
    for (const field of fields) assert.equal(restored[field], source[field], field);
  }
  const high = makeDemoBattle(DEFAULT_STAT_DATA, false, 'high');
  const bloodline = demoStatData(DEFAULT_STAT_DATA, high);
  const old = { ...bloodline, 战局: { ...bloodline.战局, 敌方生命: 240 } };
  assert.equal(battleStateFromStatData(old)?.phase, 2);
  const flower = makeDemoBattle(DEFAULT_STAT_DATA, false, 'flower');
  assert.equal(battleStateFromStatData(demoStatData(DEFAULT_STAT_DATA, flower))?.withered, true);
});

