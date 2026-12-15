import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  COMBAT_RULES as RULES, resolveTurn, runAiBattle, createBattleState, compileTacticalPrompt,
} from './combat-engine.generated.mjs';
import type { BattleState, HeroId } from './combat-engine.d.ts';
import { DEFAULT_STAT_DATA, normalizeStatData } from '../game/mvuState.ts';
import {
  availableCards, battleStateFromStatData, demoStatData, hitsWeakness,
  makeDemoBattle, planTurn, readEngraving, readTurn, splitCombatIntent,
} from './skillDeck.ts';

function card(state: BattleState, hero: HeroId, id: string, stars: 1 | 2 | null = 1) {
  const result = availableCards(state).find(entry => entry.heroId === hero && entry.cardId === id && entry.stars === stars);
  assert.ok(result, hero + ' ' + id + ' ' + stars);
  return result;
}

test('奇数轮牌池仅有在场搭档的一星牌，偶数轮由引擎开放自然合星', () => {
  const start = makeDemoBattle(DEFAULT_STAT_DATA);
  const odd = availableCards(start);
  assert.equal(odd.length, 4);
  assert.deepEqual([...new Set(odd.map(entry => entry.heroId))], ['林栖', '谢霜序']);
  assert.ok(odd.every(entry => entry.stars === 1 && entry.cost === RULES.normalCost));
  const next = resolveTurn(start, { slots: [odd[0]] });
  assert.equal(next.turn, 2);
  assert.equal(availableCards(next).filter(entry => entry.stars === 2 && entry.cost === RULES.mergedCost).length, 4);
});

test('两槽限同名牌和一张合星，可用灵力须先预付', () => {
  const state = { ...makeDemoBattle(DEFAULT_STAT_DATA), turn: 2 };
  const ward = card(state, '林栖', 'goldenWard');
  const merged = card(state, '林栖', 'goldenWard', 2);
  const frost = card(state, '谢霜序', 'frostSpike', 2);
  assert.match(planTurn(state, { slots: [ward, merged] }).error ?? '', /同名/);
  assert.match(planTurn(state, { slots: [merged, frost] }).error ?? '', /限用一张 2★/);
  assert.match(planTurn(state, { slots: [ward, frost], tuning: { type: 'catalyze', slotIndex: 0 } }).error ?? '', /2★/);
  assert.match(planTurn({ ...state, mp: 0 }, { slots: [ward] }).error ?? '', /灵力不足/);
  assert.match(planTurn(state, { slots: [ward, frost, ward] }).error ?? '', /两个行动槽/);
  assert.equal(planTurn(state, { slots: [{ heroId: '<user>' as HeroId, cardId: 'sword' }] }).prompt, null);
});

test('催化合星消耗 5 灵，并以 6 灵的一星牌升格', () => {
  const state = makeDemoBattle(DEFAULT_STAT_DATA);
  const ward = card(state, '林栖', 'goldenWard');
  const action = { slots: [ward], tuning: { type: 'catalyze', slotIndex: 0 } } as const;
  const plan = planTurn(state, action);
  assert.equal(plan.cost, 11);
  assert.equal(plan.remaining, 49);
  assert.equal(plan.prompt, compileTacticalPrompt(state, action));
  assert.match(plan.prompt ?? '', /守境律调（5灵）：催化合星/);
  assert.match(plan.prompt ?? '', /\[2星合星\]/);
  assert.equal(resolveTurn(state, action).passionByHero.林栖, 2);
});

test('渡灵可将四点激情推满，仪式结算清空激情；净浊削蚀 23', () => {
  const start = makeDemoBattle(DEFAULT_STAT_DATA);
  const state = { ...start, passionByHero: { ...start.passionByHero, 林栖: 4 }, erosionByHero: { 林栖: 15, 谢霜序: 36 } };
  assert.ok(!availableCards(state).some(entry => entry.kind === 'ritual'));
  const tuning = { type: 'inspire', heroId: '林栖' } as const;
  const ritual = availableCards(state, tuning).find(entry => entry.kind === 'ritual');
  assert.ok(ritual);
  assert.equal(ritual.cost, RULES.ritualCost);
  assert.equal(planTurn(state, { slots: [ritual], tuning }).cost, 17);
  assert.equal(resolveTurn(state, { slots: [ritual], tuning }).passionByHero.林栖, 0);
  const purify = resolveTurn(state, { tuning: { type: 'purify', heroId: '谢霜序' } });
  assert.ok(purify.events.some(event => event.type === 'erosion' && event.amount === -23 && event.source === 'purify'));
});

