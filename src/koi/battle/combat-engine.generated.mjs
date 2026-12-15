// AUTO-SYNCED FROM combat-engine.mjs (sha256: eac7e7107e70f1ca892089991b3193d02e079c76e38392ecfa699e766734fae3)
// Do not edit manually; re-run node scripts/sync-shoujing-engine.mjs after updating worldbook combat engine.

// V4.4 路线 A. The worldbook's 04, 05 and 30–35 entries define the rules and panels.
function freezeTree(value) {
  if (value && typeof value === "object") {
    Object.values(value).forEach(freezeTree);
    Object.freeze(value);
  }
  return value;
}

export const COMBAT_RULES = freezeTree({
  maxHp: 100, maxMp: 60, openingMpFloor: 12, roundMp: 11,
  slots: 2, maxMergedCards: 1, normalCost: 6, mergedCost: 12, ritualCost: 12,
  tuningCost: 5, retreatCost: 15, synergyMp: 2, maxPassion: 5,
  damageDivisor: 4, shieldPenalty: 1, exposedBonus: 2, weaknessDamage: 4, weaknessShield: 1,
  fortuneDamage: 11, fortuneShield: 1, maxFrost: 6, frostDamage: 4,
  shieldReturnDelay: 2, maxPressure: 2, pressureErosion: 3, purifyErosion: 23,
  criticalErosion: 100, erosionWarning: 80, charmErosion: 65,
  mirrorFavor: 70, mirrorErosion: 40, rampageErosion: 60, rampageHp: 25, rampageMp: 12,
  rest: { mp: 30, erosion: 20 }, upgradedRest: { mp: 40, erosion: 25 },
});

export const TUNING_ACTIONS = freezeTree({
  catalyze: { name: "催化合星", cost: COMBAT_RULES.tuningCost },
  inspire: { name: "渡灵激昂", cost: COMBAT_RULES.tuningCost },
  purify: { name: "净浊定心", cost: COMBAT_RULES.tuningCost },
});

export const ENGRAVINGS = freezeTree({
  破冰刃: { name: "破冰刃", attack: 5, shield: 1 },
  断丝铭: { name: "断丝铭", block: 7, intents: ["charge", "release", "restore", "device"] },
  镇魂纹: { name: "镇魂纹", charges: 3, erosionReduction: 8 },
});

export const HEROES = freezeTree({
  林栖: {
    name: "林栖", weakness: "福运", favor: 80, erosion: 5,
    cards: {
      goldenWard: { name: "金障护宅", ranks: [
        { attack: 10, shield: 1, block: 14, selfErosion: 1, fortune: true },
        { attack: 15, shield: 1, block: 21, selfErosion: 2, fortune: true },
      ] },
      warmTea: { name: "暖茶回气", ranks: [
        { attack: 0, shield: 0, block: 10, heal: 6, mp: 4, teamCleanse: 3, fortune: true },
        { attack: 0, shield: 0, block: 16, heal: 10, mp: 7, teamCleanse: 5, fortune: true },
      ] },
    },
    ritual: { id: "fortuneRitual", name: "座敷福运·万邪不侵", effects: {
      attack: 16, shield: 1, block: 28, heal: 15, mp: 8, teamCleanse: 8, clearPressure: true, fortune: true,
    } },
  },
  谢霜序: {
    name: "谢霜序", weakness: "极寒", favor: 55, erosion: 20,
    cards: {
      frostSpike: { name: "霜缚冰刺", ranks: [
        { attack: 19, shield: 1, frost: 2, selfErosion: 4 },
        { attack: 28, shield: 2, frost: 3, selfErosion: 7 },
      ] },
      frostWard: { name: "凛风障壁", ranks: [
        { attack: 12, shield: 1, frost: 1, block: 14, weak: true, selfErosion: 1 },
        { attack: 19, shield: 1, frost: 2, block: 23, weak: true, selfErosion: 2 },
      ] },
    },
    ritual: { id: "blizzard", name: "凛冬神域·吹雪葬", effects: {
      attack: 33, shield: 2, frost: 1, weak: true, detonate: true, selfErosion: 10,
    } },
  },
  温绫: {
    name: "温绫", weakness: "丝缚", favor: 65, erosion: 10,
    cards: {
      silkCounter: { name: "冷丝反制", ranks: [
        { attack: 12, shield: 1, trap: 1, selfErosion: 3 },
        { attack: 18, shield: 1, trap: 2, selfErosion: 5 },
      ] },
      silkLure: { name: "破绽牵引", ranks: [
        { attack: 16, shield: 1, exposed: 1, thread: 1, selfErosion: 4 },
        { attack: 24, shield: 1, exposed: 1, thread: 1, selfErosion: 7 },
      ] },
    },
    ritual: { id: "webRitual", name: "络新妇·天罗缚魔阵", effects: {
      attack: 33, shield: 2, exposed: 2, thread: 2, selfErosion: 9,
    } },
  },
  姜眠: {
    name: "姜眠", weakness: "极速", favor: 60, erosion: 5,
    cards: {
      twinClaw: { name: "双尾疾抓", ranks: [
        { attack: 20, shield: 1, multiHit: true, pursuit: { attack: 7, shield: 0 }, selfErosion: 2 },
        { attack: 29, shield: 1, multiHit: true, pursuit: { attack: 12, shield: 1 }, selfErosion: 3 },
      ] },
      disarm: { name: "影步破械", ranks: [
        { attack: 16, shield: 1, block: 6, deviceErosionReduction: 14, selfErosion: 1 },
        { attack: 24, shield: 2, block: 10, deviceErosionReduction: 19, selfErosion: 2 },
      ] },
    },
    ritual: { id: "twinSoul", name: "百年猫又·双尾裂魂斩", effects: {
      attack: 33, shield: 1, multiHit: true, executeBonus: 13, selfErosion: 5,
    } },
  },
  江晚照: {
    name: "江晚照", weakness: "破魔", favor: 45, erosion: 30,
    cards: {
      heavyCleave: { name: "赤鬼重劈", ranks: [
        { attack: 26, shield: 1, selfErosion: 15 },
        { attack: 36, shield: 2, selfErosion: 20 },
      ] },
      ogreMight: { name: "镇恶鬼威", ranks: [
        { attack: 13, shield: 1, block: 11, weak: true, selfErosion: -12 },
        { attack: 19, shield: 1, block: 19, weak: true, selfErosion: -17 },
      ] },
    },
    ritual: { id: "hannyaRitual", name: "般若鬼面·破魔狂斩", effects: {
      attack: 42, shield: 2, selfErosion: 26,
    } },
  },
});

