import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BATTLE_FORMS, CARD_META, COMBAT_RULES as RULES, ENEMIES, ENEMY_PROFILES, KEYWORD_GLOSSARY, TACTIC_CARDS, VANGUARDS,
  chooseEpiphany, compileTacticalPrompt, createBattleState, formatCompactCombatTag, getEnemyIntent,
  pickAiTurn, resolveTurn, restoreCompactDeck, swapHandCard,
} from './combat-engine.generated.mjs';
import { CARD_ART_URLS, resolveCardArtUrl } from './cardAssets.ts';
import { ENEMY_ASSETS, STREET_VARIANT_ASSETS, resolveEnemyVisual, resolveStreetVariantVisual } from './enemyAssets.ts';
import type { BattleState, CardId, EnemyId } from './combat-engine.d.ts';
import { DEFAULT_STAT_DATA, normalizeStatData, type HeroineState } from '../game/mvuState.ts';
import {
  applyCompactTags, availableCards, battleStateFromStatData, cardKey, demoStatData, hasPlayableFollowup,
  makeDemoBattle, planTurn, previewHandCard, readEngraving, readTurn, splitCombatIntent, tacticalPromptForDisplay,
} from './skillDeck.ts';

function card(state: BattleState, id: CardId, options?: Parameters<typeof availableCards>[1]) {
  const result = availableCards(state, options).find(entry => entry.cardId === id);
  assert.ok(result, id);
  return result;
}

function relationship(hero: HeroineState) {
  return [hero.好感度, hero.恋情确认, hero.关系阶段] as const;
}

test('每位搭档的常驻秘技独立就绪，手牌实例使用不同键，仪式不占手牌', () => {
  const state = makeDemoBattle(DEFAULT_STAT_DATA);
  assert.equal(state.mp, RULES.maxMp);
  assert.equal(state.hand.length, 5);
  assert.deepEqual(availableCards(state).filter(entry => entry.fixed).map(entry => entry.cardId), ['warmTea', 'frostTouch']);
  state.hand = [...state.hand, ...state.drawPile].filter(entry => entry.cardId === 'frostSpike');
  const [first, second] = availableCards(state).filter(entry => entry.cardId === 'frostSpike');
  assert.notEqual(cardKey(first), cardKey(second));
  assert.equal(planTurn(state, { slots: [first, second] }).outcome.valid, true);
  assert.equal(planTurn(state, { slots: [first, first] }).error, '这张牌本轮不可用');
  state.passionByHero.谢霜序 = 5;
  assert.equal(card(state, 'blizzard').cost, 12);
  assert.equal(state.hand.length, 2);
});

test('预估、结算和发送给宿主的排轴文案使用同一组结果', () => {
  const state = makeDemoBattle(DEFAULT_STAT_DATA, true);
  const slots = [card(state, 'warmTea'), card(state, 'frostTouch')];
  const action = { slots, unlockLock: true };
  const model = planTurn(state, action);
  assert.ok(model.prompt);
  assert.equal(model.prompt, compileTacticalPrompt(state, action));
  assert.match(model.prompt, /V7\.0 守境构筑战法/);
  assert.match(model.prompt, /常驻秘技 · 林栖 · 温茶奉客/);
  assert.match(model.prompt, /敌动 4→3\/4/);
  assert.match(model.prompt, /下轮战局.*牌序 /);
  assert.doesNotMatch(tacticalPromptForDisplay(model.prompt), /牌序 /);
  assert.deepEqual(model.outcome.result, resolveTurn(state, action));
  for (const entry of slots) {
    const preview = previewHandCard(state, entry, { unlockLock: true });
    assert.ok(preview.shortLines.length);
    assert.ok(preview.keywords.every(keyword => KEYWORD_GLOSSARY[keyword]));
  }
});

test('局部续牌看到刚生成的零费牌，六张上限和灵力不足有中文反馈', () => {
  const state = { ...makeDemoBattle(DEFAULT_STAT_DATA), mp: 3 };
  const tea = card(state, 'warmTea');
  const action = { slots: [tea] };
  assert.equal(hasPlayableFollowup(state, action), true);
  const slip = card(state, 'luckySlip', { priorSlots: [tea] });
  assert.equal(previewHandCard(state, slip, { priorSlots: [tea] }).preview?.effectiveCost, 0);
  assert.equal(hasPlayableFollowup(state, { slots: Array.from({ length: 6 }, () => tea) }), false);
  assert.equal(planTurn(state, { slots: Array.from({ length: 7 }, () => tea) }).error, '每轮最多打出六张牌');
  assert.equal(planTurn(state, { retreat: true }).error, '灵力不足，割页撤退需要 12 灵');
  const frost = card(state, 'frostTouch');
  const view = previewHandCard({ ...state, mp: 0 }, frost, {});
  assert.equal(view.error, '灵力不足，无法按顺序打出这些牌');
  assert.equal(view.preview?.effectiveCost, 3);
});

test('楼层往返保留卡组、固定卡、同名卡身份、牌堆顺序、选择和倒计时', () => {
  const start = createBattleState({
    enemyId: 'mirror', party: ['温绫', '姜眠'], ruleLockActive: false, deckSeed: '回放',
    deckByHero: { 姜眠: ['shadowStep', 'nightPounce', 'disarm', 'phantomFlurry'] },
    fixedCardByHero: { 姜眠: 'nightPounce' },
  });
  start.cardsPlayedByHero.姜眠 = 1;
  const swapped = swapHandCard(start, 0);
  const result = resolveTurn(swapped, { slots: [card(swapped, 'nightPounce')] });
  const changed = chooseEpiphany(result, '姜眠', 'nightPounce', 'swift');
  const statData = demoStatData(DEFAULT_STAT_DATA, changed);
  const restored = battleStateFromStatData(normalizeStatData(statData).statData);
  assert.ok(restored);
  for (const key of [
    'deckByHero', 'fixedCardByHero', 'deckSeed', 'deckRng', 'cardSerial', 'hand', 'drawPile', 'discardPile', 'exhaustPile',
    'enemyActionMax', 'enemyActionCount', 'enemyIntentIndex', 'epiphanyByCard', 'epiphanySparkByHero',
    'hp', 'mp', 'turn', 'lastHighCostTag', 'mimicTag',
  ] as const) {
    assert.deepEqual(restored[key], changed[key], key);
  }
  assert.equal(card(restored, 'nightPounce').cost, 1);
  assert.equal(getEnemyIntent(restored)?.name, getEnemyIntent(changed)?.name);
  assert.equal(formatCompactCombatTag(restored), formatCompactCombatTag(changed));
});

