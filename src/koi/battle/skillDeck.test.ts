import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  COMBAT_RULES as RULES, ENEMY_PROFILES, KEYWORD_GLOSSARY, UNLOCK_CATALOG,
  applyStandardRest, resolveTurn, runAiBattle, createBattleState, compileTacticalPrompt,
} from './combat-engine.generated.mjs';
import { ENEMY_ASSETS, resolveEnemyVisual } from './enemyAssets.ts';
import type { BattleState, HeroId } from './combat-engine.d.ts';
import { DEFAULT_STAT_DATA, normalizeStatData } from '../game/mvuState.ts';
import { HEROINES, HERO_IDS, portraitFor } from '../playback/characters.ts';
import {
  availableCards, battleStateFromStatData, demoStatData, hasPlayableFollowup,
  makeDemoBattle, planTurn, previewHandCard, readEngraving, readTurn, splitCombatIntent, tacticalPromptForDisplay,
} from './skillDeck.ts';

function card(state: BattleState, hero: HeroId, id: string, stars: 1 | null = 1) {
  const result = availableCards(state).find(entry => entry.heroId === hero && entry.cardId === id && entry.stars === stars);
  assert.ok(result, hero + ' ' + id + ' ' + stars);
  return result;
}

test('奇偶轮都只有每位在场搭档的两张一星牌，满激情时额外开放仪式', () => {
  const start = makeDemoBattle(DEFAULT_STAT_DATA);
  const odd = availableCards(start);
  assert.equal(odd.length, 4);
  assert.deepEqual([...new Set(odd.map(entry => entry.heroId))], ['林栖', '谢霜序']);
  assert.ok(odd.every(entry => entry.stars === 1 && entry.cost === RULES.normalCost));
  const next = resolveTurn(start, { slots: [odd[0]] });
  assert.equal(next.turn, 2);
  assert.deepEqual(availableCards(next), odd);
  next.passionByHero.谢霜序 = RULES.maxPassion;
  const ready = availableCards(next);
  assert.deepEqual(ready.filter(entry => entry.kind === 'normal'), odd);
  assert.deepEqual(ready.filter(entry => entry.kind === 'ritual').map(entry => entry.heroId), ['谢霜序']);
});

test('每轮限两张不同牌，合星必须来自催化，可用灵力须先预付', () => {
  const state = { ...makeDemoBattle(DEFAULT_STAT_DATA), turn: 2 };
  const ward = card(state, '林栖', 'goldenWard');
  const frost = card(state, '谢霜序', 'frostSpike');
  assert.match(planTurn(state, { slots: [ward, ward] }).error ?? '', /同名/);
  assert.equal(planTurn(state, { slots: [{ ...frost, stars: 2 }] }).error, '这张牌本轮不可用');
  assert.match(planTurn({ ...state, mp: 0 }, { slots: [ward] }).error ?? '', /灵力不足/);
  assert.match(planTurn(state, { slots: [ward, frost, ward] }).error ?? '', /最多打出两张牌/);
  const unavailable = planTurn(state, { slots: [{ heroId: '<user>' as HeroId, cardId: 'sword' }] });
  assert.equal(unavailable.prompt, null);
  assert.equal(unavailable.error, '这张牌本轮不可用');
});

test('行动回顾只显示打出的牌，宿主提交仍保留引擎协议', () => {
  const state = makeDemoBattle(DEFAULT_STAT_DATA);
  const spike = card(state, '谢霜序', 'frostSpike');
  const action = { slots: [spike], unlockLock: true };
  const { prompt } = planTurn(state, action);
  assert.ok(prompt);
  assert.equal(prompt, compileTacticalPrompt(state, action));
  const details = tacticalPromptForDisplay(prompt);
  assert.match(details, new RegExp('第 1 张.*' + spike.name));
  assert.match(details, /应急行动：破锁互动/);
  assert.doesNotMatch(details, /槽|第 2 张|V4\.5/);
});

