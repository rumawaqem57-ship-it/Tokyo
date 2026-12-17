// V6.2 守境战法
function freezeTree(value) {
  if (value && typeof value === "object") {
    Object.values(value).forEach(freezeTree);
    Object.freeze(value);
  }
  return value;
}

export const COMBAT_RULES = freezeTree({
  maxHp: 100, maxMp: 30, openingMpFloor: 12, roundMp: 12,
  slots: 4, maxMergedCards: 1, ritualCost: 12, tuningCost: 4, retreatCost: 12,
  synergyMp: 2, maxPassion: 5,
  damageDivisor: 4, shieldPenalty: 1, breakBonus: 1, exposedBonus: 2, weaknessDamage: 4, weaknessShield: 1,
  fortuneDamage: 10, fortuneShield: 1, maxFrost: 6, freezeThreshold: 5, frostDamage: 4,
  shieldReturnDelay: 2, shadowShellLayers: 2, deviceMaxHp: 2, phaseTwoHpFraction: 0.5, purifyErosion: 23,
  criticalErosion: 100, erosionWarning: 80, charmErosion: 65,
  mirrorFavor: 70, mirrorErosion: 40, rampageErosion: 60, rampageHp: 25, rampageMp: 12,
  awakeningSafeErosion: 60, awakeningDiscount: 2, awakeningMp: 3, awakeningPassion: 2,
  strainCardHpCost: 8, strainCardCleanse: 25, strainCardAttack: 16, strainCardShield: 1,
  rest: { mp: 20, erosion: 25 },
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

function regular(name, cost, first, second) {
  return { name, cost, ranks: [first, { ...first, ...second }] };
}

function ritual(id, name, effects) {
  return { id, name, effects, cost: COMBAT_RULES.ritualCost };
}

export const HEROES = freezeTree({
  林栖: {
    name: "林栖", weakness: "福运", favor: 80, erosion: 5,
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
        { attack: 18, shield: 2, consumeFortune: true },
        { attack: 26, shield: 3, block: 5 }),
    },
    ritual: ritual("fortuneRitual", "座敷福运·万邪不侵",
      { attack: 16, shield: 1, block: 28, heal: 15, teamCleanse: 8, generate: { cardId: "luckySlip", count: 2 } }),
  },
  谢霜序: {
    name: "谢霜序", weakness: "极寒", favor: 55, erosion: 20,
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
    ritual: ritual("blizzard", "凛冬神域·吹雪葬",
      { attack: 32, shield: 2, frostFloor: 5, detonate: true, exposeAfter: 1, selfErosion: 10 }),
  },
  温绫: {
    name: "温绫", weakness: "丝缚", favor: 65, erosion: 10,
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
    ritual: ritual("webRitual", "络新妇·天罗缚魔阵",
      { attack: 30, shield: 2, trap: 2, exposed: 2, thread: 1, selfErosion: 8 }),
  },
  姜眠: {
    name: "姜眠", weakness: "极速", favor: 60, erosion: 5,
    cards: {
      shadowStep: regular("踏影跃步", 3,
        { attack: 9, shield: 0, multiHit: true, block: 7, generate: { cardId: "catClaw", count: 1 }, selfErosion: 1 },
        { attack: 15, shield: 1, block: 11, selfErosion: 2 }),
      twinClaw: regular("双尾疾抓", 6,
        { attack: 16, shield: 1, multiHit: true, comboDamage: 6, pursuit: { attack: 7, shield: 0 }, selfErosion: 2 },
        { attack: 21, shield: 2, pursuit: { attack: 8, shield: 1 }, selfErosion: 3 }),
      disarm: regular("影步破械", 6,
        { attack: 15, shield: 2, deviceDamage: 2, deviceErosionReduction: 0.5, selfErosion: 1 },
        { attack: 24, shield: 3, block: 6, selfErosion: 2 }),
      phantomFlurry: regular("绝影乱舞", 9,
        { attack: 18, shield: 2, multiHit: true, comboDamage: 9, consumeCombo: true, selfErosion: 4 },
        { attack: 26, shield: 3, selfErosion: 6 }),
    },
    ritual: ritual("twinSoul", "百年猫又·双尾裂魂斩",
      { attack: 32, shield: 2, multiHit: true, executeBonus: 14, mp: 6, selfErosion: 5 }),
  },
  江晚照: {
    name: "江晚照", weakness: "破魔", favor: 45, erosion: 30,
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
    ritual: ritual("hannyaRitual", "般若鬼面·破魔狂斩",
      { attack: 44, shield: 2, erosionExecute: true, selfErosion: 24 }),
  },
});