test('崩溃进度、手牌污染与解封折扣能随楼层往返，侵蚀降到八成下仍须完成解封', () => {
  const start = createBattleState({ party: ['林栖', '谢霜序'], enemyId: 'hunter', erosionByHero: { 谢霜序: 81 } });
  const partiallyCleaned = resolveTurn(start, { slots: [card(start, 'erosionSpike')] });
  const stalled = battleStateFromStatData(demoStatData(DEFAULT_STAT_DATA, partiallyCleaned));
  assert.ok(stalled);
  assert.equal(stalled.breakdownByHero.谢霜序?.remaining, 1);
  assert.equal(stalled.hpCap, 85);
  assert.deepEqual(stalled.hand, partiallyCleaned.hand);
  assert.deepEqual(stalled.exhaustPile, partiallyCleaned.exhaustPile);
  const cleared = resolveTurn(stalled, { slots: [card(stalled, 'erosionSpike')] });
  const result = battleStateFromStatData(demoStatData(DEFAULT_STAT_DATA, cleared));
  assert.ok(result);
  assert.equal(result.hpCap, 100);
  assert.equal(result.ritualDiscountByHero.谢霜序, 6);
  assert.equal(result.passionByHero.谢霜序, 5);
  assert.equal(card(result, 'blizzard').cost, 6);
});

test('旧楼层的别名、零灵力、旧状态描述和未知标记采用安全回退', () => {
  const floor = normalizeStatData({
    世界: { 当前委托: { 规则锁状态: '已勘破' } },
    守境者: { 体力: 45, 灵力: 0, 守境武装: '镇境短刀｜刻铭遗物：镇魂纹', 战利品与灵材: {} },
    战局: {
      战斗中: true, 敌方名称: '白桔梗花灵', 敌方生命: 90, 敌方最大生命: 190, 敌方护盾: 0,
      在场搭档: ['阿栖', '霜序', '谢小姐', '<user>'],
      下回合意图: '第八轮 · 养根｜态：福运、寒霜×2、丝线、易伤、破防1轮后回满盾、蓄力、林栖明镜已用、灵印 破守、合星 林栖:starGuard、旧版标记',
    },
  });
  const state = battleStateFromStatData(floor.statData, 7);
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
  assert.equal(state.enemyActionCount, state.enemyActionMax);
  assert.equal(getEnemyIntent(state)?.name, '养根');
  assert.deepEqual(state.fusedCards, []);
  assert.equal(state.fixedCardByHero.林栖, 'warmTea');
  assert.deepEqual(state.hand, battleStateFromStatData(floor.statData)?.hand);
});

test('缺少牌序数据时保留可读的敌动、灵光、策令和崩溃提示', () => {
  const start = makeDemoBattle(DEFAULT_STAT_DATA, false, 'mirror', ['林栖', '谢霜序']);
  const data = demoStatData(DEFAULT_STAT_DATA, start);
  data.战局.下回合意图 = '第3轮 · 拟身｜态：敌动 2/5、崩溃 谢霜序(剩1)、灵光 温茶奉客:guard、灵光 金障护宅:guard、形态 金障回流、形态 夜猫残影、策令 定境护幕、牌序 invalid';
  const state = battleStateFromStatData(data);
  assert.ok(state);
  assert.equal(state.enemyActionCount, 2);
  assert.deepEqual(state.epiphanyByCard, { warmTea: 'guard', goldenWard: 'guard' });
  assert.deepEqual(state.activeForms, ['wardAegis']);
  assert.equal(state.breakdownByHero.谢霜序?.remaining, 1);
  assert.ok(state.hand.some(entry => entry.cardId === 'tacticWard'));
  applyCompactTags(state, ['敌动 1/4']);
  assert.equal(state.enemyActionCount, 2);
});

test('所有新增牌有可读牌面和已有图地址，策令统一没有女主归属', () => {
  const ids = ['teaDivination', 'rimeFlash', 'silkWeave', 'nightPounce', 'cinderOath',
    'tacticDraw', 'tacticFocus', 'tacticWard'] as const;
  for (const cardId of ids) {
    const meta = CARD_META[cardId];
    const url = resolveCardArtUrl(meta);
    assert.equal(new URL(url).protocol, 'https:');
    assert.ok(CARD_ART_URLS.includes(url));
    assert.ok(meta.shortLines.length);
    assert.ok(meta.keywords.includes('迅速'));
    if (cardId in TACTIC_CARDS) assert.equal(meta.heroId, null);
  }
});

test('保留原有敌人视觉配置、空库存与普通楼层解析', () => {
  for (const profile of Object.values(ENEMY_PROFILES)) {
    for (const input of [profile.id, profile.name, profile.shortName, ...profile.aliases]) {
      assert.equal(resolveEnemyVisual(input).src, ENEMY_ASSETS[profile.id]);
    }
  }
  assert.equal(resolveEnemyVisual('长夜无名客').id, null);
  assert.equal(readEngraving(DEFAULT_STAT_DATA.守境者.守境武装), null);
  assert.equal(readTurn('第二十二轮'), 22);
  assert.deepEqual(splitCombatIntent('花雾\n态：福运、寒霜×2、旧版标记、阿栖逼近临界'),
    { intent: '花雾', tags: ['福运', '寒霜×2', '阿栖逼近临界'] });
  const missing = normalizeStatData(undefined);
  assert.equal(missing.ready, false);
  const zero = normalizeStatData({
    世界: { 当前委托: { 怪异阶级: '灰烬退魔师' } },
    守境者: { 体力: 0, 灵力: '0', 守境武装: '削箓短刀·封鞘｜刻铭遗物：破冰刃', 战利品与灵材: {} },
    女主: { 林栖: { 契约阶段: '血脉定契' }, 谢霜序: { 契约阶段: '共读残页' }, 温绫: { 契约阶段: '生死共鸣' } },
  });
  assert.equal(zero.statData.世界.当前委托.怪异阶级, '篡录会猎手');
  assert.equal(zero.statData.守境者.体力, 0);
  assert.equal(zero.statData.守境者.灵力, 0);
  assert.equal(readEngraving(zero.statData.守境者.守境武装), '破冰刃');
  assert.deepEqual(zero.statData.守境者.战利品与灵材, {});
  assert.deepEqual(relationship(zero.statData.女主.林栖), [120, false, '义妹']);
  assert.deepEqual(relationship(zero.statData.女主.谢霜序), [150, false, '心动']);
  assert.deepEqual(relationship(zero.statData.女主.温绫), [260, true, '深爱']);
});

test('五位女主的默认关系与战斗好感一致', () => {
  const { statData } = normalizeStatData(undefined);
  const expected = {
    林栖: [125, false, '义妹'],
    谢霜序: [25, false, '认识'],
    温绫: [45, false, '认识'],
    姜眠: [70, false, '朋友'],
    江晚照: [25, false, '认识'],
  } as const;
  const state = createBattleState({ party: ['林栖'], enemyId: 'mirror' });
  for (const id of ['林栖', '谢霜序', '温绫', '姜眠', '江晚照'] as const) {
    assert.deepEqual(relationship(DEFAULT_STAT_DATA.女主[id]), expected[id], id);
    assert.deepEqual(relationship(statData.女主[id]), expected[id], id);
    assert.equal(state.favorByHero[id], expected[id][0], id);
  }
});

