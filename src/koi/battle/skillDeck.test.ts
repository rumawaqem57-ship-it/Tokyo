import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CARD_META, COMBAT_RULES as RULES, ENEMY_PROFILES, KEYWORD_GLOSSARY, TACTIC_CARDS,
  chooseEpiphany, compileTacticalPrompt, createBattleState, formatCompactCombatTag, getEnemyIntent,
  resolveTurn, swapHandCard,
} from './combat-engine.generated.mjs';
import { CARD_ART_URLS, resolveCardArtUrl } from './cardAssets.ts';
import { ENEMY_ASSETS, resolveEnemyVisual } from './enemyAssets.ts';
import type { BattleState, CardId } from './combat-engine.d.ts';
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
  data.战局.下回合意图 = '第3轮 · 拟身｜态：敌动 2/5、崩溃 谢霜序(剩1)、灵光 温茶奉客:guard、策令 定境护幕、牌序 invalid';
  const state = battleStateFromStatData(data);
  assert.ok(state);
  assert.equal(state.enemyActionCount, 2);
  assert.equal(state.epiphanyByCard.warmTea, 'guard');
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