export const ENEMIES = freezeTree({
  street: {
    name: "街头秽鬼", worldbookNumber: 30, hp: 100, shield: 2, soloHp: 90, soloShield: 2,
    weaknesses: ["极寒", "极速"], ruleLock: false,
    intents: [
      { name: "扑咬", type: "attack", damage: 15 },
      { name: "阴寒", type: "attack", damage: 10, erosion: 9 },
      { name: "吞影", type: "restore", damage: 8, shield: 1 },
    ],
  },
  flower: {
    name: "花境执念·白桔梗花灵", worldbookNumber: 31, hp: 190, shield: 3, soloHp: 165, soloShield: 3,
    weaknesses: ["福运", "极寒"], ruleLock: true, lockedShieldRegen: 1,
    taboo: { name: "荆棘反噬", damage: 25, erosion: 20, restoreAll: true },
    intents: [
      { name: "花压", type: "attack", damage: 20, erosion: 4 },
      { name: "养根", type: "restore", damage: 12, shield: 1 },
      { name: "花雾", type: "attack", damage: 24, erosion: 8 },
    ],
  },
  platform: {
    name: "巡轨执念·末班报站灵", worldbookNumber: 32, hp: 220, shield: 3, soloHp: 185, soloShield: 3,
    weaknesses: ["丝缚", "破魔"], ruleLock: true,
    periodicDamage: { firstTurn: 2, every: 3, damage: 6 },
    taboo: { name: "规则点名", damage: 30, erosion: 20 },
    intents: [
      { name: "追车", type: "attack", damage: 23 },
      { name: "点名蓄力", type: "charge", damage: 10, erosion: 3 },
      { name: "封站释放", type: "release", damage: 32, erosion: 11, uncharged: { damage: 15, erosion: 4 } },
    ],
  },
  mirror: {
    name: "映影执念·镜廊替身", worldbookNumber: 33, hp: 230, shield: 4, soloHp: 195, soloShield: 4,
    weaknesses: ["福运", "极速"], ruleLock: true, reflection: { threshold: 24, damage: 5 },
    taboo: { name: "碎镜反噬", damage: 20, erosion: 20, target: "江晚照" },
    intents: [
      { name: "拟身", type: "attack", damage: 25, erosion: 4 },
      { name: "照影", type: "attack", damage: 18, erosion: 10 },
      { name: "镜缝", type: "restore", damage: 15, shield: 1 },
    ],
  },
  high: {
    name: "高位狂化恶妖", worldbookNumber: 34, hp: 470, shield: 5, soloHp: 360, soloShield: 4,
    weaknesses: ["极寒", "破魔"], ruleLock: true,
    taboo: { name: "引浊铁桩反伤", damage: 30, erosion: 15 },
    intents: [
      { name: "崩裂起势", type: "charge", damage: 13, erosion: 5 },
      { name: "崩裂释放", type: "release", damage: 48, erosion: 23, uncharged: { damage: 21, erosion: 7 } },
      { name: "浊气咆哮", type: "restore", damage: 22, erosion: 8, shield: 2, pressure: true },
      { name: "裂地", type: "attack", damage: 34, erosion: 9 },
    ],
  },
  hunter: {
    name: "灰烬退魔师猎手", worldbookNumber: 35, hp: 240, shield: 4, soloHp: 205, soloShield: 4,
    weaknesses: ["丝缚", "极速"], ruleLock: false, devicePressureThreshold: 12,
    intents: [
      { name: "封妖铁索", type: "device", damage: 26, erosion: 20 },
      { name: "引浊钉桩", type: "device", damage: 29, erosion: 16 },
      { name: "燃魂盐弹", type: "attack", damage: 31, erosion: 4 },
    ],
  },
});