test('林栖在确认恋情前始终显示义妹，好感在 200 锁定', () => {
  for (const [raw, confirmed, favor, stage] of [
    [180, false, 180, '义妹'],
    [240, false, 200, '义妹'],
    [220, true, 220, '恋人'],
    [260, true, 260, '深爱'],
  ] as const) {
    const { statData } = normalizeStatData({ 女主: { 林栖: { 好感度: raw, 恋情确认: confirmed } } });
    assert.deepEqual(relationship(statData.女主.林栖), [favor, confirmed, stage]);
  }
});

test('其他女主在 60、140、251 分切换阶段，确认恋情后好感上限提高到 300', () => {
  assert.equal(RULES.romanceLockFavor, 200);
  assert.equal(RULES.maxFavor, 300);
  for (const [raw, confirmed, favor, stage] of [
    [-1, false, 0, '认识'],
    [0, false, 0, '认识'],
    [59, false, 59, '认识'],
    [60, false, 60, '朋友'],
    [139, false, 139, '朋友'],
    [140, false, 140, '心动'],
    [200, false, 200, '心动'],
    [201, false, 200, '心动'],
    [201, true, 201, '恋人'],
    [250, true, 250, '恋人'],
    [251, true, 251, '深爱'],
    [300, true, 300, '深爱'],
    [301, true, 300, '深爱'],
  ] as const) {
    const { statData } = normalizeStatData({
      女主: { 温绫: { 好感度: raw, 恋情确认: confirmed, 关系阶段: '义妹' } },
    });
    assert.deepEqual(relationship(statData.女主.温绫), [favor, confirmed, stage]);
  }
  const battle = createBattleState({ party: ['温绫'], enemyId: 'mirror', favorByHero: { 温绫: 301 } });
  assert.equal(battle.favorByHero.温绫, 300);
});

test('恋情确认支持布尔、数字和字符串，旧阶段只补缺少的字段', () => {
  for (const [values, confirmed] of [
    [[true, 1, -2, 'true', '是', '1'], true],
    [[false, 0, 'false', '否', '0', ''], false],
  ] as const) {
    for (const value of values) {
      const { statData } = normalizeStatData({ 女主: { 温绫: { 好感度: 220, 恋情确认: value } } });
      assert.deepEqual(relationship(statData.女主.温绫), confirmed
        ? [220, true, '恋人']
        : [200, false, '心动']);
    }
  }
  const { statData } = normalizeStatData({
    女主: {
      林栖: { 契约阶段: '真名托付', 恋情确认: false },
      谢霜序: { 契约阶段: '恋人', 好感度: 230 },
      温绫: { 契约阶段: '生死共鸣', 好感度: 73, 恋情确认: false },
      姜眠: { 契约阶段: '朋友' },
    },
  });
  assert.deepEqual(relationship(statData.女主.林栖), [200, false, '义妹']);
  assert.deepEqual(relationship(statData.女主.谢霜序), [230, true, '恋人']);
  assert.deepEqual(relationship(statData.女主.温绫), [73, false, '朋友']);
  assert.deepEqual(relationship(statData.女主.姜眠), [70, false, '朋友']);
});

test('侵蚀抵达 100 时，120 好感起触发真名明镜与明镜灵光', () => {
  assert.equal(RULES.mirrorFavor, 120);
  for (const [favor, expectedFavor, mirror] of [
    [119, 119, false], [120, 120, true], [undefined, 125, true],
  ] as const) {
    const start = createBattleState({
      party: ['林栖', '谢霜序'], enemyId: 'flower', charmCount: 0,
      favorByHero: favor === undefined ? undefined : { 林栖: favor },
      erosionByHero: { 林栖: 80 },
    });
    assert.equal(start.favorByHero.林栖, expectedFavor);
    const result = resolveTurn(start, {
      violateTaboo: true,
      useCharmOnCritical: false,
      useMirrorOnCritical: true,
    });
    assert.ok(result.events.some(event => event.type === 'erosion' && event.heroId === '林栖'
      && event.value === 100));
    assert.equal(result.events.some(event => event.type === 'trueNameMirror' && event.heroId === '林栖'), mirror);
    assert.equal(result.events.some(event => event.type === 'mirrorEpiphany' && event.heroId === '林栖'), mirror);
    assert.equal(result.events.some(event => event.type === 'rampage' && event.heroId === '林栖'), !mirror);
  }
});

function setHand(state: BattleState, ...ids: CardId[]) {
  state.drawPile.push(...state.hand.splice(0));
  for (const id of ids) {
    const index = state.drawPile.findIndex(entry => entry.cardId === id);
    assert.notEqual(index, -1, id);
    state.hand.push(state.drawPile.splice(index, 1)[0]);
  }
}

function play(state: BattleState, ...ids: CardId[]) {
  const slots: ReturnType<typeof card>[] = [];
  for (const id of ids) slots.push(card(state, id, { priorSlots: slots }));
  const { outcome } = planTurn(state, { slots });
  assert.ok(outcome.result, outcome.error ?? undefined);
  return { ...outcome, result: outcome.result };
}

test('茶灶常沸只耗尽首张形态牌，零灵连抽每轮至多三次', () => {
  assert.equal(Object.keys(BATTLE_FORMS).length, 10);
  assert.ok(Object.isFrozen(BATTLE_FORMS.teaKettle));
  const state = createBattleState({
    party: ['林栖'], enemyId: 'high', mp: 14,
    fixedCardByHero: { 林栖: 'goldenWard' }, initialEpiphanyByCard: { warmTea: 'power' },
  });
  setHand(state, 'warmTea', 'warmTea', 'tacticFocus');
  const first = card(state, 'warmTea');
  const second = availableCards(state, { priorSlots: [first] }).find(entry => entry.cardId === 'warmTea');
  assert.ok(second);
  const outcome = play(state, 'warmTea', 'warmTea', 'tacticFocus', 'luckySlip', 'luckySlip');
  assert.deepEqual(outcome.result.activeForms, ['teaKettle']);
  assert.ok(outcome.perSlot[0]?.keywords.includes('形态'));
  assert.ok(outcome.perSlot[0]?.badges.includes('形态 · 茶灶常沸'));
  assert.ok(outcome.result.exhaustPile.some(entry => entry.uid === first.uid));
  assert.ok(outcome.result.discardPile.some(entry => entry.uid === second.uid) ||
    outcome.result.hand.some(entry => entry.uid === second.uid) ||
    outcome.result.drawPile.some(entry => entry.uid === second.uid));
  assert.deepEqual(outcome.perSlot.slice(2).map(slot => slot?.mpGain), [1, 4, 4]);
  assert.deepEqual(outcome.result.formTriggersThisTurn, {});
  const zeroSlots = [first, second, card(state, 'tacticFocus', { priorSlots: [first, second] })];
  assert.ok(availableCards(state, { priorSlots: zeroSlots }).filter(entry => !entry.fixed).length >= 4);

  const cap = createBattleState({ party: ['林栖'], enemyId: 'high', mp: 14 });
  cap.activeForms = ['teaKettle'];
  setHand(cap, 'tacticFocus');
  for (let i = 0; i < 4; i++) {
    cap.hand.push({ uid: 'luckySlip#' + ++cap.cardSerial, cardId: 'luckySlip', heroId: '林栖',
      swift: true, exhaust: true, ethereal: true });
  }
  assert.deepEqual(play(cap, 'luckySlip', 'luckySlip', 'luckySlip', 'luckySlip')
    .perSlot.map(slot => slot?.mpGain), [4, 4, 4, 3]);
});