const EPHEMERAL_CARDS = freezeTree({
  luckySlip: { heroId: "林栖", name: "吉签", cost: 0, effects: { attack: 0, shield: 0, fortune: true, mp: 3 } },
  catClaw: { heroId: "姜眠", name: "猫影爪", cost: 0, effects: { attack: 6, shield: 0, multiHit: true } },
});
export const ENEMIES = freezeTree({
  street: {
    name: "街头秽鬼", worldbookNumber: 30, hp: 200, shield: 2, soloHp: 90, soloShield: 2,
    weaknesses: ["极寒", "极速"], ruleLock: false,
    intents: [
      { name: "扑咬", type: "attack", damage: 15 },
      { name: "阴寒", type: "attack", damage: 10, erosion: 9 },
      { name: "吞影", type: "restore", damage: 8, shield: 1 },
    ],
  },
  flower: {
    name: "花境执念·白桔梗花灵", worldbookNumber: 31, hp: 210, shield: 3, soloHp: 165, soloShield: 3,
    weaknesses: ["福运", "极寒"], ruleLock: true, lockedShieldRegen: 1,
    taboo: { name: "荆棘反噬", damage: 25, erosion: 20, restoreAll: true },
    intents: [
      { name: "花压", type: "attack", damage: 20, erosion: 4 },
      { name: "养根", type: "restore", damage: 12, shield: 1 },
      { name: "花雾", type: "attack", damage: 24, erosion: 8 },
    ],
  },
  platform: {
    name: "巡轨执念·末班报站灵", worldbookNumber: 32, hp: 240, shield: 3, soloHp: 185, soloShield: 3,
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
    name: "映影执念·镜廊替身", worldbookNumber: 33, hp: 240, shield: 4, soloHp: 195, soloShield: 4,
    weaknesses: ["福运", "极速"], ruleLock: true, reflection: { threshold: 24, damage: 5 },
    taboo: { name: "碎镜反噬", damage: 20, erosion: 20, target: "江晚照" },
    intents: [
      { name: "拟身", type: "attack", damage: 25, erosion: 4 },
      { name: "照影", type: "attack", damage: 18, erosion: 10 },
      { name: "镜缝", type: "restore", damage: 15, shield: 1 },
    ],
  },
  high: {
    name: "高位狂化恶妖", worldbookNumber: 34, hp: 500, shield: 5, soloHp: 360, soloShield: 4,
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
    name: "灰烬退魔师猎手", worldbookNumber: 35, hp: 260, shield: 4, soloHp: 205, soloShield: 4,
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
    "每 3 轮获得两层影壳。影壳减半单段伤害，多段、极寒和丝缚可快速清壳。"),
  flower: enemyProfile("flower", "白桔梗花灵", ["白桔梗花灵", "白桔梗", "花灵", "白桔梗花境"], "规则怪谈",
    "锁未破时，出牌不足两张会被花雾扣 3 灵。破锁后永久易伤，无法回盾。"),
  platform: enemyProfile("platform", "末班报站灵", ["末班报站灵", "报站灵", "第四站台", "第4站台"], "规则怪谈",
    `第 ${trainShock.firstTurn} 轮起每隔 ${trainShock.every} 轮有车震，敌伤加 ${trainShock.damage}。点名蓄力时削两层盾或触发丝阵，可跳过释放。`),
  mirror: enemyProfile("mirror", "镜廊替身", ["镜廊", "镜中替身", "旧廊镜中替身"], "规则怪谈",
    `单段主攻达到 ${reflection.threshold} 伤时反伤 ${reflection.damage}。偶数轮模仿上一张高费牌，加强回盾或侵蚀。`),
  high: enemyProfile("high", "高位狂化恶妖", ["高位恶妖", "狂化恶妖", "高位狂化"], "高位恶妖",
    "生命降至一半时进入二阶段，双方攻击增伤 25%。"),
  hunter: enemyProfile("hunter", "灰烬退魔师猎手", ["灰烬猎手", "陆烬", "灰烬退魔师"], "灰烬退魔师",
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
const SEALS_BY_CARD = freezeTree({
  wardBanner: "break", frostSpike: "break", shatterLance: "break", blizzard: "break",
  webConstrict: "break", silkLure: "break", twinClaw: "break", disarm: "break",
  phantomFlurry: "break", afterimageClaw: "break", twinSoul: "break",
  bloodBlade: "break", heavyCleave: "break", bloodPactBlade: "break", hannyaRitual: "break",
  warmTea: "guard", goldenWard: "guard", fortuneRitual: "guard", frostWard: "guard",
  frostMirror: "guard", silkCounter: "guard", shadowBind: "guard", quellFlame: "guard", ogreMight: "guard",
  bellPrayer: "arcane", fortuneLantern: "arcane", luckySlip: "arcane", frostTouch: "arcane",
  darkThread: "arcane", webRitual: "arcane", shadowStep: "arcane", catClaw: "arcane",
});
const FUSION_CARD_BY_SEAL = freezeTree({ break: "starBreak", guard: "starGuard", arcane: "starArcane" });
const SPECIAL_CARDS = freezeTree({
  starBreak: { name: "星耀·破军", cost: 0, stars: 2, isFusion: true,
    effects: { attack: 26, shield: 2, exposed: 1, shredShell: true } },
  starGuard: { name: "星耀·镇境", cost: 0, stars: 2, isFusion: true,
    effects: { attack: 0, shield: 0, block: 22, heal: 8, teamCleanse: 12, weak: true } },
  starArcane: { name: "星耀·通玄", cost: 0, stars: 2, isFusion: true,
    effects: { attack: 16, shield: 1, mp: 6, passion: 1 } },
  erosionSpike: { name: "浊念反噬", cost: 0, stars: null, corrupted: true,
    effects: { attack: R.strainCardAttack, shield: R.strainCardShield, shredShell: true,
      hpCost: R.strainCardHpCost, selfErosion: -R.strainCardCleanse } },
});
const ARCANE_EFFECTS_BY_HERO = freezeTree({
  林栖: { fortune: true, generate: { cardId: "luckySlip", count: 1 } },
  谢霜序: { frost: 3 },
  温绫: { thread: 1, exposed: 1 },
  姜眠: { multiHit: true, generate: { cardId: "catClaw", count: 1 } },
  江晚照: { selfErosion: -12, block: 10 },
});
// This order also breaks hunter focus ties and assigns 镇魂纹 charges on a team hit.
const HERO_ORDER = Object.keys(HEROES);
const clamp = (value, max, fallback = 0) =>
  Math.min(max, Math.max(0, Number.isFinite(value) ? Math.trunc(value) : fallback));
const partyMap = (party, value) => Object.fromEntries(party.map(id => [id, value(id)]));

function withoutLegacyDebuff({ pressure, pressureByHero, ...snapshot }) {
  return snapshot;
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
  破防: "削光护盾，敌人跳过本轮应答并受到更多伤害",
  协力: "不同搭档出牌后首次回2灵，并触发已解锁的组合",
  催化: "加付4灵，让一张1星牌升到2星",
  真名仪式: "激情满5可用，出牌后激情归零",
  三印合星: "三枚同色灵印合成一张0灵2星特技，可留到下轮",
  三才协力: "三枚异色灵印触发搭档追击，回3灵，本轮下张其他搭档牌减3灵",
  浊念蚀牌: "侵蚀进入临界后出现，打出消耗8体、降低25侵蚀，存活则觉醒",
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
    preview?.triggersSynergy && "协力", preview?.tuningExtraCost && "催化", category === "ritual" && "真名仪式",
    (preview?.isFusion || preview?.willTriggerResonance?.mode === "triple") && "三印合星",
    preview?.willTriggerResonance?.mode === "trinity" && "三才协力",
    preview?.isCorrupted && "浊念蚀牌",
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
  const cardRanks = ranks.map((effects, index) => ({
    ...effects, stars: index + 1, shortLines: cardShortLines(effects, heroId),
    keywords: cardKeywords(effects, heroId, "normal"),
  }));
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
    unlockableCard("江晚照", "bloodPactBlade", "血契燃刃", 6, "江晚照羁绊达到第二阶段", [
      { attack: 22, shield: 2, block: 4, selfErosion: 13 },
      { attack: 32, shield: 3, block: 7, selfErosion: 16 },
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


const VARIANTS = Object.fromEntries(UNLOCK_CATALOG.variantCards.map(variant => [variant.cardId, variant]));

function makeCardMeta(heroId, cardId, definition, emblem, tagLine, subtype) {
  const { name, ranks, effects, cost } = definition;
  const baseEffects = effects ?? ranks[0];
  const kind = cost === 0 ? "ephemeral" : cost === R.ritualCost ? "ritual" : "normal";
  const category = kind === "ritual" ? "ritual" : baseEffects.attack ? "attack" : "skill";
  return {
    cardId, heroId, name, category, emblem, tagLine, kind, cost, seal: SEALS_BY_CARD[cardId] ?? null,
    ...(subtype && { subtype }),
    ...(definition.isFusion && { isFusion: true, stars: definition.stars }),
    ...(definition.corrupted && { corrupted: true }),
    shortLines: cardShortLines(baseEffects, heroId),
    keywords: cardKeywords(baseEffects, heroId, category,
      { isFusion: definition.isFusion, isCorrupted: definition.corrupted }),
    description(effects, preview) {
      const activeEffects = preview?.effectiveStars && ranks ? ranks[preview.effectiveStars - 1] : effects;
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
  starBreak: "破壳易伤", starGuard: "固守净浊", starArcane: "通玄回灵", erosionSpike: "舍身净浊",
};

const heroCardMeta = HERO_ORDER.flatMap(heroId => {
  const { cards, ritual } = HEROES[heroId];
  const entries = [...Object.entries(cards), [ritual.id, ritual],
    ...Object.entries(EPHEMERAL_CARDS).filter(([, card]) => card.heroId === heroId),
    ...Object.entries(VARIANTS).filter(([, card]) => card.heroId === heroId)];
  return entries.map(([id, definition]) => {
    const effects = definition.effects ?? definition.ranks[0];
    const subtype = effects.attack && effects.block && definition.cost !== R.ritualCost ? "攻防" : undefined;
    return [id, makeCardMeta(heroId, id, definition, HERO_EMBLEMS[heroId], CARD_TAGLINES[id], subtype)];
  });
});
export const CARD_META = freezeTree(Object.fromEntries([
  ...heroCardMeta,
  ...Object.entries(SPECIAL_CARDS).map(([id, definition]) =>
    [id, makeCardMeta(null, id, definition, null, CARD_TAGLINES[id])]),
]));

function deckFor(heroId, deck) {
  return deck?.[heroId] ?? Object.keys(HEROES[heroId].cards);
}

function regularCard(heroId, id) {
  if (Object.hasOwn(HEROES[heroId].cards, id)) return HEROES[heroId].cards[id];
  const variant = VARIANTS[id];
  return variant?.heroId === heroId ? variant : undefined;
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
  ruleLockActive, engraving = null, charmCount = 1, unlockedSynergies = [], deckByHero,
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
  const locked = ruleLockActive ?? enemy.ruleLock;
  const deck = validateDeck(party, deckByHero);
  const erosion = partyMap(HERO_ORDER, id => clamp(erosionByHero[id], R.criticalErosion, HEROES[id].erosion));
  return {
    party: [...party], enemyId, enemyHp: enemyMaxHp, enemyMaxHp,
    enemyShield: enemyMaxShield, enemyMaxShield,
    ruleLockActive: locked,
    ...(deck && { deckByHero: deck }),
    ...liveMechanics(enemyId, locked),
    hp: startingHp, mp: Math.max(R.openingMpFloor, openingMp),
    mpFloorApplied: openingMp < R.openingMpFloor,
    erosionByHero: erosion,
    favorByHero: partyMap(HERO_ORDER, id => clamp(favorByHero[id], 100, HEROES[id].favor)),
    passionByHero: partyMap(party, () => 0),
    mirrorUsedByHero: partyMap(party, () => false),
    strainedByHero: partyMap(HERO_ORDER, id => party.includes(id) && erosion[id] >= R.erosionWarning),
    awakenedCardByHero: partyMap(HERO_ORDER, () => null),
    sealTrack: [], fusedCards: [],
    engraving, wardCharges: engraving === "镇魂纹" ? ENGRAVINGS.镇魂纹.charges : 0,
    breakRewardUsed: false, unlockedSynergies: [...unlockedSynergies],
    charmCount: clamp(charmCount, Number.MAX_SAFE_INTEGER),
    turn: 1, status: startingHp > 0 ? "active" : "lost",
    frost: 0, fortuneUntil: 0, threadUntil: 0, exposedUntil: 0,
    shieldReturnTurn: 0, charged: false, events: [],
  };
}


function cardVariant(state, heroId, cardId, definition, rank = 0) {
  const { name, cost, kind, category, tagLine, seal, isFusion, corrupted } = CARD_META[cardId];
  const awakened = state.awakenedCardByHero?.[heroId] === cardId;
  const effectiveRank = awakened ? 1 : rank;
  const stars = kind === "normal" ? effectiveRank + 1 : definition.stars ?? null;
  const effects = cardId === "starArcane" ? { ...definition.effects, ...ARCANE_EFFECTS_BY_HERO[heroId] }
    : definition.ranks?.[effectiveRank] ?? definition.effects;
  return { heroId, cardId, name, cost: awakened ? Math.max(0, cost - R.awakeningDiscount) : cost,
    kind, stars, effects, category, emblem: HERO_EMBLEMS[heroId], tagLine, seal,
    ...(awakened && { awakened: true }), ...(isFusion && { fusion: true }), ...(corrupted && { corrupted: true }) };
}

function isStrained(state, heroId) {
  return !state.awakenedCardByHero?.[heroId] &&
    (state.strainedByHero?.[heroId] ?? state.erosionByHero[heroId] >= R.erosionWarning);
}
function mostEroded(state) {
  return HERO_ORDER.filter(id => state.party.includes(id)).reduce((highest, id) =>
    state.erosionByHero[id] > state.erosionByHero[highest] ? id : highest);
}

function eligibleRituals(state, tuning) {
  return new Set(state.party.filter(heroId =>
    state.passionByHero[heroId] + Number(tuning?.type === "inspire" && tuning.heroId === heroId) >= R.maxPassion));
}

function getLockedCard(state) {
  return state.deviceHp > 0 && state.deviceMode === "lock" ? state.deviceLockedCard : null;
}

function collectHand(state, ready, usedNames, held) {
  const lockedCard = getLockedCard(state);
  const cards = [];
  for (const heroId of state.party) {
    for (const id of deckFor(heroId, state.deckByHero)) {
      const definition = regularCard(heroId, id);
      if (id !== lockedCard && !usedNames.has(definition.name)) cards.push(cardVariant(state, heroId, id, definition));
    }
    const ritual = HEROES[heroId].ritual;
    if (ready.has(heroId) && !usedNames.has(ritual.name)) {
      cards.push(cardVariant(state, heroId, ritual.id, ritual));
    }
    if (isStrained(state, heroId)) {
      cards.push({ ...cardVariant(state, heroId, "erosionSpike", SPECIAL_CARDS.erosionSpike), copies: 1 });
    }
  }
  for (const [id, count] of Object.entries(held)) {
    const definition = EPHEMERAL_CARDS[id];
    if (count > 0) cards.push({ ...cardVariant(state, definition.heroId, id, definition), copies: count });
  }
  const fused = new Map();
  for (const { heroId, cardId } of state.fusedCards ?? []) {
    const key = `${heroId}:${cardId}`;
    const entry = fused.get(key);
    if (entry) entry.copies++;
    else fused.set(key, { ...cardVariant(state, heroId, cardId, SPECIAL_CARDS[cardId]), copies: 1 });
  }
  cards.push(...fused.values());
  return cards;
}

// Return one hand entry per generated kind, with copies left after the queued prefix.
export function getAvailableCards(state, options = {}) {
  if (state.status !== "active") return [];
  const { tuning, priorSlots = [], ...emergency } = options ?? {};
  const selectedTuning = tuning ?? (options?.type ? options : null);
  if (priorSlots.length >= R.slots) return [];
  if (!priorSlots.length && selectedTuning?.type !== "purify" && !emergency.violateTaboo) {
    return collectHand(state, eligibleRituals(state, selectedTuning), new Set(), {});
  }
  try {
    const action = { ...emergency, slots: priorSlots, tuning: prefixTuning(selectedTuning, priorSlots.length) };
    const trace = {};
    const { next, round } = playPlayerPhase(state, action, trace);
    if (next.hp === 0 || next.enemyHp === 0) return [];
    return collectHand(next, round.rituals, round.usedNames, round.held);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return [];
  }
}

export function getEnemyIntent(state) {
  if (state.status !== "active") return null;
  const enemy = ENEMIES[state.enemyId];
  const intent = enemy.intents[(state.turn - 1) % enemy.intents.length];
  const focus = intent.type === "device" || state.deviceHp > 0 ? mostEroded(state) : null;
  const { firstTurn, every, damage: bonus } = enemy.periodicDamage ?? {};
  const payload = intent.uncharged && !state.charged ? intent.uncharged : intent;
  const periodic = state.turn >= firstTurn && (state.turn - firstTurn) % every === 0 ? bonus : 0;
  const interrupted = state.enemyId === "platform" && intent.type === "release" &&
    state.stunnedUntil > 0 && state.stunnedUntil === state.turn - 1;
  return {
    ...intent, focus, interrupted,
    damage: interrupted ? 0 : Math.floor((payload.damage + periodic) * phaseMultiplier(state)),
    erosion: interrupted ? 0 : payload.erosion ?? 0,
  };
}

function prefixTuning(tuning, length) {
  return tuning?.type === "catalyze" && Number.isInteger(tuning.slotIndex) &&
    tuning.slotIndex >= length && tuning.slotIndex < R.slots ? null : tuning;
}

function validateAction(state, action) {
  if (state.status !== "active") throw new RangeError("Battle is already over");
  const { tuning, slots = [], retreat } = action;
  if (!Array.isArray(slots) || slots.length > R.slots) throw new RangeError("Use at most four action slots");
  if (retreat) {
    if (tuning || slots.some(Boolean) || action.unlockLock || action.violateTaboo) {
      throw new RangeError("Retreat is a standalone action");
    }
    if (state.mp < R.retreatCost) throw new RangeError("Not enough MP to retreat");
  }
  if (action.violateTaboo && !ENEMIES[state.enemyId].taboo) throw new RangeError("This enemy has no taboo");
  if (!tuning) return;
  if (!Object.hasOwn(TUNING_ACTIONS, tuning.type)) throw new RangeError("Unknown tuning action");
  if (tuning.type === "catalyze") {
    if (!Number.isInteger(tuning.slotIndex) || tuning.slotIndex < 0 ||
        tuning.slotIndex >= R.slots || !slots[tuning.slotIndex]) {
      throw new RangeError("Catalyze requires a filled slot");
    }
  } else if (!state.party.includes(tuning.heroId)) {
    throw new RangeError("Tuning requires a present heroine");
  }
}

function chooseCard(state, round, choice, index, tuning, willPlay) {
  const { heroId, cardId, stars } = choice;
  const hero = state.party.includes(heroId) ? HEROES[heroId] : null;
  const meta = Object.hasOwn(CARD_META, cardId) ? CARD_META[cardId] : null;
  const awakened = state.awakenedCardByHero[heroId] === cardId;
  let definition;
  if (hero && meta?.isFusion && state.fusedCards.some(entry => entry.heroId === heroId && entry.cardId === cardId)) {
    definition = SPECIAL_CARDS[cardId];
  } else if (hero && meta?.corrupted && isStrained(state, heroId)) {
    definition = SPECIAL_CARDS[cardId];
  } else if (hero && meta?.heroId === heroId) {
    if (meta.kind === "normal" && deckFor(heroId, state.deckByHero).includes(cardId)) {
      definition = regularCard(heroId, cardId);
    } else if (meta.kind === "ritual" && round.rituals.has(heroId)) {
      definition = hero.ritual;
    } else if (meta.kind === "ephemeral" && round.held[cardId] > 0) {
      definition = EPHEMERAL_CARDS[cardId];
    }
  }
  const handStars = definition?.stars ?? (meta?.kind === "normal" ? 1 : null);
  if (!definition || (willPlay && getLockedCard(state) === cardId) ||
      (stars !== undefined && stars !== handStars && !(awakened && stars === 2))) {
    throw new RangeError(`Card unavailable in slot ${index + 1}`);
  }
  if (meta.kind !== "ephemeral") {
    if (round.usedNames.has(meta.name)) throw new RangeError("The same card name may only be used once per turn");
    round.usedNames.add(meta.name);
  }
  const catalyzed = tuning?.type === "catalyze" && tuning.slotIndex === index;
  if (catalyzed && (meta.kind !== "normal" || awakened)) throw new RangeError("Catalyze requires a 1-star card");
  const card = cardVariant(state, heroId, cardId, definition, catalyzed ? 1 : 0);
  const discount = round.discount && round.discount.heroId !== heroId
    ? Math.min(card.cost, round.discount.amount) : 0;
  if (round.discount && round.discount.heroId !== heroId) round.discount = null;
  return { ...card, catalyzed, discount, tuningExtraCost: catalyzed ? R.tuningCost : 0 };
}

function moveHand(state, round, card, willPlay) {
  if (card.fusion && willPlay) {
    const index = state.fusedCards.findIndex(entry => entry.heroId === card.heroId && entry.cardId === card.cardId);
    state.fusedCards.splice(index, 1);
  } else if (card.kind === "ephemeral" && !card.fusion && !card.corrupted) {
    round.held[card.cardId]--;
  }
  const { generate, nextTeammateDiscount } = card.effects;
  if (generate) round.held[generate.cardId] = (round.held[generate.cardId] ?? 0) + generate.count;
  if (nextTeammateDiscount) round.discount = { heroId: card.heroId, amount: nextTeammateDiscount };
}

function gainMp(state, amount) {
  state.mp = clamp(state.mp + amount, R.maxMp);
}

function triggerMirrorEpiphany(state, heroId) {
  if (state.awakenedCardByHero[heroId]) return;
  const deck = deckFor(heroId, state.deckByHero);
  const signature = AWAKENED_CARD_BY_HERO[heroId];
  const cardId = deck.includes(signature) ? signature : deck.at(-1);
  state.strainedByHero[heroId] = false;
  state.awakenedCardByHero[heroId] = cardId;
  gainMp(state, R.awakeningMp);
  state.passionByHero[heroId] = Math.min(R.maxPassion, (state.passionByHero[heroId] ?? 0) + R.awakeningPassion);
  state.events.push({ type: "mirrorEpiphany", heroId, cardId, mp: R.awakeningMp, passion: R.awakeningPassion });
}

function changeErosion(state, heroId, amount, action, source) {
  if (!amount) return;
  const value = clamp(state.erosionByHero[heroId] + amount, R.criticalErosion);
  state.erosionByHero[heroId] = value;
  state.events.push({ type: "erosion", heroId, source, amount, value });
  if (value < R.criticalErosion) {
    if (state.party.includes(heroId) && !state.awakenedCardByHero[heroId]) {
      if (!state.strainedByHero[heroId] && value >= R.erosionWarning) {
        state.strainedByHero[heroId] = true;
        state.events.push({ type: "erosionStrain", heroId, erosion: value });
      } else if (state.strainedByHero[heroId] && value < R.awakeningSafeErosion && state.hp > 0) {
        triggerMirrorEpiphany(state, heroId);
      }
    }
    return;
  }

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
    triggerMirrorEpiphany(state, heroId);
  } else {
    state.hp = clamp(state.hp - R.rampageHp, R.maxHp);
    gainMp(state, -R.rampageMp);
    state.passionByHero[heroId] = 0;
    state.erosionByHero[heroId] = R.rampageErosion;
    state.strainedByHero[heroId] = false;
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


function phaseMultiplier(state) {
  return state.phase === 2 ? 1.25 : 1;
}

function hitEnemy(state, damage) {
  state.enemyHp = Math.max(state.ruleLockActive ? 1 : 0, state.enemyHp - damage);
  if (state.enemyId === "high" && state.phase === 1 && state.enemyHp <= state.enemyMaxHp * R.phaseTwoHpFraction) {
    state.phase = 2;
    state.events.push({ type: "phaseChange", phase: 2 });
  }
}

function stripShield(state, amount) {
  const before = state.enemyShield;
  state.enemyShield = Math.max(state.ruleLockActive ? 1 : 0, before - amount);
  if (before > 0 && state.enemyShield === 0) {
    state.shieldReturnTurn = state.withered ? 0 : state.turn + R.shieldReturnDelay;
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
  if (!state.withered) state.enemyShield = Math.min(state.enemyMaxShield, state.enemyShield + amount);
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
  state.frost = Math.min(R.maxFrost, Math.max(floor, state.frost + amount));
  if (state.frost >= R.freezeThreshold && (state.frost > before || floor >= R.freezeThreshold)) {
    state.frozenUntil = state.turn;
    state.frozenBurst = true;
    if (before < R.freezeThreshold || floor) {
      state.events.push({ type: "freeze", frozenUntil: state.turn, layers: state.frost });
    }
  }
  return state.frost - before;
}

function detonateFrost(state, shatter) {
  if (!state.frost || state.enemyHp === 0) return;
  const frozen = state.frozenBurst || state.frozenUntil >= state.turn;
  const multiplier = shatter && (frozen || state.enemyShield === 0) ? 2 : frozen ? 1.5 : 1;
  const damage = Math.floor(state.frost * R.frostDamage * multiplier * phaseMultiplier(state));
  state.events.push({ type: "frostBurst", layers: state.frost, damage, multiplier });
  state.frost = 0;
  state.frozenBurst = false;
  hitEnemy(state, damage);
}

function attackEnemy(state, round, hit, type, details = {}) {
  const { attack, shield = 0, multiplier = 1, executeBonus = 0, multiHitCount = 1,
    shredShell = false, deviceDamage = 0 } = hit;
  const shieldDamage = stripShield(state, shield);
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
    (shellResists ? 0.5 : 1));
  state.events.push({ type, ...details, baseDamage, coeff, damage, shieldDamage, multiHitCount });
  hitEnemy(state, damage);
  return damage;
}

function playCard(state, round, card, slotIndex, action) {
  const { heroId, cardId, stars, effects, kind } = card;
  const { attack, shield, exposed, thread, selfErosion = 0 } = effects;
  const combo = state.combo;
  const details = { heroId, cardId, slotIndex, stars, combo };
  if (card.corrupted) {
    const beforeMp = state.mp;
    round.firstAttack = false;
    attackEnemy(state, round, effects, "card", { ...details, weakPoint: false, fortune: false, threaded: false });
    receiveDamage(state, effects.hpCost, action, card.name);
    changeErosion(state, heroId, selfErosion, action, cardId);
    if (state.hp > 0) triggerMirrorEpiphany(state, heroId);
    state.combo++;
    return { combo, multiHitCount: 1, mpGain: state.mp - beforeMp };
  }
  const { weaknesses, reflection } = ENEMIES[state.enemyId];
  const preAttackErosion = state.erosionByHero[heroId];
  const priorFrost = state.frost;
  const frostGain = addFrost(state, effects.frost, effects.frostFloor);
  if (effects.passion) {
    state.passionByHero[heroId] = Math.min(R.maxPassion, state.passionByHero[heroId] + effects.passion);
  } else if (kind !== "ephemeral") {
    state.passionByHero[heroId] = stars === null ? 0 : Math.min(R.maxPassion, state.passionByHero[heroId] + stars);
  }
  if (exposed) state.exposedUntil = Math.max(state.exposedUntil, state.turn + exposed - 1);
  round.weak ||= Boolean(effects.weak);
  round.trap += effects.trap ?? 0;
  round.disarm = Math.max(round.disarm, effects.deviceErosionReduction ?? 0);
  if (card.cost >= 6 && state.enemyId === "mirror") {
    state.lastHighCostTag = (effects.block ?? 0) >= selfErosion ? "shield" : "erosion";
  }

  const activeFortune = state.fortuneUntil >= state.turn;
  const slips = effects.consumeFortune ? (round.held.luckySlip ?? 0) + Number(activeFortune) : 0;
  if (effects.consumeFortune) {
    round.held.luckySlip = 0;
    state.fortuneUntil = 0;
  }
  const silk = effects.consumeSilk ? round.trap + round.thread : 0;
  if (effects.consumeSilk) {
    round.interruptCharge ||= round.trap > 0;
    round.trap = 0;
    round.thread = 0;
    state.threadUntil = 0;
    if (state.exposedUntil >= state.turn) state.exposedUntil++;
  }
  const block = (effects.block ?? 0) + slips * 8;
  round.block += block;
  const hannya = heroId === "江晚照" && attack > 0;
  const flame = hannya && preAttackErosion >= 50;
  const frenzy = hannya && preAttackErosion >= 75;
  const multiHitCount = effects.consumeCombo ? 3 + combo : effects.multiHit ? 2 : 1;
  if (attack > 0) {
    const fortune = activeFortune && !effects.consumeFortune;
    const threaded = round.thread > 0;
    const weakPoint = weaknesses.includes(HEROES[heroId].weakness) || (fortune && weaknesses.includes("福运"));
    const engraving = state.engraving === "破冰刃" && state.turn === 1 && round.firstAttack
      ? ENGRAVINGS.破冰刃 : null;
    if (fortune) state.fortuneUntil = 0;
    round.firstAttack = false;
    const damage = attackEnemy(state, round, {
      attack: attack + combo * (effects.comboDamage ?? 0) + slips * 10 + silk * 12 +
        (flame ? 5 : 0) + (weakPoint ? R.weaknessDamage : 0) +
        (fortune ? R.fortuneDamage : 0) + (engraving?.attack ?? 0),
      shield: shield + (weakPoint ? R.weaknessShield : 0) + (fortune ? R.fortuneShield : 0) +
        round.thread + (engraving?.shield ?? 0) + Number(flame),
      multiplier: frenzy ? (175 + (preAttackErosion - 75) * 0.8) / 100 : 1,
      executeBonus: effects.erosionExecute ? Math.floor(preAttackErosion / 4) : effects.executeBonus, multiHitCount,
      shredShell: effects.shredShell || heroId === "谢霜序" || heroId === "温绫", deviceDamage: effects.deviceDamage,
    }, "card", { ...details, weakPoint, fortune, threaded });
    if (reflection && multiHitCount === 1 && damage >= reflection.threshold) {
      receiveDamage(state, reflection.damage, action, "reflection");
      state.events.push({ type: "reflection", damage: reflection.damage });
    }
    if (effects.detonate) detonateFrost(state, effects.shatter);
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
  const heal = (effects.heal ?? 0) + (frenzy ? 5 : 0);
  if (state.hp > 0) state.hp = clamp(state.hp + heal, R.maxHp);
  if (effects.teamCleanse) {
    for (const id of state.party) changeErosion(state, id, -effects.teamCleanse, action, cardId);
  }
  changeErosion(state, heroId, selfErosion, action, cardId);
  const refund = (effects.mp ?? 0) + (priorFrost > 0 ? effects.frostRefund ?? 0 : 0) +
    (preAttackErosion >= 75 && state.erosionByHero[heroId] < 75 ? effects.quellRefund ?? 0 : 0);
  const beforeMp = state.mp;
  gainMp(state, refund);
  state.combo = effects.consumeCombo ? 0 : combo + 1;
  return { block, heal, mpGain: state.mp - beforeMp, frostGain, combo, multiHitCount };
}

function resolveSeal(state, round, { heroId, seal }) {
  if (seal === null) return;
  const candidate = [...state.sealTrack, seal];
  const distinct = new Set(candidate).size;
  if (candidate.length < 3 || distinct === 2) {
    state.sealTrack = candidate.slice(-2);
    return;
  }
  state.sealTrack = [];
  if (distinct === 1) {
    const generatedCardId = FUSION_CARD_BY_SEAL[seal];
    state.fusedCards = [...state.fusedCards, { heroId, cardId: generatedCardId }].slice(-2);
    state.events.push({ type: "sealResonance", mode: "triple", seal, heroId, generatedCardId });
    return;
  }
  const partnerId = state.party.find(id => id !== heroId) ?? heroId;
  let damage = 0;
  let shieldDamage = 0;
  if (state.hp > 0 && state.enemyHp > 0) {
    const weakness = ENEMIES[state.enemyId].weaknesses.includes(HEROES[partnerId].weakness);
    const before = state.enemyShield;
    damage = attackEnemy(state, round, {
      attack: 12 + (weakness ? R.weaknessDamage : 0), shield: 1 + (weakness ? R.weaknessShield : 0),
    }, "trinityPursuit", { heroId: partnerId, weakPoint: weakness });
    shieldDamage = before - state.enemyShield;
  }
  gainMp(state, 3);
  round.discount = { heroId, amount: Math.max(round.discount?.amount ?? 0, 3) };
  state.events.push({ type: "sealResonance", mode: "trinity", heroId, partnerId, damage, shieldDamage, mp: 3, discount: 3 });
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

function interruptCharge(state, intent) {
  state.charged = false;
  if (state.enemyId === "platform") state.stunnedUntil = state.turn;
  state.events.push({ type: "intentInterrupted", intent: intent.name });
}

function respond(state, round, intent, action) {
  const enemy = ENEMIES[state.enemyId];
  const { type, name, focus } = intent;
  let { damage, erosion, shield = 0 } = intent;
  const charged = state.charged;
  state.charged = false;
  if (intent.interrupted) {
    state.events.push({ type: "intentInterrupted", intent: name });
    return;
  }
  if (round.trap) {
    const layers = round.trap;
    round.block += 10 * layers;
    const beforeMp = state.mp;
    gainMp(state, 3 * layers);
    attackEnemy(state, round, { attack: 18 * layers, shield: round.thread, shredShell: true },
      "silkCounter", { intent: name, layers, mp: state.mp - beforeMp });
  }
  if (type === "charge" && (round.trap || round.interruptCharge ||
      (state.enemyId === "platform" && round.shieldBreak >= 2))) {
    interruptCharge(state, intent);
    return;
  }
  if (state.enemyHp === 0 || round.broke || state.stunnedUntil === state.turn) return;

  state.charged = type === "charge";
  if (state.mimicTag === "shield") shield++;
  if (state.mimicTag === "erosion") erosion += 5;
  if (state.engraving === "断丝铭" && ENGRAVINGS.断丝铭.intents.includes(type)) {
    round.block += ENGRAVINGS.断丝铭.block;
  }
  const freeze = state.frozenUntil >= state.turn ? 0.5 : 1;
  const weak = round.weak ? 0.75 : 1;
  const hpDamage = Math.max(0, Math.floor(damage * freeze * weak) - round.block);
  const deviceFocus = type === "device" ? focus : null;
  if (type === "device") erosion = Math.floor(erosion * (1 - round.disarm));
  const spikeErosion = state.deviceHp > 0 && state.deviceMode === "erosion"
    ? Math.floor(10 * (1 - round.disarm)) : 0;
  state.events.push({ type: "enemyResponse", intent: name, damage: hpDamage, block: round.block, erosion, focus: deviceFocus,
    charged: type === "release" && charged, shield: state.withered ? 0 : shield });
  receiveDamage(state, hpDamage, action, name);
  enemyErosion(state, action, erosion, name, deviceFocus);
  if (spikeErosion) enemyErosion(state, action, spikeErosion, "引浊钉桩", focus);
  restoreShield(state, shield + (state.ruleLockActive ? enemy.lockedShieldRegen ?? 0 : 0));

  if (type === "device") {
    state.deviceHp = R.deviceMaxHp;
    state.deviceMode = name === "封妖铁索" ? "lock" : "erosion";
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
  const before = { hp: state.hp, mp: state.mp };
  round.block += block;
  const frostGain = addFrost(state, frost);
  if (state.hp > 0) state.hp = clamp(state.hp + heal, R.maxHp);
  gainMp(state, mp);
  const cleansed = cleanse ? Math.min(state.erosionByHero[cleanse.heroId], cleanse.amount) : 0;
  if (cleansed) changeErosion(state, cleanse.heroId, -cleansed, action, name);
  const outgoingDamage = Math.floor(damage * phaseMultiplier(state));
  if (damage && state.enemyHp > 0) hitEnemy(state, outgoingDamage);
  state.events.push({ type: "duoSynergy", name, block, frost: frostGain,
    heal: state.hp - before.hp, mp: state.mp - before.mp, damage: outgoingDamage, cleanse: cleansed });
}

function recordPlay(state, round, heroId, action) {
  round.played++;
  if (round.participants.has(heroId)) return false;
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

function snapshot(state) {
  const phase = state.phase ?? (state.enemyId === "high" && state.enemyHp <= state.enemyMaxHp * R.phaseTwoHpFraction ? 2 : 1);
  return {
    ...liveMechanics(state.enemyId, state.ruleLockActive), ...withoutLegacyDebuff(state),
    erosionByHero: { ...state.erosionByHero }, passionByHero: { ...state.passionByHero },
    strainedByHero: partyMap(HERO_ORDER, id => state.party.includes(id) && isStrained(state, id)),
    awakenedCardByHero: { ...partyMap(HERO_ORDER, () => null), ...state.awakenedCardByHero },
    sealTrack: [...(state.sealTrack ?? [])], fusedCards: [...(state.fusedCards ?? [])],
    mirrorUsedByHero: { ...state.mirrorUsedByHero }, unlockedSynergies: state.unlockedSynergies ?? [], phase, events: [],
  };
}

function pay(state, cost) {
  if (state.mp < cost) throw new RangeError("Not enough MP to play the turn");
  gainMp(state, -cost);
}

function playPlayerPhase(state, action, trace) {
  validateAction(state, action);
  const next = snapshot(state);
  const { tuning, slots = [] } = action;
  const openingFocus = getEnemyIntent(next).focus;
  trace.slots = Array(slots.length).fill(null);
  trace.cost = action.retreat ? R.retreatCost : 0;
  trace.tuningCost = 0;
  trace.synergy = false;
  const round = {
    firstAttack: true, block: 0, weak: false, trap: 0, disarm: 0, shieldBreak: 0,
    broke: false, interruptCharge: false, played: 0, participants: new Set(),
    thread: next.threadUntil >= next.turn ? 1 : 0,
    rituals: eligibleRituals(next, tuning), usedNames: new Set(), held: {}, discount: null,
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
  if (tuning && tuning.type !== "catalyze") {
    pay(next, R.tuningCost);
    trace.tuningCost = trace.cost = R.tuningCost;
    const { type: tuningType, heroId } = tuning;
    next.events.push({ type: "tuning", tuningType, heroId });
    if (tuningType === "inspire") {
      next.passionByHero[heroId] = Math.min(R.maxPassion, next.passionByHero[heroId] + 1);
    } else {
      changeErosion(next, heroId, -R.purifyErosion, action, "purify");
    }
  }
  if (action.violateTaboo) {
    const taboo = ENEMIES[next.enemyId].taboo;
    next.events.push({ type: "taboo", name: taboo.name, damage: taboo.damage });
    receiveDamage(next, taboo.damage, action, taboo.name);
    enemyErosion(next, action, taboo.erosion, taboo.name, taboo.target);
    if (taboo.restoreAll) restoreShield(next, next.enemyMaxShield);
  }

  for (const [index, choice] of slots.entries()) {
    if (choice == null) continue;
    const willPlay = next.hp > 0 && next.enemyHp > 0;
    const card = chooseCard(next, round, choice, index, tuning, willPlay);
    if (!willPlay) {
      if (card.effects.consumeFortune) round.held.luckySlip = 0;
      moveHand(next, round, card, willPlay);
      trace.slots[index] = { card };
      continue;
    }

    const cost = card.cost - card.discount + card.tuningExtraCost;
    pay(next, cost);
    trace.cost += cost;
    trace.tuningCost += card.tuningExtraCost;
    if (card.catalyzed) next.events.push({ type: "tuning", tuningType: "catalyze", slotIndex: index });
    next.events.push({ type: "cardCost", slotIndex: index, cost, discount: card.discount });
    const eventCount = next.events.length;
    const enemyHp = next.enemyHp;
    const effects = playCard(next, round, card, index, action);
    moveHand(next, round, card, willPlay);
    const beforeResonanceMp = next.mp;
    resolveSeal(next, round, card);
    effects.mpGain += next.mp - beforeResonanceMp;
    const events = next.events.slice(eventCount);
    const enemyHpLoss = enemyHp - next.enemyHp;
    const synergy = recordPlay(next, round, card.heroId, action);
    trace.synergy ||= synergy;
    trace.slots[index] = { card, effects, events, cost, enemyHpLoss, synergy };
  }
  return { next, round, openingFocus };
}

// A surviving result is ready for the next turn, including MP recovery and enemy opening effects.
function simulateTurn(state, action, trace) {
  const { next, round, openingFocus } = playPlayerPhase(state, action, trace);
  next.events.unshift({ type: "turnCost", cost: trace.cost });
  trace.mpAfterPlayerAction = next.mp;
  if (action.retreat) {
    trace.mpAfterResponse = next.mp;
    trace.block = 0;
    return finishBattle(next, "retreated");
  }
  if (next.hp > 0 && next.enemyHp > 0) {
    const intent = { ...getEnemyIntent(next), focus: openingFocus };
    if (!round.broke && next.stunnedUntil !== next.turn) {
      respond(next, round, intent, action);
    } else if (intent.type === "charge" && next.enemyId === "platform" && round.shieldBreak >= 2) {
      interruptCharge(next, intent);
    }
  }
  trace.mpAfterResponse = next.mp;
  trace.block = round.block;
  if (next.hp === 0) return finishBattle(next, "lost");
  if (next.enemyHp === 0) return finishBattle(next, "won");

  next.turn++;
  next.combo = 0;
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
    next.shadowShell = R.shadowShellLayers;
    next.events.push({ type: "shadowShell", layers: next.shadowShell });
  }
  if (next.enemyId === "mirror") next.mimicTag = next.turn % 2 === 0 ? next.lastHighCostTag : null;
  if (next.stunnedUntil < next.turn - 1) next.stunnedUntil = 0;
  return next;
}

function detachSetup(result) {
  // Returning a new snapshot must not share mutable setup data.
  result.party = [...result.party];
  result.favorByHero = { ...result.favorByHero };
  result.unlockedSynergies = [...result.unlockedSynergies];
  result.fusedCards = result.fusedCards.map(entry => ({ ...entry }));
  if (result.deckByHero) {
    result.deckByHero = partyMap(Object.keys(result.deckByHero), id => [...result.deckByHero[id]]);
  }
  return result;
}

export function resolveTurn(state, action = {}) {
  return detachSetup(simulateTurn(state, action, {}));
}

// Damage is the resolved hit total, including fixed damage and overkill.

function outgoingEffects(events) {
  let damage = 0;
  let shieldBreak = 0;
  let frostDamage = 0;
  let willBreakShield = false;
  for (const event of events) {
    if (["card", "pursuit", "frostBurst", "silkCounter", "duoSynergy", "trinityPursuit"].includes(event.type)) {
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
  const { cardId, heroId, name, kind, category, emblem, tagLine, effects, catalyzed, discount, seal } = card;
  const effectiveStars = card.stars;
  const stars = catalyzed ? 1 : effectiveStars;
  const baseEffects = catalyzed ? regularCard(heroId, cardId).ranks[0] : effects;
  const baseAttack = baseEffects.attack;
  const { damage, shieldBreak, frostDamage, willBreakShield } = outgoingEffects(events);
  const isWeaknessHit = events.some(event => event.type === "card" && event.weakPoint);
  const pursuitHit = events.find(event => event.type === "pursuit");
  const resonance = events.find(event => event.type === "sealResonance");
  const willTriggerResonance = resonance?.mode === "triple"
    ? { mode: "triple", seal: resonance.seal, generatedCardId: resonance.generatedCardId }
    : resonance ? { mode: "trinity" } : null;
  const tuningExtraCost = played ? card.tuningExtraCost : 0;
  const badges = [];
  if (catalyzed) badges.push(`催化合星 +${R.tuningCost}灵`);
  if (played && discount) badges.push(`接力减免 ${discount}灵`);
  if (isWeaknessHit) badges.push(`弱点 +${R.weaknessDamage}伤/+${R.weaknessShield}盾`);
  if (pursuitHit) badges.push("双尾追击");
  if (willBreakShield) badges.push("预计破防");
  if (frostDamage) badges.push(`引爆寒霜 ${frostDamage}伤`);
  if (events.some(event => event.type === "freeze")) badges.push("冻结");
  if (events.some(event => event.type === "deviceBroken")) badges.push("器械击破");
  if (synergy) badges.push(`协力 +${R.synergyMp}灵`);
  if (card.fusion || resonance?.mode === "triple") badges.push("三印合星");
  if (resonance?.mode === "trinity") badges.push("三才协力");
  if (card.corrupted) badges.push("浊念蚀牌");
  if (card.awakened || events.some(event => event.type === "mirrorEpiphany")) badges.push("明镜灵光");
  if (!played) badges.push("战斗提前结束");

  const preview = {
    cardId, heroId, name, stars, kind, category, emblem, tagLine, effectiveStars,
    seal, willTriggerResonance,
    isFusion: Boolean(card.fusion), isCorrupted: Boolean(card.corrupted), isAwakened: Boolean(card.awakened),
    cardCost: card.cost, discount: played ? discount : 0, tuningExtraCost, effectiveCost: cost,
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
  playPlayerPhase(state, { ...emergency, slots, tuning: prefixTuning(tuning, slots.length) }, trace);
  return cardPreview(trace.slots[slotIndex]);
}

export function previewTurnOutcome(state, action = {}) {
  const trace = {};
  let result;
  try {
    result = detachSetup(simulateTurn(state, action, trace));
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
    totalDamage: damage, enemyHpLoss: state.enemyHp - result.enemyHp, totalShieldBreak: shieldBreak,
    projectedEnemyHp: result.enemyHp, projectedEnemyShield: result.enemyShield,
    projectedSealTrack: result.sealTrack, projectedFusedCards: result.fusedCards,
    willBreakShield, willDefeatEnemy: result.status === "won", willTriggerSynergy: trace.synergy,
    totalBlock: trace.block, projectedPlayerHpAfter: result.hp,
    perSlot: trace.slots.map(slot => slot && cardPreview(slot)),
    promptText: tacticalPrompt(state, action, trace), result,
  };
}

export function formatCompactCombatTag(state) {
  if (state.status !== "active") return "态：非战斗";
  const tags = [];
  if (state.fortuneUntil >= state.turn) tags.push("福运");
  if (state.frost) tags.push(`寒霜×${state.frost}`);
  if (state.frozenUntil >= state.turn) tags.push("冻结");
  if (state.frozenBurst) tags.push("冻裂待引爆");
  if (state.threadUntil >= state.turn) tags.push("丝线");
  if (state.exposedUntil >= state.turn) {
    const rounds = state.exposedUntil - state.turn + 1;
    tags.push(rounds > 1 ? `易伤×${rounds}` : "易伤");
  }
  if (state.shieldReturnTurn > state.turn) {
    tags.push(`破防${state.shieldReturnTurn - state.turn}轮后回满盾`);
  }
  if (state.charged) tags.push("蓄力");
  if (state.shadowShell) tags.push(`影壳×${state.shadowShell}`);
  if (state.flowerMist) tags.push("花雾");
  if (state.withered) tags.push("凋萎");
  if (state.enemyId === "platform" && getEnemyIntent(state)?.interrupted) tags.push("释放被打断");
  if (state.mimicTag) tags.push(state.mimicTag === "shield" ? "拟态回盾" : "拟态侵蚀");
  if (state.lastHighCostTag) tags.push(state.lastHighCostTag === "shield" ? "镜记回盾" : "镜记侵蚀");
  if (state.deviceHp) {
    tags.push(`${state.deviceMode === "lock" ? "封妖铁索" : "引浊钉桩"}×${state.deviceHp}`);
    if (state.deviceLockedCard) tags.push(`封牌 ${state.deviceLockedCard}`);
  }
  if (state.phase === 2) tags.push("二阶段");
  if (state.sealTrack?.length) tags.push(`灵印 ${state.sealTrack.map(seal => SEAL_LABELS[seal]).join("")}`);
  for (const { heroId, cardId } of state.fusedCards ?? []) tags.push(`合星 ${heroId}:${cardId}`);
  for (const id of HERO_ORDER.filter(id => state.party.includes(id))) {
    if (state.erosionByHero[id] >= R.erosionWarning) tags.push(`${id}逼近临界`);
    if (state.mirrorUsedByHero[id]) tags.push(`${id}明镜已用`);
    if (isStrained(state, id)) tags.push(`${id} 蚀化`);
    const awakened = state.awakenedCardByHero?.[id];
    if (awakened) tags.push(`${id} 灵光${awakened === AWAKENED_CARD_BY_HERO[id] ? "" : `:${awakened}`}`);
  }
  return `态：${tags.join("、") || "无"}`;
}

function tacticalPrompt(state, action, trace) {
  const lines = ["【本回合战术排轴】"];
  const { tuning } = action;
  if (tuning) {
    const { name, cost } = TUNING_ACTIONS[tuning.type];
    const card = trace.slots[tuning.slotIndex]?.card;
    const target = card ? `${card.heroId} · ${card.name}（升格 2★）` : tuning.heroId;
    lines.push(`- 守境律调（${cost}灵）：${name} → ${target}`);
  }
  for (let index = 0; index < R.slots; index++) {
    const slot = trace.slots[index];
    if (!slot) {
      lines.push(`- 第 ${index + 1} 张：空`);
      continue;
    }
    const { heroId, name, kind, fusion, awakened, catalyzed } = slot.card;
    const prefix = kind === "ritual" ? "[真名仪式] " : fusion ? "[2★特技] "
      : kind === "ephemeral" ? "[临时牌] " : awakened ? "[2★灵光] " : catalyzed ? "[2★催化] " : "";
    const cost = slot.effects ? `${slot.cost}灵${catalyzed ? "，含律调" : ""}` : "提前结束，未出牌";
    const hints = cardPreview(slot).badges.filter(badge => badge !== "战斗提前结束");
    lines.push(`- 第 ${index + 1} 张（${cost}）：${prefix}${heroId} · ${name}${hints.length ? `（${hints.join("；")}）` : ""}`);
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
  lines.push("请按 V6.2 守境战法，依出牌顺序支付灵力、结算灵印、临时牌和回灵，再结算敌方意图和 MVU 变量。");
  return lines.join("\n");
}

export function compileTacticalPrompt(state, action = {}) {
  const trace = {};
  playPlayerPhase(state, action, trace);
  return tacticalPrompt(state, action, trace);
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


function scoreTurn(before, after) {
  if (after.status === "lost") return -10000 + after.hp;
  if (after.status === "won") return 10000 + after.hp + after.mp / 10 + after.charmCount;
  const damage = before.enemyHp - after.enemyHp;
  const defense = after.hp - before.hp;
  const hpWeight = 1.45 + Math.max(0, 80 - before.hp) / 21;
  let score = damage + defense * hpWeight + (before.enemyShield - after.enemyShield) * 4;
  score += after.mp * 0.8 + Math.min(after.mp, 17) * 1.25 + after.frost * 3;
  score += (after.fortuneUntil ? 7 : 0) + (after.exposedUntil ? 8 : 0);
  score += (after.charmCount - before.charmCount) * 28 + (before.deviceHp - after.deviceHp) * 6;
  for (const id of after.party) {
    const passion = after.passionByHero[id];
    const erosion = after.erosionByHero[id];
    score += passion * 2.2 + (passion === R.maxPassion ? 7 : 0);
    score -= Math.max(0, erosion - (id === "江晚照" ? 86 : 62)) * 0.8;
    if (id === "江晚照" && erosion >= 50 && erosion < 90) score += erosion >= 75 ? 13 : 7;
    if (after.mirrorUsedByHero[id] && !before.mirrorUsedByHero[id]) score -= 10;
  }
  return score;
}

function pickAiTurn(state, emergency) {
  const beamWidth = 15;
  let best;
  function evaluate(action, layer) {
    let result;
    try {
      result = simulateTurn(state, action, {});
    } catch (error) {
      if (error instanceof RangeError && error.message === "Not enough MP to play the turn") return;
      throw error;
    }
    const score = scoreTurn(state, result);
    const entry = { action, result, score };
    if (!best || score > best.score) best = entry;
    layer.push(entry);
  }
  let layer = [];
  evaluate({ ...emergency, slots: [] }, layer);
  for (const heroId of state.party) {
    if (state.passionByHero[heroId] === R.maxPassion - 1) {
      evaluate({ ...emergency, slots: [], tuning: { type: "inspire", heroId } }, layer);
    }
    if (state.erosionByHero[heroId] >= (heroId === "江晚照" ? 83 : 36)) {
      evaluate({ ...emergency, slots: [], tuning: { type: "purify", heroId } }, layer);
    }
  }
  for (let depth = 0; depth < R.slots && layer.length; depth++) {
    const nextLayer = [];
    for (const { action } of layer) {
      const { slots, tuning } = action;
      for (const card of getAvailableCards(state, { ...action, priorSlots: slots })) {
        const choice = { heroId: card.heroId, cardId: card.cardId };
        const nextSlots = [...slots, choice];
        evaluate({ ...action, slots: nextSlots }, nextLayer);
        if (!tuning && card.kind === "normal" && card.stars === 1) {
          evaluate({ ...action, slots: nextSlots, tuning: { type: "catalyze", slotIndex: depth } }, nextLayer);
        }
      }
    }
    layer = nextLayer.sort((a, b) => b.score - a.score).slice(0, beamWidth);
  }
  return { action: best.action, result: detachSetup(best.result) };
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
    const { action, result } = pickAiTurn(state, emergency);
    history.push({ turn: state.turn, action, state: result });
    state = result;
  }
  return { won: state.status === "won", turns: history.length, state, history };
}