const R = COMBAT_RULES;
// This order also breaks hunter focus ties and assigns 镇魂纹 charges on a team hit.
const HERO_ORDER = Object.keys(HEROES);
const clamp = (value, max, fallback = 0) =>
  Math.min(max, Math.max(0, Number.isFinite(value) ? Math.trunc(value) : fallback));
const partyMap = (party, value) => Object.fromEntries(party.map(id => [id, value(id)]));

export function createBattleState({
  party, enemyId, hp = R.maxHp, mp = R.maxMp, erosionByHero = {}, favorByHero = {},
  ruleLockActive, engraving = null, charmCount = 1,
}) {
  if (!Array.isArray(party) || party.length < 1 || party.length > 3 ||
      new Set(party).size !== party.length || [...party].some(id => !Object.hasOwn(HEROES, id))) {
    throw new RangeError("party must contain one to three distinct heroine IDs");
  }
  if (!Object.hasOwn(ENEMIES, enemyId)) throw new RangeError(`Unknown enemy: ${enemyId}`);
  if (engraving !== null && !Object.hasOwn(ENGRAVINGS, engraving)) {
    throw new RangeError(`Unknown engraving: ${engraving}`);
  }
  const enemy = ENEMIES[enemyId];
  const solo = party.length === 1;
  const enemyMaxHp = solo ? enemy.soloHp : enemy.hp;
  const enemyMaxShield = solo ? enemy.soloShield : enemy.shield;
  const openingMp = clamp(mp, R.maxMp, R.maxMp);
  const startingHp = clamp(hp, R.maxHp, R.maxHp);
  return {
    party: [...party], enemyId, enemyHp: enemyMaxHp, enemyMaxHp,
    enemyShield: enemyMaxShield, enemyMaxShield,
    ruleLockActive: ruleLockActive ?? enemy.ruleLock,
    hp: startingHp, mp: Math.max(R.openingMpFloor, openingMp),
    mpFloorApplied: openingMp < R.openingMpFloor,
    erosionByHero: partyMap(HERO_ORDER, id => clamp(erosionByHero[id], R.criticalErosion, HEROES[id].erosion)),
    favorByHero: partyMap(HERO_ORDER, id => clamp(favorByHero[id], 100, HEROES[id].favor)),
    passionByHero: partyMap(party, () => 0),
    pressureByHero: partyMap(party, () => 0),
    mirrorUsedByHero: partyMap(party, () => false),
    engraving, wardCharges: engraving === "镇魂纹" ? ENGRAVINGS.镇魂纹.charges : 0,
    charmCount: clamp(charmCount, Number.MAX_SAFE_INTEGER),
    turn: 1, status: startingHp > 0 ? "active" : "lost",
    frost: 0, fortuneUntil: 0, threadUntil: 0, exposedUntil: 0,
    shieldReturnTurn: 0, charged: false, events: [],
  };
}

function cardVariant(heroId, cardId, name, stars, cost, effects) {
  return { heroId, cardId, name, stars, cost, kind: stars === null ? "ritual" : "normal", effects };
}

// A card entry can be put directly into action.slots. The optional tuning previews an inspired ritual.
export function getAvailableCards(state, { tuning } = {}) {
  if (state.status !== "active") return [];
  const cards = [];
  for (const heroId of state.party) {
    const hero = HEROES[heroId];
    for (const [cardId, { name, ranks }] of Object.entries(hero.cards)) {
      cards.push(cardVariant(heroId, cardId, name, 1, R.normalCost, ranks[0]));
      if (state.turn % 2 === 0) cards.push(cardVariant(heroId, cardId, name, 2, R.mergedCost, ranks[1]));
    }
    const inspiration = tuning?.type === "inspire" && tuning.heroId === heroId ? 1 : 0;
    if (state.passionByHero[heroId] + inspiration >= R.maxPassion) {
      const { id, name, effects } = hero.ritual;
      cards.push(cardVariant(heroId, id, name, null, R.ritualCost, effects));
    }
  }
  return cards;
}

export function getEnemyIntent(state) {
  if (state.status !== "active") return null;
  const enemy = ENEMIES[state.enemyId];
  const intent = enemy.intents[(state.turn - 1) % enemy.intents.length];
  const focus = intent.type === "device"
    ? HERO_ORDER.filter(id => state.party.includes(id)).reduce((highest, id) =>
      state.erosionByHero[id] > state.erosionByHero[highest] ? id : highest)
    : null;
  const { firstTurn, every, damage: bonus } = enemy.periodicDamage ?? {};
  const payload = intent.uncharged && !state.charged ? intent.uncharged : intent;
  const boosted = state.turn >= firstTurn && (state.turn - firstTurn) % every === 0;
  return { ...intent, damage: payload.damage + (boosted ? bonus : 0), erosion: payload.erosion ?? 0, focus };
}

