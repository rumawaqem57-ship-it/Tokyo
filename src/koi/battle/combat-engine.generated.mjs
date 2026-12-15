// AUTO-SYNCED FROM combat-engine.mjs (sha256: 36ebca3603544a536037e7b3216eec553646ccae9493eb7f3b62f5d99562f01d)
// Do not edit manually; re-run node scripts/sync-shoujing-engine.mjs after updating worldbook combat engine.

// V4.5 守境战法
function freezeTree(value) {
  if (value && typeof value === "object") {
    Object.values(value).forEach(freezeTree);
    Object.freeze(value);
  }
  return value;
}

const normalCost = 6;
const tuningCost = 5;
const catalyzeTotalCost = normalCost + tuningCost;

export const COMBAT_RULES = freezeTree({
  maxHp: 100, maxMp: 60, openingMpFloor: 12, roundMp: 11,
  slots: 2, maxMergedCards: 1, normalCost, catalyzeTotalCost, mergedCost: catalyzeTotalCost, ritualCost: 12,
  tuningCost, retreatCost: 15, synergyMp: 2, maxPassion: 5,
  damageDivisor: 4, shieldPenalty: 1, exposedBonus: 2, weaknessDamage: 4, weaknessShield: 1,
  fortuneDamage: 11, fortuneShield: 1, maxFrost: 6, frostDamage: 4,
  shieldReturnDelay: 2, purifyErosion: 23,
  criticalErosion: 100, erosionWarning: 80, charmErosion: 65,
  mirrorFavor: 70, mirrorErosion: 40, rampageErosion: 60, rampageHp: 25, rampageMp: 12,
  rest: { mp: 35, erosion: 25 },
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
  回响铃: { name: "回响铃", secondHeroPassion: 1 },
  引灯匣: { name: "引灯匣", firstBreakMp: 8 },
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
      attack: 16, shield: 1, block: 28, heal: 15, mp: 8, teamCleanse: 8, fortune: true,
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
    name: "街头秽鬼", worldbookNumber: 30, hp: 190, shield: 2, soloHp: 90, soloShield: 2,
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
      { name: "浊气咆哮", type: "restore", damage: 22, erosion: 8, shield: 2 },
      { name: "裂地", type: "attack", damage: 34, erosion: 9 },
    ],
  },
  hunter: {
    name: "灰烬退魔师猎手", worldbookNumber: 35, hp: 240, shield: 4, soloHp: 205, soloShield: 4,
    weaknesses: ["丝缚", "极速"], ruleLock: false,
    intents: [
      { name: "封妖铁索", type: "device", damage: 26, erosion: 20 },
      { name: "引浊钉桩", type: "device", damage: 29, erosion: 16 },
      { name: "燃魂盐弹", type: "attack", damage: 31, erosion: 4 },
    ],
  },
});

function enemyProfile(id, shortName, aliases, tier, traitSummary) {
  return { id, name: ENEMIES[id].name, shortName, aliases, tier, traitSummary };
}

const { periodicDamage: trainShock } = ENEMIES.platform;
const { reflection } = ENEMIES.mirror;
export const ENEMY_PROFILES = freezeTree({
  street: enemyProfile("street", "街头秽鬼", ["秽鬼", "街头鬼"], "街头秽鬼",
    "会用吞影补盾，极寒和极速攻击更容易削掉护盾。"),
  flower: enemyProfile("flower", "白桔梗花灵", ["白桔梗花灵", "白桔梗", "花灵", "白桔梗花境"], "规则怪谈",
    "解锁前最后 1 层盾削不掉，花灵应答后还会补盾。"),
  platform: enemyProfile("platform", "末班报站灵", ["末班报站灵", "报站灵", "第四站台", "第4站台"], "规则怪谈",
    `解锁前保留最后 1 层盾，从第 ${trainShock.firstTurn} 轮起每隔 ${trainShock.every} 轮有车震，应答额外加 ${trainShock.damage} 点伤害。`),
  mirror: enemyProfile("mirror", "镜廊替身", ["镜廊", "镜中替身", "旧廊镜中替身"], "规则怪谈",
    `解锁前保留最后 1 层盾，单段主攻打出至少 ${reflection.threshold} 点伤害时会被折射反伤 ${reflection.damage} 点。`),
  high: enemyProfile("high", "高位狂化恶妖", ["高位恶妖", "狂化恶妖", "高位狂化"], "高位恶妖",
    "解锁前保留最后 1 层盾，打断崩裂起势能减轻下一次崩裂释放的伤害。"),
  hunter: enemyProfile("hunter", "灰烬退魔师猎手", ["灰烬猎手", "陆烬", "灰烬退魔师"], "灰烬退魔师",
    "器械盯住回合开始时侵蚀最高的搭档，破械能减轻伤害和侵蚀。"),
});

