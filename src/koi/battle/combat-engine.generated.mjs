// V7.0 守境构筑战法
function freezeTree(value) {
  if (value && typeof value === "object") {
    Object.values(value).forEach(freezeTree);
    Object.freeze(value);
  }
  return value;
}

export const COMBAT_RULES = freezeTree({
  maxHp: 100, maxMp: 30, openingMpFloor: 14, roundMp: 12,
  slots: 6, handLimit: 8, ritualCost: 12, tuningCost: 4, retreatCost: 12,
  synergyMp: 2, maxPassion: 5,
  damageDivisor: 4, shieldPenalty: 1, breakBonus: 1, exposedBonus: 2, weaknessDamage: 4, weaknessShield: 1,
  fortuneDamage: 10, fortuneShield: 1, maxFrost: 6, freezeThreshold: 5, frostDamage: 4,
  shieldReturnDelay: 2, shadowShellLayers: 2, deviceMaxHp: 2, phaseTwoHpFraction: 0.5, purifyErosion: 23,
  criticalErosion: 100, erosionWarning: 80, charmErosion: 65,
  maxFavor: 300, romanceLockFavor: 200,
  mirrorFavor: 120, mirrorErosion: 40, rampageErosion: 60, rampageHp: 25, rampageMp: 12,
  awakeningSafeErosion: 60, awakeningDiscount: 2, awakeningMp: 3, awakeningPassion: 2,
  breakdownHpLock: 15, breakdownCleanse: 15, breakdownCardHpCost: 4,
  rest: { mp: 20, erosion: 25 },
});
export const TUNING_ACTIONS = freezeTree({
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

function regular(name, cost, first, second) {
  return { name, cost, ranks: [first, { ...first, ...second }] };
}

function ritual(id, name, effects) {
  return { id, name, effects, cost: COMBAT_RULES.ritualCost };
}

const BASE_HEROES = freezeTree({
  林栖: {
    name: "林栖", weakness: "福运", favor: 125, erosion: 5,
    cards: {
      warmTea: regular("温茶奉客", 3,
        { attack: 0, shield: 0, block: 8, heal: 5, teamCleanse: 4, generate: { cardId: "luckySlip", count: 1 } },
        { block: 13, heal: 9, teamCleanse: 6 }),
      goldenWard: regular("金障护宅", 6,
        { attack: 10, shield: 1, block: 15, selfErosion: 1, fortune: true },
        { attack: 16, shield: 2, block: 21, selfErosion: 2 }),
      bellPrayer: regular("祈铃引运", 6,
        { attack: 0, shield: 0, mp: 3, nextTeammateDiscount: 3, block: 6 },
        { mp: 5, nextTeammateDiscount: 4, block: 11 }),
      wardBanner: regular("镇宅金幡", 9,
        { attack: 21, shield: 2, consumeFortune: true },
        { attack: 26, shield: 3, block: 5 }),
    },
    ritual: ritual("fortuneRitual", "如愿吉签·万邪不侵",
      { attack: 16, shield: 1, block: 28, heal: 15, teamCleanse: 8, generate: { cardId: "luckySlip", count: 2 } }),
  },
  谢霜序: {
    name: "谢霜序", weakness: "极寒", favor: 25, erosion: 20,
    cards: {
      frostTouch: regular("凝霜指", 3,
        { attack: 8, shield: 1, frost: 2, frostRefund: 2, selfErosion: 1 },
        { attack: 12, shield: 2, frost: 3, selfErosion: 2 }),
      frostWard: regular("凛风障壁", 6,
        { attack: 10, shield: 1, block: 15, frost: 1, weak: true, selfErosion: 1 },
        { attack: 16, block: 23, frost: 2, selfErosion: 2 }),
      frostSpike: regular("霜缚冰刺", 6,
        { attack: 18, shield: 2, frost: 2, selfErosion: 4 },
        { attack: 26, shield: 3, frost: 3, selfErosion: 6 }),
      shatterLance: regular("碎冰孤枪", 9,
        { attack: 24, shield: 2, detonate: true, shatter: true, selfErosion: 6 },
        { attack: 33, shield: 3, selfErosion: 8 }),
    },
    ritual: ritual("blizzard", "青女霜域·吹雪葬",
      { attack: 32, shield: 2, frostFloor: 5, detonate: true, exposeAfter: 1, selfErosion: 10 }),
  },
  温绫: {
    name: "温绫", weakness: "丝缚", favor: 45, erosion: 10,
    cards: {
      darkThread: regular("暗缀丝线", 3,
        { attack: 7, shield: 1, thread: 1, selfErosion: 1 },
        { attack: 13, shield: 2, selfErosion: 2 }),
      silkCounter: regular("冷丝反制", 6,
        { attack: 11, shield: 1, trap: 1, selfErosion: 3 },
        { attack: 17, shield: 2, trap: 2, selfErosion: 5 }),
      silkLure: regular("破绽牵引", 6,
        { attack: 15, shield: 1, exposed: 2, selfErosion: 3 },
        { attack: 22, shield: 2, selfErosion: 5 }),
      webConstrict: regular("收网绞杀", 9,
        { attack: 22, shield: 1, consumeSilk: true, selfErosion: 6 },
        { attack: 31, shield: 2, selfErosion: 8 }),
    },
    ritual: ritual("webRitual", "喜母金丝·天罗缚魔阵",
      { attack: 30, shield: 2, trap: 2, exposed: 2, thread: 1, selfErosion: 8 }),
  },
  姜眠: {
    name: "姜眠", weakness: "极速", favor: 70, erosion: 5,
    cards: {
      shadowStep: regular("踏影跃步", 3,
        { attack: 9, shield: 0, multiHit: true, block: 7, generate: { cardId: "catClaw", count: 1 }, selfErosion: 1 },
        { attack: 15, shield: 1, block: 11, selfErosion: 2 }),
      twinClaw: regular("双尾疾抓", 6,
        { attack: 16, shield: 1, multiHit: true, comboDamage: 4, pursuit: { attack: 7, shield: 0 }, selfErosion: 2 },
        { attack: 21, shield: 2, pursuit: { attack: 8, shield: 1 }, selfErosion: 3 }),
      disarm: regular("影步破械", 6,
        { attack: 15, shield: 2, deviceDamage: 2, deviceErosionReduction: 0.5, selfErosion: 1 },
        { attack: 24, shield: 3, block: 6, selfErosion: 2 }),
      phantomFlurry: regular("绝影乱舞", 9,
        { attack: 18, shield: 2, multiHit: true, comboDamage: 6, consumeCombo: true, selfErosion: 4 },
        { attack: 26, shield: 3, selfErosion: 6 }),
    },
    ritual: ritual("twinSoul", "乌圆玄猫·双尾裂魂斩",
      { attack: 32, shield: 2, multiHit: true, executeBonus: 14, mp: 6, selfErosion: 5 }),
  },
  江晚照: {
    name: "江晚照", weakness: "破魔", favor: 25, erosion: 30,
    cards: {
      quellFlame: regular("吞焰镇心", 3,
        { attack: 0, shield: 0, block: 10, selfErosion: -14, quellRefund: 4 },
        { block: 16, selfErosion: -21 }),
      bloodBlade: regular("血契燃刃", 6,
        { attack: 20, shield: 1, block: 8, selfErosion: 10 },
        { attack: 28, shield: 2, block: 12, selfErosion: 13 }),
      ogreMight: regular("镇恶鬼威", 6,
        { attack: 14, shield: 1, block: 12, weak: true, selfErosion: -10 },
        { attack: 20, shield: 2, block: 17, selfErosion: -15 }),
      heavyCleave: regular("赤鬼重劈", 9,
        { attack: 34, shield: 2, selfErosion: 18 },
        { attack: 44, shield: 3, selfErosion: 22 }),
    },
    ritual: ritual("hannyaRitual", "大傩赤面·焚卷破魔斩",
      { attack: 44, shield: 2, erosionExecute: true, selfErosion: 24 }),
  },
});

const EPHEMERAL_CARDS = freezeTree({
  luckySlip: { heroId: "林栖", name: "吉签", cost: 0, effects: { attack: 0, shield: 0, fortune: true, mp: 3 } },
  catClaw: { heroId: "姜眠", name: "猫影爪", cost: 0, effects: { attack: 6, shield: 0, multiHit: true } },
});
export const ENEMIES = freezeTree({
  street: {
    actionMax: 4, name: "街头秽鬼", worldbookNumber: 30, hp: 254, shield: 2, soloHp: 104, soloShield: 2,
    weaknesses: ["极寒", "极速"], ruleLock: false,
    intents: [
      { name: "扑咬", type: "attack", damage: 15 },
      { name: "阴寒", type: "attack", damage: 10, erosion: 9 },
      { name: "吞影", type: "restore", damage: 8, shield: 1 },
    ],
    altIntents: [
      { name: "急爪撕影", type: "attack", damage: 18, erosion: 6 },
      { name: "吞光藏影", type: "restore", damage: 10, shield: 1, erosion: 8 },
    ],
  },
  flower: {
    actionMax: 4, name: "花境执念·白桔梗花灵", worldbookNumber: 31, hp: 427, shield: 3, soloHp: 218, soloShield: 3,
    weaknesses: ["福运", "极寒"], ruleLock: true, lockedShieldRegen: 1,
    taboo: { name: "荆棘反噬", damage: 25, erosion: 20, restoreAll: true },
    intents: [
      { name: "花压", type: "attack", damage: 25, erosion: 9 },
      { name: "养根", type: "restore", damage: 12, shield: 1 },
      { name: "花雾", type: "attack", damage: 29, erosion: 13 },
    ],
    altIntents: [
      { name: "枯藤绞杀", type: "attack", damage: 31, erosion: 10 },
      { name: "落瓣葬信", type: "attack", damage: 24, erosion: 15 },
    ],
  },
  platform: {
    actionMax: 4, name: "巡轨执念·末班报站灵", worldbookNumber: 32, hp: 345, shield: 3, soloHp: 195, soloShield: 3,
    weaknesses: ["丝缚", "破魔"], ruleLock: true,
    periodicDamage: { firstTurn: 2, every: 3, damage: 6 },
    taboo: { name: "规则点名", damage: 30, erosion: 20 },
    intents: [
      { name: "追车", type: "attack", damage: 27 },
      { name: "点名蓄力", type: "charge", damage: 10, erosion: 3 },
      { name: "封站释放", type: "release", damage: 37, erosion: 16, uncharged: { damage: 15, erosion: 4 } },
    ],
    altIntents: [
      { name: "急刹冲撞", type: "attack", damage: 32, erosion: 6 },
      { name: "点名蓄力", type: "charge", damage: 10, erosion: 3 },
      { name: "末班脱轨", type: "release", damage: 40, erosion: 14, uncharged: { damage: 16, erosion: 4 } },
    ],
  },
  mirror: {
    actionMax: 5, name: "映影执念·镜廊替身", worldbookNumber: 33, hp: 339, shield: 4, soloHp: 205, soloShield: 4,
    weaknesses: ["福运", "极速"], ruleLock: true, reflection: { threshold: 24, damage: 6 },
    taboo: { name: "碎镜反噬", damage: 20, erosion: 20, target: "江晚照" },
    intents: [
      { name: "拟身", type: "attack", damage: 29, erosion: 8 },
      { name: "照影", type: "attack", damage: 18, erosion: 10 },
      { name: "镜缝", type: "restore", damage: 15, shield: 1 },
    ],
    altIntents: [
      { name: "镜刃交错", type: "attack", damage: 26, erosion: 10 },
      { name: "夺名反照", type: "attack", damage: 32, erosion: 12 },
    ],
  },
  high: {
    actionMax: 4, name: "高位狂化恶妖", worldbookNumber: 34, hp: 740, shield: 5, soloHp: 400, soloShield: 4,
    trioHpFactor: 1.30,
    weaknesses: ["极寒", "破魔"], ruleLock: true,
    taboo: { name: "覆名铁桩反伤", damage: 30, erosion: 15 },
    intents: [
      { name: "崩裂起势", type: "charge", damage: 13, erosion: 5 },
      { name: "崩裂释放", type: "release", damage: 55, erosion: 26, uncharged: { damage: 21, erosion: 7 } },
      { name: "浊气咆哮", type: "restore", damage: 22, erosion: 8, shield: 2 },
      { name: "裂地", type: "attack", damage: 37, erosion: 14 },
    ],
    altIntents: [
      { name: "覆名崩天", type: "attack", damage: 42, erosion: 16 },
      { name: "沸墨狂嚎", type: "restore", damage: 26, erosion: 12, shield: 1 },
      { name: "碎碑重击", type: "attack", damage: 46, erosion: 18 },
    ],
  },
  hunter: {
    actionMax: 4, name: "篡录会执剪猎手", worldbookNumber: 35, hp: 506, shield: 4, soloHp: 232, soloShield: 4,
    trioHpFactor: 1.30,
    weaknesses: ["丝缚", "极速"], ruleLock: false,
    intents: [
      { name: "封妖铁索", type: "device", damage: 29, erosion: 23 },
      { name: "引浊钉桩", type: "device", damage: 29, erosion: 16 },
      { name: "燃魂盐弹", type: "attack", damage: 31, erosion: 4 },
    ],
    altIntents: [
      { name: "双剪断章", type: "device", damage: 36, erosion: 18 },
      { name: "燃魂盐弹", type: "attack", damage: 31, erosion: 4 },
    ],
  },
});

export const VANGUARDS = freezeTree({
  flower: {
    id: "vanguardFlower", enemyId: "flower", name: "渗墨花仆", shortName: "渗墨花仆",
    hp: 148, soloHp: 78, shield: 2, soloShield: 2, actionMax: 4, weaknesses: ["福运", "极寒"],
    intents: [
      { name: "花泥缠足", type: "attack", damage: 14, erosion: 6 },
      { name: "空信撒雾", type: "restore", damage: 10, shield: 1 },
    ],
  },
  platform: {
    id: "vanguardPlatform", enemyId: "platform", name: "失真检票影", shortName: "失真检票影",
    hp: 136, soloHp: 74, shield: 2, soloShield: 2, actionMax: 4, weaknesses: ["丝缚", "破魔"],
    intents: [
      { name: "剪票穿胸", type: "attack", damage: 16 },
      { name: "错点催行", type: "attack", damage: 11, erosion: 7 },
    ],
  },
  mirror: {
    id: "vanguardMirror", enemyId: "mirror", name: "裂纹镜傀", shortName: "裂纹镜傀",
    hp: 132, soloHp: 72, shield: 2, soloShield: 2, actionMax: 4, weaknesses: ["福运", "极速"],
    openingShell: 1,
    intents: [
      { name: "碎镜割影", type: "attack", damage: 15, erosion: 5 },
      { name: "假面映照", type: "restore", damage: 10, shield: 1 },
    ],
  },
  high: {
    id: "vanguardHigh", enemyId: "high", name: "覆名石伥", shortName: "覆名石伥",
    hp: 185, soloHp: 96, shield: 3, soloShield: 3, actionMax: 4, weaknesses: ["极寒", "破魔"],
    breakRewardMp: 4,
    intents: [
      { name: "石碑镇压", type: "attack", damage: 19, erosion: 8 },
      { name: "盲字震荡", type: "restore", damage: 14, shield: 1, erosion: 6 },
    ],
  },
  hunter: {
    id: "vanguardHunter", enemyId: "hunter", name: "执剪斥候", shortName: "执剪斥候",
    hp: 162, soloHp: 86, shield: 2, soloShield: 2, actionMax: 4, weaknesses: ["丝缚", "极速"],
    intents: [
      { name: "试探盐弹", type: "attack", damage: 17, erosion: 6 },
      { name: "标名测距", type: "device", damage: 12, erosion: 12 },
    ],
  },
});

export const ENEMY_AFFIXES = freezeTree({
  thickShell: { id: "thickShell", name: "厚壳", shortLabel: "厚壳", description: "开场获得 2 层影壳，每次护盾回满时再补 1 层影壳。" },
  erosionFog: { id: "erosionFog", name: "蚀雾", shortLabel: "蚀雾", description: "敌方应答造成体力伤害时，额外增加 5 点侵蚀。" },
  restless: { id: "restless", name: "躁动", shortLabel: "躁动", description: "敌方行动上限减少 1，最低为 3。" },
  manaLeech: { id: "manaLeech", name: "噬灵", shortLabel: "噬灵", description: "一回合打出至少 4 张牌时，回合末扣 2 灵。" },
  thornWard: { id: "thornWard", name: "棘甲", shortLabel: "棘甲", description: "护盾尚存时反弹 3 点单段主攻伤害，多段与击破护盾的攻击免伤。" },
  ironWill: { id: "ironWill", name: "顽念", shortLabel: "顽念", description: "首次破防后只需 1 轮便回满盾，后续破防仍需 2 轮。" },
});

const AFFIX_IDS = Object.keys(ENEMY_AFFIXES);
export const ENEMY_COMPANIONS = freezeTree({
  bud: { name: "寄生花苞", hp: 2, description: "敌方每次应答额外回 1 盾。击破后削 1 盾，回 3 灵。" },
  passenger: { name: "无面乘客", hp: 2, description: "替本体减伤 25%。击破后打断蓄力，并使本体易伤 1 轮。" },
  mirror: { name: "假镜残影", hp: 2, description: "单段主攻达到 24 伤时反弹 6 伤。击破后免除该次反伤，并使本体易伤 1 轮。" },
  stake: { name: "覆名铁桩", hp: 3, description: "敌方每次应答令全队额外增加 6 点侵蚀。击破后打断本轮敌方行动，全队各降 10 蚀。" },
});

function enemyProfile(id, shortName, aliases, tier, traitSummary) {
  return { id, name: ENEMIES[id].name, shortName, aliases, tier, traitSummary };
}

const { periodicDamage: trainShock } = ENEMIES.platform;
const { reflection } = ENEMIES.mirror;
export const ENEMY_PROFILES = freezeTree({
  street: enemyProfile("street", "街头秽鬼", ["秽鬼", "街头鬼"], "街头秽鬼",
    "每 3 轮获得两层影壳。影壳减半单段伤害，多段、极寒和丝缚可快速清壳。"),
  flower: enemyProfile("flower", "白桔梗花灵", ["白桔梗花灵", "白桔梗", "花灵", "白桔梗花境"], "规则怪谈",
    "锁未破时，出牌不足两张会被花雾扣 3 灵。破锁后永久易伤，无法回盾。"),
  platform: enemyProfile("platform", "末班报站灵", ["末班报站灵", "报站灵", "第四站台", "第4站台"], "规则怪谈",
    `第 ${trainShock.firstTurn} 轮起每隔 ${trainShock.every} 轮有车震，敌伤加 ${trainShock.damage}。点名蓄力时削两层盾或触发丝阵，可跳过释放。`),
  mirror: enemyProfile("mirror", "镜廊替身", ["镜廊", "镜中替身", "旧廊镜中替身"], "规则怪谈",
    `单段主攻达到 ${reflection.threshold} 伤时反伤 ${reflection.damage}。偶数轮模仿上一张高费牌，加强回盾或侵蚀。`),
  high: enemyProfile("high", "高位狂化恶妖", ["高位恶妖", "狂化恶妖", "高位狂化"], "高位恶妖",
    "生命降至一半时进入二阶段，双方攻击增伤 25%。"),
  hunter: enemyProfile("hunter", "篡录会执剪猎手", ["执剪猎手", "陆鸢", "篡录会", "篡录会猎手"], "篡录会",
    "铁索封锁最高侵蚀搭档的一张高费牌，钉桩增加侵蚀。削两层器械或影步破械可打断猎手。"),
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
export const SEAL_LABELS = freezeTree({ break: "破", guard: "守", arcane: "秘" });
export const AWAKENED_CARD_BY_HERO = freezeTree({
  林栖: "wardBanner", 谢霜序: "shatterLance", 温绫: "webConstrict", 姜眠: "phantomFlurry", 江晚照: "heavyCleave",
});
export const TACTIC_CARDS = freezeTree({
  tacticDraw: { name: "引灵觅策", cost: 2, swift: true, exhaust: true, effects: { attack: 0, shield: 0, draw: 2 } },
  tacticFocus: { name: "凝神调息", cost: 0, swift: true, exhaust: true, effects: { attack: 0, shield: 0, draw: 1, discount: 3 } },
  tacticWard: { name: "定境护幕", cost: 2, swift: true, exhaust: true, effects: { attack: 0, shield: 0, block: 12, delay: 1 } },
});
const SPECIAL_CARDS = freezeTree({
  erosionSpike: { name: "浊念妄执", cost: 0, swift: true, exhaust: true, ethereal: true, corrupted: true,
    effects: { attack: 0, shield: 0, hpCost: R.breakdownCardHpCost, selfErosion: -14 } },
});
const SWIFT_CARDS = new Set([
  "warmTea", "bellPrayer", "teaDivination", "frostTouch", "rimeFlash", "darkThread", "silkWeave",
  "shadowStep", "nightPounce", "quellFlame", "cinderOath",
]);
const HERO_ORDER = Object.keys(BASE_HEROES);
export const DEFAULT_FIXED_CARD_BY_HERO = freezeTree({
  林栖: "warmTea", 谢霜序: "frostTouch", 温绫: "darkThread", 姜眠: "shadowStep", 江晚照: "quellFlame",
});
const clamp = (value, max, fallback = 0) =>
  Math.min(max, Math.max(0, Number.isFinite(value) ? Math.trunc(value) : fallback));
const partyMap = (party, value) => Object.fromEntries(party.map(id => [id, value(id)]));

export const EPIPHANY_BRANCHES = freezeTree({
  swift: { title: "疾行", description: "费用减2灵，并获得迅速", costReduction: 2, swift: true },
  power: { title: "破军" },
  guard: { title: "镇境" },
});

// Each card has its own additive upgrades. The same branch applies to every copy.
export const BATTLE_FORMS = freezeTree({
  teaKettle: { id: "teaKettle", heroId: "林栖", name: "茶灶常沸", shortLabel: "零费连抽",
    description: "打出0灵牌时抽1张并回1灵，每轮最多3次" },
  wardAegis: { id: "wardAegis", heroId: "林栖", name: "金障回流", shortLabel: "留盾护阵",
    description: "赋福运或打出格挡牌时多得5格挡，回合末保留一半格挡，上限18" },
  iceMirror: { id: "iceMirror", heroId: "谢霜序", name: "青女冰镜", shortLabel: "挡伤反击",
    description: "挡住敌伤时叠2霜并反击12伤，每挡2伤再加1伤，额外最多12伤" },
  permafrost: { id: "permafrost", heroId: "谢霜序", name: "永冬余寒", shortLabel: "引爆留霜",
    description: "引爆时保留一半寒霜，至少2层。每次触发冻结回3灵" },
  silkNest: { id: "silkNest", heroId: "温绫", name: "喜母织巢", shortLabel: "留阵反击",
    description: "每次丝阵反击多10伤并回2灵，回合末未触发的丝阵留1层" },
  loomFlow: { id: "loomFlow", heroId: "温绫", name: "经纬换形", shortLabel: "换牌穿壳",
    description: "免费换牌时本轮加1丝线，下张牌减2灵，另打8点穿壳伤" },
  catStorm: { id: "catStorm", heroId: "姜眠", name: "夜猫残影", shortLabel: "生爪增伤",
    description: "打出0灵牌或至少3段的攻击牌时生1张猫影爪，每轮最多2次。猫影爪基础伤害加3" },
  shadowFollow: { id: "shadowFollow", heroId: "姜眠", name: "双尾影随", shortLabel: "搭档尾击",
    description: "搭档攻击后姜眠追加8伤双段尾击，享受丝线和易伤，连击加1" },
  abyssalBreak: { id: "abyssalBreak", heroId: "江晚照", name: "破釜崩解", shortLabel: "崩溃反斩",
    description: "江晚照打出浊念妄执时加打24伤和1削盾，享受狂蚀和易伤。解封时额外回4灵" },
  emberBastion: { id: "emberBastion", heroId: "江晚照", name: "镇恶铁壁", shortLabel: "降蚀蓄斩",
    description: "江晚照降蚀时，降蚀量的80%转格挡，50%累加到下次攻击，均向下取整" },
});

function epiphany(title, tag, description, effects, options = {}) {
  const form = options.form && BATTLE_FORMS[options.form];
  return { title, tag, description: form ? `激活【${form.name}】：${form.description}。${description}` : description, effects, ...options };
}

function swiftEpiphany(title, tag, description, effects, form) {
  return epiphany(title, tag, `费用减2灵并获得迅速。${description}`, effects,
    { costReduction: 2, swift: true, ...(form && { form }) });
}

export const EPIPHANY_BY_CARD = freezeTree({
  warmTea: {
    swift: swiftEpiphany("热茶快奉", "速转引擎", "多生1张吉签。", { generate: { cardId: "luckySlip", count: 1 } }),
    power: epiphany("茶灶常沸", "形态·常驻", "抽1张。", { draw: 1 }, { form: "teaKettle" }),
    guard: epiphany("静室茶会", "护阵净蚀", "加8格挡，回5体，全队降4蚀。", { block: 8, heal: 5, teamCleanse: 4 }),
  },
  goldenWard: {
    swift: swiftEpiphany("迅障破邪", "迅速护盾", "加4格挡。", { block: 4 }),
    power: epiphany("福光反震", "爆伤破盾", "加8伤和1削盾，并赋福运。", { attack: 8, shield: 1, fortune: true }),
    guard: epiphany("金障回流", "形态·常驻", "加6格挡。", { block: 6 }, { form: "wardAegis" }),
  },
  bellPrayer: {
    swift: swiftEpiphany("连铃接力", "双牌减费", "下一位搭档的两张牌各多减2灵，并赋福运。", { teammateDiscounts: 2, nextTeammateDiscount: 2, fortune: true }),
    power: epiphany("铃动协鸣", "赋能回灵", "多回3灵，下次攻击加10伤，并赋福运。", { mp: 3, nextAttack: 10, fortune: true }),
    guard: epiphany("安宅净铃", "护阵续航", "加9格挡，回4体，全队降4蚀。", { block: 9, heal: 4, teamCleanse: 4 }),
  },
  wardBanner: {
    swift: swiftEpiphany("金幡迅落", "迅速爆发", "", {}),
    power: epiphany("镇宅盾爆", "护盾转伤", "按当前格挡的80%加伤，并加1削盾。", { blockToDamage: 0.8, shield: 1 }),
    guard: epiphany("吉星护阵", "返签厚盾", "加14格挡，生1张吉签。", { block: 14, generate: { cardId: "luckySlip", count: 1 } }),
  },
  fortuneLantern: {
    swift: swiftEpiphany("提灯疾走", "迅速生签", "生1张吉签。", { generate: { cardId: "luckySlip", count: 1 } }),
    power: epiphany("灯火通明", "转攻破盾", "打11伤和1削盾，并赋福运。", { attack: 11, shield: 1, fortune: true }),
    guard: epiphany("长明护宅", "护阵净蚀", "加7格挡，回5体，全队降4蚀。", { block: 7, heal: 5, teamCleanse: 4 }),
  },
  teaDivination: {
    swift: swiftEpiphany("轻烟速占", "迅速换牌", "加1次免费换牌。", { swaps: 1 }),
    power: epiphany("茶灶常沸", "形态·常驻", "多抽1张。", { draw: 1 }, { form: "teaKettle" }),
    guard: epiphany("福签护身", "厚盾回体", "加7格挡，回4体，全队降3蚀。", { block: 7, heal: 4, teamCleanse: 3 }),
  },
  frostTouch: {
    swift: swiftEpiphany("飞霜连点", "过牌控条", "敌方已有寒霜时抽1张。", { conditionalDraw: 1 }),
    power: epiphany("寒髓透骨", "叠霜增伤", "加6伤，再叠2霜。", { attack: 6, frost: 2 }),
    guard: epiphany("凝冰护腕", "护阵降蚀", "加8格挡，自降3蚀，全队降2蚀。", { block: 8, selfErosion: -3, teamCleanse: 2 }),
  },
  frostWard: {
    swift: swiftEpiphany("凛风迅障", "迅速防线", "多叠1霜。", { frost: 1 }),
    power: epiphany("寒风刺骨", "盾击叠霜", "按当前格挡的40%加伤，再叠2霜。", { blockToDamage: 0.4, frost: 2 }),
    guard: epiphany("青女冰镜", "形态·常驻", "加6格挡。", { block: 6 }, { form: "iceMirror" }),
  },
  frostSpike: {
    swift: swiftEpiphany("急冻连刺", "迅速多段", "增加1段攻击。", { extraHits: 1 }),
    power: epiphany("永冬余寒", "形态·常驻", "多叠1霜。", { frost: 1 }, { form: "permafrost" }),
    guard: epiphany("冰盾镇蚀", "护阵降蚀", "加10格挡，自身侵蚀少加4，全队降2蚀。", { block: 10, selfErosion: -4, teamCleanse: 2 }),
  },
  shatterLance: {
    swift: swiftEpiphany("孤枪瞬刺", "迅速回转", "引爆时抽1张并回3灵。", { detonateDraw: 1, detonateMp: 3 }),
    power: epiphany("冰陨连爆", "留霜易伤", "加6伤，攻击后赋易伤，引爆后保留一半寒霜。", { keepPartialFrost: true, exposeAfter: 1, attack: 6 }),
    guard: epiphany("霜甲凝枪", "碎冰化盾", "加6格挡，自身侵蚀少加4，每引爆1霜再加4格挡。", { frostToBlock: 4, block: 6, selfErosion: -4 }),
  },
  frostMirror: {
    swift: swiftEpiphany("镜闪疾反", "迅速留霜", "引爆后保留一半寒霜。", { keepPartialFrost: true }),
    power: epiphany("碎镜霜爆", "双倍引爆", "加6伤，再叠2霜，冻结或破盾时双倍引爆。", { shatter: true, frost: 2, attack: 6 }),
    guard: epiphany("青女冰镜", "形态·常驻", "加6格挡。", { block: 6 }, { form: "iceMirror" }),
  },
  rimeFlash: {
    swift: swiftEpiphany("寒芒连闪", "迅速过牌", "敌方已有寒霜时回2灵并抽1张。", { frostRefund: 2, conditionalDraw: 1 }),
    power: epiphany("霜刃多段", "多段清壳", "加5伤和1段攻击，敌方已有寒霜时再叠1霜。", { extraHits: 1, conditionalFrost: 1, attack: 5 }),
    guard: epiphany("轻霜护身", "护阵抽牌", "加9格挡，抽1张，自降2蚀。", { block: 9, draw: 1, selfErosion: -2 }),
  },
  darkThread: {
    swift: swiftEpiphany("经纬换形", "形态·常驻", "加1次免费换牌。", { swaps: 1 }, "loomFlow"),
    power: epiphany("双丝穿甲", "叠丝破盾", "加5伤，多赋1丝线。", { attack: 5, thread: 1 }),
    guard: epiphany("缀丝护袖", "护阵降蚀", "加8格挡，自身侵蚀少加2，全队降2蚀。", { block: 8, selfErosion: -2, teamCleanse: 2 }),
  },
  silkCounter: {
    swift: swiftEpiphany("瞬布暗网", "迅速换牌", "加1次免费换牌。", { swaps: 1 }),
    power: epiphany("毒刺反丝", "反制易伤", "加4伤，多布1丝阵并赋易伤。", { trap: 1, exposed: 1, attack: 4 }),
    guard: epiphany("喜母织巢", "形态·常驻", "加6格挡。", { block: 6 }, { form: "silkNest" }),
  },
  silkLure: {
    swift: swiftEpiphany("迅丝引绽", "迅速补丝", "抽1张，赋1丝线。", { draw: 1, thread: 1 }),
    power: epiphany("万缕穿心", "双丝易伤", "加7伤，赋2丝线，易伤延长1轮。", { attack: 7, thread: 2, exposed: 1 }),
    guard: epiphany("借势卸力", "护阵抽牌", "加11格挡，抽1张，全队降2蚀。", { block: 11, draw: 1, teamCleanse: 2 }),
  },
  webConstrict: {
    swift: swiftEpiphany("疾丝收网", "迅速留阵", "收网后布回1丝阵并抽1张。", { keepSilkTrap: 1, draw: 1 }),
    power: epiphany("天罗绝杀", "核爆收网", "每消耗1层丝缚多6伤，并加1削盾。", { silkBonusDamage: 6, shield: 1 }),
    guard: epiphany("缚茧护身", "丝缚化盾", "加8格挡，每消耗1层丝缚再加6格挡并回3体。", { silkBlock: 6, silkHeal: 3, block: 8 }),
  },
  shadowBind: {
    swift: swiftEpiphany("迅影缠丝", "迅速换牌", "加1次免费换牌并抽1张。", { swaps: 1, draw: 1 }),
    power: epiphany("重网锁魂", "易伤增陷", "加6伤，多布1丝阵并赋易伤。", { trap: 1, exposed: 1, attack: 6 }),
    guard: epiphany("喜母织巢", "形态·常驻", "加6格挡。", { block: 6 }, { form: "silkNest" }),
  },
  silkWeave: {
    swift: swiftEpiphany("经纬换形", "形态·常驻", "加1次免费换牌。", { swaps: 1 }, "loomFlow"),
    power: epiphany("织网设伏", "布阵减费", "多布1丝阵，下张牌再减2灵。", { trap: 1, discount: 2 }),
    guard: epiphany("丝幕回灵", "护阵回灵", "加9格挡，回2灵，全队降2蚀。", { block: 9, mp: 2, teamCleanse: 2 }),
  },
  shadowStep: {
    swift: swiftEpiphany("疾步生爪", "迅速生爪", "多生2张猫影爪。", { generate: { cardId: "catClaw", count: 2 } }),
    power: epiphany("夜猫残影", "形态·常驻", "增加1段攻击。", { extraHits: 1 }, { form: "catStorm" }),
    guard: epiphany("轻身避浊", "护阵降蚀", "加9格挡，自身侵蚀少加2，全队降2蚀。", { block: 9, selfErosion: -2, teamCleanse: 2 }),
  },
  twinClaw: {
    swift: swiftEpiphany("迅影双爪", "迅速生爪", "生1张猫影爪。", { generate: { cardId: "catClaw", count: 1 } }),
    power: epiphany("双尾影随", "形态·常驻", "加4伤。", { attack: 4 }, { form: "shadowFollow" }),
    guard: epiphany("回爪护体", "护阵降蚀", "加10格挡，自身侵蚀少加3，全队降2蚀。", { block: 10, selfErosion: -3, teamCleanse: 2 }),
  },
  disarm: {
    swift: swiftEpiphany("瞬步拆械", "迅速换牌", "加1次免费换牌并抽1张。", { swaps: 1, draw: 1 }),
    power: epiphany("破械追斩", "破防回灵", "加7伤和1削盾，破防或击破器械时回4灵。", { breakMp: 4, attack: 7, shield: 1 }),
    guard: epiphany("拆械护阵", "护阵抽牌", "加10格挡，抽1张，全队降2蚀。", { block: 10, draw: 1, teamCleanse: 2 }),
  },
  phantomFlurry: {
    swift: swiftEpiphany("夜猫残影", "形态·常驻", "保留已有连击，本次仍加1层。", { keepCombo: true }, "catStorm"),
    power: epiphany("千影终结", "连击核爆", "加5伤和2段攻击，每层连击再加4伤。", { comboDamage: 4, extraHits: 2, attack: 5 }),
    guard: epiphany("影幕护身", "连击化盾", "加10格挡，全队降2蚀，每层连击再加2格挡。", { comboBlock: 2, block: 10, teamCleanse: 2 }),
  },
  afterimageClaw: {
    swift: swiftEpiphany("连环残影", "迅速生爪", "生1张猫影爪。", { generate: { cardId: "catClaw", count: 1 } }),
    power: epiphany("双尾影随", "形态·常驻", "加5伤。", { attack: 5 }, { form: "shadowFollow" }),
    guard: epiphany("残影护身", "护阵降蚀", "加10格挡，自身侵蚀少加3，全队降2蚀。", { block: 10, selfErosion: -3, teamCleanse: 2 }),
  },
  nightPounce: {
    swift: swiftEpiphany("夜影闪换", "迅速换牌", "多1次免费换牌。", { swaps: 1 }),
    power: epiphany("换位奇袭", "奇袭多段", "加4伤和2段攻击，本轮换过牌时再多8伤。", { swapAttack: 8, extraHits: 2, attack: 4 }),
    guard: epiphany("夜幕隐匿", "护阵抽牌", "加9格挡，抽1张，自降2蚀。", { block: 9, draw: 1, selfErosion: -2 }),
  },
  quellFlame: {
    swift: swiftEpiphany("瞬息吞焰", "迅速退蚀", "抽1张。", { draw: 1 }),
    power: epiphany("吞焰化刃", "降蚀转伤", "把这张牌实际降蚀量的一半加到下次攻击。", { cleanseToNextAttack: 0.5 }),
    guard: epiphany("镇恶铁壁", "形态·常驻", "加6格挡。", { block: 6 }, { form: "emberBastion" }),
  },
  bloodBlade: {
    swift: swiftEpiphany("燃血急斩", "迅速抽牌", "抽1张。", { draw: 1 }),
    power: epiphany("破釜崩解", "形态·常驻", "加6伤。", { attack: 6 }, { form: "abyssalBreak" }),
    guard: epiphany("血甲护心", "护阵稳蚀", "加11格挡，个人侵蚀少加6，全队降2蚀。", { block: 11, selfErosion: -6, teamCleanse: 2 }),
  },
  ogreMight: {
    swift: swiftEpiphany("鬼威迅压", "迅速削盾", "加1削盾。", { shield: 1 }),
    power: epiphany("威震破阵", "易伤压制", "加7伤和1削盾，并赋易伤。", { attack: 7, exposed: 1, shield: 1 }),
    guard: epiphany("镇恶铁壁", "形态·常驻", "加6格挡。", { block: 6 }, { form: "emberBastion" }),
  },
  heavyCleave: {
    swift: swiftEpiphany("赤鬼迅斩", "迅速重蚀", "出手前至少75蚀时回4灵。", { erosionMp: 4 }),
    power: epiphany("焚天断岳", "狂蚀核爆", "加8伤。出手前至少75蚀或仍在崩溃时，按当前侵蚀的30%再加伤。", { erosionBonusRatio: 0.3, attack: 8 }),
    guard: epiphany("收焰重壁", "护阵降蚀", "加15格挡，个人侵蚀少加10，全队降3蚀。", { block: 15, selfErosion: -10, teamCleanse: 3 }),
  },
  bloodPactBlade: {
    swift: swiftEpiphany("血契连破", "迅速削盾", "加1削盾。", { shield: 1 }),
    power: epiphany("赤血狂潮", "重蚀续航", "加8伤和1削盾，出手前至少75蚀时多回8体。", { attack: 8, erosionHeal: 8, shield: 1 }),
    guard: epiphany("敛血重盾", "护阵降蚀", "加12格挡，个人侵蚀少加7，全队降2蚀。", { block: 12, selfErosion: -7, teamCleanse: 2 }),
  },
  cinderOath: {
    swift: swiftEpiphany("烬火迅誓", "迅速过牌", "多抽1张。", { draw: 1 }),
    power: epiphany("破釜崩解", "形态·常驻", "多抽1张。", { draw: 1 }, { form: "abyssalBreak" }),
    guard: epiphany("余烬护盾", "稳蚀转盾", "加10格挡，个人侵蚀少加12，全队降2蚀。", { block: 10, selfErosion: -12, teamCleanse: 2 }),
  },
});


function seededValue(seed) {
  if (typeof seed === "number" && Number.isFinite(seed)) return seed >>> 0;
  let hash = 2166136261;
  for (const char of String(seed)) hash = Math.imul(hash ^ char.codePointAt(0), 16777619);
  return hash >>> 0;
}

function shuffle(state, cards) {
  for (let index = cards.length - 1; index > 0; index--) {
    state.deckRng = (state.deckRng + 0x6d2b79f5) >>> 0;
    let bits = Math.imul(state.deckRng ^ (state.deckRng >>> 15), state.deckRng | 1);
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61);
    const target = ((bits ^ (bits >>> 14)) >>> 0) % (index + 1);
    [cards[index], cards[target]] = [cards[target], cards[index]];
  }
  return cards;
}

function instance(state, heroId, cardId) {
  const { swift, ethereal, exhaust, corrupted } = CARD_META[cardId];
  return { uid: `${cardId}#${++state.cardSerial}`, heroId, cardId, swift, ethereal, exhaust, corrupted };
}

function drawCards(state, count) {
  let drawn = 0;
  while (drawn < count && state.hand.length < R.handLimit) {
    if (!state.drawPile.length && state.discardPile.length) {
      state.drawPile = shuffle(state, state.discardPile.splice(0));
      state.events.push({ type: "reshuffle" });
    }
    const card = state.drawPile.shift();
    if (!card) break;
    state.hand.push(card);
    drawn++;
  }
  return drawn;
}

function addAnomalies(state, heroId) {
  for (let count = 0; count < 2; count++) {
    if (state.hand.length >= R.handLimit) {
      let index = state.hand.length - 1;
      while (index >= 0 && state.hand[index].corrupted) index--;
      if (index < 0) break;
      discard(state, state.hand.splice(index, 1)[0]);
    }
    state.hand.push(instance(state, heroId, "erosionSpike"));
  }
}

function generateCards(state, cardId, count) {
  for (let i = 0; i < count && state.hand.length < R.handLimit; i++) {
    state.hand.push(instance(state, EPHEMERAL_CARDS[cardId].heroId, cardId));
  }
}

function discard(state, card, played = false, exhaust = card.exhaust) {
  if (card.ethereal && !played) return;
  (played && exhaust ? state.exhaustPile : state.discardPile).push(card);
}

function dealRound(state) {
  for (const id of state.party) {
    if (state.breakdownByHero[id]) addAnomalies(state, id);
  }
  drawCards(state, state.party.length === 1 ? 4 : 5);
}

function swapInPlace(state, target, round) {
  const index = typeof target === "number" ? target : state.hand.findIndex(card => card.uid === target);
  const card = state.hand[index];
  if (state.status !== "active" || state.swapsLeft <= 0 || !card || card.corrupted) {
    throw new RangeError("No free swap for this card");
  }
  state.hand.splice(index, 1);
  if (!drawCards(state, 1)) {
    state.hand.splice(index, 0, card);
    throw new RangeError("No replacement card available");
  }
  state.drawPile.push(card);
  state.swapsLeft--;
  state.swapsUsedThisTurn++;
  state.events.push({ type: "swap", turn: state.turn, uid: card.uid, cardId: card.cardId, drawn: state.hand.at(-1).cardId });
  if (state.activeForms.includes("loomFlow")) {
    if (round) round.thread++;
    state.threadUntil = state.turn;
    state.pendingSwapDiscount += 2;
    state.events.push({ type: "loomStrike", heroId: "温绫", turn: state.turn, damage: 8, shieldDamage: 0 });
    hitEnemy(state, 8, round);
  }
}

export function swapHandCard(state, target) {
  const next = snapshot(state, true);
  swapInPlace(next, target);
  return next;
}

function queueEpiphany(state, card, action) {
  const { heroId } = card;
  if (!heroId || card.corrupted) return;
  const cardId = card.kind === "normal" && !state.epiphanyByCard[card.cardId]
    ? card.cardId : state.epiphanySparkByHero[heroId];
  const played = ++state.cardsPlayedByHero[heroId];
  if (state.epiphanyChosenByHero[heroId] || !cardId || state.epiphanyByCard[cardId] ||
      [state.pendingEpiphany, ...state.epiphanyQueue].some(entry => entry?.heroId === heroId) ||
      (played < 2 && !card.spark)) return;
  const entry = { heroId, cardId, turn: state.turn, branches: EPIPHANY_BY_CARD[cardId] };
  state.events.push({ type: "epiphanyOffered", heroId, cardId });
  if (state.pendingEpiphany) state.epiphanyQueue.push(entry);
  else state.pendingEpiphany = entry;
  const requested = requestedBranch(action.epiphanyChoice, heroId, cardId);
  if (requested) applyEpiphany(state, heroId, cardId, requested);
}

function applyEpiphany(state, heroId, cardId, branchId) {
  const matches = entry => entry?.heroId === heroId && entry.cardId === cardId;
  if (!matches(state.pendingEpiphany) && !state.epiphanyQueue.some(matches) || !Object.hasOwn(EPIPHANY_BRANCHES, branchId)) {
    throw new RangeError("No matching epiphany choice");
  }
  state.epiphanyByCard[cardId] = branchId;
  state.epiphanyChosenByHero[heroId] = true;
  if (matches(state.pendingEpiphany)) state.pendingEpiphany = state.epiphanyQueue.shift() ?? null;
  else state.epiphanyQueue = state.epiphanyQueue.filter(entry => !matches(entry));
  state.events.push({ type: "epiphanyChosen", turn: state.turn, heroId, cardId, branchId });
}

export function chooseEpiphany(state, heroId, cardId, branchId) {
  const next = snapshot(state, true);
  if (next.status !== "active") throw new RangeError("Battle is already over");
  applyEpiphany(next, heroId, cardId, branchId);
  return next;
}

function recalculateHpCap(state) {
  const collapsed = state.party.filter(id => state.breakdownByHero[id]).length;
  state.hpCap = R.maxHp - collapsed * R.breakdownHpLock;
  state.hp = Math.min(state.hp, state.hpCap);
  if (collapsed === state.party.length) {
    state.events.push({ type: "mentalCollapse" });
    finishBattle(state, "lost");
  }
}

function beginBreakdown(state, heroId, deal = true) {
  if (state.status !== "active" || state.breakdownByHero[heroId] || state.breakdownProtectedUntil[heroId] >= state.turn) return;
  state.breakdownByHero[heroId] = { remaining: 2 };
  state.strainedByHero[heroId] = true;
  state.events.push({ type: "breakdown", heroId });
  recalculateHpCap(state);
  if (deal && state.status === "active") addAnomalies(state, heroId);
}

function clearAnomaly(state, heroId, round, action) {
  const breakdown = state.breakdownByHero[heroId];
  if (!breakdown || --breakdown.remaining > 0 || state.hp === 0) return;
  state.breakdownByHero[heroId] = null;
  state.strainedByHero[heroId] = false;
  state.breakdownProtectedUntil[heroId] = state.turn + 1;
  changeErosion(state, heroId, -R.breakdownCleanse, action, "breakdownCleared", round);
  if (heroId === "江晚照" && state.activeForms.includes("abyssalBreak")) gainMp(state, 4);
  state.ritualDiscountByHero[heroId] = 6;
  state.passionByHero[heroId] = R.maxPassion;
  state.hand = state.hand.filter(card => !card.corrupted || card.heroId !== heroId);
  recalculateHpCap(state);
  state.events.push({ type: "breakdownCleared", heroId, erosion: state.erosionByHero[heroId], ritualDiscount: 6 });
}


export const KEYWORD_GLOSSARY = freezeTree({
  福运: "下一次攻击加10伤和1削盾，持续至下轮结束",
  吉签: "本轮生成的0灵牌，出牌回3灵并赋予福运",
  寒霜: "最多6层，引爆每层造成4点伤害",
  冻结: "寒霜达到5层时本轮敌伤减半，下次引爆增伤",
  丝缚: "丝阵反制敌招，丝线让本轮后续攻击多削盾",
  易伤: "持续期间，伤害倍率增加50个百分点",
  连击: "本轮每打出一张牌积一层，可加成姜眠的后续攻击",
  尾击: "从本轮打出的第二张牌起，主攻后敌人仍在就追加一击",
  多段: "多段攻击可快速打散影壳，避开单段反伤",
  虚弱: "本轮敌方应答伤害降低四分之一",
  狂蚀: "50蚀起加5伤和1削盾，75蚀起再乘1.75至1.95并回5体",
  破防: "削光护盾，本轮触发的敌方行动会被打断",
  协力: "不同搭档出牌后首次回2灵，并触发已解锁的组合",
  真名仪式: "激情满5可用，出牌后激情归零",
  迅速: "打出后敌方行动计数不减",
  虚无: "留在手里到回合结束时消散",
  耗尽: "打出后本场移出循环",
  常驻秘技: "每轮就绪，限用一次，不占手牌",
  守境策令: "守境者使用的战术支援牌",
  灵光一闪: "选择永久分支，强化本场所有同名牌",
  形态: "打出后激活本场常驻流派效果，并移出本次牌库循环",
  浊念妄执: "打出消耗4体，降低14侵蚀，累计两张解除崩溃",
  明镜灵光: "克服侵蚀后，招牌牌本场战斗升为2星，基础费用减2灵",
});

function cardKeywords(effects, heroId, category, preview) {
  const { fortune, frost, frostFloor, detonate, trap, thread, exposed, exposeAfter, pursuit, multiHit, weak } = effects;
  return [
    (fortune || effects.consumeFortune) && "福运", effects.generate?.cardId === "luckySlip" && "吉签",
    (frost || frostFloor || detonate) && "寒霜", (frost || frostFloor) && "冻结",
    (trap || thread || effects.consumeSilk) && "丝缚", (exposed || exposeAfter) && "易伤",
    (effects.comboDamage || effects.generate?.cardId === "catClaw") && "连击",
    pursuit && "尾击", multiHit && "多段", weak && "虚弱", heroId === "江晚照" && !effects.hpCost && "狂蚀",
    (effects.deviceDamage || preview?.willBreakShield) && "破防",
    preview?.triggersSynergy && "协力", category === "ritual" && "真名仪式",
    preview?.swift && "迅速", preview?.ethereal && "虚无", preview?.exhaust && "耗尽",
    preview?.fixed && "常驻秘技", preview?.kind === "tactic" && "守境策令", preview?.branchId && "灵光一闪", preview?.form && "形态",
    preview?.isCorrupted && "浊念妄执",
    preview?.isAwakened && "明镜灵光",
  ].filter(Boolean);
}

function cardShortLines(effects, heroId, preview) {
  if (preview?.willPlay === false) return ["战斗提前结束"];
  const { attack, shield, multiHit, generate, fortune, consumeFortune, nextTeammateDiscount,
    frost, frostFloor, detonate, shatter, trap, thread, exposed, exposeAfter, consumeSilk,
    comboDamage, consumeCombo, pursuit, deviceDamage, weak, executeBonus, erosionExecute } = effects;
  const block = preview?.block ?? effects.block;
  const heal = preview?.heal ?? effects.heal;
  const mp = preview?.mpGain ?? effects.mp;
  const selfErosion = preview?.selfErosion ?? effects.selfErosion;
  const main = [
    attack && `${multiHit ? "多段伤" : "伤"} ${preview?.projectedDamage ?? attack}`,
    (preview?.projectedShieldBreak ?? shield) > 0 && `削盾 ${preview?.projectedShieldBreak ?? shield}`,
    block && `格挡 ${block}`, heal && `回体 ${heal}`, mp && `回灵 ${mp}`,
  ].filter(Boolean);
  const mechanics = [
    generate && `生成 ${generate.count}张${EPHEMERAL_CARDS[generate.cardId].name}`,
    fortune && "下击+10伤/+1削盾", consumeFortune && "每消耗一签或福运+10伤/+8格挡",
    nextTeammateDiscount && `下一位出牌搭档减${nextTeammateDiscount}灵`,
    frost && `叠${frost}霜`, frostFloor && `寒霜至少${frostFloor}层`,
    detonate && (shatter ? "冻结或破盾时双倍引爆" : "引爆寒霜"),
    effects.frostRefund && `已有寒霜回${effects.frostRefund}灵`,
    trap && `布${trap}层丝阵`, thread && `本轮后续攻击多削${thread}盾`,
    (exposed || exposeAfter) && `易伤${exposed ?? exposeAfter}轮`,
    consumeSilk && "每消耗一层丝阵或丝线+12伤，延长易伤",
    comboDamage && `每层连击+${comboDamage}伤${consumeCombo ? "并消耗" : ""}`,
    effects.draw && `抽${effects.draw}张`, effects.discount && `下张减${effects.discount}灵`,
    effects.conditionalFrost && `已有寒霜额外叠${effects.conditionalFrost}层`,
    effects.swaps && `免费换牌+${effects.swaps}次`,
    effects.swapAttack && `已换牌时追加${effects.swapAttack}伤`,
    effects.nextAttack && `下次攻击+${effects.nextAttack}伤`,
    effects.delay && "敌动不高于2时计数+1", effects.extraHits && `段数+${effects.extraHits}`,
    pursuit && "第2张起追加尾击", deviceDamage && "破坏器械并将器械侵蚀减半",
    weak && "敌伤-25%", executeBonus && `破防或残血+${executeBonus}伤`,
    erosionExecute && "破防或残血时追加当前侵蚀的四分之一伤害",
    effects.quellRefund && `退出重度狂蚀回${effects.quellRefund}灵`,
    heroId === "江晚照" && attack > 0 && !effects.hpCost && "狂蚀增伤",
  ].filter(Boolean);
  const cleanse = preview?.teamCleanse ?? effects.teamCleanse;
  const footer = [cleanse && `全队降蚀 ${cleanse}`,
    selfErosion && `自蚀 ${selfErosion > 0 ? "+" : ""}${selfErosion}`,
    effects.hpCost && `消耗 ${effects.hpCost}体`, effects.passion && `激情 +${effects.passion}`].filter(Boolean);
  return [main.join(" · "), mechanics.join(" · "), footer.join(" · ")].filter(Boolean);
}

function shortDescription(lines) {
  const summary = lines.slice(0, 2).join("；");
  return summary.length <= 34 ? summary : lines[0];
}

function unlockableCard(heroId, cardId, name, cost, unlockCondition, ranks) {
  const cardRanks = ranks.map((rank, index) => {
    const effects = { ...ranks[0], ...rank };
    return {
    ...effects, stars: index + 1, shortLines: cardShortLines(effects, heroId),
    keywords: cardKeywords(effects, heroId, "normal", { swift: SWIFT_CARDS.has(cardId) }),
  };
  });
  return { heroId, cardId, name, cost, unlockCondition, ranks: cardRanks,
    shortLines: cardRanks[0].shortLines, keywords: cardRanks[0].keywords };
}

export const UNLOCK_CATALOG = freezeTree({
  variantCards: [
    unlockableCard("林栖", "fortuneLantern", "福灯引路", 6, "林栖羁绊达到第二阶段", [
      { attack: 0, shield: 0, block: 6, heal: 3, mp: 5, fortune: true },
      { attack: 0, shield: 0, block: 9, heal: 5, mp: 8, fortune: true },
    ]),
    unlockableCard("谢霜序", "frostMirror", "霜镜反震", 6, "完成北郊旧神社委托", [
      { attack: 10, shield: 1, block: 17, frost: 1, detonate: true, selfErosion: 2 },
      { attack: 16, shield: 1, block: 24, frost: 2, detonate: true, selfErosion: 4 },
    ]),
    unlockableCard("温绫", "shadowBind", "暗丝缚影", 6, "温绫羁绊达到第二阶段", [
      { attack: 9, shield: 1, trap: 1, thread: 2, selfErosion: 4 },
      { attack: 14, shield: 2, trap: 2, thread: 2, selfErosion: 6 },
    ]),
    unlockableCard("姜眠", "afterimageClaw", "残影连爪", 6, "完成城西老街夜巡", [
      { attack: 16, shield: 1, multiHit: true, pursuit: { attack: 12, shield: 0 }, selfErosion: 3 },
      { attack: 22, shield: 1, multiHit: true, pursuit: { attack: 18, shield: 1 }, selfErosion: 5 },
    ]),
    unlockableCard("江晚照", "bloodPactBlade", "血契破阵", 6, "江晚照羁绊达到第二阶段", [
      { attack: 22, shield: 2, block: 4, selfErosion: 13 },
      { attack: 32, shield: 3, block: 7, selfErosion: 16 },
    ]),
    unlockableCard("林栖", "teaDivination", "茶烟占卜", 3, "解锁构筑配卡", [
      { attack: 0, shield: 0, draw: 1, fortune: true, block: 5 }, { block: 8 },
    ]),
    unlockableCard("谢霜序", "rimeFlash", "寒芒瞬斩", 3, "解锁构筑配卡", [
      { attack: 9, shield: 1, conditionalFrost: 2 }, { attack: 13, shield: 2 },
    ]),
    unlockableCard("温绫", "silkWeave", "织网换位", 3, "解锁构筑配卡", [
      { attack: 0, shield: 0, trap: 1, discount: 2, draw: 1 }, { trap: 2 },
    ]),
    unlockableCard("姜眠", "nightPounce", "夜袭腾跃", 3, "解锁构筑配卡", [
      { attack: 8, shield: 0, multiHit: true, swaps: 1, swapAttack: 8 }, { attack: 12 },
    ]),
    unlockableCard("江晚照", "cinderOath", "烬火誓言", 3, "解锁构筑配卡", [
      { attack: 0, shield: 0, selfErosion: 8, block: 10, draw: 1, nextAttack: 8 }, { block: 15 },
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
    { name: "暖雪封境", party: ["林栖", "谢霜序"], block: 6, frost: 1, mechanicSummary: "赋福运；冻结时+3灵" },
    { name: "霜丝锁魂", party: ["谢霜序", "温绫"], frost: 1, damage: 6, mechanicSummary: "布1丝阵；易伤时再+1霜" },
    { name: "福铃夜巡", party: ["林栖", "姜眠"], heal: 4, mp: 2, mechanicSummary: "生1张猫影爪；连击+1" },
    { name: "缚鬼镇魔", party: ["温绫", "江晚照"], cleanse: { heroId: "江晚照", amount: 6 }, damage: 6, mechanicSummary: "赋1丝线；下次攻击+8伤" },
    { name: "疾影狂斩", party: ["姜眠", "江晚照"], damage: 10, mechanicSummary: "重蚀时双段破1盾且连击+1" },
  ],
});


const VARIANTS = Object.fromEntries(UNLOCK_CATALOG.variantCards.map(variant => [variant.cardId, variant]));
export const HEROES = freezeTree(partyMap(HERO_ORDER, heroId => ({
  ...BASE_HEROES[heroId],
  cards: {
    ...BASE_HEROES[heroId].cards,
    ...Object.fromEntries(Object.entries(VARIANTS).filter(([, variant]) => variant.heroId === heroId)),
  },
})));

function makeCardMeta(heroId, cardId, definition, emblem, tagLine, subtype) {
  const { name, ranks, effects, cost } = definition;
  const baseEffects = effects ?? ranks[0];
  const kind = Object.hasOwn(TACTIC_CARDS, cardId) ? "tactic" :
    definition.corrupted || Object.hasOwn(EPHEMERAL_CARDS, cardId) ? "ephemeral" :
    cost === R.ritualCost ? "ritual" : "normal";
  const swift = Boolean(definition.swift || SWIFT_CARDS.has(cardId) || kind === "ephemeral");
  const ethereal = Boolean(definition.ethereal || kind === "ephemeral");
  const exhaust = Boolean(definition.exhaust || kind === "ephemeral");
  const category = kind === "ritual" ? "ritual" : baseEffects.attack ? "attack" : "skill";
  return {
    cardId, heroId, name, category, emblem, tagLine, kind, cost, seal: null, swift, ethereal, exhaust,
    ...(subtype && { subtype }),
    ...(definition.corrupted && { corrupted: true }),
    shortLines: cardShortLines(baseEffects, heroId),
    keywords: cardKeywords(baseEffects, heroId, category,
      { kind, swift, ethereal, exhaust, isCorrupted: definition.corrupted }),
    description(effects, preview) {
      const activeEffects = effects ?? (preview?.effectiveStars && ranks ? ranks[preview.effectiveStars - 1] : baseEffects);
      return shortDescription(cardShortLines(activeEffects ?? baseEffects, heroId, preview));
    },
  };
}

const HERO_EMBLEMS = { 林栖: "fortune", 谢霜序: "frost", 温绫: "silk", 姜眠: "speed", 江晚照: "hannya" };
const CARD_TAGLINES = {
  warmTea: "奉茶净蚀", goldenWard: "护宅赋能", bellPrayer: "回灵接力", wardBanner: "聚福镇宅",
  fortuneRitual: "护阵回生", luckySlip: "赋福回灵", fortuneLantern: "扶灯送福",
  frostTouch: "叠霜回灵", frostWard: "虚弱防线", frostSpike: "叠霜破盾", shatterLance: "碎霜引爆",
  blizzard: "吹雪引霜", frostMirror: "霜镜反震",
  darkThread: "连攻削盾", silkCounter: "埋伏反制", silkLure: "牵引易伤", webConstrict: "收丝绞杀",
  webRitual: "天罗锁敌", shadowBind: "布阵牵丝",
  shadowStep: "踏影生爪", twinClaw: "双尾追击", disarm: "拆械减蚀", phantomFlurry: "连击收势",
  twinSoul: "双尾收势", catClaw: "影爪连击", afterimageClaw: "残影追击",
  quellFlame: "降蚀回灵", bloodBlade: "燃血攻守", ogreMight: "减蚀镇压", heavyCleave: "借蚀重斩",
  hannyaRitual: "破魔重斩", bloodPactBlade: "血契重斩",
  teaDivination: "赋福引牌", rimeFlash: "乘霜削盾", silkWeave: "布阵减费",
  nightPounce: "换牌追袭", cinderOath: "起誓蓄斩", erosionSpike: "舍身净浊",
  tacticDraw: "引灵抽牌", tacticFocus: "调息减费", tacticWard: "护阵缓敌",
};

const heroCardMeta = HERO_ORDER.flatMap(heroId => {
  const { cards, ritual } = HEROES[heroId];
  const entries = [...Object.entries(cards), [ritual.id, ritual],
    ...Object.entries(EPHEMERAL_CARDS).filter(([, card]) => card.heroId === heroId)];
  return entries.map(([id, definition]) => {
    const effects = definition.effects ?? definition.ranks[0];
    const subtype = effects.attack && effects.block && definition.cost !== R.ritualCost ? "攻防" : undefined;
    return [id, makeCardMeta(heroId, id, definition, HERO_EMBLEMS[heroId], CARD_TAGLINES[id], subtype)];
  });
});
export const CARD_META = freezeTree(Object.fromEntries([
  ...heroCardMeta,
  ...Object.entries({ ...SPECIAL_CARDS, ...TACTIC_CARDS }).map(([id, definition]) =>
    [id, makeCardMeta(null, id, definition, null, CARD_TAGLINES[id])]),
]));

function deckFor(heroId, deck) {
  return deck?.[heroId] ?? Object.keys(BASE_HEROES[heroId].cards);
}

function regularCard(heroId, id) {
  return Object.hasOwn(HEROES[heroId].cards, id) ? HEROES[heroId].cards[id] : undefined;
}

function validateDeck(party, deck) {
  if (deck === undefined) return undefined;
  if (!deck || typeof deck !== "object" || Array.isArray(deck)) {
    throw new RangeError("deckByHero must be a map of heroine IDs to card IDs");
  }
  return Object.fromEntries(Object.entries(deck).map(([heroId, ids]) => {
    if (!party.includes(heroId) || !Array.isArray(ids) || ids.length !== 4 ||
        new Set(ids).size !== ids.length || [...ids].some(id => !regularCard(heroId, id))) {
      throw new RangeError("Each custom loadout requires four distinct regular cards of a present heroine");
    }
    return [heroId, [...ids]];
  }));
}

function currentEnemy(state) {
  return state.wave === 1 ? VANGUARDS[state.enemyId] : ENEMIES[state.enemyId];
}

function enemyStats(enemy, party, affixes, trioFallback = 1.35) {
  const solo = party.length === 1;
  const enemyMaxHp = solo ? enemy.soloHp :
    party.length === 3 ? Math.round(enemy.hp * (enemy.trioHpFactor ?? trioFallback)) : enemy.hp;
  const enemyMaxShield = solo ? enemy.soloShield : enemy.shield;
  const enemyActionMax = affixes.includes("restless") ? Math.max(3, enemy.actionMax - 1) : enemy.actionMax;
  return { enemyMaxHp, enemyHp: enemyMaxHp, enemyMaxShield, enemyShield: enemyMaxShield,
    enemyActionMax, enemyActionCount: enemyActionMax };
}

function usesBossMechanics(state) {
  return state.wave === 2 && (state.hasVanguard || state.affixes.length > 0 || state.companionKind !== null);
}

function summonCompanion(state, kind) {
  if (state.companionHp > 0) return;
  const { name, hp } = ENEMY_COMPANIONS[kind];
  Object.assign(state, { companionKind: kind, companionName: name, companionHp: hp, companionMaxHp: hp });
  state.events.push({ type: "companionSummoned", name, kind });
}

function liveMechanics(enemyId, ruleLockActive) {
  return {
    frozenUntil: 0, frozenBurst: false, combo: 0, shadowShell: 0,
    flowerMist: enemyId === "flower" && ruleLockActive,
    withered: enemyId === "flower" && !ruleLockActive,
    stunnedUntil: 0, mimicTag: null, lastHighCostTag: null,
    deviceHp: 0, deviceMode: null, deviceLockedCard: null, phase: 1,
  };
}

export function createBattleState({
  party, enemyId, hp = R.maxHp, mp = R.maxMp, erosionByHero = {}, favorByHero = {},
  ruleLockActive, engraving = null, charmCount = 1, unlockedSynergies = [], deckByHero, fixedCardByHero = {}, deckSeed,
  initialEpiphanyByCard = {}, withVanguard = false, affixes = [],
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
  const hasVanguard = withVanguard === true && Object.hasOwn(VANGUARDS, enemyId);
  const vanguard = hasVanguard ? VANGUARDS[enemyId] : null;
  const activeAffixes = AFFIX_IDS.filter(id => affixes.includes(id));
  const openingMp = clamp(mp, R.maxMp, R.maxMp);
  const startingHp = clamp(hp, R.maxHp, R.maxHp);
  const locked = ruleLockActive ?? enemy.ruleLock;
  const customDeck = validateDeck(party, deckByHero);
  const deck = partyMap(party, id => [...deckFor(id, customDeck)]);
  if (!fixedCardByHero || typeof fixedCardByHero !== "object" || Array.isArray(fixedCardByHero) ||
      Object.entries(fixedCardByHero).some(([id, card]) => !party.includes(id) || !deck[id].includes(card))) {
    throw new RangeError("Each fixed card must belong to its heroine's loadout");
  }
  const fixed = partyMap(party, id => fixedCardByHero[id] ??
    (deck[id].includes(DEFAULT_FIXED_CARD_BY_HERO[id]) ? DEFAULT_FIXED_CARD_BY_HERO[id] : deck[id][0]));
  const seed = seededValue(deckSeed ?? `${enemyId}/${party.join("/")}`);
  const epiphanyByCard = {};
  for (const id of party) {
    const cardId = deck[id].find(card => Object.hasOwn(EPIPHANY_BRANCHES, initialEpiphanyByCard?.[card]));
    if (cardId) epiphanyByCard[cardId] = initialEpiphanyByCard[cardId];
  }
  const spark = partyMap(party, id => {
    const unchosen = deck[id].filter(cardId => !epiphanyByCard[cardId]);
    const expensive = unchosen.filter(cardId => regularCard(id, cardId).cost >= 6);
    const candidates = expensive.length ? expensive : unchosen.length ? unchosen : deck[id];
    return candidates[seededValue(`${seed}:${id}`) % candidates.length];
  });
  const erosion = partyMap(HERO_ORDER, id => clamp(erosionByHero[id], R.criticalErosion, HEROES[id].erosion));
  const state = {
    party: [...party], enemyId, ...enemyStats(vanguard ?? enemy, party, activeAffixes, vanguard ? 1.3 : undefined),
    wave: hasVanguard ? 1 : 2, hasVanguard, bossRuleLock: locked, ruleLockActive: !hasVanguard && locked,
    companionKind: null, companionName: null, companionHp: 0, companionMaxHp: 0,
    affixes: activeAffixes, ironWillUsed: false, streetPhase2: false,
    deckByHero: deck, fixedCardByHero: fixed, deckSeed: seed, deckRng: seed, cardSerial: 0,
    hand: [], drawPile: [], discardPile: [], exhaustPile: [],
    fixedUsedByHero: partyMap(party, () => false), ritualUsedByHero: partyMap(party, () => false),
    swapsLeft: 1, swapsUsedThisTurn: 0, block: 0,
    enemyIntentIndex: 0,
    platformReleaseInterrupted: false,
    activeForms: [], carryBlock: 0, carriedTrap: 0, pendingSwapDiscount: 0, emberNextAttack: 0,
    formTriggersThisTurn: {},
    epiphanySparkByHero: spark, epiphanyByCard, epiphanyChosenByHero: {},
    cardsPlayedByHero: partyMap(party, () => 0), pendingEpiphany: null, epiphanyQueue: [],
    hpCap: R.maxHp, breakdownByHero: {}, breakdownProtectedUntil: {}, ritualDiscountByHero: {},
    ...liveMechanics(hasVanguard ? null : enemyId, locked),
    shadowShell: Math.max(vanguard?.openingShell ?? 0, activeAffixes.includes("thickShell") ? R.shadowShellLayers : 0),
    hp: startingHp, mp: Math.max(R.openingMpFloor, openingMp),
    mpFloorApplied: openingMp < R.openingMpFloor,
    erosionByHero: erosion,
    favorByHero: partyMap(HERO_ORDER, id => clamp(favorByHero[id], R.maxFavor, HEROES[id].favor)),
    passionByHero: partyMap(party, () => 0),
    mirrorUsedByHero: partyMap(party, () => false),
    strainedByHero: partyMap(HERO_ORDER, () => false),
    awakenedCardByHero: partyMap(HERO_ORDER, () => null),
    sealTrack: [], fusedCards: [],
    engraving, wardCharges: engraving === "镇魂纹" ? ENGRAVINGS.镇魂纹.charges : 0,
    breakRewardUsed: false, unlockedSynergies: [...unlockedSynergies],
    charmCount: clamp(charmCount, Number.MAX_SAFE_INTEGER),
    turn: 1, status: startingHp > 0 ? "active" : "lost",
    frost: 0, fortuneUntil: 0, threadUntil: 0, exposedUntil: 0,
    shieldReturnTurn: 0, charged: false, events: [],
  };
  if (state.status === "active" && enemyId === "mirror" && usesBossMechanics(state)) summonCompanion(state, "mirror");
  const cards = party.flatMap(id => deck[id].filter(cardId => cardId !== fixed[id]).flatMap(cardId =>
    [instance(state, id, cardId), instance(state, id, cardId)]));
  cards.push(...Object.keys(TACTIC_CARDS).map(cardId => instance(state, null, cardId)));
  state.drawPile = shuffle(state, cards);
  for (const id of party) if (erosion[id] >= R.erosionWarning) beginBreakdown(state, id, false);
  if (state.status === "active") dealRound(state);
  return state;
}

function snapshot(state, keepEvents = false) {
  const next = { ...state, events: keepEvents ? [...state.events] : state.events.filter(event => ["swap", "epiphanyChosen", "loomStrike"].includes(event.type) && event.turn === state.turn) };
  for (const key of ["party", "unlockedSynergies", "activeForms", "affixes"]) next[key] = [...state[key]];
  for (const key of ["hand", "drawPile", "discardPile", "exhaustPile"]) next[key] = state[key].map(card => ({ ...card }));
  for (const key of ["favorByHero", "erosionByHero", "passionByHero", "mirrorUsedByHero", "strainedByHero",
    "awakenedCardByHero", "fixedCardByHero", "fixedUsedByHero", "ritualUsedByHero", "epiphanySparkByHero",
    "epiphanyByCard", "epiphanyChosenByHero", "cardsPlayedByHero", "breakdownProtectedUntil", "ritualDiscountByHero",
    "formTriggersThisTurn"]) {
    next[key] = { ...state[key] };
  }
  next.deckByHero = partyMap(state.party, id => [...state.deckByHero[id]]);
  next.breakdownByHero = Object.fromEntries(Object.entries(state.breakdownByHero).map(([id, value]) => [id, value && { ...value }]));
  next.pendingEpiphany = state.pendingEpiphany && { ...state.pendingEpiphany };
  next.epiphanyQueue = state.epiphanyQueue.map(entry => ({ ...entry }));
  next.sealTrack = [];
  next.fusedCards = [];
  return next;
}

function requestedBranch(choice, heroId, cardId) {
  if (typeof choice === "string") return choice;
  if (choice?.heroId) return choice.heroId === heroId && (!choice.cardId || choice.cardId === cardId) ? choice.branchId : undefined;
  return choice?.[heroId];
}

function cardFace(state, entry, fixed = false) {
  const { heroId, cardId } = entry;
  const meta = CARD_META[cardId];
  const { kind, name, category, emblem, tagLine, ethereal, exhaust, corrupted } = meta;
  const definition = kind === "normal" ? regularCard(heroId, cardId) : kind === "ritual" ? HEROES[heroId].ritual
    : TACTIC_CARDS[cardId] ?? SPECIAL_CARDS[cardId] ?? EPHEMERAL_CARDS[cardId];
  const awakened = kind === "normal" && state.awakenedCardByHero[heroId] === cardId;
  const branchId = state.epiphanyByCard[cardId];
  const branch = EPIPHANY_BY_CARD[cardId]?.[branchId];
  const effects = { ...(definition.effects ?? definition.ranks[awakened ? 1 : 0]) };
  for (const [key, value] of Object.entries(branch?.effects ?? {})) {
    if (key === "generate" && effects.generate?.cardId === value.cardId) {
      effects.generate = { ...value, count: effects.generate.count + value.count };
    } else {
      effects[key] = typeof value === "number" ? (effects[key] ?? 0) + value : value;
    }
  }
  if (cardId === "catClaw" && state.activeForms.includes("catStorm")) effects.attack += 3;
  const form = branch?.form;
  const cost = Math.max(0, meta.cost - (awakened ? R.awakeningDiscount : 0) - (branch?.costReduction ?? 0)
    - (kind === "ritual" ? state.ritualDiscountByHero[heroId] ?? 0 : 0));
  return {
    ...entry, name, category: kind === "normal" && effects.attack ? "attack" : category, emblem, tagLine,
    kind, cost, effects, ethereal, corrupted, seal: null, form,
    exhaust: exhaust || Boolean(form && !fixed && !state.activeForms.includes(form)),
    stars: kind === "normal" ? awakened ? 2 : 1 : null, awakened: awakened || undefined,
    fixed, swift: meta.swift || Boolean(branch?.swift), branchId,
    spark: kind === "normal" && !branchId && !state.epiphanyChosenByHero[heroId] && state.epiphanySparkByHero[heroId] === cardId,
    ...(kind === "ephemeral" && { copies: 1 }),
  };
}

function currentCards(state, includeLocked = false) {
  const entries = state.hand.map(entry => cardFace(state, entry));
  for (const heroId of state.party) {
    const fixed = state.fixedCardByHero[heroId];
    if (!state.fixedUsedByHero[heroId]) entries.push(cardFace(state, { uid: `fixed:${heroId}`, heroId, cardId: fixed }, true));
    if (!state.ritualUsedByHero[heroId] && !state.breakdownByHero[heroId] && state.passionByHero[heroId] >= R.maxPassion) {
      entries.push(cardFace(state, { uid: `ritual:${heroId}`, heroId, cardId: HEROES[heroId].ritual.id }));
    }
  }
  return includeLocked ? entries : entries.filter(entry => entry.cardId !== state.deviceLockedCard || state.deviceHp === 0);
}

export function getAvailableCards(state, options = {}) {
  if (state.status !== "active") return [];
  const { priorSlots = [], ...action } = options.type ? { tuning: options } : options;
  if (priorSlots.length >= R.slots) return [];
  try {
    const { next } = playPlayerPhase(state, { ...action, slots: priorSlots }, {});
    return next.status === "active" && next.hp > 0 && next.enemyHp > 0 ? currentCards(next) : [];
  } catch (error) {
    if (error instanceof RangeError) return [];
    throw error;
  }
}

function mostEroded(state) {
  return state.party.reduce((best, id) => state.erosionByHero[id] > state.erosionByHero[best] ? id : best);
}

export function getEnemyIntents(state) {
  const enemy = currentEnemy(state);
  const useAlt = usesBossMechanics(state) && (enemy.ruleLock && state.enemyId !== "high"
    ? !state.ruleLockActive : state.phase === 2 || state.streetPhase2);
  return useAlt ? enemy.altIntents : enemy.intents;
}

export function getEnemyIntent(state) {
  if (state.status !== "active") return null;
  const enemy = currentEnemy(state);
  const intents = getEnemyIntents(state);
  const intent = intents[(state.enemyIntentIndex ?? state.turn - 1) % intents.length];
  const focus = intent.type === "device" || state.deviceHp > 0 ? mostEroded(state) : null;
  const { firstTurn, every, damage: bonus } = enemy.periodicDamage ?? {};
  const payload = intent.uncharged && !state.charged ? intent.uncharged : intent;
  const periodic = state.turn >= firstTurn && (state.turn - firstTurn) % every === 0 ? bonus : 0;
  const interrupted = state.enemyId === "platform" && intent.type === "release" && Boolean(state.platformReleaseInterrupted);
  return {
    ...intent, focus, interrupted,
    damage: interrupted ? 0 : Math.floor((payload.damage + periodic) * phaseMultiplier(state)),
    erosion: interrupted ? 0 : payload.erosion ?? 0,
  };
}

function validateAction(state, action) {
  if (state.status !== "active") throw new RangeError("Battle is already over");
  const { tuning, slots = [], swaps = [], retreat } = action;
  if (!Array.isArray(slots) || slots.length > R.slots) throw new RangeError("Use at most six action slots");
  if (!Array.isArray(swaps) || swaps.some(swap => typeof swap === "object" &&
    (!swap || !Number.isInteger(swap.beforeSlot) || swap.beforeSlot < 0 || swap.beforeSlot > slots.length))) {
    throw new RangeError("Invalid swap position");
  }
  if (retreat) {
    if (tuning || slots.some(Boolean) || swaps.length || action.unlockLock || action.violateTaboo || action.epiphanyChoice) {
      throw new RangeError("Retreat is a standalone action");
    }
    if (state.mp < R.retreatCost) throw new RangeError("Not enough MP to retreat");
  }
  if (action.violateTaboo && !currentEnemy(state).taboo) throw new RangeError("This enemy has no taboo");
  if (tuning && !Object.hasOwn(TUNING_ACTIONS, tuning.type)) throw new RangeError("Unknown tuning action");
  if (tuning && !state.party.includes(tuning.heroId)) throw new RangeError("Tuning requires a present heroine");
}

function chooseCard(state, round, choice, index) {
  const card = currentCards(state).find(entry =>
    (choice.uid === undefined || choice.uid === entry.uid) && entry.heroId === choice.heroId && entry.cardId === choice.cardId);
  if (!card) throw new RangeError(`Card unavailable in slot ${index + 1}`);
  const teammate = round.teammateDiscount;
  const eligible = teammate && card.heroId && card.heroId !== teammate.heroId &&
    (!teammate.target || teammate.target === card.heroId);
  const discount = Math.min(card.cost, round.discount + state.pendingSwapDiscount + (eligible ? teammate.amount : 0));
  round.discount = 0;
  state.pendingSwapDiscount = 0;
  if (eligible) {
    teammate.target = card.heroId;
    teammate.charges = (teammate.charges ?? 1) - 1;
    if (teammate.charges === 0) round.teammateDiscount = null;
  }
  return { ...card, discount };
}

function playPlayerPhase(state, action, trace) {
  validateAction(state, action);
  const next = snapshot(state);
  const { tuning, slots = [], swaps = [] } = action;
  trace.slots = Array(slots.length).fill(null);
  trace.cost = action.retreat ? R.retreatCost : 0;
  trace.tuningCost = 0;
  trace.synergy = false;
  const round = {
    action, firstAttack: true, weak: false, trap: next.carriedTrap, disarm: 0, shieldBreak: 0, blockGained: 0,
    broke: false, interruptCharge: false, played: 0, participants: new Set(),
    thread: next.threadUntil >= next.turn
      ? Math.max(1, next.activeForms.includes("loomFlow") ? next.swapsUsedThisTurn : 0) : 0,
    discount: 0, teammateDiscount: null, nextAttack: 0,
  };
  if (action.retreat) {
    pay(next, R.retreatCost);
    return { next, round };
  }

  if (action.unlockLock && next.ruleLockActive) {
    next.ruleLockActive = false;
    if (next.enemyId === "flower") {
      next.withered = true;
      next.flowerMist = false;
      next.shieldReturnTurn = 0;
    }
    next.events.push({ type: "unlockLock" });
  }
  if (tuning) {
    pay(next, R.tuningCost);
    trace.tuningCost = trace.cost = R.tuningCost;
    const { type: tuningType, heroId } = tuning;
    next.events.push({ type: "tuning", tuningType, heroId });
    if (tuningType === "inspire") {
      next.passionByHero[heroId] = Math.min(R.maxPassion, next.passionByHero[heroId] + 1);
    } else {
      changeErosion(next, heroId, -R.purifyErosion, action, "purify", round);
    }
  }
  const choice = action.epiphanyChoice;
  for (const entry of [next.pendingEpiphany, ...next.epiphanyQueue].filter(Boolean)) {
    const branchId = requestedBranch(choice, entry.heroId, entry.cardId);
    if (branchId) applyEpiphany(next, entry.heroId, entry.cardId, branchId);
  }
  if (action.violateTaboo) {
    const taboo = ENEMIES[next.enemyId].taboo;
    next.events.push({ type: "taboo", name: taboo.name, damage: taboo.damage });
    receiveDamage(next, taboo.damage, action, taboo.name);
    enemyErosion(next, round, action, taboo.erosion, taboo.name, taboo.target ?? null);
    if (taboo.restoreAll) restoreShield(next, next.enemyMaxShield);
  }

  for (let index = 0; index <= slots.length; index++) {
    if (next.status === "active" && next.hp > 0 && next.enemyHp > 0) {
      for (const swap of swaps) {
        if ((typeof swap === "object" ? swap.beforeSlot : 0) === index) {
          swapInPlace(next, typeof swap === "object" ? swap.target : swap, round);
          if (next.enemyHp === 0) break;
        }
      }
    }
    if (next.status !== "active" || next.hp === 0 || next.enemyHp === 0) {
      for (let skipped = index; skipped < slots.length; skipped++) {
        const wanted = slots[skipped];
        const card = wanted && currentCards(next, true).find(candidate =>
          candidate.heroId === wanted.heroId && candidate.cardId === wanted.cardId &&
          (wanted.uid === undefined || wanted.uid === candidate.uid));
        if (card) trace.slots[skipped] = { card };
      }
      break;
    }
    if (slots[index] == null) continue;
    const card = chooseCard(next, round, slots[index], index);
    const cost = card.cost - card.discount;
    pay(next, cost);
    trace.cost += cost;
    next.events.push({ type: "cardCost", slotIndex: index, cost, discount: card.discount });
    const eventCount = next.events.length;
    const { enemyHp, wave } = next;
    const handIndex = next.hand.findIndex(entry => entry.uid === card.uid);
    const spent = handIndex >= 0 ? next.hand.splice(handIndex, 1)[0] : null;
    if (card.fixed) next.fixedUsedByHero[card.heroId] = true;
    if (card.kind === "ritual") {
      next.ritualUsedByHero[card.heroId] = true;
      next.ritualDiscountByHero[card.heroId] = 0;
    }
    const effects = playCard(next, round, card, index, action);
    if (spent) discard(next, spent, true, card.exhaust);
    if (next.hp > 0 && next.status === "active") {
      if (cost === 0 && triggerForm(next, "teaKettle", 3)) {
        drawCards(next, 1);
        const beforeMp = next.mp;
        gainMp(next, 1);
        effects.mpGain += next.mp - beforeMp;
      }
      if ((cost === 0 || effects.multiHitCount >= 3) && triggerForm(next, "catStorm", 2)) {
        generateCards(next, "catClaw", 1);
      }
    }
    const synergy = next.status === "active" && next.hp > 0 && recordPlay(next, round, card.heroId, action);
    trace.synergy ||= synergy;
    if (next.status === "active" && next.hp > 0) {
      queueEpiphany(next, card, action);
      if (!card.swift && next.enemyHp > 0) advanceEnemy(next, round, action, "card");
    }
    const events = next.events.slice(eventCount);
    const enemyHpLoss = enemyHp + (wave !== next.wave ? next.enemyMaxHp : 0) - next.enemyHp;
    trace.slots[index] = { card, effects, events, cost, enemyHpLoss, synergy };
  }
  return { next, round };
}

function advanceEnemy(state, round, action, source) {
  const before = state.enemyActionCount;
  state.enemyActionCount--;
  state.events.push({ type: "enemyCount", before, after: state.enemyActionCount, source });
  if (state.enemyActionCount > 0) return;
  const intent = getEnemyIntent(state);
  const wave = state.wave;
  if (round.broke || state.stunnedUntil === state.turn) {
    interruptCharge(state, intent);
  } else {
    respond(state, round, intent, action);
  }
  if (state.wave !== wave) return;
  if (intent.type === "release") state.platformReleaseInterrupted = false;
  state.enemyIntentIndex++;
  state.enemyActionCount = state.enemyActionMax;
  state.events.push({ type: "enemyCount", before: 0, after: state.enemyActionMax, source: "reset" });
}

function simulateTurn(state, action, trace) {
  const { next, round } = playPlayerPhase(state, action, trace);
  next.events.unshift({ type: "turnCost", cost: trace.cost });
  trace.mpAfterPlayerAction = next.mp;
  if (!action.retreat && next.status === "active" && next.hp > 0 && next.enemyHp > 0) {
    advanceEnemy(next, round, action, "end");
  }
  if (!action.retreat && round.played >= 4 && next.affixes.includes("manaLeech")) {
    gainMp(next, -2);
    next.events.push({ type: "affixTrigger", affix: "manaLeech" });
  }
  trace.mpAfterResponse = next.mp;
  trace.block = round.blockGained;
  trace.events = next.events;
  trace.result = next;
  if (action.retreat) return finishBattle(next, "retreated");
  if (next.status === "lost" || next.hp === 0) return finishBattle(next, "lost");
  if (next.enemyHp === 0) return finishBattle(next, "won");

  next.hand.splice(0).forEach(card => discard(next, card));
  next.turn++;
  next.combo = 0;
  next.carryBlock = next.activeForms.includes("wardAegis") ? Math.min(18, Math.floor(next.block / 2)) : 0;
  next.block = next.carryBlock;
  next.carriedTrap = Number(next.activeForms.includes("silkNest") && round.trap > 0);
  next.formTriggersThisTurn = {};
  next.swapsLeft = 1;
  next.swapsUsedThisTurn = 0;
  next.fixedUsedByHero = partyMap(next.party, () => false);
  next.ritualUsedByHero = partyMap(next.party, () => false);
  gainMp(next, R.roundMp);
  if (next.flowerMist && round.played <= 1) {
    gainMp(next, -3);
    next.events.push({ type: "flowerMist", mp: -3 });
  }
  for (const marker of ["fortuneUntil", "threadUntil", "exposedUntil"]) {
    if (next[marker] < next.turn) next[marker] = 0;
  }
  if (next.shieldReturnTurn === next.turn) {
    restoreShield(next, next.enemyMaxShield);
    next.shieldReturnTurn = 0;
    if (!next.withered) next.events.push({ type: "shieldRestored", shield: next.enemyShield });
  }
  if (next.enemyId === "street" && next.turn % 3 === 0) {
    next.shadowShell = Math.max(next.shadowShell, R.shadowShellLayers);
    next.events.push({ type: "shadowShell", layers: next.shadowShell });
  }
  if (next.wave === 2 && next.enemyId === "mirror") {
    next.mimicTag = next.turn % 2 === 0 ? next.lastHighCostTag : null;
  }
  if (usesBossMechanics(next) && next.turn % 3 === 0) {
    if (next.enemyId === "flower") summonCompanion(next, "bud");
    if (next.enemyId === "mirror") summonCompanion(next, "mirror");
  }
  if (next.stunnedUntil < next.turn - 1) next.stunnedUntil = 0;
  dealRound(next);
  return next;
}

export function resolveTurn(state, action = {}) {
  return simulateTurn(state, action, {});
}


function gainMp(state, amount) {
  state.mp = clamp(state.mp + amount, R.maxMp);
}

function triggerMirrorEpiphany(state, heroId) {
  if (state.awakenedCardByHero[heroId]) return;
  const deck = deckFor(heroId, state.deckByHero);
  const signature = AWAKENED_CARD_BY_HERO[heroId];
  const cardId = deck.includes(signature) ? signature : deck.at(-1);
  state.awakenedCardByHero[heroId] = cardId;
  gainMp(state, R.awakeningMp);
  state.passionByHero[heroId] = Math.min(R.maxPassion, (state.passionByHero[heroId] ?? 0) + R.awakeningPassion);
  state.events.push({ type: "mirrorEpiphany", heroId, cardId, mp: R.awakeningMp, passion: R.awakeningPassion });
}

function changeErosion(state, heroId, amount, action, source, round) {
  if (!amount) return 0;
  const before = state.erosionByHero[heroId];
  const value = clamp(before + amount, R.criticalErosion);
  state.erosionByHero[heroId] = value;
  state.events.push({ type: "erosion", heroId, source, amount, value });
  if (value < R.criticalErosion) {
    if (value >= R.erosionWarning && state.party.includes(heroId)) beginBreakdown(state, heroId);
  } else if (action.useCharmOnCritical && state.charmCount > 0) {
    state.charmCount--;
    state.erosionByHero[heroId] = R.charmErosion;
    state.events.push({ type: "criticalCharm", heroId, erosion: R.charmErosion });
  } else if (action.useMirrorOnCritical && state.favorByHero[heroId] >= R.mirrorFavor &&
             !state.mirrorUsedByHero[heroId]) {
    state.mirrorUsedByHero[heroId] = true;
    state.erosionByHero[heroId] = R.mirrorErosion;
    state.passionByHero[heroId] = R.maxPassion;
    state.events.push({ type: "trueNameMirror", heroId, erosion: R.mirrorErosion, passion: R.maxPassion });
    triggerMirrorEpiphany(state, heroId);
  } else {
    state.hp = clamp(state.hp - R.rampageHp, R.maxHp);
    gainMp(state, -R.rampageMp);
    state.passionByHero[heroId] = 0;
    state.erosionByHero[heroId] = R.rampageErosion;
    state.events.push({ type: "rampage", heroId, erosion: R.rampageErosion });
  }
  const cleanse = Math.max(0, before - state.erosionByHero[heroId]);
  if (cleanse && heroId === "江晚照" && state.status === "active" && round && state.activeForms.includes("emberBastion")) {
    addBlock(state, round, Math.floor(cleanse * 0.8));
    state.emberNextAttack += Math.floor(cleanse * 0.5);
  }
  return cleanse;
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


function phaseMultiplier(state) {
  return state.phase === 2 ? (state.enemyId === "hunter" ? 1.2 : 1.25) : 1;
}

function startBossWave(state, round) {
  const { enemyId, bossRuleLock } = state;
  const boss = ENEMIES[enemyId];
  Object.assign(state, enemyStats(boss, state.party, state.affixes), {
    wave: 2, ruleLockActive: bossRuleLock,
    flowerMist: enemyId === "flower" && bossRuleLock, withered: enemyId === "flower" && !bossRuleLock,
    phase: 1, enemyIntentIndex: 0, frost: 0, frozenUntil: 0, frozenBurst: false, charged: false,
    shieldReturnTurn: 0, stunnedUntil: 0, exposedUntil: 0, platformReleaseInterrupted: false,
    shadowShell: state.affixes.includes("thickShell") ? R.shadowShellLayers : 0,
  });
  if (round) {
    round.broke = false;
    round.shieldBreak = 0;
    round.interruptCharge = false;
  }
  gainMp(state, 6);
  state.hp = clamp(state.hp + 8, state.hpCap);
  state.events.push({ type: "waveTransition", fromName: VANGUARDS[enemyId].name, toName: boss.name, mpGain: 6, heal: 8 });
  if (enemyId === "mirror") summonCompanion(state, "mirror");
}

function hitEnemy(state, damage, round) {
  state.enemyHp = Math.max(state.ruleLockActive ? 1 : 0, state.enemyHp - damage);
  if (state.wave === 1) {
    if (state.enemyHp === 0 && state.hasVanguard) startBossWave(state, round);
    return;
  }
  if (state.enemyHp > state.enemyMaxHp * R.phaseTwoHpFraction) return;
  const modern = usesBossMechanics(state);
  if (state.enemyId === "street" && modern && !state.streetPhase2) {
    state.streetPhase2 = true;
    state.shadowShell += R.shadowShellLayers;
    state.events.push({ type: "phaseChange", phase: 2 });
  } else if (state.phase === 1 && (state.enemyId === "high" || (state.enemyId === "hunter" && modern))) {
    state.phase = 2;
    state.events.push({ type: "phaseChange", phase: 2 });
    if (state.enemyId === "high" && modern && state.enemyHp > 0) summonCompanion(state, "stake");
  }
}

function stripShield(state, amount, allowLockedBreak = false) {
  const before = state.enemyShield;
  const floor = state.ruleLockActive && !allowLockedBreak ? Math.min(1, before) : 0;
  state.enemyShield = Math.max(floor, before - amount);
  if (before > 0 && state.enemyShield === 0) {
    const quickReturn = !state.withered && state.affixes.includes("ironWill") && !state.ironWillUsed;
    state.ironWillUsed ||= quickReturn;
    state.shieldReturnTurn = state.withered ? 0 : state.turn + (quickReturn ? 1 : R.shieldReturnDelay);
    if (state.wave === 1) gainMp(state, VANGUARDS[state.enemyId].breakRewardMp ?? 0);
    if (state.enemyId === "platform" && state.charged) state.platformReleaseInterrupted = true;
    state.charged = false;
    state.events.push({ type: "break", shieldReturnTurn: state.shieldReturnTurn });
    if (state.engraving === "引灯匣" && !state.breakRewardUsed) {
      state.breakRewardUsed = true;
      const beforeMp = state.mp;
      gainMp(state, ENGRAVINGS.引灯匣.firstBreakMp);
      state.events.push({ type: "engraving", engraving: "引灯匣", mp: state.mp - beforeMp });
    }
  }
  return before - state.enemyShield;
}

function restoreShield(state, amount) {
  if (state.withered) return;
  const before = state.enemyShield;
  state.enemyShield = Math.min(state.enemyMaxShield, before + amount);
  if (before < state.enemyMaxShield && state.enemyShield === state.enemyMaxShield && state.affixes.includes("thickShell")) {
    state.shadowShell++;
    state.events.push({ type: "shadowShell", layers: state.shadowShell });
  }
}

function damageDevice(state, amount) {
  if (!state.deviceHp || !amount) return;
  state.deviceHp = Math.max(0, state.deviceHp - amount);
  state.events.push({ type: "deviceDamaged", deviceHp: state.deviceHp });
  if (state.deviceHp === 0) {
    state.deviceMode = null;
    state.deviceLockedCard = null;
    state.stunnedUntil = state.turn;
    state.events.push({ type: "deviceBroken", stunnedUntil: state.turn });
  }
}

function addFrost(state, amount = 0, floor = 0) {
  const before = state.frost;
  const wasFrozen = state.frozenUntil >= state.turn;
  state.frost = Math.min(R.maxFrost, Math.max(floor, state.frost + amount));
  if (state.frost >= R.freezeThreshold && (state.frost > before || floor >= R.freezeThreshold)) {
    state.frozenUntil = state.turn;
    state.frozenBurst = true;
    if (before < R.freezeThreshold || floor || !wasFrozen) {
      state.events.push({ type: "freeze", frozenUntil: state.turn, layers: state.frost });
      if (state.activeForms.includes("permafrost")) gainMp(state, 3);
    }
  }
  return state.frost - before;
}

function detonateFrost(state, round, effects) {
  const before = state.frost;
  if (!before || state.enemyHp === 0) return;
  const frozen = state.frozenBurst || state.frozenUntil >= state.turn;
  const multiplier = effects.shatter && (frozen || state.enemyShield === 0) ? 2 : frozen ? 1.5 : 1;
  const damage = Math.floor(before * R.frostDamage * multiplier * phaseMultiplier(state));
  state.events.push({ type: "frostBurst", layers: before, damage, multiplier });
  const half = Math.floor(before / 2);
  state.frost = state.activeForms.includes("permafrost") ? Math.max(2, half) : effects.keepPartialFrost ? half : 0;
  state.frozenBurst = false;
  hitEnemy(state, damage, round);
  addBlock(state, round, before * (effects.frostToBlock ?? 0));
  drawCards(state, effects.detonateDraw ?? 0);
  gainMp(state, effects.detonateMp ?? 0);
}

function damageCompanion(state, round, amount) {
  if (state.wave !== 2 || state.companionHp <= 0) return 0;
  state.companionHp = Math.max(0, state.companionHp - amount);
  if (state.companionHp > 0) return 0;
  const { companionName: name, companionKind: kind } = state;
  state.events.push({ type: "companionBroken", name, kind });
  Object.assign(state, { companionKind: null, companionName: null, companionMaxHp: 0 });
  if (kind === "bud") {
    gainMp(state, 3);
    return stripShield(state, 1, true);
  }
  if (kind === "passenger") {
    round.interruptCharge = true;
    state.charged = false;
    state.platformReleaseInterrupted = true;
  }
  if (kind === "passenger" || kind === "mirror") {
    state.exposedUntil = Math.max(state.exposedUntil, state.turn + 1);
  }
  if (kind === "stake") {
    state.stunnedUntil = state.turn;
    for (const id of state.party) changeErosion(state, id, -10, round.action, name, round);
  }
  return 0;
}

function attackEnemy(state, round, hit, type, details = {}) {
  const { attack, shield = 0, multiplier = 1, executeBonus = 0, multiHitCount = 1,
    shredShell = false, deviceDamage = 0 } = hit;
  const shieldDamage = stripShield(state, shield) + damageCompanion(state, round, shield >= 2 || deviceDamage > 0 ? 2 : 1);
  round.shieldBreak += shieldDamage;
  damageDevice(state, Math.max(deviceDamage, shield));
  const shellResists = state.shadowShell > 0 && multiHitCount === 1 && !shredShell;
  if (state.shadowShell) {
    state.shadowShell = Math.max(0, state.shadowShell - (shredShell ? state.shadowShell : multiHitCount));
    state.events.push({ type: "shadowShell", layers: state.shadowShell });
  }
  const baseDamage = attack + (state.enemyShield === 0 || state.enemyHp * 4 <= state.enemyMaxHp ? executeBonus : 0);
  const exposed = state.withered || state.exposedUntil >= state.turn;
  const broke = shieldDamage > 0 && state.enemyShield === 0;
  round.broke ||= broke;
  const coeff = R.damageDivisor - (state.enemyShield > 0 ? R.shieldPenalty : 0) +
    (exposed ? R.exposedBonus : round.broke ? R.breakBonus : 0);
  const damage = Math.floor(baseDamage * coeff / R.damageDivisor * multiplier * phaseMultiplier(state) *
    (shellResists ? 0.5 : 1) * (state.companionKind === "passenger" ? 0.75 : 1));
  const thorn = type === "card" && multiHitCount === 1 && state.enemyShield > 0 && state.affixes.includes("thornWard");
  state.events.push({ type, ...details, baseDamage, coeff, damage, shieldDamage, multiHitCount });
  hitEnemy(state, damage, round);
  if (thorn) {
    receiveDamage(state, 3, round.action, "thornWard");
    state.events.push({ type: "affixTrigger", affix: "thornWard" });
  }
  return damage;
}

function triggerForm(state, formId, limit) {
  const count = state.formTriggersThisTurn[formId] ?? 0;
  if (!state.activeForms.includes(formId) || count >= limit) return false;
  state.formTriggersThisTurn[formId] = count + 1;
  return true;
}

function consumeAttackBonus(state, round) {
  const bonus = round.nextAttack + state.emberNextAttack;
  round.nextAttack = 0;
  state.emberNextAttack = 0;
  return bonus;
}

function followTeammateAttack(state, round, details) {
  if (!details.heroId || details.heroId === "姜眠" || !state.party.includes("姜眠") ||
      !state.activeForms.includes("shadowFollow") || state.hp === 0 || state.enemyHp === 0) return;
  attackEnemy(state, round, { attack: 8, shield: round.thread, multiHitCount: 2 },
    "pursuit", { ...details, heroId: "姜眠" });
  state.combo++;
}

function hannyaMultiplier(erosion) {
  return erosion >= 75 ? (175 + (erosion - 75) * 0.8) / 100 : 1;
}

function playCard(state, round, card, slotIndex, action) {
  const { heroId, cardId, stars, effects, kind } = card;
  const { attack, shield, exposed, thread, selfErosion = 0 } = effects;
  const combo = state.combo;
  const beforeMp = state.mp;
  const beforeBlock = round.blockGained;
  const preAttackErosion = state.erosionByHero[heroId];
  const wardAegis = state.activeForms.includes("wardAegis");
  const { form } = card;
  if (form && !state.activeForms.includes(form)) {
    state.activeForms.push(form);
    state.events.push({ type: "formActivated", heroId, formId: form, name: BATTLE_FORMS[form].name });
  }
  const details = { heroId, cardId, uid: card.uid, slotIndex, stars, combo, fixed: card.fixed, swift: card.swift };
  if (card.corrupted) {
    const abyssal = heroId === "江晚照" && state.activeForms.includes("abyssalBreak");
    receiveDamage(state, effects.hpCost, action, card.name);
    if (abyssal && state.hp > 0) {
      const flame = preAttackErosion >= 50;
      attackEnemy(state, round, {
        attack: 24 + (flame ? 5 : 0) + consumeAttackBonus(state, round),
        shield: 1 + Number(flame), multiplier: hannyaMultiplier(preAttackErosion),
      }, "card", { ...details, weakPoint: false, fortune: false, threaded: false });
      followTeammateAttack(state, round, details);
    } else {
      state.events.push({ type: "card", ...details, damage: 0, shieldDamage: 0 });
    }
    if (state.hp > 0) {
      changeErosion(state, heroId, selfErosion, action, cardId, round);
      clearAnomaly(state, heroId, round, action);
    }
    state.combo++;
    return { combo, multiHitCount: abyssal ? 1 : 0, mpGain: state.mp - beforeMp, block: round.blockGained - beforeBlock };
  }
  const { weaknesses, reflection } = currentEnemy(state);
  const needsMirrorCompanion = usesBossMechanics(state);
  const priorFrost = state.frost;
  const frostGain = addFrost(state, (effects.frost ?? 0) + (priorFrost > 0 ? effects.conditionalFrost ?? 0 : 0), effects.frostFloor);
  if (effects.passion) {
    state.passionByHero[heroId] = Math.min(R.maxPassion, state.passionByHero[heroId] + effects.passion);
  } else if (kind === "normal" || kind === "ritual") {
    state.passionByHero[heroId] = stars === null ? 0 : Math.min(R.maxPassion, state.passionByHero[heroId] + stars);
  }
  if (exposed) state.exposedUntil = Math.max(state.exposedUntil, state.turn + exposed - 1);
  round.weak ||= Boolean(effects.weak);
  round.trap += effects.trap ?? 0;
  round.disarm = Math.max(round.disarm, effects.deviceErosionReduction ?? 0);
  if (card.cost >= 6 && reflection) {
    state.lastHighCostTag = (effects.block ?? 0) >= selfErosion ? "shield" : "erosion";
  }

  const activeFortune = state.fortuneUntil >= state.turn;
  const slips = effects.consumeFortune ? state.hand.filter(entry => entry.cardId === "luckySlip").length + Number(activeFortune) : 0;
  if (effects.consumeFortune) {
    state.hand = state.hand.filter(entry => entry.cardId !== "luckySlip");
    state.fortuneUntil = 0;
  }
  const silk = effects.consumeSilk ? round.trap + round.thread : 0;
  if (effects.consumeSilk) {
    round.interruptCharge ||= round.trap > 0;
    round.trap = silk > 0 ? effects.keepSilkTrap ?? 0 : 0;
    round.thread = 0;
    state.threadUntil = 0;
    if (state.exposedUntil >= state.turn) state.exposedUntil++;
  }
  const block = (effects.block ?? 0) + slips * 8 + silk * (effects.silkBlock ?? 0) + combo * (effects.comboBlock ?? 0);
  addBlock(state, round, block + (wardAegis && (block > 0 || effects.fortune || (state.frost > 0 && effects.frostToBlock)) ? 5 : 0));
  const hannya = heroId === "江晚照";
  const flame = hannya && preAttackErosion >= 50;
  const frenzy = hannya && preAttackErosion >= 75;
  const multiHitCount = (effects.consumeCombo ? 3 + combo : effects.multiHit ? 2 : 1) + (effects.extraHits ?? 0);
  if (attack > 0) {
    const fortune = activeFortune && !effects.consumeFortune;
    const threaded = round.thread > 0;
    const weakPoint = weaknesses.includes(HEROES[heroId]?.weakness) || (fortune && weaknesses.includes("福运"));
    const engraving = state.engraving === "破冰刃" && state.turn === 1 && round.firstAttack
      ? ENGRAVINGS.破冰刃 : null;
    if (fortune) state.fortuneUntil = 0;
    round.firstAttack = false;
    const enemyShield = state.enemyShield;
    const deviceHp = state.deviceHp;
    const erosionBonus = hannya && (frenzy || state.breakdownByHero[heroId])
      ? Math.floor(preAttackErosion * (effects.erosionBonusRatio ?? 0)) : 0;
    const damage = attackEnemy(state, round, {
      attack: attack + consumeAttackBonus(state, round) + (state.swapsUsedThisTurn > 0 ? effects.swapAttack ?? 0 : 0) +
        combo * (effects.comboDamage ?? 0) + slips * 10 + silk * (12 + (effects.silkBonusDamage ?? 0)) +
        Math.floor(state.block * (effects.blockToDamage ?? 0)) + erosionBonus +
        (flame ? 5 : 0) + (weakPoint ? R.weaknessDamage : 0) +
        (fortune ? R.fortuneDamage : 0) + (engraving?.attack ?? 0),
      shield: shield + (weakPoint ? R.weaknessShield : 0) + (fortune ? R.fortuneShield : 0) +
        round.thread + (engraving?.shield ?? 0) + Number(flame),
      multiplier: hannya ? hannyaMultiplier(preAttackErosion) : 1,
      executeBonus: effects.erosionExecute ? Math.floor(preAttackErosion / 4) : effects.executeBonus, multiHitCount,
      shredShell: effects.shredShell || heroId === "谢霜序" || heroId === "温绫", deviceDamage: effects.deviceDamage,
    }, "card", { ...details, weakPoint, fortune, threaded });
    if ((enemyShield > 0 && state.enemyShield === 0) || (deviceHp > 0 && state.deviceHp === 0)) {
      gainMp(state, effects.breakMp ?? 0);
    }
    if (reflection && (!needsMirrorCompanion || state.companionKind === "mirror") &&
        state.hp > 0 && multiHitCount === 1 && damage >= reflection.threshold) {
      receiveDamage(state, reflection.damage, action, "reflection");
      state.events.push({ type: "reflection", damage: reflection.damage });
    }
    if (state.hp > 0 && effects.detonate) detonateFrost(state, round, effects);
    if (effects.pursuit && round.played > 0 && state.enemyHp > 0 && state.hp > 0) {
      attackEnemy(state, round, { ...effects.pursuit, shield: effects.pursuit.shield + round.thread,
        multiHitCount: 2 }, "pursuit", details);
    }
  } else {
    state.events.push({ type: "card", ...details, damage: 0, shieldDamage: 0 });
  }

  if (effects.exposeAfter) {
    state.exposedUntil = Math.max(state.exposedUntil, state.turn + effects.exposeAfter);
  }
  if (thread) {
    round.thread += thread;
    state.threadUntil = state.turn;
  }
  if (effects.fortune) state.fortuneUntil = state.turn + 1;
  const heal = (effects.heal ?? 0) + silk * (effects.silkHeal ?? 0) +
    (frenzy ? (attack > 0 ? 5 : 0) + (effects.erosionHeal ?? 0) : 0);
  if (state.hp > 0) state.hp = clamp(state.hp + heal, state.hpCap);
  if (effects.teamCleanse) {
    for (const id of state.party) changeErosion(state, id, -effects.teamCleanse, action, cardId, round);
  }
  const cleansed = changeErosion(state, heroId, selfErosion, action, cardId, round);
  round.nextAttack += Math.floor(cleansed * (effects.cleanseToNextAttack ?? 0));
  if (effects.generate) generateCards(state, effects.generate.cardId, effects.generate.count);
  if (effects.discount) round.discount = effects.discount;
  if (effects.nextTeammateDiscount) {
    round.teammateDiscount = { heroId, amount: effects.nextTeammateDiscount, charges: effects.teammateDiscounts };
  }
  round.nextAttack += effects.nextAttack ?? 0;
  state.swapsLeft += effects.swaps ?? 0;
  const draw = (effects.draw ?? 0) + (priorFrost > 0 ? effects.conditionalDraw ?? 0 : 0) +
    (frenzy ? effects.erosionDraw ?? 0 : 0);
  if (draw) drawCards(state, draw);
  if (effects.delay && state.enemyActionCount <= 2) {
    const before = state.enemyActionCount;
    state.enemyActionCount = Math.min(state.enemyActionMax, before + effects.delay);
    state.events.push({ type: "enemyCount", before, after: state.enemyActionCount, source: "tactic" });
  }
  const refund = (effects.mp ?? 0) + (priorFrost > 0 ? effects.frostRefund ?? 0 : 0) +
    (frenzy ? (effects.erosionMp ?? 0) + (state.erosionByHero[heroId] < 75 ? effects.quellRefund ?? 0 : 0) : 0);
  gainMp(state, refund);
  state.combo = effects.consumeCombo && !effects.keepCombo ? 0 : combo + 1;
  if (attack > 0) followTeammateAttack(state, round, details);
  return { block: round.blockGained - beforeBlock, heal, mpGain: state.mp - beforeMp, frostGain, combo, multiHitCount };
}

function addBlock(state, round, block) {
  state.block += block;
  round.blockGained += block;
}

function enemyErosion(state, round, action, amount, source, target = null) {
  if (amount <= 0) return;
  for (const id of HERO_ORDER) {
    if (!state.party.includes(id) || (target !== null && target !== id)) continue;
    let total = amount;
    if (state.wardCharges > 0) {
      state.wardCharges--;
      total = Math.max(0, total - ENGRAVINGS.镇魂纹.erosionReduction);
      state.events.push({ type: "soulWard", heroId: id });
    }
    changeErosion(state, id, total, action, source, round);
    if (state.status !== "active") break;
  }
}

function interruptCharge(state, intent) {
  state.charged = false;
  if (state.enemyId === "platform" && intent.type === "charge") state.platformReleaseInterrupted = true;
  state.events.push({ type: "intentInterrupted", intent: intent.name });
}

function respond(state, round, intent, action) {
  const enemy = currentEnemy(state);
  const wave = state.wave;
  const { type, name, focus } = intent;
  let { damage, erosion, shield = 0 } = intent;
  const charged = state.charged;
  state.charged = false;
  if (intent.interrupted) {
    state.events.push({ type: "intentInterrupted", intent: name });
    return;
  }
  const layers = round.trap;
  if (layers) {
    round.trap = 0;
    addBlock(state, round, 10 * layers);
    const beforeMp = state.mp;
    const nest = state.activeForms.includes("silkNest");
    gainMp(state, 3 * layers + (nest ? 2 : 0));
    attackEnemy(state, round, { attack: 18 * layers + (nest ? 10 : 0), shield: round.thread, shredShell: true },
      "silkCounter", { intent: name, layers, mp: state.mp - beforeMp });
    if (state.wave !== wave) return;
  }
  if (type === "charge" && (layers || round.interruptCharge ||
      (state.enemyId === "platform" && round.shieldBreak >= 2))) {
    interruptCharge(state, intent);
    return;
  }
  if (state.enemyHp === 0) return;
  if (round.broke || state.stunnedUntil === state.turn) {
    interruptCharge(state, intent);
    return;
  }

  state.charged = type === "charge";
  if (usesBossMechanics(state)) {
    if (name === "养根") summonCompanion(state, "bud");
    if (name === "点名蓄力") summonCompanion(state, "passenger");
  }
  if (state.companionKind === "bud") shield++;
  if (state.mimicTag === "shield") shield++;
  if (state.mimicTag === "erosion") erosion += 5;
  if (state.engraving === "断丝铭" && ENGRAVINGS.断丝铭.intents.includes(type)) {
    addBlock(state, round, ENGRAVINGS.断丝铭.block);
  }
  const freeze = state.frozenUntil >= state.turn ? 0.5 : 1;
  const weak = round.weak ? 0.75 : 1;
  const incoming = Math.floor(damage * freeze * weak);
  const blocked = Math.min(state.block, incoming);
  state.block -= blocked;
  const hpDamage = incoming - blocked;
  const deviceFocus = type === "device" ? focus : null;
  if (type === "device") erosion = Math.floor(erosion * (1 - round.disarm));
  const spikeErosion = state.deviceHp > 0 && state.deviceMode === "erosion"
    ? Math.floor(10 * (1 - round.disarm)) : 0;
  if (hpDamage === 0) erosion = 0;
  else if (state.affixes.includes("erosionFog")) erosion += 5;
  state.events.push({ type: "enemyResponse", intent: name, damage: hpDamage, block: blocked, erosion, focus: deviceFocus,
    charged: type === "release" && charged, shield: state.withered ? 0 : shield });
  receiveDamage(state, hpDamage, action, name);
  enemyErosion(state, round, action, erosion, name, deviceFocus);
  if (hpDamage > 0 && spikeErosion) enemyErosion(state, round, action, spikeErosion, "引浊钉桩", focus);
  if (state.status === "active" && state.companionKind === "stake") enemyErosion(state, round, action, 6, state.companionName);
  if (blocked > 0 && state.activeForms.includes("iceMirror")) {
    addFrost(state, 2);
    const damage = 12 + Math.min(12, Math.floor(blocked / 2));
    state.events.push({ type: "iceMirrorCounter", heroId: "谢霜序", blocked, damage, shieldDamage: 0 });
    hitEnemy(state, damage, round);
    if (state.enemyHp === 0 || state.wave !== wave) return;
  }
  restoreShield(state, shield + (state.ruleLockActive ? enemy.lockedShieldRegen ?? 0 : 0));

  if (type === "device" && state.wave === 2) {
    state.deviceHp = R.deviceMaxHp;
    state.deviceMode = name === "封妖铁索" || name === "双剪断章" ? "lock" : "erosion";
    const locked = state.deviceMode === "lock"
      ? deckFor(focus, state.deckByHero).find(id => regularCard(focus, id).cost > 3) : null;
    state.deviceLockedCard = locked ?? null;
    state.events.push({ type: "deviceDeployed", intent: name, deviceHp: state.deviceHp, lockedCard: state.deviceLockedCard });
  }
}

function finishBattle(state, status) {
  state.status = status;
  state.passionByHero = partyMap(state.party, () => 0);
  return state;
}

function applyDuoSynergy(state, round, combo, action) {
  const { name, block = 0, frost = 0, heal = 0, mp = 0, cleanse, damage = 0 } = combo;
  const before = { hp: state.hp, mp: state.mp, block: round.blockGained };
  addBlock(state, round, block);
  let frostGain = addFrost(state, frost);
  if (state.hp > 0) state.hp = clamp(state.hp + heal, state.hpCap);
  gainMp(state, mp);
  const cleansed = cleanse ? Math.min(state.erosionByHero[cleanse.heroId], cleanse.amount) : 0;
  if (cleansed) changeErosion(state, cleanse.heroId, -cleansed, action, name, round);
  const heavySlash = name === "疾影狂斩" && state.erosionByHero.江晚照 >= 50;
  switch (name) {
    case "暖雪封境":
      state.fortuneUntil = state.turn + 1;
      if (state.activeForms.includes("wardAegis")) addBlock(state, round, 5);
      if (state.frozenUntil >= state.turn) gainMp(state, 3);
      break;
    case "霜丝锁魂":
      round.trap++;
      if (state.exposedUntil >= state.turn) frostGain += addFrost(state, 1);
      break;
    case "福铃夜巡":
      generateCards(state, "catClaw", 1);
      state.combo++;
      break;
    case "缚鬼镇魔":
      round.thread++;
      state.threadUntil = state.turn;
      round.nextAttack += 8;
      break;
  }
  const details = { name, block: round.blockGained - before.block, frost: frostGain,
    heal: state.hp - before.hp, mp: state.mp - before.mp, cleanse: cleansed };
  if (heavySlash) state.combo++;
  if (heavySlash && state.enemyHp > 0) {
    attackEnemy(state, round, { attack: damage, shield: 1, multiHitCount: 2 }, "duoSynergy", details);
  } else {
    const outgoingDamage = state.enemyHp > 0 ? Math.floor(damage * phaseMultiplier(state)) : 0;
    if (outgoingDamage) hitEnemy(state, outgoingDamage, round);
    state.events.push({ type: "duoSynergy", ...details, damage: outgoingDamage, shieldDamage: 0 });
  }
}

function recordPlay(state, round, heroId, action) {
  round.played++;
  if (heroId === null || round.participants.has(heroId)) return false;
  const newSynergy = round.participants.size === 1;
  if (newSynergy) {
    gainMp(state, R.synergyMp);
    state.events.push({ type: "synergy", mp: R.synergyMp });
    if (state.engraving === "回响铃") {
      const before = state.passionByHero[heroId];
      const after = Math.min(R.maxPassion, before + ENGRAVINGS.回响铃.secondHeroPassion);
      state.passionByHero[heroId] = after;
      state.events.push({ type: "engraving", engraving: "回响铃", heroId, passion: after - before });
    }
  }
  for (const combo of UNLOCK_CATALOG.duoSynergies) {
    if (!state.unlockedSynergies.includes(combo.name) || !combo.party.includes(heroId)) continue;
    const other = combo.party.find(id => id !== heroId);
    if (round.participants.has(other)) applyDuoSynergy(state, round, combo, action);
  }
  round.participants.add(heroId);
  return newSynergy;
}

function pay(state, cost) {
  if (state.mp < cost) throw new RangeError("Not enough MP to play the turn");
  gainMp(state, -cost);
}

// Damage is the resolved hit total, including fixed damage and overkill.

function outgoingEffects(events) {
  let damage = 0;
  let shieldBreak = 0;
  let frostDamage = 0;
  let willBreakShield = false;
  for (const event of events) {
    if (["card", "pursuit", "frostBurst", "silkCounter", "duoSynergy", "iceMirrorCounter", "loomStrike"].includes(event.type)) {
      damage += event.damage;
      shieldBreak += event.shieldDamage ?? 0;
    }
    if (event.type === "frostBurst") frostDamage += event.damage;
    if (event.type === "break") willBreakShield = true;
  }
  return { damage, shieldBreak, frostDamage, willBreakShield };
}


function cardPreview(slot) {
  const { card, effects: played, events = [], cost = 0, enemyHpLoss = 0, synergy = false } = slot;
  const { cardId, heroId, uid, name, kind, category, emblem, tagLine, effects, discount, seal, fixed,
    swift, ethereal, exhaust, branchId, spark, form } = card;
  const effectiveStars = card.stars;
  const stars = effectiveStars;
  const baseEffects = effects;
  const baseAttack = baseEffects.attack;
  const { damage, shieldBreak, frostDamage, willBreakShield } = outgoingEffects(events);
  const isWeaknessHit = events.some(event => event.type === "card" && event.weakPoint);
  const pursuitHit = events.find(event => event.type === "pursuit");
  const badges = [];
  if (swift) badges.push("迅速");
  if (fixed) badges.push("常驻秘技");
  if (branchId) badges.push(`灵光 · ${EPIPHANY_BY_CARD[cardId][branchId].title}`);
  if (form) badges.push(`形态 · ${BATTLE_FORMS[form].name}`);
  if (played && discount) badges.push(`接力减免 ${discount}灵`);
  if (isWeaknessHit) badges.push(`弱点 +${R.weaknessDamage}伤/+${R.weaknessShield}盾`);
  if (pursuitHit) badges.push("双尾追击");
  if (willBreakShield) badges.push("预计破防");
  if (frostDamage) badges.push(`引爆寒霜 ${frostDamage}伤`);
  if (events.some(event => event.type === "freeze")) badges.push("冻结");
  if (events.some(event => event.type === "deviceBroken")) badges.push("器械击破");
  if (synergy) badges.push(`协力 +${R.synergyMp}灵`);
  if (card.corrupted) badges.push("浊念妄执");
  if (card.awakened || events.some(event => event.type === "mirrorEpiphany")) badges.push("明镜灵光");
  if (!played) badges.push("战斗提前结束");

  const preview = {
    cardId, heroId, name, stars, kind, category, emblem, tagLine, effectiveStars,
    uid, seal, fixed, swift, ethereal, exhaust, branchId, spark, form, willTriggerResonance: null,
    isFusion: false, isCorrupted: Boolean(card.corrupted), isAwakened: Boolean(card.awakened),
    cardCost: card.cost, discount: played ? discount : 0, tuningExtraCost: 0, effectiveCost: cost,
    willPlay: Boolean(played),
    baseAttack, projectedDamage: damage, enemyHpLoss,
    damageDelta: damage > baseAttack ? "boosted" : damage < baseAttack ? "reduced" : "normal",
    baseShield: baseEffects.shield, projectedShieldBreak: shieldBreak, willBreakShield,
    isWeaknessHit, triggersPursuit: Boolean(pursuitHit), triggersSynergy: synergy, frostDetonateDamage: frostDamage,
    pursuit: pursuitHit ? { damage: pursuitHit.damage, shieldDamage: pursuitHit.shieldDamage } : null,
    block: played?.block ?? 0, heal: played?.heal ?? 0, mpGain: played?.mpGain ?? 0,
    combo: played?.combo ?? 0, multiHitCount: played?.multiHitCount ?? 0,
    selfErosion: played ? effects.selfErosion ?? 0 : 0,
    teamCleanse: played ? effects.teamCleanse ?? 0 : 0, frostGain: played?.frostGain ?? 0,
    badges,
  };
  const shortLines = cardShortLines(effects, heroId, preview);
  return { ...preview, shortLines, keywords: cardKeywords(effects, heroId, category, preview),
    description: shortDescription(shortLines) };
}

export function previewCardEffect(state, card, options = {}) {
  const { tuning, priorSlots = [], slotIndex = priorSlots.length, ...emergency } = options;
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= R.slots || priorSlots.length > slotIndex) {
    throw new RangeError("Preview requires a valid slot index and prefix");
  }
  if (!card) throw new RangeError("Preview requires a card");
  const trace = {};
  const slots = Array.from({ length: slotIndex }, (_, index) => priorSlots[index] ?? null);
  slots.push(card);
  playPlayerPhase(state, { ...emergency, slots, tuning }, trace);
  if (!trace.slots[slotIndex]) throw new RangeError(`Card unavailable in slot ${slotIndex + 1}`);
  return cardPreview(trace.slots[slotIndex]);
}

export function previewTurnOutcome(state, action = {}) {
  const trace = {};
  let result;
  try {
    result = simulateTurn(state, action, trace);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return {
      valid: false, error: error.message,
      mpCost: 0, tuningCost: 0, slotsCost: 0, retreatCost: 0,
      projectedMpAfter: state.mp, mpAfterPlayerAction: state.mp, mpNextTurn: state.mp,
      totalDamage: 0, enemyHpLoss: 0, totalShieldBreak: 0,
      projectedEnemyHp: state.enemyHp, projectedEnemyShield: state.enemyShield,
      projectedSealTrack: [...(state.sealTrack ?? [])],
      projectedFusedCards: (state.fusedCards ?? []).map(entry => ({ ...entry })),
      willBreakShield: false, willDefeatEnemy: false, willTriggerSynergy: false,
      totalBlock: 0, projectedPlayerHpAfter: state.hp, perSlot: [], promptText: "", result: null,
    };
  }
  const retreatCost = action.retreat ? R.retreatCost : 0;
  const { damage, shieldBreak, willBreakShield } = outgoingEffects(result.events);
  return {
    valid: true, error: null,
    mpCost: trace.cost, tuningCost: trace.tuningCost, slotsCost: trace.cost - trace.tuningCost - retreatCost, retreatCost,
    projectedMpAfter: trace.mpAfterResponse, mpAfterPlayerAction: trace.mpAfterPlayerAction, mpNextTurn: result.mp,
    totalDamage: damage, enemyHpLoss: damageAcrossWaves(state, result), totalShieldBreak: shieldBreak,
    projectedEnemyHp: result.enemyHp, projectedEnemyShield: result.enemyShield,
    projectedSealTrack: result.sealTrack, projectedFusedCards: result.fusedCards,
    willBreakShield, willDefeatEnemy: result.status === "won", willTriggerSynergy: trace.synergy,
    totalBlock: trace.block, projectedPlayerHpAfter: result.hp,
    perSlot: trace.slots.map(slot => slot && cardPreview(slot)),
    promptText: tacticalPrompt(state, action, trace), result,
  };
}

const COMPACT_NUMBERS = {
  cardSerial: 1000000, deckRng: 0xffffffff, enemyIntentIndex: 100000, enemyActionCount: 5, swapsLeft: 12,
  swapsUsedThisTurn: 6, block: 1000, combo: 6, frost: R.maxFrost, frozenUntil: 100000, fortuneUntil: 100000,
  threadUntil: 100000, exposedUntil: 100000, shieldReturnTurn: 100000, stunnedUntil: 100000,
  shadowShell: Number.MAX_SAFE_INTEGER, deviceHp: R.deviceMaxHp, phase: 2, wardCharges: ENGRAVINGS.镇魂纹.charges,
};
const COMPACT_FLAGS = ["charged", "frozenBurst", "flowerMist", "withered", "platformReleaseInterrupted", "breakRewardUsed"];
const PILE_KEYS = ["drawPile", "hand", "discardPile", "exhaustPile"];
const COMPACT_CARD_IDS = Object.keys(CARD_META);
const FORM_IDS = Object.keys(BATTLE_FORMS);

function bitMask(keys, enabled) {
  return keys.reduce((bits, key, index) => bits | (Number(Boolean(enabled(key))) << index), 0);
}

function deckTag(state) {
  const { party } = state;
  const cardIndex = id => COMPACT_CARD_IDS.indexOf(id);
  const heroState = party.map(id => [
    state.deckByHero[id].map(cardIndex), cardIndex(state.fixedCardByHero[id]), cardIndex(state.epiphanySparkByHero[id]),
    state.cardsPlayedByHero[id], state.breakdownByHero[id]?.remaining ?? 0, state.breakdownProtectedUntil[id] ?? 0,
    state.ritualDiscountByHero[id] ?? 0,
    Number(state.fixedUsedByHero[id]) | (Number(state.ritualUsedByHero[id]) << 1) | (Number(state.mirrorUsedByHero[id]) << 2),
    cardIndex(state.awakenedCardByHero[id]),
  ]);
  const piles = PILE_KEYS.map(key => state[key].map(card =>
    [cardIndex(card.cardId), Number(card.uid.split("#")[1]), party.indexOf(card.heroId)]));
  const offered = [state.pendingEpiphany, ...state.epiphanyQueue].filter(Boolean)
    .map(entry => [party.indexOf(entry.heroId), cardIndex(entry.cardId), entry.turn]);
  const chosen = Object.entries(state.epiphanyByCard).map(([id, branch]) => [cardIndex(id), branch]);
  const data = [
    3, state.enemyId, party.map(id => HERO_ORDER.indexOf(id)), state.turn, state.deckSeed,
    heroState, piles, offered, chosen, Object.keys(COMPACT_NUMBERS).map(key => state[key]),
    bitMask(COMPACT_FLAGS, key => state[key]),
    state.mimicTag, state.lastHighCostTag, state.deviceMode, cardIndex(state.deviceLockedCard),
    UNLOCK_CATALOG.duoSynergies.map(combo => Number(state.unlockedSynergies.includes(combo.name))).join(""),
    bitMask(FORM_IDS, id => state.activeForms.includes(id)), state.carryBlock, state.carriedTrap,
    state.pendingSwapDiscount, state.emberNextAttack, bitMask(party, id => state.epiphanyChosenByHero[id]),
    state.wave, Number(state.hasVanguard) | (Number(state.bossRuleLock) << 1) |
      (Number(state.ironWillUsed) << 2) | (Number(state.streetPhase2) << 3),
    state.companionKind, state.companionHp, state.companionMaxHp,
    bitMask(AFFIX_IDS, id => state.affixes.includes(id)),
  ];
  return btoa(JSON.stringify(data)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export function restoreCompactDeck(state, token) {
  if (typeof token !== "string" || !/^[\w-]{1,8192}$/.test(token)) return false;
  try {
    const [version, enemy, partyIds, turn, seed, heroes, piles, offered, chosen, numbers, flags,
      mimic, highCost, device, locked, synergies, formsMask, carryBlock, carriedTrap, swapDiscount,
      emberNextAttack, chosenMask, wave, waveFlags, companionKind, companionHp, companionMaxHp, affixesMask] = JSON.parse(atob(token.replaceAll("-", "+").replaceAll("_", "/")));
    const int = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
    const { party } = state;
    if (![1, 2, 3].includes(version) || enemy !== state.enemyId || !Array.isArray(partyIds) ||
        partyIds.join() !== party.map(id => HERO_ORDER.indexOf(id)).join() || turn !== state.turn ||
        !int(seed, 0, 0xffffffff) || !Array.isArray(heroes) || heroes.length !== party.length ||
        !Array.isArray(piles) || piles.length !== PILE_KEYS.length || !Array.isArray(offered) ||
        !Array.isArray(chosen) || !Array.isArray(numbers) || numbers.length !== Object.keys(COMPACT_NUMBERS).length ||
        !int(flags, 0, (1 << COMPACT_FLAGS.length) - 1) || ![null, "shield", "erosion"].includes(mimic) ||
        ![null, "shield", "erosion"].includes(highCost) || ![null, "lock", "erosion"].includes(device) ||
        !/^[01]{5}$/.test(synergies)) return false;
    const next = snapshot(state);
    Object.assign(next, {
      wave: 2, hasVanguard: false, bossRuleLock: state.ruleLockActive, ironWillUsed: false, streetPhase2: false,
      companionKind: null, companionName: null, companionHp: 0, companionMaxHp: 0, affixes: [],
    });
    if (version === 3) {
      const hasVanguard = Boolean(waveFlags & 1);
      const companion = Object.hasOwn(ENEMY_COMPANIONS, companionKind) ? ENEMY_COMPANIONS[companionKind] : null;
      if (!int(wave, 1, 2) || !int(waveFlags, 0, 15) || !int(affixesMask, 0, (1 << AFFIX_IDS.length) - 1) ||
          (hasVanguard && !Object.hasOwn(VANGUARDS, enemy)) || (wave === 1 && (!hasVanguard || companionKind !== null)) ||
          (companionKind === null ? companionHp !== 0 || companionMaxHp !== 0 :
            !companion || companionMaxHp !== companion.hp || !int(companionHp, 1, companionMaxHp))) return false;
      Object.assign(next, {
        wave, hasVanguard, bossRuleLock: Boolean(waveFlags & 2), ironWillUsed: Boolean(waveFlags & 4),
        streetPhase2: Boolean(waveFlags & 8), companionKind, companionName: companion?.name ?? null,
        companionHp, companionMaxHp, affixes: AFFIX_IDS.filter((_, index) => affixesMask & (1 << index)),
      });
      if (wave === 1) next.ruleLockActive = false;
    }
    next.enemyActionMax = enemyStats(currentEnemy(next), party, next.affixes).enemyActionMax;
    next.activeForms = [];
    next.carryBlock = next.carriedTrap = next.pendingSwapDiscount = next.emberNextAttack = 0;
    next.formTriggersThisTurn = {};
    if (version >= 2) {
      if (!int(formsMask, 0, (1 << FORM_IDS.length) - 1) || !int(carryBlock, 0, 18) ||
          !int(carriedTrap, 0, 1) || !int(swapDiscount, 0, Number.MAX_SAFE_INTEGER) ||
          !int(emberNextAttack, 0, Number.MAX_SAFE_INTEGER) || !int(chosenMask, 0, (1 << party.length) - 1)) return false;
      next.activeForms = FORM_IDS.filter((_, index) => formsMask & (1 << index));
      if (next.activeForms.some(id => !party.includes(BATTLE_FORMS[id].heroId))) return false;
      next.carryBlock = carryBlock;
      next.carriedTrap = carriedTrap;
      next.pendingSwapDiscount = swapDiscount;
      next.emberNextAttack = emberNextAttack;
    }
    for (const [index, [key, max]] of Object.entries(Object.entries(COMPACT_NUMBERS))) {
      if (!int(numbers[index], key === "phase" || key === "enemyActionCount" ? 1 : 0, max)) return false;
      next[key] = numbers[index];
    }
    if (next.enemyActionCount > next.enemyActionMax) return false;
    next.deckSeed = seed;
    for (const [index, key] of COMPACT_FLAGS.entries()) next[key] = Boolean(flags & (1 << index));
    for (const [index, id] of party.entries()) {
      const [loadout, fixed, spark, played, progress, protectedUntil, discount, used, awakened] = heroes[index];
      const cards = loadout.map(n => COMPACT_CARD_IDS[n]);
      if (!cards.includes(COMPACT_CARD_IDS[fixed]) || !cards.includes(COMPACT_CARD_IDS[spark]) ||
          !int(played, 0, 100000) || !int(progress, 0, 2) || !int(protectedUntil, 0, turn + 1) ||
          ![0, 6].includes(discount) || !int(used, 0, 7) || (awakened !== -1 && !cards.includes(COMPACT_CARD_IDS[awakened]))) return false;
      next.deckByHero[id] = cards;
      next.fixedCardByHero[id] = COMPACT_CARD_IDS[fixed];
      next.epiphanySparkByHero[id] = COMPACT_CARD_IDS[spark];
      next.cardsPlayedByHero[id] = played;
      next.breakdownByHero[id] = progress ? { remaining: progress } : null;
      next.strainedByHero[id] = Boolean(progress);
      next.breakdownProtectedUntil[id] = protectedUntil;
      next.ritualDiscountByHero[id] = discount;
      next.fixedUsedByHero[id] = Boolean(used & 1);
      next.ritualUsedByHero[id] = Boolean(used & 2);
      next.mirrorUsedByHero[id] = Boolean(used & 4);
      next.awakenedCardByHero[id] = COMPACT_CARD_IDS[awakened] ?? null;
    }
    validateDeck(party, next.deckByHero);
    const unique = new Set();
    const copies = new Map();
    for (const [index, key] of PILE_KEYS.entries()) {
      if (!Array.isArray(piles[index]) || piles[index].length > (key === "hand" ? R.handLimit : 256)) return false;
      next[key] = [];
      for (const [cardIndex, serial, owner] of piles[index]) {
        const cardId = COMPACT_CARD_IDS[cardIndex];
        const meta = CARD_META[cardId];
        const heroId = owner === -1 ? null : party[owner];
        if (!meta || heroId === undefined || !int(serial, 1, next.cardSerial) || unique.has(serial) ||
            meta.kind === "ritual" || (cardId === "erosionSpike" ? !heroId || (key !== "exhaustPile" &&
              (key !== "hand" || !next.breakdownByHero[heroId])) : heroId !== meta.heroId)) return false;
        if (meta.kind === "normal" && (!next.deckByHero[heroId].includes(cardId) || cardId === next.fixedCardByHero[heroId])) return false;
        copies.set(cardId, (copies.get(cardId) ?? 0) + 1);
        if ((meta.kind === "normal" && copies.get(cardId) > 2) || (meta.kind === "tactic" && copies.get(cardId) > 1)) return false;
        unique.add(serial);
        const { swift, ethereal, exhaust, corrupted } = meta;
        next[key].push({ uid: `${cardId}#${serial}`, heroId, cardId, swift, ethereal, exhaust, corrupted });
      }
    }
    next.epiphanyByCard = {};
    next.epiphanyChosenByHero = {};
    if (version >= 2) {
      for (const [index, id] of party.entries()) {
        if (chosenMask & (1 << index)) next.epiphanyChosenByHero[id] = true;
      }
    }
    const choicesByHero = partyMap(party, () => 0);
    for (const [index, branch] of chosen) {
      const cardId = COMPACT_CARD_IDS[index];
      const heroId = CARD_META[cardId]?.heroId;
      if (!Object.hasOwn(EPIPHANY_BRANCHES, branch) || !next.deckByHero[heroId]?.includes(cardId) ||
          next.epiphanyByCard[cardId] || ++choicesByHero[heroId] > (version === 1 ? 1 : 2)) return false;
      next.epiphanyByCard[cardId] = branch;
      if (version === 1) next.epiphanyChosenByHero[heroId] = true;
    }
    const queued = new Set();
    const queue = [];
    for (const [index, cardIndex, offeredTurn] of offered) {
      const heroId = party[index];
      const cardId = COMPACT_CARD_IDS[cardIndex];
      if (!next.deckByHero[heroId]?.includes(cardId) || next.epiphanyChosenByHero[heroId] ||
          next.epiphanyByCard[cardId] || queued.has(heroId) || !int(offeredTurn, 1, turn)) return false;
      queued.add(heroId);
      queue.push({ heroId, cardId, turn: offeredTurn, branches: EPIPHANY_BY_CARD[cardId] });
    }
    const deviceLockedCard = COMPACT_CARD_IDS[locked] ?? null;
    if (locked !== -1 && !(CARD_META[deviceLockedCard]?.kind === "normal" && party.includes(CARD_META[deviceLockedCard].heroId))) return false;
    next.pendingEpiphany = queue.shift() ?? null;
    next.epiphanyQueue = queue;
    next.mimicTag = mimic;
    next.lastHighCostTag = highCost;
    next.deviceMode = device;
    next.deviceLockedCard = deviceLockedCard;
    next.unlockedSynergies = UNLOCK_CATALOG.duoSynergies.filter((_, index) => synergies[index] === "1").map(combo => combo.name);
    next.status = next.hp <= 0 ? "lost" : next.enemyHp <= 0 && next.enemyMaxHp > 0 ? "won" : "active";
    next.events = [];
    recalculateHpCap(next);
    Object.assign(state, next);
    return true;
  } catch {
    return false;
  }
}

export function formatCompactCombatTag(state) {
  if (state.status !== "active") return "态：非战斗";
  const tags = [`敌动 ${state.enemyActionCount}/${state.enemyActionMax}`];
  if (state.hasVanguard) tags.push(`波次 ${state.wave}/2`);
  if (state.companionHp > 0) tags.push(`伴生 ${state.companionName}×${state.companionHp}`);
  for (const affix of state.affixes) tags.push(`词条 ${ENEMY_AFFIXES[affix].name}`);
  if (state.fortuneUntil >= state.turn) tags.push("福运");
  if (state.frost) tags.push(`寒霜×${state.frost}`);
  if (state.frozenUntil >= state.turn) tags.push("冻结");
  if (state.frozenBurst) tags.push("冻裂待引爆");
  if (state.threadUntil >= state.turn) tags.push("丝线");
  if (state.exposedUntil >= state.turn) {
    const rounds = state.exposedUntil - state.turn + 1;
    tags.push(rounds > 1 ? `易伤×${rounds}` : "易伤");
  }
  if (state.shieldReturnTurn > state.turn) tags.push(`破防${state.shieldReturnTurn - state.turn}轮后回满盾`);
  if (state.charged) tags.push("蓄力");
  if (state.shadowShell) tags.push(`影壳×${state.shadowShell}`);
  if (state.flowerMist) tags.push("花雾");
  if (state.withered) tags.push("凋萎");
  if (state.platformReleaseInterrupted) tags.push("释放被打断");
  if (state.mimicTag) tags.push(state.mimicTag === "shield" ? "拟态回盾" : "拟态侵蚀");
  if (state.lastHighCostTag) tags.push(state.lastHighCostTag === "shield" ? "镜记回盾" : "镜记侵蚀");
  if (state.deviceHp) {
    tags.push(`${state.deviceMode === "lock" ? "封妖铁索" : "引浊钉桩"}×${state.deviceHp}`);
    if (state.deviceLockedCard) tags.push(`封牌 ${state.deviceLockedCard}`);
  }
  if (state.phase === 2 || state.streetPhase2) tags.push("二阶段");
  for (const id of state.party) {
    if (state.erosionByHero[id] >= R.erosionWarning) tags.push(`${id}逼近临界`);
    if (state.mirrorUsedByHero[id]) tags.push(`${id}明镜已用`);
    if (state.breakdownByHero[id]) tags.push(`崩溃 ${id}(剩${state.breakdownByHero[id].remaining})`);
  }
  for (const [cardId, branch] of Object.entries(state.epiphanyByCard)) tags.push(`灵光 ${CARD_META[cardId].name}:${branch}`);
  for (const formId of state.activeForms) tags.push(`形态 ${BATTLE_FORMS[formId].name}`);
  const tactics = state.hand.filter(card => card.heroId === null).map(card => CARD_META[card.cardId].name);
  if (tactics.length) tags.push(`策令 ${tactics.join("/")}`);
  tags.push(`牌序 ${deckTag(state)}`);
  return `态：${tags.join("、")}`;
}

function tacticalPrompt(state, action, trace) {
  const lines = ["【V7.0 守境构筑战法 · 本回合战术排轴】"];
  if (action.tuning) {
    const { name, cost } = TUNING_ACTIONS[action.tuning.type];
    lines.push(`- 守境律调（${cost}灵） ${name} → ${action.tuning.heroId}`);
  }
  for (const [index, slot] of trace.slots.entries()) {
    if (!slot) continue;
    const { heroId, name, kind, fixed } = slot.card;
    const prefix = fixed ? "常驻秘技" : kind === "ritual" ? "真名仪式" : kind === "tactic" ? "守境策令"
      : kind === "ephemeral" ? "临时牌" : heroId;
    const hints = cardPreview(slot).badges.filter(badge => badge !== "战斗提前结束" && badge !== prefix);
    const owner = heroId && prefix !== heroId ? ` · ${heroId}` : "";
    lines.push(`- 第 ${index + 1} 张（${slot.effects ? slot.cost + "灵" : "提前结束，未出牌"}） ${prefix}${owner} · ${name}${hints.length ? `（${hints.join("、")}）` : ""}`);
  }
  const events = trace.events;
  const swaps = events.filter(event => event.type === "swap");
  lines.push(`- 免费换牌 ${Math.max(state.swapsUsedThisTurn, swaps.length)} 次${swaps.length ? " · " +
    swaps.map(event => `${CARD_META[event.cardId].name}→${CARD_META[event.drawn].name}`).join("、") : ""}`);
  const counts = events.filter(event => event.type === "enemyCount");
  lines.push(`- 敌动 ${counts[0]?.before ?? state.enemyActionCount}${counts.map(event => "→" + event.after).join("")}/${state.enemyActionMax}`);
  for (const event of events) {
    if (event.type === "epiphanyOffered") lines.push(`- ${event.heroId}的${CARD_META[event.cardId].name}触发灵光一闪`);
    if (event.type === "epiphanyChosen") lines.push(`- ${event.heroId}选择${CARD_META[event.cardId].name}的${EPIPHANY_BY_CARD[event.cardId][event.branchId].title}分支`);
    if (event.type === "breakdown") lines.push(`- ${event.heroId}侵蚀崩溃，体力上限压低${R.breakdownHpLock}`);
    if (event.type === "breakdownCleared") lines.push(`- ${event.heroId}解封，激情满5，下一次真名仪式只需6灵`);
    if (event.type === "mentalCollapse") lines.push("- 全员侵蚀崩溃，精神溃散");
    if (event.type === "intentInterrupted") lines.push(`- 打断 ${event.intent}`);
  }
  const emergency = [];
  if (action.unlockLock) emergency.push("破锁互动");
  if (action.retreat) emergency.push(`划裂撤退（${R.retreatCost}灵）`);
  if (action.violateTaboo) emergency.push(`触犯禁忌（${ENEMIES[state.enemyId].taboo.name}）`);
  if (action.useCharmOnFatal) emergency.push("致命敌伤授权守境旧护符");
  if (action.useCharmOnCritical) emergency.push("侵蚀临界授权守境旧护符");
  if (action.useMirrorOnCritical) emergency.push("侵蚀临界可握手唤名（真名明镜）");
  if (emergency.length) lines.push(`- 应急行动 ${emergency.join("、")}`);
  lines.push("按 V7.0 守境构筑战法依序结算。普通牌与回合结束各减1敌动，迅速牌不扣敌动，完全格挡时不加侵蚀。");
  const { hp, hpCap, mp, enemyHp, enemyShield } = trace.result;
  lines.push(`- 结算后 己方 ${hp}/${hpCap}体、${mp}灵 · 敌方 ${enemyHp}体、${enemyShield}盾`);
  if (trace.result.status === "active") {
    lines.push(`- 下轮战局 第${trace.result.turn}轮 · ${getEnemyIntent(trace.result).name}｜${formatCompactCombatTag(trace.result)}`);
    lines.push("更新楼层的下回合意图时，原样保留上行的轮次、意图与态标签。");
  }
  return lines.join("\n");
}

export function compileTacticalPrompt(state, action = {}) {
  const trace = {};
  simulateTurn(state, action, trace);
  return tacticalPrompt(state, action, trace);
}


// Accepts a finished battle snapshot or a carry object with party, hp, mp and erosionByHero.
export function applyStandardRest(carry) {
  const { rest } = R;
  const erosionByHero = { ...carry.erosionByHero };
  for (const id of carry.party) {
    erosionByHero[id] = clamp((erosionByHero[id] ?? HEROES[id].erosion) - rest.erosion, R.criticalErosion);
  }
  const { pressure, pressureByHero, ...snapshot } = carry;
  return { ...snapshot, hp: R.maxHp, mp: clamp(carry.mp + rest.mp, R.maxMp), erosionByHero };
}


function damageAcrossWaves(before, after) {
  return before.enemyHp + (before.wave !== after.wave ? after.enemyMaxHp : 0) - after.enemyHp;
}

function scoreTurn(before, after) {
  if (after.status === "lost") return -100000 + after.hp;
  if (after.status === "won") return 100000 + after.hp + after.mp / 10 + after.charmCount * 10;
  const damage = damageAcrossWaves(before, after);
  const defense = after.hp - before.hp;
  const hpWeight = 1.2 + Math.max(0, 75 - before.hp) / 24;
  let score = damage + defense * hpWeight + (before.enemyShield - after.enemyShield) * 3.5;
  score += after.mp * 0.65 + Math.min(after.mp, 17) * 1.2 + after.frost * 2;
  score += (after.fortuneUntil ? 5 : 0) + (after.exposedUntil ? 6 : 0);
  score += (after.charmCount - before.charmCount) * 35 + (before.deviceHp - after.deviceHp) * 6;
  if (before.companionKind && before.wave === after.wave) {
    score += (before.companionHp - after.companionHp) * 4;
  }
  if (after.enemyIntentIndex === before.enemyIntentIndex) score += after.enemyActionCount * 1.5;
  for (const id of after.party) {
    const passion = after.passionByHero[id];
    const erosion = after.erosionByHero[id];
    score += passion * 2.1 + (passion === R.maxPassion ? 6 : 0);
    score -= Math.max(0, erosion - (id === "江晚照" ? 72 : 55)) * 0.8;
    if (id === "江晚照" && erosion >= 50 && erosion < 79) score += erosion >= 75 ? 10 : 5;
    if (after.mirrorUsedByHero[id] && !before.mirrorUsedByHero[id]) score -= 12;
    if (after.breakdownByHero[id]) score -= 32 + after.breakdownByHero[id].remaining * 8;
    if (after.ritualDiscountByHero[id]) score += 12;
  }
  for (const event of after.events) {
    if (event.type === "epiphanyChosen" && !before.epiphanyByCard[event.cardId]) {
      const card = CARD_META[event.cardId];
      score += 6 + (event.branchId === "swift" && !card.swift ? 3 : 0);
      if (event.branchId === "guard" && before.hp < 75) score += 3;
    }
    if (event.type === "card" && event.cardId === "tacticWard") score -= 5;
  }
  return score;
}

export function pickAiTurn(state, emergency = {}, { epiphanyBranch, beamWidth = 5 } = {}) {
  const heuristics = partyMap(state.party, heroId => {
    if (state.hp < 66 || state.erosionByHero[heroId] >= 68) return "guard";
    if (heroId === "林栖" || heroId === "温绫" || heroId === "姜眠") return "swift";
    return "power";
  });
  const common = { ...emergency, epiphanyChoice: epiphanyBranch ?? heuristics };
  let best;
  function evaluate(action, layer) {
    let result;
    try {
      result = simulateTurn(state, action, {});
    } catch (error) {
      if (error instanceof RangeError) return;
      throw error;
    }
    const score = scoreTurn(state, result);
    const entry = { action, result, score };
    if (!best || score > best.score) best = entry;
    layer.push(entry);
  }

  const opening = { ...common, slots: [] };
  let layer = [];
  evaluate(opening, layer);
  for (const id of state.party) {
    if (state.passionByHero[id] === R.maxPassion - 1) {
      evaluate({ ...opening, tuning: { type: "inspire", heroId: id } }, layer);
    }
    if (state.erosionByHero[id] >= (id === "江晚照" ? 81 : 60) && !state.breakdownByHero[id]) {
      evaluate({ ...opening, tuning: { type: "purify", heroId: id } }, layer);
    }
  }
  for (let depth = 0; depth < R.slots && layer.length; depth++) {
    const nextLayer = [];
    for (const { action, result } of layer) {
      if (result.status === "won") continue;
      let next;
      try {
        ({ next } = playPlayerPhase(state, action, {}));
      } catch (error) {
        if (error instanceof RangeError) continue;
        throw error;
      }
      if (next.status !== "active" || !next.hp || !next.enemyHp) continue;
      const addCards = (base, cards) => {
        for (const { uid, heroId, cardId } of cards) {
          evaluate({ ...base, slots: [...base.slots, { uid, heroId, cardId }] }, nextLayer);
        }
      };
      addCards(action, currentCards(next));
      const hand = next.hand.filter(card => !card.corrupted);
      if (next.swapsLeft > 0 && hand.length && (next.drawPile.length || next.discardPile.length) &&
          (depth === 0 || next.swapsLeft > 1 || hand.length <= 2)) {
        const sorted = hand.map(entry => cardFace(next, entry)).sort((a, b) =>
          (b.cost - b.effects.attack / 5) - (a.cost - a.effects.attack / 5));
        for (const target of depth === 0 ? sorted.slice(0, 2) : sorted.slice(0, 1)) {
          const swapped = { ...action, swaps: [...(action.swaps ?? []), { target: target.uid, beforeSlot: depth }] };
          const pool = getAvailableCards(state, { ...swapped, priorSlots: swapped.slots });
          if (pool.length) addCards(swapped, pool);
        }
      }
    }
    const seen = new Set();
    layer = nextLayer.sort((a, b) => b.score - a.score).filter(({ action, result }) => {
      // Symmetric copies and different orders leading to the same result otherwise crowd the search.
      const key = [result.hp, result.mp, result.enemyHp, result.enemyShield, result.enemyActionCount,
        result.wave, result.companionHp, result.frost, result.combo, result.fortuneUntil, result.exposedUntil, result.swapsUsedThisTurn,
        result.carryBlock, result.carriedTrap, result.pendingSwapDiscount, result.emberNextAttack,
        ...result.activeForms,
        ...Object.values(result.passionByHero), ...Object.values(result.erosionByHero),
        ...action.slots.map(card => card.cardId).sort()].join("/");
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, beamWidth);
  }
  if (!epiphanyBranch && best.result.status === "active") {
    for (const event of best.result.events.filter(entry => entry.type === "epiphanyChosen")) {
      for (const branch of Object.keys(EPIPHANY_BRANCHES)) {
        if (best.action.epiphanyChoice[event.heroId] === branch) continue;
        evaluate({ ...best.action, epiphanyChoice: { ...best.action.epiphanyChoice, [event.heroId]: branch } }, []);
      }
    }
  }
  return { action: best.action, result: best.result };
}

// unlockTurn=0 starts with the lock resolved; a positive turn keeps it until that turn's interaction.


export function runAiBattle({
  unlockTurn = 0, maxTurns = 30, useCharmOnFatal = true, useCharmOnCritical = true,
  useMirrorOnCritical = true, epiphanyBranch, beamWidth, ...options
}) {
  const enemy = ENEMIES[options.enemyId];
  const initialState = createBattleState({
    ...options, ruleLockActive: options.ruleLockActive ?? (Boolean(enemy?.ruleLock) && unlockTurn > 0),
  });
  let state = initialState;
  const history = [];
  while (state.status === "active" && history.length < maxTurns) {
    const emergency = {
      unlockLock: state.ruleLockActive && state.turn >= unlockTurn,
      useCharmOnFatal, useCharmOnCritical, useMirrorOnCritical,
    };
    const { action, result } = pickAiTurn(state, emergency, { epiphanyBranch, beamWidth });
    history.push({ turn: state.turn, action, state: result });
    state = result;
  }
  return { won: state.status === "won", turns: history.length, state, initialState, history };
}