function planTurn(state, action) {
  if (state.status !== "active") throw new RangeError("Battle is already over");
  const { tuning = null, slots = [], retreat = false } = action;
  if (!Array.isArray(slots) || slots.length > R.slots) throw new RangeError("Use at most two action slots");
  if (retreat) {
    if (tuning || slots.some(Boolean) || action.unlockLock || action.violateTaboo) {
      throw new RangeError("Retreat is a standalone action");
    }
    if (state.mp < R.retreatCost) throw new RangeError("Not enough MP to retreat");
    return { slots: [], cost: R.retreatCost };
  }
  if (action.violateTaboo && !ENEMIES[state.enemyId].taboo) throw new RangeError("This enemy has no taboo");
  if (tuning) {
    if (!Object.hasOwn(TUNING_ACTIONS, tuning.type)) throw new RangeError("Unknown tuning action");
    if (tuning.type === "catalyze") {
      if (!Number.isInteger(tuning.slotIndex) || !slots[tuning.slotIndex] ||
          tuning.slotIndex < 0 || tuning.slotIndex >= R.slots) {
        throw new RangeError("Catalyze requires a filled slot");
      }
    } else if (!state.party.includes(tuning.heroId)) {
      throw new RangeError("Tuning requires a present heroine");
    }
  }
  const available = getAvailableCards(state, { tuning });
  const filled = Array.from(slots, (choice, index) => {
    if (choice == null) return null;
    const card = available.find(entry => entry.heroId === choice.heroId && entry.cardId === choice.cardId &&
      entry.stars === (choice.stars === undefined ? (entry.kind === "ritual" ? null : 1) : choice.stars));
    if (!card) throw new RangeError(`Card unavailable in slot ${index + 1}`);
    if (tuning?.type !== "catalyze" || tuning.slotIndex !== index) return card;
    if (card.stars !== 1) throw new RangeError("Catalyze requires a 1-star card");
    return { ...card, stars: 2, effects: HEROES[card.heroId].cards[card.cardId].ranks[1], catalyzed: true };
  });
  const played = filled.filter(Boolean);
  if (new Set(played.map(card => card.name)).size !== played.length) {
    throw new RangeError("The same card name may only be used once per turn");
  }
  if (played.filter(card => card.stars === 2).length > R.maxMergedCards) {
    throw new RangeError("Only one 2-star card may be used per turn");
  }
  const cost = played.reduce((sum, card) => sum + card.cost, tuning ? R.tuningCost : 0);
  if (state.mp < cost) throw new RangeError("Not enough MP to prepay the turn");
  return { slots: filled, cost };
}

function gainMp(state, amount) {
  state.mp = clamp(state.mp + amount, R.maxMp);
}

function changeErosion(state, heroId, amount, action, source) {
  if (!amount) return;
  const value = clamp(state.erosionByHero[heroId] + amount, R.criticalErosion);
  state.erosionByHero[heroId] = value;
  state.events.push({ type: "erosion", heroId, source, amount, value });
  if (value < R.criticalErosion) return;

  if (action.useCharmOnCritical && state.charmCount > 0) {
    state.charmCount--;
    state.erosionByHero[heroId] = R.charmErosion;
    state.events.push({ type: "criticalCharm", heroId, erosion: R.charmErosion });
  } else if (action.useMirrorOnCritical && state.favorByHero[heroId] >= R.mirrorFavor &&
             !state.mirrorUsedByHero[heroId]) {
    state.mirrorUsedByHero[heroId] = true;
    state.erosionByHero[heroId] = R.mirrorErosion;
    state.passionByHero[heroId] = R.maxPassion;
    state.events.push({ type: "trueNameMirror", heroId, erosion: R.mirrorErosion, passion: R.maxPassion });
  } else {
    state.hp = clamp(state.hp - R.rampageHp, R.maxHp);
    gainMp(state, -R.rampageMp);
    state.passionByHero[heroId] = 0;
    state.erosionByHero[heroId] = R.rampageErosion;
    state.events.push({ type: "rampage", heroId, erosion: R.rampageErosion });
  }
}

function receiveDamage(state, damage, action, source) {
  if (damage >= state.hp && state.hp > 0 && action.useCharmOnFatal && state.charmCount > 0) {
    state.charmCount--;
    state.hp = 1;
    state.events.push({ type: "fatalCharm", source });
  } else {
    state.hp = clamp(state.hp - damage, R.maxHp);
  }
}

function hitEnemy(state, damage) {
  state.enemyHp = Math.max(state.ruleLockActive ? 1 : 0, state.enemyHp - damage);
}