test('奇偶轮每张普通牌均可催化，总费用 11 灵', () => {
  for (const heroId of HERO_IDS) {
    for (const turn of [1, 2]) {
      const state = { ...createBattleState({ enemyId: 'flower', party: [heroId] }), turn };
      for (const entry of availableCards(state)) {
        const tuning = { type: 'catalyze', slotIndex: 0 } as const;
        const action = { slots: [entry], tuning };
        const plan = planTurn(state, action);
        assert.equal(plan.cost, 11);
        assert.equal(plan.cost, RULES.catalyzeTotalCost);
        assert.equal(plan.prompt, compileTacticalPrompt(state, action));
        assert.match(plan.prompt ?? '', /\[2星合星\]/);
        assert.equal(plan.outcome.perSlot[0]?.effectiveStars, 2);
        assert.equal(resolveTurn(state, action).passionByHero[heroId], 2);
        assert.match(planTurn({ ...state, mp: 10 }, action).error ?? '', /灵力不足/);
      }
    }
  }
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

test('双人协力只在两名搭档均完成出牌时由引擎返还；姜眠只在第二张追击', () => {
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
  assert.equal(previewHandCard(start, ward, {}).preview?.isWeaknessHit, true);
  assert.equal(previewHandCard(start, card(start, '林栖', 'warmTea'), {}).preview?.isWeaknessHit, false);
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

test('牌面预估反映护盾压伤、无盾原伤与易伤加成，催化和缺灵有对应状态', () => {
  const start = createBattleState({ enemyId: 'flower', party: ['谢霜序'] });
  const spike = card(start, '谢霜序', 'frostSpike');
  const reduced = previewHandCard(start, spike, {}).preview;
  const unshielded = { ...createBattleState({ enemyId: 'hunter', party: ['谢霜序'] }), enemyShield: 0 };
  const normal = previewHandCard(unshielded, spike, {}).preview;
  const boosted = previewHandCard({ ...unshielded, exposedUntil: unshielded.turn }, spike, {}).preview;
  assert.equal(reduced?.damageDelta, 'reduced');
  assert.equal(normal?.damageDelta, 'normal');
  assert.equal(boosted?.damageDelta, 'boosted');
  assert.match(reduced?.shortLines[0] ?? '', /削盾 2/);
  assert.match(boosted?.shortLines[0] ?? '', new RegExp('伤 ' + boosted?.projectedDamage));
  const promoted = previewHandCard(start, spike, { tuning: { type: 'catalyze', slotIndex: 0 } });
  assert.equal(promoted.preview?.effectiveCost, spike.cost + RULES.tuningCost);
  assert.equal(promoted.preview?.effectiveStars, 2);
  const poor = previewHandCard({ ...start, mp: 0 }, spike, {});
  assert.match(poor.error ?? '', /灵力不足/);
  assert.equal(poor.preview?.projectedDamage, reduced?.projectedDamage);
  assert.deepEqual(poor.shortLines, reduced?.shortLines);
  assert.deepEqual(poor.keywords, reduced?.keywords);
});

test('五位搭档的三张牌均使用引擎短句和可查询的关键词，背影独立于日常与真身', () => {
  for (const heroId of HERO_IDS) {
    const state = createBattleState({ enemyId: 'street', party: [heroId] });
    state.passionByHero[heroId] = RULES.maxPassion;
    const cards = availableCards(state);
    assert.equal(cards.length, 3);
    for (const entry of cards) {
      const model = previewHandCard(state, entry, {});
      assert.ok(model.shortLines.length === 2 || model.shortLines.length === 3);
      assert.deepEqual(model.shortLines, model.preview?.shortLines);
      assert.deepEqual(model.keywords, model.preview?.keywords);
      assert.ok(model.keywords.every(keyword => KEYWORD_GLOSSARY[keyword].length > 0));
    }
    const hero = HEROINES[heroId];
    assert.match(portraitFor(hero, '开心'), new RegExp(hero.slug + '/happy\\.webp$'));
    assert.equal(portraitFor(hero, '开心', { trueForm: true }), hero.truePortrait);
    assert.equal(portraitFor(hero, '开心', { trueForm: true, backView: true }), hero.backPortrait);
    assert.match(hero.backPortrait, new RegExp(hero.slug + '/back\\.webp$'));
  }
});

test('V4.5 休整与解锁图鉴，新增刻铭可从武装读取并在战斗结算', () => {
  assert.deepEqual(Object.values(UNLOCK_CATALOG).map(group => group.length), [5, 5, 5]);
  assert.equal(readEngraving('镇境短刀｜刻铭遗物：回响铃'), '回响铃');
  assert.equal(readEngraving('镇境短刀·引灯匣'), '引灯匣');
  const state = createBattleState({ party: ['林栖', '谢霜序'], enemyId: 'street', mp: 12 });
  const rest = applyStandardRest(state);
  assert.equal(rest.mp, 12 + RULES.rest.mp);
  assert.equal(rest.erosionByHero.林栖, 0);
  const slots = [card(state, '林栖', 'goldenWard'), card(state, '谢霜序', 'frostSpike')];
  const echo = resolveTurn({ ...state, engraving: '回响铃', unlockedSynergies: ['暖雪封境'] }, { slots });
  assert.equal(echo.passionByHero.谢霜序, 2);
  assert.ok(echo.events.some(event => event.type === 'duoSynergy' && event.name === '暖雪封境'));
  const lamp = resolveTurn({ ...state, engraving: '引灯匣' }, { slots });
  assert.equal(lamp.breakRewardUsed, true);
  assert.ok(lamp.events.some(event => event.type === 'engraving' && event.engraving === '引灯匣' && event.mp === 8));
});

test('换槽改变姜眠双尾追击和福运增伤，手牌与双槽预估一致', () => {
  const state = createBattleState({ enemyId: 'street', party: ['林栖', '姜眠'] });
  const claw = card(state, '姜眠', 'twinClaw');
  const ward = card(state, '林栖', 'goldenWard');
  const first = planTurn(state, { slots: [ward, claw] }).outcome;
  const swapped = planTurn(state, { slots: [claw, ward] }).outcome;
  const hand = previewHandCard(state, claw, { slotIndex: 1, priorSlots: [ward] }).preview;
  const tailAlone = previewHandCard(state, claw, { slotIndex: 1 }).preview;
  assert.equal(first.perSlot[1]?.triggersPursuit, true);
  assert.equal(swapped.perSlot[0]?.triggersPursuit, false);
  assert.deepEqual(hand, first.perSlot[1]);
  assert.ok(hand && tailAlone && hand.projectedDamage > tailAlone.projectedDamage);
  assert.notEqual(first.totalDamage, swapped.totalDamage);
});

test('整轮预估与真实结算对齐，覆盖寒霜破防、格挡、协力、控灵和提前讨伐', () => {
  const start = createBattleState({ enemyId: 'street', party: ['谢霜序', '林栖'], mp: 28 });
  const state = { ...start, enemyShield: 2, frost: 2 };
  const frost = card(state, '谢霜序', 'frostSpike');
  const ward = card(state, '林栖', 'goldenWard');
  for (const enemyHp of [state.enemyHp, 1]) {
    const current = { ...state, enemyHp };
    const action = { slots: [frost, ward], tuning: { type: 'catalyze', slotIndex: 0 } } as const;
    const plan = planTurn(current, action);
    const actual = resolveTurn(current, action);
    const hits = actual.events.filter(event => ['card', 'pursuit', 'silkCounter', 'frostBurst'].includes(event.type));
    const sum = (field: 'damage' | 'shieldDamage') => hits.reduce((total, event) => total + Number(event[field] ?? 0), 0);
    assert.equal(plan.outcome.valid, true);
    assert.equal(plan.outcome.totalDamage, sum('damage'));
    assert.equal(plan.outcome.totalShieldBreak, sum('shieldDamage'));
    assert.equal(plan.outcome.projectedEnemyHp, actual.enemyHp);
    assert.equal(plan.outcome.projectedEnemyShield, actual.enemyShield);
    assert.equal(plan.outcome.enemyHpLoss, current.enemyHp - actual.enemyHp);
    assert.equal(plan.outcome.willBreakShield, actual.events.some(event => event.type === 'break'));
    assert.equal(plan.outcome.willDefeatEnemy, actual.status === 'won');
    assert.equal(plan.outcome.projectedPlayerHpAfter, actual.hp);
    assert.equal(plan.outcome.mpNextTurn, actual.mp);
    assert.equal(plan.outcome.mpCost, actual.events.find(event => event.type === 'prepay')?.cost);
    assert.equal(plan.outcome.totalBlock, enemyHp === 1 ? 0 : ward.effects.block);
    assert.equal(plan.outcome.mpAfterPlayerAction, current.mp - plan.cost + plan.synergy);
    assert.equal(plan.outcome.perSlot[0]?.frostDetonateDamage, actual.events.find(event => event.type === 'frostBurst')?.damage);
    assert.equal(plan.outcome.willTriggerSynergy, enemyHp !== 1);
    assert.equal(plan.outcome.perSlot[1]?.willPlay, enemyHp !== 1);
  }
});

test('直接出牌自动续牌判断：有余灵可出第二张则等待，缺灵或满槽则无需再等', () => {
  const rich = createBattleState({ enemyId: 'flower', party: ['林栖', '谢霜序'], mp: 18 });
  const ward = card(rich, '林栖', 'goldenWard');
  const frost = card(rich, '谢霜序', 'frostSpike');
  assert.equal(hasPlayableFollowup(rich, { slots: [ward, null] }), true);
  assert.equal(hasPlayableFollowup(rich, { slots: [ward, frost] }), false);
  const tight = { ...rich, mp: 8 };
  assert.equal(hasPlayableFollowup(tight, { slots: [ward, null] }), false);
});