test('金障回流从后续牌加格挡，镇宅金幡按格挡转伤并留下至多18格挡', () => {
  const state = createBattleState({
    party: ['林栖'], enemyId: 'high', initialEpiphanyByCard: { goldenWard: 'guard' },
  });
  state.epiphanyByCard.wardBanner = 'power';
  state.epiphanyChosenByHero.林栖 = true;
  state.block = 25;
  setHand(state, 'goldenWard', 'wardBanner');
  const { perSlot, result } = play(state, 'goldenWard', 'wardBanner');
  assert.deepEqual(result.activeForms, ['wardAegis']);
  assert.deepEqual(perSlot.map(slot => slot?.block), [21, 13]);
  const hit = result.events.find(event => event.type === 'card' && event.cardId === 'wardBanner');
  assert.equal(hit?.baseDamage, 21 + 10 + Math.floor(59 * 0.8));
  assert.equal(result.carryBlock, 18);
  assert.equal(result.block, 18);
});

test('青女冰镜把挡下的伤害变成反击和寒霜，永冬余寒冻结回灵且引爆留霜', () => {
  const mirror = createBattleState({
    party: ['谢霜序'], enemyId: 'high', initialEpiphanyByCard: { frostWard: 'guard' },
  });
  mirror.enemyActionCount = 1;
  setHand(mirror, 'frostWard');
  const counter = play(mirror, 'frostWard');
  const hit = counter.result.events.find(event => event.type === 'iceMirrorCounter');
  assert.ok(hit);
  assert.equal(hit.blocked, 9);
  assert.equal(hit.damage, 16);
  assert.equal(counter.result.frost, 3);
  assert.equal(counter.totalDamage, counter.perSlot[0]?.projectedDamage);
  assert.equal(counter.totalDamage, counter.result.events.reduce((total, event) =>
    total + (event.type === 'card' || event.type === 'iceMirrorCounter' ? event.damage : 0), 0));

  const winter = createBattleState({
    party: ['谢霜序'], enemyId: 'high', mp: 20, initialEpiphanyByCard: { frostSpike: 'power' },
  });
  winter.frost = 3;
  setHand(winter, 'frostSpike', 'shatterLance');
  const burst = play(winter, 'frostSpike', 'shatterLance');
  assert.deepEqual(burst.result.activeForms, ['permafrost']);
  assert.equal(burst.perSlot[0]?.mpGain, 3);
  assert.equal(burst.result.frost, 3);
  assert.ok(burst.result.events.some(event => event.type === 'frostBurst' && event.layers === 6));
});

test('喜母织巢保留丝阵并强化下轮反击，经纬换形在换牌时穿壳并为下一张牌减费', () => {
  const state = createBattleState({
    party: ['温绫'], enemyId: 'high', mp: 14, initialEpiphanyByCard: { silkCounter: 'guard' },
  });
  setHand(state, 'silkCounter');
  const nested = play(state, 'silkCounter').result;
  assert.deepEqual(nested.activeForms, ['silkNest']);
  assert.equal(nested.carriedTrap, 1);
  nested.mp = 10;
  nested.enemyActionCount = 1;
  const counter = resolveTurn(nested);
  const hit = counter.events.find(event => event.type === 'silkCounter');
  assert.equal(hit?.baseDamage, 28);
  assert.equal(hit?.mp, 5);
  assert.equal(counter.carriedTrap, 0);

  const loom = createBattleState({
    party: ['温绫'], enemyId: 'high', initialEpiphanyByCard: { darkThread: 'swift' },
  });
  const active = play(loom, 'darkThread').result;
  active.shadowShell = 2;
  setHand(active, 'silkCounter');
  const swapped = swapHandCard(active, 0);
  assert.deepEqual(swapped.activeForms, ['loomFlow']);
  assert.equal(active.enemyHp - swapped.enemyHp, 8);
  assert.equal(swapped.threadUntil, swapped.turn);
  assert.equal(swapped.pendingSwapDiscount, 2);
  assert.equal(active.pendingSwapDiscount, 0);
  setHand(swapped, 'silkCounter');
  const strike = play(swapped, 'silkCounter');
  assert.equal(strike.perSlot[0]?.effectiveCost, 4);
  assert.equal(strike.perSlot[0]?.projectedShieldBreak, 2);
  assert.equal(strike.result.pendingSwapDiscount, 0);
  assert.equal(strike.totalDamage, (strike.perSlot[0]?.projectedDamage ?? 0) + 8);
});

test('夜猫残影限制生爪次数，双尾影随让搭档攻击获得额外双段尾击', () => {
  const storm = createBattleState({
    party: ['姜眠'], enemyId: 'high', initialEpiphanyByCard: { shadowStep: 'power' },
  });
  const { perSlot } = play(storm, 'shadowStep', 'catClaw', 'catClaw', 'catClaw');
  assert.deepEqual(perSlot.map(slot => slot?.baseAttack), [9, 9, 9, 9]);
  const first = card(storm, 'shadowStep');
  const slots = [first];
  for (let i = 0; i < 3; i++) slots.push(card(storm, 'catClaw', { priorSlots: slots }));
  assert.ok(!availableCards(storm, { priorSlots: slots }).some(entry => entry.cardId === 'catClaw'));
  const ai = pickAiTurn(storm);
  assert.ok((ai.action.slots?.length ?? 0) <= RULES.slots);
  assert.ok(ai.result.hand.length <= RULES.handLimit);

  const follow = createBattleState({
    party: ['姜眠', '谢霜序'], enemyId: 'hunter', initialEpiphanyByCard: { twinClaw: 'power' },
  });
  follow.enemyShield = 9;
  follow.threadUntil = follow.exposedUntil = follow.turn;
  setHand(follow, 'twinClaw');
  const tail = play(follow, 'twinClaw', 'frostTouch', 'shadowStep');
  const hit = tail.result.events.find(event => event.type === 'pursuit');
  assert.equal(hit?.heroId, '姜眠');
  assert.equal(hit?.baseDamage, 8);
  assert.equal(hit?.multiHitCount, 2);
  assert.equal(hit?.shieldDamage, 1);
  assert.equal(hit?.damage, 10);
  assert.equal(tail.perSlot[2]?.combo, 3);
});