function stripShield(state, amount) {
  const before = state.enemyShield;
  state.enemyShield = Math.max(state.ruleLockActive ? 1 : 0, before - amount);
  if (before === 0 || state.enemyShield !== 0) return false;
  state.shieldReturnTurn = state.turn + R.shieldReturnDelay;
  state.charged = false;
  state.events.push({ type: "break", shieldReturnTurn: state.shieldReturnTurn });
  return true;
}

function restoreShield(state, amount) {
  state.enemyShield = Math.min(state.enemyMaxShield, state.enemyShield + amount);
}

function brokeThisTurn(state) {
  return state.shieldReturnTurn === state.turn + R.shieldReturnDelay;
}

function coefficient(state, erosionBonus = 0) {
  const exposed = brokeThisTurn(state) || state.exposedUntil >= state.turn;
  return R.damageDivisor - (state.enemyShield > 0 ? R.shieldPenalty : 0) +
    (exposed ? R.exposedBonus : 0) + erosionBonus;
}

function detonateFrost(state) {
  if (!state.frost) return;
  const damage = state.frost * R.frostDamage;
  hitEnemy(state, damage);
  state.events.push({ type: "frostBurst", layers: state.frost, damage });
  state.frost = 0;
}

function attackEnemy(state, { attack, shield }, type, details = {}, erosionBonus = 0, executeBonus = 0) {
  const shieldBefore = state.enemyShield;
  const broke = stripShield(state, shield);
  if (executeBonus && (brokeThisTurn(state) || state.enemyHp * 4 <= state.enemyMaxHp)) {
    attack += executeBonus;
  }
  const coeff = coefficient(state, erosionBonus);
  const damage = Math.floor(attack * coeff / R.damageDivisor);
  hitEnemy(state, damage);
  state.events.push({ type, ...details, baseDamage: attack, coeff, damage, shieldDamage: shieldBefore - state.enemyShield });
  if (broke) detonateFrost(state);
  return damage;
}

function playCard(state, round, card, slotIndex, action) {
  const { heroId, cardId, stars, effects } = card;
  const { frost = 0, attack, shield, exposed, thread, selfErosion = 0 } = effects;
  const { weaknesses, reflection } = ENEMIES[state.enemyId];
  const preAttackErosion = state.erosionByHero[heroId];
  const details = { heroId, cardId, slotIndex, stars };
  state.passionByHero[heroId] = stars === null ? 0 : Math.min(R.maxPassion, state.passionByHero[heroId] + stars);
  state.frost = Math.min(R.maxFrost, state.frost + frost);
  if (exposed) state.exposedUntil = Math.max(state.exposedUntil, state.turn + exposed - 1);
  round.weak ||= Boolean(effects.weak);
  round.block += effects.block ?? 0;
  round.trap = Math.max(round.trap, effects.trap ?? 0);
  round.disarm = Math.max(round.disarm, effects.deviceErosionReduction ?? 0);

  if (attack > 0) {
    const fortune = state.fortuneUntil >= state.turn;
    const threaded = state.threadUntil >= state.turn;
    const weakPoint = weaknesses.includes(HEROES[heroId].weakness) || (fortune && weaknesses.includes("福运"));
    const engraving = state.engraving === "破冰刃" && state.turn === 1 && round.firstAttack
      ? ENGRAVINGS.破冰刃 : null;
    let erosionBonus = 0;
    if (heroId === "江晚照" && preAttackErosion >= 50 && preAttackErosion < R.criticalErosion) {
      erosionBonus = preAttackErosion >= 75 ? 2 : 1;
    }
    if (fortune) state.fortuneUntil = 0;
    if (threaded) state.threadUntil = 0;
    round.firstAttack = false;
    const damage = attackEnemy(state, {
      attack: attack + (weakPoint ? R.weaknessDamage : 0) + (fortune ? R.fortuneDamage : 0) + (engraving?.attack ?? 0),
      shield: shield + (weakPoint ? R.weaknessShield : 0) + (fortune ? R.fortuneShield : 0) +
        (threaded ? 1 : 0) + (engraving?.shield ?? 0),
    }, "card", { ...details, weakPoint, fortune, threaded }, erosionBonus, effects.executeBonus);
    if (reflection && !effects.multiHit && damage >= reflection.threshold) {
      receiveDamage(state, reflection.damage, action, "reflection");
      state.events.push({ type: "reflection", damage: reflection.damage });
    }
    if (effects.detonate) detonateFrost(state);
    if (effects.pursuit && slotIndex === 1 && state.enemyHp > 0) {
      attackEnemy(state, effects.pursuit, "pursuit", details);
    }
  } else {
    state.events.push({ type: "card", ...details, damage: 0, shieldDamage: 0 });
  }

  if (thread) state.threadUntil = Math.max(state.threadUntil, state.turn + thread - 1);
  if (effects.fortune) state.fortuneUntil = state.turn + 1;
  if (state.hp > 0) state.hp = clamp(state.hp + (effects.heal ?? 0), R.maxHp);
  gainMp(state, effects.mp ?? 0);
  if (effects.teamCleanse || effects.clearPressure) {
    for (const id of state.party) {
      changeErosion(state, id, -(effects.teamCleanse ?? 0), action, cardId);
      if (effects.clearPressure) state.pressureByHero[id] = 0;
    }
  }
  changeErosion(state, heroId, selfErosion, action, cardId);
}