function normalizeEnemyName(name) {
  return name.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

const enemyNames = Object.values(ENEMY_PROFILES).map(({ id, name, shortName, aliases }) =>
  [id, [name, shortName, ...aliases].map(normalizeEnemyName)]);

export function resolveEnemyIdByName(name) {
  if (typeof name !== "string") return null;
  const query = normalizeEnemyName(name);
  if (query.length < 2) return null;
  let match = null;
  let best = 0;
  for (const [id, names] of enemyNames) {
    if (id === query || names.includes(query)) return id;
    const score = Math.max(...names.map(candidate => {
      if (query.includes(candidate)) return candidate.length;
      return candidate.includes(query) ? query.length : 0;
    }));
    if (score > best) {
      best = score;
      match = id;
    } else if (score === best) {
      match = null;
    }
  }
  return match;
}

const R = COMBAT_RULES;
// This order also breaks hunter focus ties and assigns 镇魂纹 charges on a team hit.
const HERO_ORDER = Object.keys(HEROES);
const clamp = (value, max, fallback = 0) =>
  Math.min(max, Math.max(0, Number.isFinite(value) ? Math.trunc(value) : fallback));
const partyMap = (party, value) => Object.fromEntries(party.map(id => [id, value(id)]));

function withoutLegacyDebuff({ pressure, pressureByHero, ...snapshot }) {
  return snapshot;
}

export const KEYWORD_GLOSSARY = freezeTree({
  福运: "下轮结束前，下一次主攻加11伤和1削盾",
  寒霜: "最多6层，破防或引爆时每层造成4点固定伤害",
  丝缚: "丝阵反制敌招，丝线让下次主攻多削1盾",
  易伤: "持续期间，伤害倍率增加50个百分点",
  尾击: "放在第2槽，主攻后敌人仍在就追加一击",
  多段: "连击可避开镜廊替身的单段反伤",
  虚弱: "本轮敌方应答伤害降低四分之一",
  狂蚀: "自身侵蚀达50或75，主攻倍率各升一档",
  破防: "削光护盾，敌人跳过本轮应答并受到更多伤害",
  协力: "两位不同搭档各完成一槽行动，回2灵",
  催化: "加付5灵，让一槽1星牌升到2星",
  真名仪式: "激情满5可用，出牌后激情归零",
});

function cardKeywords(effects, heroId, category, preview) {
  const { fortune, frost, trap, thread, exposed, pursuit, multiHit, weak, deviceErosionReduction } = effects;
  return [
    fortune && "福运", frost && "寒霜", (trap || thread) && "丝缚", exposed && "易伤",
    pursuit && "尾击", multiHit && "多段", weak && "虚弱", heroId === "江晚照" && "狂蚀",
    (deviceErosionReduction || preview?.willBreakShield) && "破防",
    preview?.triggersSynergy && "协力", preview?.tuningExtraCost && "催化", category === "ritual" && "真名仪式",
  ].filter(Boolean);
}

function joinCardLine(parts) {
  const spaced = parts.join(" · ");
  return spaced.length <= 18 ? spaced : parts.join("·");
}

function cardShortLines(effects, heroId, preview) {
  if (preview?.willPlay === false) return ["战斗提前结束", `本槽已付 ${preview.effectiveCost}灵`];
  const { attack, shield, frost, detonate, fortune, weak, trap, exposed, thread, pursuit, multiHit,
    deviceErosionReduction, executeBonus } = effects;
  const block = preview?.block ?? effects.block;
  const heal = preview?.heal ?? effects.heal;
  const mp = preview?.mpGain ?? effects.mp;
  const selfErosion = preview?.selfErosion ?? effects.selfErosion;
  const teamCleanse = preview?.teamCleanse ?? effects.teamCleanse;
  const main = [
    attack && `${multiHit ? "多段伤" : "伤"} ${preview?.projectedDamage ?? attack}`,
    shield && `削盾 ${preview?.projectedShieldBreak ?? shield}`,
    block && `格挡 ${block}`,
  ].filter(Boolean);
  const recovery = [heal && `回体 ${heal}`, mp && `回灵 ${mp}`].filter(Boolean);
  if (!attack) main.push(...recovery.splice(0));

  let mechanic;
  if (heroId === "江晚照") {
    mechanic = weak ? "【狂蚀】高蚀增伤·虚弱" : "【狂蚀】高蚀增伤最高2倍";
  } else if (fortune) {
    mechanic = `【福运】下击+${R.fortuneDamage}伤+${R.fortuneShield}盾`;
  } else if (frost) {
    const gain = preview?.frostGain ?? frost;
    const burst = preview?.frostDetonateDamage;
    const followUp = burst ? `含引爆${burst}伤` : detonate ? "引爆" : weak ? "" : "破防引爆";
    mechanic = [`【寒霜】+${gain}层`, followUp, weak && "虚弱"].filter(Boolean).join("·");
  } else if (trap) {
    mechanic = `【丝缚】${trap}层反制${thread ? "·下击+1盾" : "敌招"}`;
  } else if (exposed) {
    mechanic = `【易伤】${exposed}轮·丝缚削盾+1`;
  } else if (pursuit) {
    const hit = preview?.pursuit;
    mechanic = hit ? `【尾击】含${hit.damage}伤${hit.shieldDamage ? `/${hit.shieldDamage}削盾` : ""}`
      : `【尾击】2号位追击+${pursuit.attack}${pursuit.shield ? `/+${pursuit.shield}盾` : ""}`;
  } else if (deviceErosionReduction) {
    mechanic = `器械半伤·减蚀 ${deviceErosionReduction}`;
  } else if (executeBonus) {
    mechanic = `破防或残血增伤+${executeBonus}`;
  } else if (weak) {
    mechanic = "【虚弱】敌伤减25%";
  }

  const footer = [
    ...recovery,
    teamCleanse && `全队降蚀 ${teamCleanse}`,
    selfErosion && `自蚀 ${selfErosion > 0 ? "+" : ""}${selfErosion}`,
    preview?.tuningExtraCost && `【催化】${preview.effectiveCost}灵`,
  ].filter(Boolean);
  return [joinCardLine(main), mechanic, footer.length && joinCardLine(footer)].filter(Boolean);
}

function shortDescription(lines) {
  const summary = lines.slice(0, 2).join("；");
  return summary.length <= 34 ? summary : lines[0];
}

function cardMeta(heroId, cardId, category, emblem, tagLine, subtype) {
  const hero = HEROES[heroId];
  const { name, ranks, effects } = category === "ritual" ? hero.ritual : hero.cards[cardId];
  const baseEffects = effects ?? ranks[0];
  return {
    cardId, heroId, name, category, emblem, tagLine, ...(subtype && { subtype }),
    shortLines: cardShortLines(baseEffects, heroId),
    keywords: cardKeywords(baseEffects, heroId, category),
    description(effects, preview) {
      const activeEffects = preview && ranks ? ranks[preview.effectiveStars - 1] : effects;
      return shortDescription(cardShortLines(activeEffects ?? baseEffects, heroId, preview));
    },
  };
}

export const CARD_META = freezeTree({
  goldenWard: cardMeta("林栖", "goldenWard", "attack", "fortune", "护宅赋能", "攻防"),
  warmTea: cardMeta("林栖", "warmTea", "skill", "fortune", "回气净蚀"),
  fortuneRitual: cardMeta("林栖", "fortuneRitual", "ritual", "fortune", "护阵回生"),
  frostSpike: cardMeta("谢霜序", "frostSpike", "attack", "frost", "叠霜破盾"),
  frostWard: cardMeta("谢霜序", "frostWard", "attack", "frost", "虚弱防线", "攻防"),
  blizzard: cardMeta("谢霜序", "blizzard", "ritual", "frost", "吹雪引霜"),
  silkCounter: cardMeta("温绫", "silkCounter", "attack", "silk", "盖伏反制"),
  silkLure: cardMeta("温绫", "silkLure", "attack", "silk", "易伤牵丝"),
  webRitual: cardMeta("温绫", "webRitual", "ritual", "silk", "天罗锁敌"),
  twinClaw: cardMeta("姜眠", "twinClaw", "attack", "speed", "双尾追击"),
  disarm: cardMeta("姜眠", "disarm", "attack", "speed", "拆械减蚀", "攻防"),
  twinSoul: cardMeta("姜眠", "twinSoul", "ritual", "speed", "双尾收势"),
  heavyCleave: cardMeta("江晚照", "heavyCleave", "attack", "hannya", "借蚀重斩"),
  ogreMight: cardMeta("江晚照", "ogreMight", "attack", "hannya", "减蚀镇压", "攻防"),
  hannyaRitual: cardMeta("江晚照", "hannyaRitual", "ritual", "hannya", "破魔重斩"),
});

function unlockableCard(heroId, cardId, name, unlockCondition, ranks) {
  const cardRanks = ranks.map((effects, index) => ({
    ...effects, stars: index + 1, shortLines: cardShortLines(effects, heroId),
    keywords: cardKeywords(effects, heroId, "normal"),
  }));
  return { heroId, cardId, name, unlockCondition, ranks: cardRanks,
    shortLines: cardRanks[0].shortLines, keywords: cardRanks[0].keywords };
}

export const UNLOCK_CATALOG = freezeTree({
  variantCards: [
    unlockableCard("林栖", "fortuneLantern", "福灯引路", "林栖羁绊达到第二阶段", [
      { attack: 0, shield: 0, block: 6, heal: 3, mp: 5, fortune: true },
      { attack: 0, shield: 0, block: 9, heal: 5, mp: 8, fortune: true },
    ]),
    unlockableCard("谢霜序", "frostMirror", "霜镜反震", "完成北郊旧神社委托", [
      { attack: 10, shield: 1, block: 17, frost: 1, detonate: true, selfErosion: 2 },
      { attack: 16, shield: 1, block: 24, frost: 2, detonate: true, selfErosion: 4 },
    ]),
    unlockableCard("温绫", "shadowBind", "暗丝缚影", "温绫羁绊达到第二阶段", [
      { attack: 9, shield: 1, trap: 1, thread: 2, selfErosion: 4 },
      { attack: 14, shield: 2, trap: 2, thread: 2, selfErosion: 6 },
    ]),
    unlockableCard("姜眠", "afterimageClaw", "残影连爪", "完成城西老街夜巡", [
      { attack: 16, shield: 1, multiHit: true, pursuit: { attack: 12, shield: 0 }, selfErosion: 3 },
      { attack: 22, shield: 1, multiHit: true, pursuit: { attack: 18, shield: 1 }, selfErosion: 5 },
    ]),
    unlockableCard("江晚照", "bloodPactBlade", "血契燃刃", "江晚照羁绊达到第二阶段", [
      { attack: 20, shield: 1, block: 8, selfErosion: 10 },
      { attack: 29, shield: 1, block: 12, selfErosion: 14 },
    ]),
  ],
  engravings: [
    { ...ENGRAVINGS.破冰刃, unlockCondition: "初始可用", description: "首轮首次主攻加5伤和1削盾" },
    { ...ENGRAVINGS.断丝铭, unlockCondition: "初始可用", description: "应对蓄力、释放、回盾或器械时格挡加7" },
    { ...ENGRAVINGS.镇魂纹, unlockCondition: "初始可用", description: "前三次敌方侵蚀各减8" },
    { ...ENGRAVINGS.回响铃, unlockCondition: "完成一次双人协力委托", description: "双人协力时，第2位搭档加1激情" },
    { ...ENGRAVINGS.引灯匣, unlockCondition: "完成旧花店委托", description: "每场首次破防回8灵" },
  ],
  duoSynergies: [
    { name: "暖雪封境", party: ["林栖", "谢霜序"], block: 6, frost: 1 },
    { name: "霜丝锁魂", party: ["谢霜序", "温绫"], frost: 1, damage: 6 },
    { name: "福铃夜巡", party: ["林栖", "姜眠"], heal: 4, mp: 2 },
    { name: "缚鬼镇魔", party: ["温绫", "江晚照"], cleanse: { heroId: "江晚照", amount: 6 }, damage: 6 },
    { name: "疾影狂斩", party: ["姜眠", "江晚照"], damage: 10 },
  ],
});

export function createBattleState({
  party, enemyId, hp = R.maxHp, mp = R.maxMp, erosionByHero = {}, favorByHero = {},
  ruleLockActive, engraving = null, charmCount = 1, unlockedSynergies = [],
}) {
  if (!Array.isArray(party) || party.length < 1 || party.length > 3 ||
      new Set(party).size !== party.length || [...party].some(id => !Object.hasOwn(HEROES, id))) {
    throw new RangeError("party must contain one to three distinct heroine IDs");
  }
  if (!Object.hasOwn(ENEMIES, enemyId)) throw new RangeError(`Unknown enemy: ${enemyId}`);
  if (engraving !== null && !Object.hasOwn(ENGRAVINGS, engraving)) {
    throw new RangeError(`Unknown engraving: ${engraving}`);
  }
  if (!Array.isArray(unlockedSynergies)) throw new RangeError("unlockedSynergies must be an array of synergy IDs");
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
    mirrorUsedByHero: partyMap(party, () => false),
    engraving, wardCharges: engraving === "镇魂纹" ? ENGRAVINGS.镇魂纹.charges : 0,
    breakRewardUsed: false, unlockedSynergies: [...unlockedSynergies],
    charmCount: clamp(charmCount, Number.MAX_SAFE_INTEGER),
    turn: 1, status: startingHp > 0 ? "active" : "lost",
    frost: 0, fortuneUntil: 0, threadUntil: 0, exposedUntil: 0,
    shieldReturnTurn: 0, charged: false, events: [],
  };
}