test('破釜崩解让浊念妄执攻击并在解封时回灵，镇恶铁壁按实际降蚀量转盾和伤害', () => {
  const abyss = createBattleState({
    party: ['江晚照', '林栖'], enemyId: 'high', mp: 20, erosionByHero: { 江晚照: 79 },
    initialEpiphanyByCard: { bloodBlade: 'power' },
  });
  abyss.exposedUntil = abyss.turn;
  setHand(abyss, 'bloodBlade');
  const anomaly = play(abyss, 'bloodBlade', 'erosionSpike', 'erosionSpike');
  const hit = anomaly.result.events.find(event => event.type === 'card' && event.cardId === 'erosionSpike');
  assert.equal(hit?.baseDamage, 29);
  assert.ok((hit?.shieldDamage ?? 0) >= 1);
  assert.ok((hit?.damage ?? 0) > 24);
  assert.equal(anomaly.perSlot[2]?.mpGain, 4);
  assert.equal(anomaly.result.breakdownByHero.江晚照, null);

  const ember = createBattleState({
    party: ['江晚照'], enemyId: 'high', erosionByHero: { 江晚照: 9 },
    initialEpiphanyByCard: { quellFlame: 'guard' },
  });
  setHand(ember, 'bloodBlade');
  const bastion = play(ember, 'quellFlame', 'bloodBlade');
  assert.equal(bastion.perSlot[0]?.block, 16 + Math.floor(9 * 0.8));
  assert.equal(bastion.result.events.find(event => event.type === 'card' && event.cardId === 'bloodBlade')?.baseDamage, 28);
  assert.equal(bastion.result.emberNextAttack, 0);
});

function compactDeckToken(state: BattleState) {
  const token = splitCombatIntent(formatCompactCombatTag(state)).tags.find(tag => tag.startsWith('牌序 '))?.slice(3);
  assert.ok(token);
  return token;
}

test('预装只占每位搭档一枚，战中灵光跳过已装牌，牌序往返保留选择、形态和跨轮效果', () => {
  const setup = {
    party: ['林栖', '温绫', '江晚照'], enemyId: 'high',
    initialEpiphanyByCard: { goldenWard: 'guard', warmTea: 'power', frostTouch: 'swift', fortuneLantern: 'guard' },
  } as const;
  const start = createBattleState(setup);
  assert.deepEqual(start.epiphanyByCard, { warmTea: 'power' });
  assert.deepEqual(start.epiphanyChosenByHero, {});
  const spark = start.epiphanySparkByHero.林栖;
  assert.ok(spark && spark !== 'warmTea');

  const restored = createBattleState(setup);
  assert.equal(restoreCompactDeck(restored, compactDeckToken(start)), true);
  assert.deepEqual(restored.epiphanyChosenByHero, {});
  restored.cardsPlayedByHero.林栖 = 1;
  const offered = play(restored, 'warmTea').result;
  assert.equal(offered.pendingEpiphany?.cardId, spark);
  const chosen = chooseEpiphany(offered, '林栖', spark, 'guard');
  chosen.activeForms.push('wardAegis', 'silkNest', 'loomFlow', 'emberBastion');
  chosen.block = chosen.carryBlock = 12;
  chosen.carriedTrap = 1;
  chosen.pendingSwapDiscount = 2;
  chosen.emberNextAttack = 6;
  const fromFloor = battleStateFromStatData(demoStatData(DEFAULT_STAT_DATA, chosen));
  assert.ok(fromFloor);
  for (const key of ['epiphanyByCard', 'epiphanyChosenByHero', 'activeForms', 'block', 'carryBlock',
    'carriedTrap', 'pendingSwapDiscount', 'emberNextAttack'] as const) {
    assert.deepEqual(fromFloor[key], chosen[key], key);
  }
  assert.deepEqual(fromFloor.epiphanyByCard, { warmTea: 'power', [spark]: 'guard' });
  assert.equal(fromFloor.epiphanyChosenByHero.林栖, true);
});