function enemyErosion(state, action, amount, source, target = null) {
  if (amount <= 0) return;
  for (const id of HERO_ORDER) {
    if (!state.party.includes(id) || (target !== null && target !== id)) continue;
    let total = amount + state.pressureByHero[id] * R.pressureErosion;
    if (state.wardCharges > 0) {
      state.wardCharges--;
      total = Math.max(0, total - ENGRAVINGS.镇魂纹.erosionReduction);
      state.events.push({ type: "soulWard", heroId: id });
    }
    changeErosion(state, id, total, action, source);
  }
}

function addPressure(state, heroId) {
  state.pressureByHero[heroId] = Math.min(R.maxPressure, state.pressureByHero[heroId] + 1);
  state.events.push({ type: "pressure", heroId, layers: state.pressureByHero[heroId] });
}

function respond(state, round, intent, action) {
  const enemy = ENEMIES[state.enemyId];
  const { type, name, focus } = intent;
  let { damage, erosion, shield = 0 } = intent;
  const charged = state.charged;
  state.charged = false;
  if (round.trap) {
    const merged = round.trap === 2;
    const canInterrupt = ["charge", "release", "restore"].includes(type);
    attackEnemy(state, {
      attack: canInterrupt ? (merged ? 9 : 6) : (merged ? 8 : 5),
      shield: canInterrupt ? (merged ? 2 : 1) : 0,
    }, "silkCounter", { intent: name, stars: round.trap });
    if (state.enemyHp === 0 || brokeThisTurn(state)) return;
    if (!canInterrupt) round.block += merged ? 10 : 7;
    if (type === "charge" || (type === "release" && state.enemyId !== "high")) {
      state.events.push({ type: "intentInterrupted", intent: name });
      return;
    }
    if (type === "release") {
      damage = Math.floor(damage / 2);
      erosion = Math.floor(erosion / 2);
    }
    if (type === "restore") shield = 0;
  }
  // A release after a skipped or interrupted charge uses the fallback in getEnemyIntent.
  state.charged = type === "charge";
  if (type === "device" && round.disarm) {
    damage = Math.floor(damage / 2);
    erosion = Math.max(0, erosion - round.disarm);
  }
  if (state.engraving === "断丝铭" && ENGRAVINGS.断丝铭.intents.includes(type)) {
    round.block += ENGRAVINGS.断丝铭.block;
  }
  const weakened = round.weak ? Math.floor(damage * 3 / 4) : damage;
  const hpDamage = Math.max(0, weakened - round.block);
  state.events.push({ type: "enemyResponse", intent: name, damage: hpDamage, block: round.block, erosion, focus,
    charged: type === "release" && charged, shield });
  receiveDamage(state, hpDamage, action, name);
  enemyErosion(state, action, erosion, name, focus);
  restoreShield(state, shield + (state.ruleLockActive ? enemy.lockedShieldRegen ?? 0 : 0));
  if (shield && intent.pressure) state.party.forEach(id => addPressure(state, id));
  if (type === "device" && erosion >= enemy.devicePressureThreshold) addPressure(state, focus);
}

function finishBattle(state, status) {
  state.status = status;
  state.pressureByHero = partyMap(state.party, () => 0);
  state.passionByHero = partyMap(state.party, () => 0);
  return state;
}