test('双人协力只在两名搭档均完成出牌时由引擎返还；姜眠只在槽2追击', () => {
  const state = createBattleState({ enemyId: 'street', party: ['姜眠', '谢霜序'] });
  const claw = card(state, '姜眠', 'twinClaw');
  const spike = card(state, '谢霜序', 'frostSpike');
  const plan = planTurn(state, { slots: [spike, claw] });
  assert.equal(plan.synergy, 2);
  assert.match(plan.prompt ?? '', /2槽触发双尾追击/);
  assert.match(plan.prompt ?? '', /双人协力 \+2灵/);
  assert.ok(resolveTurn(state, { slots: [spike, claw] }).events.some(event => event.type === 'synergy' && event.mp === 2));
  assert.ok(resolveTurn(state, { slots: [spike, claw] }).events.some(event => event.type === 'pursuit'));
  assert.ok(!resolveTurn(state, { slots: [claw, spike] }).events.some(event => event.type === 'pursuit'));
  assert.ok(!resolveTurn({ ...state, enemyHp: 1 }, { slots: [spike, claw] }).events.some(event => event.type === 'synergy'));
  assert.equal(planTurn(state, { slots: [claw, card(state, '姜眠', 'disarm')] }).synergy, 0);
});

test('花境规则锁、零灵互动、撤退与引擎胜利', () => {
  const start = makeDemoBattle(DEFAULT_STAT_DATA);
  const ward = card(start, '林栖', 'goldenWard');
  const spike = card(start, '谢霜序', 'frostSpike');
  assert.ok(hitsWeakness(start, ward));
  assert.ok(!hitsWeakness(start, card(start, '林栖', 'warmTea')));
  const state = { ...start, enemyHp: 1, enemyShield: 1 };
  const locked = resolveTurn(state, { slots: [ward, spike] });
  assert.equal(locked.enemyHp, 1);
  assert.ok(locked.enemyShield >= 1);
  const action = { unlockLock: true, slots: [ward, spike] };
  assert.match(planTurn(state, action).prompt ?? '', /破锁互动（0灵\/0伤\/0盾）/);
  assert.equal(resolveTurn(state, action).status, 'won');
  assert.equal(planTurn(start, { unlockLock: true }).cost, 0);
  assert.equal(makeDemoBattle(DEFAULT_STAT_DATA, false).ruleLockActive, false);
  assert.equal(resolveTurn(start, { retreat: true }).status, 'retreated');
  assert.equal(planTurn(start, { retreat: true }).cost, 15);
  assert.match(planTurn(start, { retreat: true, slots: [ward] }).error ?? '', /单独/);
  assert.ok(runAiBattle({ party: ['林栖', '谢霜序'], enemyId: 'flower', unlockTurn: 2 }).won);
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
      下回合意图: '第八轮 · 养根｜态：福运、寒霜×2、丝线、易伤、破防1轮后回满盾、蓄力、谢霜序压迫×2、林栖明镜已用',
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
  assert.equal(state.pressureByHero.谢霜序, 2);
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
  assert.deepEqual(splitCombatIntent('花雾\n态：福运、寒霜×2'), { intent: '花雾', tags: ['福运', '寒霜×2'] });
  assert.equal(battleStateFromStatData({ ...data, 战局: { ...data.战局, 下回合意图: '养根｜态：无' } })?.turn, 2);
  assert.equal(battleStateFromStatData({ ...data, 战局: { ...data.战局, 敌方名称: '新怪异' } }), null);
});