function cardVariant(heroId, cardId, name, stars, cost, effects) {
  const { category, emblem, tagLine } = CARD_META[cardId];
  return { heroId, cardId, name, stars, cost, kind: stars === null ? "ritual" : "normal", effects, category, emblem, tagLine };
}

// A card entry can be put directly into action.slots. The optional tuning previews an inspired ritual.
export function getAvailableCards(state, options = {}) {
  if (state.status !== "active") return [];
  const tuning = options?.tuning ?? options;
  const cards = [];
  for (const heroId of state.party) {
    const hero = HEROES[heroId];
    for (const [cardId, { name, ranks }] of Object.entries(hero.cards)) {
      cards.push(cardVariant(heroId, cardId, name, 1, R.normalCost, ranks[0]));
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
  if (state.engraving === "引灯匣" && !state.breakRewardUsed) {
    state.breakRewardUsed = true;
    const beforeMp = state.mp;
    gainMp(state, ENGRAVINGS.引灯匣.firstBreakMp);
    state.events.push({ type: "engraving", engraving: "引灯匣", mp: state.mp - beforeMp });
  }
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
  if (effects.teamCleanse) {
    for (const id of state.party) {
      changeErosion(state, id, -effects.teamCleanse, action, cardId);
    }
  }
  changeErosion(state, heroId, selfErosion, action, cardId);
}

function enemyErosion(state, action, amount, source, target = null) {
  if (amount <= 0) return;
  for (const id of HERO_ORDER) {
    if (!state.party.includes(id) || (target !== null && target !== id)) continue;
    let total = amount;
    if (state.wardCharges > 0) {
      state.wardCharges--;
      total = Math.max(0, total - ENGRAVINGS.镇魂纹.erosionReduction);
      state.events.push({ type: "soulWard", heroId: id });
    }
    changeErosion(state, id, total, action, source);
  }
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
}

function finishBattle(state, status) {
  state.status = status;
  state.passionByHero = partyMap(state.party, () => 0);
  return state;
}

function getDuoSynergy(state, [first, second]) {
  return UNLOCK_CATALOG.duoSynergies.find(combo =>
    state.unlockedSynergies?.includes(combo.name) && combo.party.includes(first) && combo.party.includes(second));
}

function triggerSynergy(state, round, played, action) {
  gainMp(state, R.synergyMp);
  state.events.push({ type: "synergy", mp: R.synergyMp });
  if (state.engraving === "回响铃") {
    const heroId = played[1];
    const before = state.passionByHero[heroId];
    const after = Math.min(R.maxPassion, before + ENGRAVINGS.回响铃.secondHeroPassion);
    state.passionByHero[heroId] = after;
    state.events.push({ type: "engraving", engraving: "回响铃", heroId, passion: after - before });
  }
  const combo = getDuoSynergy(state, played);
  if (!combo) return;
  const { name, block = 0, frost = 0, heal = 0, mp = 0, cleanse, damage = 0 } = combo;
  const before = { frost: state.frost, hp: state.hp, mp: state.mp };
  round.block += block;
  state.frost = Math.min(R.maxFrost, state.frost + frost);
  if (state.hp > 0) state.hp = clamp(state.hp + heal, R.maxHp);
  gainMp(state, mp);
  const cleansed = cleanse ? Math.min(state.erosionByHero[cleanse.heroId], cleanse.amount) : 0;
  if (cleansed) changeErosion(state, cleanse.heroId, -cleansed, action, name);
  if (damage) hitEnemy(state, damage);
  state.events.push({ type: "duoSynergy", name, block, frost: state.frost - before.frost,
    heal: state.hp - before.hp, mp: state.mp - before.mp, damage, cleanse: cleansed });
}

// Input and output are ready-to-act snapshots. On a surviving turn the return value
// already includes the next turn's MP recovery and any scheduled opening shield refill.
// The optional internal trace records player-phase results for the preview APIs.
export function resolveTurn(state, action = {}, trace) {
  const plan = planTurn(state, action);
  const next = {
    ...withoutLegacyDebuff(state), party: [...state.party], favorByHero: { ...state.favorByHero },
    erosionByHero: { ...state.erosionByHero }, passionByHero: { ...state.passionByHero },
    unlockedSynergies: [...(state.unlockedSynergies ?? [])],
    mirrorUsedByHero: { ...state.mirrorUsedByHero }, events: [],
  };
  gainMp(next, -plan.cost);
  next.events.push({ type: "prepay", cost: plan.cost });
  if (trace) {
    trace.plan = plan;
    trace.slots = [];
    trace.block = 0;
    trace.synergy = false;
  }
  if (action.retreat) {
    if (trace) trace.mpAfterPlayerAction = trace.mpAfterResponse = next.mp;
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
    const before = trace && { eventCount: next.events.length, frost: next.frost, enemyHp: next.enemyHp };
    playCard(next, round, card, slotIndex, action);
    if (trace) {
      const events = next.events.slice(before.eventCount);
      const frostBurst = events.find(event => event.type === "frostBurst");
      trace.slots[slotIndex] = {
        events, frostGain: (frostBurst?.layers ?? next.frost) - before.frost,
        enemyHpLoss: before.enemyHp - next.enemyHp,
      };
    }
    played.push(card.heroId);
  }
  if (played.length === R.slots && played[0] !== played[1]) {
    triggerSynergy(next, round, played, action);
    if (trace) trace.synergy = true;
  }
  if (trace) trace.mpAfterPlayerAction = next.mp;
  if (next.hp > 0 && next.enemyHp > 0 && !brokeThisTurn(next)) respond(next, round, intent, action);
  if (trace) {
    trace.mpAfterResponse = next.mp;
    trace.block = round.block;
  }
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

// Damage is the resolved hit total, including fixed damage and overkill. Shield damage
// is deducted shield layers, even if shields are later restored during the same turn.
function outgoingEffects(events) {
  let damage = 0;
  let shieldBreak = 0;
  let frostDamage = 0;
  let willBreakShield = false;
  for (const event of events) {
    if (["card", "pursuit", "frostBurst", "silkCounter", "duoSynergy"].includes(event.type)) {
      damage += event.damage;
      shieldBreak += event.shieldDamage ?? 0;
    }
    if (event.type === "frostBurst") frostDamage += event.damage;
    if (event.type === "break") willBreakShield = true;
  }
  return { damage, shieldBreak, frostDamage, willBreakShield };
}

// Standalone previews validate the proposed prefix like a real action. A catalyst
// aimed at a later, unfilled slot has no effect on this card's standalone preview.
export function previewCardEffect(state, card, options = {}, trace) {
  const { slotIndex = 0, tuning = null, priorSlots = [], ...emergency } = options;
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= R.slots) {
    throw new RangeError("Preview requires a valid slot index");
  }
  if (!card) throw new RangeError("Preview requires a card");
  if (!trace) {
    const slots = Array.from({ length: slotIndex }, (_, index) => priorSlots[index] ?? null);
    slots.push(card);
    const pendingCatalyst = tuning?.type === "catalyze" && tuning.slotIndex === 1 && slotIndex === 0;
    trace = {};
    resolveTurn(state, { ...emergency, slots, tuning: pendingCatalyst ? null : tuning }, trace);
  }

  const planned = trace.plan.slots[slotIndex];
  const { cardId, heroId, name, kind, category, emblem, tagLine, effects, catalyzed } = planned;
  const effectiveStars = planned.stars;
  const stars = catalyzed ? 1 : effectiveStars;
  const baseEffects = catalyzed ? HEROES[heroId].cards[cardId].ranks[0] : effects;
  const baseAttack = baseEffects.attack;
  const slot = trace.slots[slotIndex];
  const events = slot?.events ?? [];
  const { damage, shieldBreak, frostDamage, willBreakShield } = outgoingEffects(events);
  const isWeaknessHit = events.some(event => event.type === "card" && event.weakPoint);
  const pursuitHit = events.find(event => event.type === "pursuit");
  const triggersPursuit = Boolean(pursuitHit);
  const triggersSynergy = slotIndex === R.slots - 1 && trace.synergy;
  const cardCost = planned.cost;
  const tuningExtraCost = catalyzed ? TUNING_ACTIONS.catalyze.cost : 0;
  const badges = [];
  if (catalyzed) badges.push(`催化合星 +${tuningExtraCost}灵`);
  if (isWeaknessHit) badges.push(`弱点 +${R.weaknessDamage}伤/+${R.weaknessShield}盾`);
  if (triggersPursuit) badges.push("槽2尾击追击");
  if (willBreakShield) badges.push("预计破防");
  if (frostDamage) badges.push(`引爆寒霜 ${frostDamage}伤`);
  if (triggersSynergy) badges.push(`协力 +${R.synergyMp}灵`);
  if (!slot) badges.push("战斗提前结束");

  const preview = {
    cardId, heroId, name, stars, kind, category, emblem, tagLine, effectiveStars,
    cardCost, tuningExtraCost, effectiveCost: cardCost + tuningExtraCost,
    willPlay: Boolean(slot),
    baseAttack, projectedDamage: damage, enemyHpLoss: slot?.enemyHpLoss ?? 0,
    damageDelta: damage > baseAttack ? "boosted" : damage < baseAttack ? "reduced" : "normal",
    baseShield: baseEffects.shield, projectedShieldBreak: shieldBreak, willBreakShield,
    isWeaknessHit, triggersPursuit, triggersSynergy, frostDetonateDamage: frostDamage,
    pursuit: pursuitHit ? { damage: pursuitHit.damage, shieldDamage: pursuitHit.shieldDamage } : null,
    // These amounts describe the effective rank; caps and critical events affect the turn totals.
    block: slot ? effects.block ?? 0 : 0, heal: slot ? effects.heal ?? 0 : 0,
    mpGain: slot ? effects.mp ?? 0 : 0, selfErosion: slot ? effects.selfErosion ?? 0 : 0,
    teamCleanse: slot ? effects.teamCleanse ?? 0 : 0, frostGain: slot?.frostGain ?? 0,
    badges,
  };
  const shortLines = cardShortLines(effects, heroId, preview);
  return { ...preview, shortLines, keywords: cardKeywords(effects, heroId, category, preview),
    description: shortDescription(shortLines) };
}

// The result snapshot has the same shape as resolveTurn's return value.
export function previewTurnOutcome(state, action = {}) {
  const trace = {};
  let result;
  try {
    result = resolveTurn(state, action, trace);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return {
      valid: false, error: error.message,
      mpCost: 0, tuningCost: 0, slotsCost: 0, retreatCost: 0,
      projectedMpAfter: state.mp, mpAfterPlayerAction: state.mp, mpNextTurn: state.mp,
      totalDamage: 0, enemyHpLoss: 0, totalShieldBreak: 0,
      projectedEnemyHp: state.enemyHp, projectedEnemyShield: state.enemyShield,
      willBreakShield: false, willDefeatEnemy: false, willTriggerSynergy: false,
      totalBlock: 0, projectedPlayerHpAfter: state.hp, perSlot: [null, null], promptText: "", result: null,
    };
  }

  const tuningCost = action.tuning ? TUNING_ACTIONS[action.tuning.type].cost : 0;
  const retreatCost = action.retreat ? R.retreatCost : 0;
  const mpCost = trace.plan.cost;
  const { damage, shieldBreak, willBreakShield } = outgoingEffects(result.events);
  const perSlot = Array.from({ length: R.slots }, (_, slotIndex) => {
    const card = action.slots?.[slotIndex];
    return card == null ? null : previewCardEffect(state, card, { slotIndex }, trace);
  });
  return {
    valid: true, error: null,
    mpCost, tuningCost, slotsCost: mpCost - tuningCost - retreatCost, retreatCost,
    projectedMpAfter: trace.mpAfterResponse, mpAfterPlayerAction: trace.mpAfterPlayerAction, mpNextTurn: result.mp,
    totalDamage: damage, enemyHpLoss: state.enemyHp - result.enemyHp, totalShieldBreak: shieldBreak,
    projectedEnemyHp: result.enemyHp, projectedEnemyShield: result.enemyShield,
    willBreakShield, willDefeatEnemy: result.status === "won", willTriggerSynergy: trace.synergy,
    totalBlock: trace.block, projectedPlayerHpAfter: result.hp, perSlot,
    promptText: compileTacticalPrompt(state, action), result,
  };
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
    const cost = catalyzed ? `${R.catalyzeTotalCost}灵，含律调` : `${card.cost}灵`;
    const hints = [];
    const weakness = HEROES[heroId].weakness;
    if (effects.attack > 0 && ENEMIES[state.enemyId].weaknesses.includes(weakness)) hints.push(`${weakness}弱点`);
    if (effects.frost) hints.push(`叠${effects.frost}霜`);
    if (index === 1 && effects.pursuit) hints.push("2槽触发双尾追击");
    if (index === 1 && first && second.heroId !== first.heroId) {
      hints.push(`两槽均完成则双人协力 +${R.synergyMp}灵`);
      const combo = getDuoSynergy(state, [first.heroId, second.heroId]);
      if (combo) hints.push(combo.name);
    }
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
  lines.push("请按 V4.5 守境战法（四分之一档伤害、寒霜引爆、敌方意图与紧凑态标签）结算本回合战局与 MVU 变量。");
  return lines.join("\n");
}

// Accepts a finished battle snapshot or a carry object with party, hp, mp and erosionByHero.
export function applyStandardRest(carry) {
  const { rest } = R;
  const erosionByHero = { ...carry.erosionByHero };
  for (const id of carry.party) {
    erosionByHero[id] = clamp((erosionByHero[id] ?? HEROES[id].erosion) - rest.erosion, R.criticalErosion);
  }
  return { ...withoutLegacyDebuff(carry), hp: R.maxHp, mp: clamp(carry.mp + rest.mp, R.maxMp), erosionByHero };
}

function* candidateActions(state, emergency) {
  const tunings = [null, { type: "catalyze", slotIndex: 0 }, { type: "catalyze", slotIndex: 1 }];
  for (const heroId of state.party) {
    if (state.passionByHero[heroId] < R.maxPassion) tunings.push({ type: "inspire", heroId });
    if (state.erosionByHero[heroId] > 0) tunings.push({ type: "purify", heroId });
  }
  for (const tuning of tunings) {
    const cards = [null, ...getAvailableCards(state, { tuning })];
    for (const first of cards) {
      for (const second of cards) {
        if (first && second && first.cardId === second.cardId) continue;
        const slots = [first, second];
        const catalyst = tuning?.type === "catalyze";
        if (catalyst && slots[tuning.slotIndex]?.stars !== 1) continue;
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
    score -= Math.max(0, erosion - 68) * 0.65;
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