// Input and output are ready-to-act snapshots. On a surviving turn the return value
// already includes the next turn's MP recovery and any scheduled opening shield refill.
export function resolveTurn(state, action = {}) {
  const plan = planTurn(state, action);
  const next = {
    ...state, party: [...state.party], favorByHero: { ...state.favorByHero }, erosionByHero: { ...state.erosionByHero },
    passionByHero: { ...state.passionByHero }, pressureByHero: { ...state.pressureByHero },
    mirrorUsedByHero: { ...state.mirrorUsedByHero }, events: [],
  };
  gainMp(next, -plan.cost);
  next.events.push({ type: "prepay", cost: plan.cost });
  if (action.retreat) {
    next.events.push({ type: "retreat" });
    return finishBattle(next, "retreated");
  }
  if (action.unlockLock && next.ruleLockActive) {
    next.ruleLockActive = false;
    next.events.push({ type: "unlockLock" });
  }
  const intent = getEnemyIntent(next);
  const tuning = action.tuning;
  if (tuning) {
    const { type: tuningType, ...target } = tuning;
    next.events.push({ type: "tuning", tuningType, ...target });
  }
  if (tuning?.type === "inspire") {
    const id = tuning.heroId;
    next.passionByHero[id] = Math.min(R.maxPassion, next.passionByHero[id] + 1);
  } else if (tuning?.type === "purify") {
    const id = tuning.heroId;
    changeErosion(next, id, -R.purifyErosion, action, "purify");
    next.pressureByHero[id] = Math.max(0, next.pressureByHero[id] - 1);
  }
  if (action.violateTaboo) {
    const taboo = ENEMIES[next.enemyId].taboo;
    next.events.push({ type: "taboo", name: taboo.name, damage: taboo.damage });
    receiveDamage(next, taboo.damage, action, taboo.name);
    enemyErosion(next, action, taboo.erosion, taboo.name, taboo.target);
    if (taboo.restoreAll) next.enemyShield = next.enemyMaxShield;
  }

  const round = { firstAttack: true, block: 0, weak: false, trap: 0, disarm: 0 };
  const played = [];
  for (const [slotIndex, card] of plan.slots.entries()) {
    if (next.hp === 0 || next.enemyHp === 0) break;
    if (!card) continue;
    playCard(next, round, card, slotIndex, action);
    played.push(card.heroId);
  }
  if (played.length === R.slots && new Set(played).size === R.slots) {
    gainMp(next, R.synergyMp);
    next.events.push({ type: "synergy", mp: R.synergyMp });
  }
  if (next.hp > 0 && next.enemyHp > 0 && !brokeThisTurn(next)) respond(next, round, intent, action);
  if (next.hp === 0) return finishBattle(next, "lost");
  if (next.enemyHp === 0) return finishBattle(next, "won");

  next.turn++;
  gainMp(next, R.roundMp);
  for (const marker of ["fortuneUntil", "threadUntil", "exposedUntil"]) {
    if (next[marker] < next.turn) next[marker] = 0;
  }
  if (next.shieldReturnTurn === next.turn) {
    next.enemyShield = next.enemyMaxShield;
    next.shieldReturnTurn = 0;
    next.events.push({ type: "shieldRestored", shield: next.enemyShield });
  }
  return next;
}

export function formatCompactCombatTag(state) {
  if (state.status !== "active") return "态：非战斗";
  const tags = [];
  if (state.fortuneUntil >= state.turn) tags.push("福运");
  if (state.frost) tags.push(`寒霜×${state.frost}`);
  if (state.threadUntil >= state.turn) tags.push("丝线");
  if (state.exposedUntil >= state.turn) tags.push("易伤");
  if (state.shieldReturnTurn > state.turn) {
    tags.push(`破防${state.shieldReturnTurn - state.turn}轮后回满盾`);
  }
  if (state.charged) tags.push("蓄力");
  for (const id of HERO_ORDER.filter(id => state.party.includes(id))) {
    if (state.pressureByHero[id]) tags.push(`${id}压迫×${state.pressureByHero[id]}`);
    if (state.erosionByHero[id] >= R.erosionWarning) tags.push(`${id}逼近临界`);
    if (state.mirrorUsedByHero[id]) tags.push(`${id}明镜已用`);
  }
  return `态：${tags.join("、") || "无"}`;
}

export function compileTacticalPrompt(state, action = {}) {
  const plan = planTurn(state, action);
  const lines = ["【本回合战术排轴】"];
  const { tuning } = action;
  if (tuning) {
    const { name, cost } = TUNING_ACTIONS[tuning.type];
    const card = plan.slots[tuning.slotIndex];
    const target = card ? `${card.heroId} · ${card.name}（升格 2★）` : tuning.heroId;
    lines.push(`- 守境律调（${cost}灵）：${name} → ${target}`);
  }
  const [first, second] = plan.slots;
  for (let index = 0; index < R.slots; index++) {
    const card = plan.slots[index];
    if (!card) {
      lines.push(`- 槽${index + 1}：空`);
      continue;
    }
    const { heroId, name, kind, stars, effects, catalyzed } = card;
    const prefix = kind === "ritual" ? "[真名仪式] " : stars === 2 ? "[2星合星] " : "";
    const cost = catalyzed ? `${card.cost + R.tuningCost}灵，含律调` : `${card.cost}灵`;
    const hints = [];
    const weakness = HEROES[heroId].weakness;
    if (effects.attack > 0 && ENEMIES[state.enemyId].weaknesses.includes(weakness)) hints.push(`${weakness}弱点`);
    if (effects.frost) hints.push(`叠${effects.frost}霜`);
    if (index === 1 && effects.pursuit) hints.push("2槽触发双尾追击");
    if (index === 1 && first && second.heroId !== first.heroId) hints.push("两槽均完成则双人协力 +2灵");
    lines.push(`- 槽${index + 1}（${cost}）：${prefix}${heroId} · ${name}${hints.length ? `（${hints.join("；")}）` : ""}`);
  }
  const emergency = [];
  if (action.unlockLock) emergency.push("破锁互动（0灵/0伤/0盾）");
  if (action.retreat) emergency.push(`划裂撤退（${R.retreatCost}灵）`);
  if (action.violateTaboo) emergency.push(`触犯禁忌（${ENEMIES[state.enemyId].taboo.name}）`);
  const charm = [];
  if (action.useCharmOnFatal) charm.push("致命敌伤");
  if (action.useCharmOnCritical) charm.push("侵蚀临界");
  emergency.push(charm.length ? `授权守境旧护符（${charm.join("、")}）` : "未启用护符");
  if (action.useMirrorOnCritical) emergency.push("侵蚀临界可握手唤名（真名明镜）");
  lines.push(`- 牌槽外应急：${emergency.join("；")}`);
  lines.push("请按 V4.4 守境战法（四分之一档伤害、寒霜引爆、敌方意图与紧凑态标签）结算本回合战局与 MVU 变量。");
  return lines.join("\n");
}