test('旧版 v1 牌序仍可读取，旧灵光按已用处理，形态数值归零', () => {
  const setup = { party: ['林栖'], enemyId: 'high', initialEpiphanyByCard: { warmTea: 'power' } } as const;
  const original = createBattleState(setup);
  const data = JSON.parse(atob(compactDeckToken(original).replaceAll('-', '+').replaceAll('_', '/')));
  data[0] = 1;
  const legacy = btoa(JSON.stringify(data.slice(0, 16))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  const target = createBattleState(setup);
  target.activeForms.push('wardAegis');
  target.carryBlock = 8;
  assert.equal(restoreCompactDeck(target, legacy), true);
  assert.deepEqual(target.epiphanyByCard, { warmTea: 'power' });
  assert.equal(target.epiphanyChosenByHero.林栖, true);
  assert.deepEqual(target.activeForms, []);
  assert.equal(target.carryBlock, 0);
});

test('暖雪封境赋福运，且协力叠霜达到冻结线时回3灵', () => {
  for (const frost of [0, 2]) {
    const state = createBattleState({
      party: ['林栖', '谢霜序'], enemyId: 'high', mp: 20, unlockedSynergies: ['暖雪封境'],
    });
    state.frost = frost;
    const { result } = play(state, 'warmTea', 'frostTouch');
    assert.equal(result.fortuneUntil, result.turn);
    const combo = result.events.find(event => event.type === 'duoSynergy');
    assert.equal(combo?.block, 6);
    assert.equal(combo?.mp, frost === 2 ? 3 : 0);
  }
});

test('霜丝锁魂布一层丝阵，对易伤敌人多叠一层霜', () => {
  const state = createBattleState({
    party: ['谢霜序', '温绫'], enemyId: 'high', unlockedSynergies: ['霜丝锁魂'],
  });
  state.exposedUntil = state.turn;
  state.enemyActionCount = 1;
  const { result } = play(state, 'darkThread', 'frostTouch');
  assert.equal(result.events.find(event => event.type === 'duoSynergy')?.frost, 2);
  assert.equal(result.events.find(event => event.type === 'silkCounter')?.layers, 1);
});

test('福铃夜巡额外生成猫影爪，并多积一层连击', () => {
  const state = createBattleState({
    party: ['林栖', '姜眠'], enemyId: 'high', unlockedSynergies: ['福铃夜巡'],
  });
  const slots = [card(state, 'warmTea'), card(state, 'shadowStep')];
  const claws = availableCards(state, { priorSlots: slots }).filter(entry => entry.cardId === 'catClaw');
  assert.equal(claws.length, 2);
  assert.equal(play(state, 'warmTea', 'shadowStep', 'catClaw').perSlot[2]?.combo, 3);
});

test('缚鬼镇魔降蚀并赋丝线，下一击额外加8伤', () => {
  const state = createBattleState({
    party: ['温绫', '江晚照'], enemyId: 'high', unlockedSynergies: ['缚鬼镇魔'],
  });
  setHand(state, 'bloodBlade');
  const { result } = play(state, 'darkThread', 'quellFlame', 'bloodBlade');
  const combo = result.events.find(event => event.type === 'duoSynergy');
  const attack = result.events.find(event => event.type === 'card' && event.cardId === 'bloodBlade');
  assert.equal(combo?.cleanse, 6);
  assert.equal(attack?.baseDamage, 20 + RULES.weaknessDamage + 8);
  assert.ok(attack && 'threaded' in attack && attack.threaded);
  assert.equal(attack?.shieldDamage, 3);
});

test('疾影狂斩在江晚照至少50蚀时改用双段削盾并加连击', () => {
  for (const erosion of [30, 74]) {
    const state = createBattleState({
      party: ['姜眠', '江晚照'], enemyId: 'high', unlockedSynergies: ['疾影狂斩'],
      erosionByHero: { 江晚照: erosion },
    });
    const { result, perSlot, totalShieldBreak } = play(state, 'shadowStep', 'quellFlame', 'catClaw');
    const combo = result.events.find(event => event.type === 'duoSynergy');
    assert.ok(combo);
    assert.equal(combo.multiHitCount, erosion === 74 ? 2 : undefined);
    assert.equal(combo.shieldDamage, erosion === 74 ? 1 : 0);
    assert.equal(totalShieldBreak, combo.shieldDamage);
    assert.equal(perSlot[2]?.combo, erosion === 74 ? 3 : 2);
  }
});

test('前哨倒下立刻换波，恢复本体规则锁与数值，保留己方构筑和牌堆', () => {
  const state = createBattleState({
    party: ['林栖', '温绫', '谢霜序'], enemyId: 'flower', hp: 60, mp: 14, withVanguard: true,
    affixes: ['restless', 'thickShell'], initialEpiphanyByCard: { warmTea: 'power' },
  });
  assert.equal(state.wave, 1);
  assert.equal(state.ruleLockActive, false);
  assert.equal(state.bossRuleLock, true);
  assert.equal(state.flowerMist, false);
  assert.equal(state.enemyHp, Math.round(VANGUARDS.flower.hp * 1.3));
  assert.equal(state.enemyActionMax, 3);
  assert.equal(getEnemyIntent(state)?.name, '花泥缠足');
  state.enemyHp = 8;
  state.enemyShield = 0;
  state.activeForms.push('loomFlow');
  state.carryBlock = 6;
  state.carriedTrap = 1;
  state.epiphanyChosenByHero.林栖 = true;
  state.passionByHero.温绫 = 3;
  state.frost = 4;
  state.shieldReturnTurn = 2;
  state.stunnedUntil = 1;
  const pileUids = (battle: BattleState) => [...battle.hand, ...battle.drawPile].map(entry => entry.uid).sort();

  const next = swapHandCard(state, 0);
  assert.equal(next.status, 'active');
  assert.equal(next.wave, 2);
  assert.equal(next.ruleLockActive, true);
  assert.equal(next.flowerMist, true);
  assert.equal(next.enemyHp, Math.round(ENEMIES.flower.hp * 1.35));
  assert.equal(next.enemyShield, ENEMIES.flower.shield);
  assert.equal(next.enemyActionCount, 3);
  assert.equal(next.enemyIntentIndex, 0);
  assert.equal(next.shadowShell, 2);
  assert.equal(next.frost, 0);
  assert.equal(next.shieldReturnTurn, 0);
  assert.equal(next.stunnedUntil, 0);
  assert.deepEqual(next.activeForms, state.activeForms);
  assert.deepEqual(next.epiphanyByCard, state.epiphanyByCard);
  assert.deepEqual(next.epiphanyChosenByHero, state.epiphanyChosenByHero);
  assert.deepEqual(next.passionByHero, state.passionByHero);
  assert.equal(next.carryBlock, state.carryBlock);
  assert.equal(next.carriedTrap, state.carriedTrap);
  assert.deepEqual(pileUids(next), pileUids(state));
  assert.deepEqual(next.discardPile, state.discardPile);
  assert.deepEqual(next.exhaustPile, state.exhaustPile);
  assert.equal(next.mp, 20);
  assert.equal(next.hp, 68);
  assert.deepEqual(next.events.find(event => event.type === 'waveTransition'), {
    type: 'waveTransition', fromName: '渗墨花仆', toName: ENEMIES.flower.name, mpGain: 6, heal: 8,
  });
  assert.equal(state.wave, 1);
});

test('守境 AI 会击倒前哨，并将换波后的生命读作新目标', () => {
  const state = createBattleState({ party: ['谢霜序'], enemyId: 'high', withVanguard: true });
  state.enemyHp = 1;
  const { result } = pickAiTurn(state);
  assert.equal(result.wave, 2);
  assert.equal(result.phase, 1);
  assert.equal(result.status, 'active');
  assert.ok(result.events.some(event => event.type === 'waveTransition'));
});

test('覆名石伥破防回 4 灵，执剪斥候只集中侵蚀，裂纹镜傀带一层影壳', () => {
  const high = createBattleState({ party: ['谢霜序'], enemyId: 'high', withVanguard: true, mp: 14 });
  setHand(high, 'frostSpike');
  const hit = play(high, 'frostSpike');
  assert.equal(hit.mpAfterPlayerAction, 14 - 6 + 4);
  assert.equal(hit.result.enemyShield, 0);
  assert.equal(hit.result.wave, 1);

  const hunter = createBattleState({ party: ['林栖', '温绫'], enemyId: 'hunter', withVanguard: true });
  hunter.enemyActionCount = 1;
  hunter.enemyIntentIndex = 1;
  const aimed = resolveTurn(hunter);
  assert.equal(aimed.deviceHp, 0);
  assert.equal(aimed.erosionByHero.林栖, hunter.erosionByHero.林栖);
  assert.equal(aimed.erosionByHero.温绫, hunter.erosionByHero.温绫! + 12);

  const mirror = createBattleState({ party: ['林栖'], enemyId: 'mirror', withVanguard: true });
  assert.equal(mirror.enemyHp, VANGUARDS.mirror.soloHp);
  assert.equal(mirror.shadowShell, 1);
});

test('花苞随养根出现，破坏时削盾和回灵，每 3 轮还会再召唤', () => {
  const state = createBattleState({ party: ['姜眠'], enemyId: 'flower', affixes: ['restless'] });
  state.enemyIntentIndex = 1;
  state.enemyActionCount = 1;
  state.enemyShield = 1;
  const bud = resolveTurn(state);
  assert.equal(bud.companionKind, 'bud');
  assert.equal(bud.enemyShield, 3);
  bud.mp = 14;
  bud.turn = 3;
  setHand(bud, 'disarm');
  const hit = play(bud, 'disarm');
  assert.equal(hit.result.companionHp, 0);
  assert.equal(hit.result.companionName, null);
  assert.equal(hit.result.enemyShield, 0);
  assert.equal(hit.mpAfterPlayerAction, 14 - 6 + 3);
  assert.deepEqual(hit.result.events.find(event => event.type === 'companionBroken'),
    { type: 'companionBroken', kind: 'bud', name: '寄生花苞' });

  bud.turn = 2;
  bud.companionHp = 0;
  bud.companionMaxHp = 0;
  bud.companionKind = bud.companionName = null;
  assert.equal(resolveTurn(bud).companionKind, 'bud');
});

test('无面乘客在点名后替本体减伤，破坏时取消释放并施加易伤', () => {
  const start = createBattleState({ party: ['谢霜序'], enemyId: 'platform', affixes: ['restless'] });
  start.enemyIntentIndex = 1;
  start.enemyActionCount = 1;
  const state = resolveTurn(start);
  assert.equal(state.companionKind, 'passenger');
  assert.equal(state.charged, true);

  const light = play(state, 'frostTouch');
  const without = play({ ...state, companionKind: null, companionName: null, companionHp: 0, companionMaxHp: 0 }, 'frostTouch');
  assert.equal(light.totalDamage, Math.floor(without.totalDamage * 0.75));
  assert.equal(light.result.companionHp, 1);

  setHand(state, 'frostSpike');
  const hit = play(state, 'frostSpike').result;
  assert.equal(hit.charged, false);
  assert.equal(hit.platformReleaseInterrupted, true);
  assert.equal(hit.exposedUntil, hit.turn);
  assert.equal(getEnemyIntent(hit)?.interrupted, true);
  assert.deepEqual(hit.events.find(event => event.type === 'companionBroken'),
    { type: 'companionBroken', kind: 'passenger', name: '无面乘客' });
});

test('假镜残影在本体入场时出现，击破的那一击免除折射，旧镜廊仍会反伤', () => {
  const state = createBattleState({ party: ['温绫', '谢霜序'], enemyId: 'mirror', withVanguard: true });
  state.enemyHp = 8;
  state.activeForms.push('loomFlow');
  const boss = swapHandCard(state, 0);
  assert.equal(boss.companionKind, 'mirror');
  assert.equal(boss.companionHp, 2);
  assert.ok(boss.events.some(event => event.type === 'companionSummoned'));
  boss.enemyShield = 1;
  setHand(boss, 'shatterLance');
  const legacy = { ...boss, hasVanguard: false, companionKind: null, companionName: null, companionHp: 0, companionMaxHp: 0 };
  const broken = play(boss, 'shatterLance').result;
  assert.equal(broken.exposedUntil, broken.turn);
  assert.ok(broken.events.some(event => event.type === 'companionBroken' && event.kind === 'mirror'));
  assert.equal(broken.events.some(event => event.type === 'reflection'), false);

  legacy.exposedUntil = legacy.turn;
  assert.ok(play(legacy, 'shatterLance').result.events.some(event => event.type === 'reflection'));
  broken.turn = 2;
  assert.equal(resolveTurn(broken).companionKind, 'mirror');
});

test('恶妖进入二阶段震出铁桩，铁桩在场应答加蚀，拆除使恶妖失衡并降蚀', () => {
  const state = createBattleState({
    party: ['林栖', '姜眠'], enemyId: 'high', affixes: ['restless'], ruleLockActive: false,
  });
  state.enemyHp = state.enemyMaxHp / 2;
  setHand(state, 'disarm', 'disarm');
  const phased = play(state, 'disarm').result;
  assert.equal(phased.phase, 2);
  assert.equal(phased.companionHp, 3);
  assert.equal(getEnemyIntent(phased)?.name, '覆名崩天');
  assert.equal(getEnemyIntent(phased)?.damage, Math.floor(42 * 1.25));
  const responding = { ...phased, enemyActionCount: 1 };
  const reply = resolveTurn(responding);
  assert.equal(reply.erosionByHero.林栖, responding.erosionByHero.林栖! + 16 + 6);
  assert.equal(reply.erosionByHero.姜眠, responding.erosionByHero.姜眠! + 16 + 6);

  state.phase = 2;
  state.companionKind = 'stake';
  state.companionName = '覆名铁桩';
  state.companionHp = 3;
  state.companionMaxHp = 3;
  state.erosionByHero.林栖 = state.erosionByHero.姜眠 = 30;
  const result = play(state, 'disarm', 'disarm').result;
  assert.equal(result.stunnedUntil, state.turn);
  assert.equal(result.erosionByHero.林栖, 20);
  assert.equal(result.erosionByHero.姜眠, 22);
  assert.deepEqual(result.events.find(event => event.type === 'companionBroken'),
    { type: 'companionBroken', kind: 'stake', name: '覆名铁桩' });
});

test('三只规则怪破锁切招，秽鬼和猎手到半血时切招', () => {
  const unlocks: [EnemyId, string, string][] = [
    ['flower', '花压', '枯藤绞杀'], ['platform', '追车', '急刹冲撞'], ['mirror', '拟身', '镜刃交错'],
  ];
  for (const [enemyId, locked, unlocked] of unlocks) {
    const state = createBattleState({ party: ['林栖'], enemyId, affixes: ['restless'] });
    assert.equal(getEnemyIntent(state)?.name, locked);
    assert.equal(getEnemyIntent(resolveTurn(state, { unlockLock: true }))?.name, unlocked);
  }

  for (const [enemyId, name, damage] of [['street', '急爪撕影', 18], ['hunter', '双剪断章', 43]] as const) {
    const state = createBattleState({ party: ['谢霜序'], enemyId, affixes: ['thickShell'] });
    state.enemyHp = state.enemyMaxHp / 2;
    const phased = play(state, 'frostTouch').result;
    assert.ok(phased.events.some(event => event.type === 'phaseChange'));
    assert.equal(getEnemyIntent(phased)?.name, name);
    assert.equal(getEnemyIntent(phased)?.damage, damage);
    if (enemyId === 'street') {
      assert.equal(phased.streetPhase2, true);
      assert.equal(phased.shadowShell, 2);
    } else {
      assert.equal(phased.phase, 2);
      assert.equal(resolveTurn({ ...phased, enemyActionCount: 1 }).deviceMode, 'lock');
    }
  }
});

test('厚壳开场两层并在回满盾时补壳，躁动缩短敌动，顽念只提前首次回盾', () => {
  const mirror = createBattleState({ party: ['林栖'], enemyId: 'mirror', affixes: ['restless'] });
  assert.equal(mirror.enemyActionMax, 4);
  const state = createBattleState({
    party: ['谢霜序'], enemyId: 'street', affixes: ['thickShell', 'restless', 'ironWill'],
  });
  assert.equal(state.shadowShell, 2);
  assert.equal(state.enemyActionCount, 3);
  const first = play(state, 'frostTouch').result;
  assert.equal(first.ironWillUsed, true);
  assert.equal(first.enemyShield, first.enemyMaxShield);
  assert.equal(first.shadowShell, 1);
  const second = play(first, 'frostTouch').result;
  const broke = second.events.find(event => event.type === 'break');
  assert.ok(broke);
  assert.equal(broke.shieldReturnTurn, first.turn + 2);
  assert.equal(second.enemyShield, 0);
});

test('蚀雾只在造成体力伤害时生效，噬灵达到 4 张才扣灵', () => {
  const fog = createBattleState({ party: ['林栖'], enemyId: 'street', affixes: ['erosionFog'] });
  fog.enemyActionCount = 1;
  assert.equal(resolveTurn(fog).erosionByHero.林栖, fog.erosionByHero.林栖! + 5);
  assert.equal(resolveTurn({ ...fog, block: 15 }).erosionByHero.林栖, fog.erosionByHero.林栖);

  const leech = createBattleState({ party: ['林栖'], enemyId: 'street', affixes: ['manaLeech'], mp: 14 });
  setHand(leech, 'tacticWard');
  const three = play(leech, 'warmTea', 'luckySlip', 'tacticWard').result;
  assert.equal(three.events.some(event => event.type === 'affixTrigger'), false);
  setHand(leech, 'tacticWard', 'tacticFocus');
  const four = play(leech, 'warmTea', 'luckySlip', 'tacticWard', 'tacticFocus');
  assert.equal(four.mpAfterPlayerAction - four.projectedMpAfter, 2);
  assert.deepEqual(four.result.events.find(event => event.type === 'affixTrigger'),
    { type: 'affixTrigger', affix: 'manaLeech' });
});

test('棘甲反弹单段主攻，击破护盾和多段攻击免伤', () => {
  const state = createBattleState({ party: ['姜眠', '谢霜序'], enemyId: 'high', affixes: ['thornWard'] });
  const thorn = play(state, 'frostTouch').result;
  assert.equal(thorn.hp, state.hp - 3);
  assert.equal(play(state, 'shadowStep').result.hp, state.hp);
  const breakable = { ...state, enemyShield: 1, ruleLockActive: false };
  assert.equal(play(breakable, 'frostTouch').result.hp, state.hp);
});

test('v3 牌序和可读标签保留新机制，v2 读取时恢复旧默认值', () => {
  const state = makeDemoBattle(DEFAULT_STAT_DATA, true, 'mirror', ['温绫'], undefined,
    { withVanguard: true, affixes: ['restless', 'thickShell'] });
  const floor = demoStatData(DEFAULT_STAT_DATA, state);
  const first = battleStateFromStatData(floor);
  assert.ok(first);
  assert.equal(first.wave, 1);
  assert.equal(first.hasVanguard, true);
  assert.equal(first.bossRuleLock, true);
  assert.equal(first.ruleLockActive, false);
  assert.equal(first.enemyActionMax, 3);
  assert.equal(first.enemyMaxShield, 2);

  state.enemyHp = 8;
  state.activeForms.push('loomFlow');
  const boss = swapHandCard(state, 0);
  boss.ironWillUsed = true;
  const bossFloor = demoStatData(DEFAULT_STAT_DATA, boss);
  const token = compactDeckToken(boss);
  const data = JSON.parse(atob(token.replaceAll('-', '+').replaceAll('_', '/')));
  assert.equal(data[0], 3);
  const restored = battleStateFromStatData(bossFloor);
  assert.ok(restored);
  for (const field of ['wave', 'hasVanguard', 'bossRuleLock', 'companionKind', 'companionName', 'companionHp',
    'companionMaxHp', 'affixes', 'ironWillUsed', 'enemyActionCount', 'enemyActionMax'] as const) {
    assert.deepEqual(restored[field], boss[field], field);
  }

  bossFloor.战局.下回合意图 = bossFloor.战局.下回合意图.replace(/、牌序 [\w-]+$/, '');
  const fallback = battleStateFromStatData(bossFloor);
  assert.ok(fallback);
  assert.equal(fallback.wave, 2);
  assert.equal(fallback.hasVanguard, true);
  assert.equal(fallback.companionHp, 2);
  assert.deepEqual(fallback.affixes, boss.affixes);

  data[0] = 2;
  const older = btoa(JSON.stringify(data.slice(0, 22))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  assert.equal(restoreCompactDeck(boss, older), true);
  assert.deepEqual([boss.wave, boss.hasVanguard, boss.companionKind, boss.companionHp, boss.affixes], [2, false, null, 0, []]);
  assert.equal(boss.ironWillUsed, false);

  const street = createBattleState({ party: ['林栖'], enemyId: 'street', affixes: ['thickShell'] });
  street.streetPhase2 = true;
  street.shadowShell = 4;
  const streetRestored = battleStateFromStatData(demoStatData(DEFAULT_STAT_DATA, street));
  assert.equal(streetRestored?.streetPhase2, true);
  assert.equal(streetRestored?.shadowShell, 4);
});

test('街头秽鬼变体保持 id 兼容，按显式名称或种子轮换三套立绘', () => {
  assert.equal(resolveEnemyVisual('street').src, ENEMY_ASSETS.street);
  assert.equal(resolveStreetVariantVisual('枯花食影鬼').src, STREET_VARIANT_ASSETS[1].src);
  assert.equal(resolveStreetVariantVisual('巷口裂口影').src, STREET_VARIANT_ASSETS[2].src);
  assert.equal(resolveStreetVariantVisual('街头秽鬼', '').src, ENEMY_ASSETS.street);
  const picked = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'demo-1', 'demo-2', 'demo-3']
    .map(seed => {
      const v = resolveStreetVariantVisual('街头秽鬼', seed);
      assert.equal(v.id, 'street');
      return v.src;
    }));
  assert.equal(picked.size, 3);
});