// Accepts a finished battle snapshot or a carry object with party, hp, mp and erosionByHero.
export function applyStandardRest(carry, { upgraded = false } = {}) {
  const rest = upgraded ? R.upgradedRest : R.rest;
  const erosionByHero = { ...carry.erosionByHero };
  for (const id of carry.party) {
    erosionByHero[id] = clamp((erosionByHero[id] ?? HEROES[id].erosion) - rest.erosion, R.criticalErosion);
  }
  return { ...carry, hp: R.maxHp, mp: clamp(carry.mp + rest.mp, R.maxMp), erosionByHero };
}

function* candidateActions(state, emergency) {
  const tunings = [null, { type: "catalyze", slotIndex: 0 }, { type: "catalyze", slotIndex: 1 }];
  for (const heroId of state.party) {
    if (state.passionByHero[heroId] < R.maxPassion) tunings.push({ type: "inspire", heroId });
    if (state.erosionByHero[heroId] > 0 || state.pressureByHero[heroId] > 0) tunings.push({ type: "purify", heroId });
  }
  for (const tuning of tunings) {
    const cards = [null, ...getAvailableCards(state, { tuning })];
    for (const first of cards) {
      for (const second of cards) {
        if (first && second && first.cardId === second.cardId) continue;
        const slots = [first, second];
        const catalyst = tuning?.type === "catalyze";
        if (catalyst && slots[tuning.slotIndex]?.stars !== 1) continue;
        if (slots.filter(card => card?.stars === 2).length + Number(catalyst) > R.maxMergedCards) continue;
        if ((first?.cost ?? 0) + (second?.cost ?? 0) + (tuning ? R.tuningCost : 0) > state.mp) continue;
        yield { ...emergency, tuning, slots };
      }
    }
  }
}

function scoreTurn(before, after) {
  if (after.status === "lost") return -10000 + after.hp;
  if (after.status === "won") return 10000 + after.hp + after.mp / 10 + after.charmCount;
  const damage = before.enemyHp - after.enemyHp;
  const defense = after.hp - before.hp;
  const hpWeight = 1.35 + Math.max(0, 75 - before.hp) / 28;
  let score = damage + defense * hpWeight + (before.enemyShield - after.enemyShield) * 4;
  score += after.mp * 1.25 + Math.min(after.mp, 18) * 0.9 + after.frost * 2;
  score += (after.fortuneUntil ? 5 : 0) + (after.exposedUntil ? 6 : 0) + (after.threadUntil ? 3 : 0);
  score += (after.charmCount - before.charmCount) * 16;
  for (const id of after.party) {
    const passion = after.passionByHero[id];
    const erosion = after.erosionByHero[id];
    score += passion * 3 + (passion === R.maxPassion ? 8 : 0);
    score -= Math.max(0, erosion - 68) * 0.65 + after.pressureByHero[id] * 4;
    if (id === "江晚照" && erosion >= 50 && erosion < 83) score += 5;
    if (after.mirrorUsedByHero[id] && !before.mirrorUsedByHero[id]) score -= 8;
  }
  return score;
}

// unlockTurn=0 starts with the lock resolved; a positive turn keeps it until that turn's interaction.
export function runAiBattle({
  unlockTurn = 0, maxTurns = 30, useCharmOnFatal = true, useCharmOnCritical = true,
  useMirrorOnCritical = true, ...options
}) {
  const enemy = ENEMIES[options.enemyId];
  let state = createBattleState({
    ...options, ruleLockActive: options.ruleLockActive ?? (Boolean(enemy?.ruleLock) && unlockTurn > 0),
  });
  const history = [];
  while (state.status === "active" && history.length < maxTurns) {
    const emergency = {
      unlockLock: state.ruleLockActive && state.turn >= unlockTurn,
      useCharmOnFatal, useCharmOnCritical, useMirrorOnCritical,
    };
    let best;
    for (const action of candidateActions(state, emergency)) {
      const result = resolveTurn(state, action);
      const score = scoreTurn(state, result);
      if (!best || score > best.score) best = { action, result, score };
    }
    history.push({ turn: state.turn, action: best.action, state: best.result });
    state = best.result;
  }
  return { won: state.status === "won", turns: history.length, state, history };
}
