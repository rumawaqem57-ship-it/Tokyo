import type { EnemyId } from '../battle/combat-engine';
import { sanitizePlayerName } from '../playerName.ts';
import type { StatData } from './mvuState.ts';

export type RegisterCaseId = 'flower' | 'platform' | 'mirror' | 'high';
export type RegisterVariantId = 'flower' | 'platform' | 'mirror' | 'high-ape' | 'high-miasma';
export type ExamKey = 'vessel' | 'lore' | 'taboo';
export type ResolutionBranchId = 'absolve' | 'sever';

export interface RegisterExam {
  readonly key: ExamKey;
  readonly label: string;
  readonly shortLabel: '器' | '典' | '讳';
  readonly action: string;
  readonly fact: string;
  readonly summaryHint: string;
  readonly mvuKeywords: readonly string[];
}

export interface ResolutionBranch {
  readonly id: ResolutionBranchId;
  readonly label: string;
  readonly actionLabel: string;
  readonly detail: string;
  readonly rewardHint: string;
}

interface RegisterCandidate {
  readonly name: string;
  readonly isTrue: boolean;
}

export interface RegisterVariant {
  readonly id: RegisterVariantId;
  readonly label: string;
  readonly subtitle: string;
  readonly trueName: string;
  readonly candidates: readonly [RegisterCandidate, RegisterCandidate, RegisterCandidate];
  readonly backlashName: string;
  readonly backlashEffect: string;
  readonly backlashDamage: 20 | 25 | 30;
  readonly backlashErosion: 15 | 20;
  readonly backlashExtraHero?: '江晚照';
  readonly backlashExtraErosion?: 20;
  readonly backlashRestoreShield?: true;
  readonly branches: readonly ResolutionBranch[];
}

export interface RegisterCase {
  readonly id: RegisterCaseId;
  readonly code: '卷壹' | '卷贰' | '卷叁' | '卷肆';
  readonly title: string;
  readonly enemyId: EnemyId;
  readonly locationHint: string;
  readonly sceneMatch: RegExp;
  readonly questMatch: RegExp;
  readonly enemyMatch: RegExp;
  readonly exams: readonly [RegisterExam, RegisterExam, RegisterExam];
  readonly variants: readonly [RegisterVariant, ...RegisterVariant[]];
}

const HIGH_RESOLUTION: ResolutionBranch = {
  id: 'sever',
  label: '强行破核线',
  actionLabel: '镇压收束',
  detail: '切断覆名铁桩抽墨锁力，可破盾镇压',
  rewardHint: '卸去规则锁后破盾镇压。',
};

export const REGISTER_CASE_BY_ID: Readonly<Record<RegisterCaseId, RegisterCase>> = {
  flower: {
    id: 'flower',
    code: '卷壹',
    title: '城西老街的旧花店',
    enemyId: 'flower',
    locationHint: '商店街/城西旧花店 → 界境裂痕/白桔梗花境',
    sceneMatch: /城西旧花店|旧花店|白桔梗花境/,
    questMatch: /城西老街的白桔梗|旧花店|白桔梗/,
    enemyMatch: /白桔梗|花灵|花境执念/,
    exams: [
      {
        key: 'vessel', label: '器·落墨双生载体', shortLabel: '器',
        action: '勘查花房地砖裂痕与街尾旧绿邮筒底座',
        fact: '玻璃花房中央根系扎入地缝的「母株白桔梗」，与街尾旧绿邮筒石阶缝里卡着的「生锈铁皮信盒」同源相连',
        summaryHint: '查看花房地砖与街尾邮筒底座，找出两处异样的联系。',
        mvuKeywords: ['母株白桔梗', '生锈铁皮信盒', '白桔梗母株'],
      },
      {
        key: 'lore', label: '典·被抹旧事', shortLabel: '典',
        action: '打开铁皮信盒核对旧街铺档案',
        fact: '旧花店老店主早年与远赴北郊修路的恋人约定“只要花店招牌还在、街尾邮筒收到回信就一直等下去”；后来店铺退租易名、街坊渐忘旧号，最后一封未寄出的告别信卡在邮筒石阶下，被脱墨潮汐浸成逼过客代写无收件人信签的伪箓',
        summaryHint: '翻查旧街铺的档案，问问街坊还记得哪些旧事。',
        mvuKeywords: ['远赴北郊修路', '店铺退租易名', '未寄出的告别信'],
      },
      {
        key: 'taboo', label: '讳·伪名死结', shortLabel: '讳',
        action: '比对无字信签与重显店招',
        fact: '伪箓最忌讳“旧店已改名、约定已成空”被现世点破，唯有替未寄旧信完成投递落款或斩断母株地脉方可破锁',
        summaryHint: '比对无字信签和店招，留意碰到哪些旧称时墨迹会变。',
        mvuKeywords: ['旧店已改名', '约定已成空', '投递落款', '斩断母株地脉'],
      },
    ],
    variants: [{
      id: 'flower', label: '白桔梗花灵', subtitle: '城西旧花店 · 白桔梗花境',
      trueName: '待归草',
      candidates: [
        { name: '泣露花妖', isTrue: false }, { name: '待归草', isTrue: true }, { name: '葬花怨妇', isTrue: false },
      ],
      backlashName: '荆棘反噬', backlashEffect: '无视格挡直扣 25 体力，全队侵蚀 +20，花灵回满 3 盾',
      backlashDamage: 25, backlashErosion: 20, backlashRestoreShield: true,
      branches: [
        { id: 'absolve', label: '解执超度线', actionLabel: '替花灵了却旧事', detail: '将未寄旧信郑重投入旧绿邮筒并留一束不凋白桔梗', rewardHint: '了却花灵执念，卸去规则锁。' },
        { id: 'sever', label: '强行破核线', actionLabel: '用削箓短刀切断错页联系', detail: '削箓短刀挑断花房母株与地底错页连接', rewardHint: '卸去规则锁。' },
      ],
    }],
  },
  platform: {
    id: 'platform',
    code: '卷贰',
    title: '午夜 23:45 的第 4 站台',
    enemyId: 'platform',
    locationHint: '车站/末班车厢 → 界境裂痕/第四站台',
    sceneMatch: /末班车厢|第\s*[四4４]\s*站台/,
    questMatch: /第\s*[四4４]\s*站台|末班(?:报站灵|车厢|车)|23[:：]45/,
    enemyMatch: /报站灵|巡轨执念|第\s*[四4４]\s*站台/,
    exams: [
      {
        key: 'vessel', label: '器·落墨载体', shortLabel: '器',
        action: '查验尾节车门上方与车顶阴影',
        fact: '落墨核心系指针停死在 23:45 的锈蚀旧站牌，以及连接车顶阴影的老旧报站广播铜线',
        summaryHint: '检查尾节车门上方，顺着车顶的异样继续找。',
        mvuKeywords: ['锈蚀旧站牌', '广播铜线', '指针停死在 23:45'],
      },
      {
        key: 'lore', label: '典·被抹旧事', shortLabel: '典',
        action: '探摸候车木长椅深缝与失物招领旧箱',
        fact: '一张写着旧站名的「泛黄纸质月票」是多年前南区旧线裁撤改名那晚，一名雨夜滞留乘客失联时遗落的。无人再记的旧站名与归家执念被南段河床脱墨潮汐拉成铁道伪箓',
        summaryHint: '搜查候车长椅和失物招领箱，看看末班车留下了什么。',
        mvuKeywords: ['泛黄纸质月票', '南区旧线裁撤', '雨夜滞留乘客'],
      },
      {
        key: 'taboo', label: '讳·伪名死结', shortLabel: '讳',
        action: '核对裁撤线路时刻表',
        fact: '伪箓困在已被新地图删去的午夜时刻表里，借失真女声广播点名偷走活人一笔现世名籍陪它等车；严禁回头应答',
        summaryHint: '拿裁撤前后的时刻表对照，留心报站时有什么不合常理。',
        mvuKeywords: ['午夜时刻表', '偷走活人一笔现世名籍', '裁撤线路时刻表'],
      },
    ],
    variants: [{
      id: 'platform', label: '末班报站灵', subtitle: '末班车厢 · 第四站台',
      trueName: '迷途津吏',
      candidates: [
        { name: '铁道缚地怨灵', isTrue: false }, { name: '夜行鬼列车长', isTrue: false }, { name: '迷途津吏', isTrue: true },
      ],
      backlashName: '规则点名', backlashEffect: '无视格挡直扣 30 体力，全队侵蚀 +20',
      backlashDamage: 30, backlashErosion: 20,
      branches: [
        { id: 'absolve', label: '解执超度线', actionLabel: '替报站灵走完末班路', detail: '将泛黄旧月票塞入出站口老检票机完成核销，广播清晰报出终点旧站名散去', rewardHint: '了却报站灵执念，卸去规则锁。' },
        { id: 'sever', label: '强行破核线', actionLabel: '用削箓短刀切断错页联系', detail: '削箓短刀挑断车顶主广播铜线销箓', rewardHint: '中止伪箓的播报，卸去规则锁。' },
      ],
    }],
  },
  mirror: {
    id: 'mirror',
    code: '卷叁',
    title: '公寓暗巷的裂纹旧穿衣镜',
    enemyId: 'mirror',
    locationHint: '江晚照的公寓/公寓暗巷 → 界境裂痕/镜廊回廊',
    sceneMatch: /公寓暗巷|镜廊(?:回廊)?|江晚照的公寓/,
    questMatch: /裂纹旧穿衣镜|公寓暗巷|镜廊|镜(?:中)?替身/,
    enemyMatch: /镜廊|镜中替身|映影执念/,
    exams: [
      {
        key: 'vessel', label: '器·落墨载体', shortLabel: '器',
        action: '甄别廊中十余面落地镜温差与吉凶气息',
        fact: '回廊尽头那面唯独没蒙白布、尚存微温的「裂纹旧穿衣镜」才是唯一真镜，其余两侧普通分身镜全系诱人误砸的假镜',
        summaryHint: '比较每面落地镜的温差与气息，记下和别处不同的地方。',
        mvuKeywords: ['尚存微温', '唯一真镜', '两侧普通分身镜'],
      },
      {
        key: 'lore', label: '典·被抹旧事', shortLabel: '典',
        action: '绕至真镜背面查验阴寒封泥',
        fact: '背板封泥下贴着一张写有昔年独居戏曲演员艺名的泛黄旧戏照；演员搬迁弃镜后，残存艺名被暗巷脱墨乱气蛀蚀成逐帧模仿过客的伪箓',
        summaryHint: '绕到镜子背面找旧痕，查查它原先放在哪里。',
        mvuKeywords: ['泛黄旧戏照', '独居戏曲演员', '演员搬迁弃镜'],
      },
      {
        key: 'taboo', label: '讳·伪名死结', shortLabel: '讳',
        action: '辨析慢半拍倒影与胡琴余响',
        fact: '伪箓最怕昔年艺名与容颜彻底失传，故意诱人砸碎两侧假镜造成名实混淆，趁机剥走活人名姓替身出巷',
        summaryHint: '留意倒影和余音之间的差别，看看它在引人做什么。',
        mvuKeywords: ['艺名与容颜彻底失传', '名实混淆', '剥走活人名姓'],
      },
    ],
    variants: [{
      id: 'mirror', label: '镜廊替身', subtitle: '公寓暗巷 · 镜廊回廊',
      trueName: '照影借面伶',
      candidates: [
        { name: '窃面水银鬼', isTrue: false }, { name: '照影借面伶', isTrue: true }, { name: '鬼楼双生怨影', isTrue: false },
      ],
      backlashName: '碎镜反噬', backlashEffect: '无视格挡直扣 20 体力，江晚照在场另使其侵蚀 +20',
      backlashDamage: 20, backlashErosion: 20, backlashExtraHero: '江晚照', backlashExtraErosion: 20,
      branches: [
        { id: 'absolve', label: '解执超度线', actionLabel: '安抚镜中人', detail: '取素白亚麻布轻柔覆上真镜镜面替其歇幕收戏', rewardHint: '了却镜中执念，卸去规则锁。' },
        { id: 'sever', label: '强行破核线', actionLabel: '用削箓短刀剥离落墨核心', detail: '削箓短刀挑碎真镜背板封死旧戏照的阴寒封泥', rewardHint: '拆开落墨封印，卸去规则锁。' },
      ],
    }],
  },
  high: {
    id: 'high',
    code: '卷肆',
    title: '禁足石室与疗养院外围的覆名大祟',
    enemyId: 'high',
    locationHint: '公园/旧神社 → 界境裂痕/深层裂隙；废弃疗养院/荒废大厅及外围',
    sceneMatch: /旧神社|深层裂隙|禁足石室|疗养院/,
    questMatch: /覆名大祟|禁足石室|旧神社|深层裂隙|疗养院|鬼面猿|瘴兽|狂化恶妖|高位恶妖/,
    enemyMatch: /鬼面猿|瘴兽|狂化恶妖|高位恶妖|高位狂化|覆名大祟/,
    exams: [
      {
        key: 'vessel', label: '器·人为落墨锁具', shortLabel: '器',
        action: '勘测乌铁凿痕与地脉折线',
        fact: '篡录会私下将刻满盲字符的乌铁「覆名铁桩」钉入古兽脊脉与裂隙节点，强行抽取残墨测试人造新箓',
        summaryHint: '查看乌铁凿痕的分布，沿着地脉折线追查。',
        mvuKeywords: ['钉入古兽脊脉', '刻满盲字符', '测试人造新箓'],
      },
      {
        key: 'lore', label: '典·失名狂化根源', shortLabel: '典',
        action: '拓印风化断碑残篆 / 核对疗养院涂黑旧档',
        fact: '盘踞此处的原本是上古焚录旧劫后沉眠山林的百年失名古异，因正名彻底脱墨又遭覆名铁桩刺脉抽墨，痛极异化为狂化灾厄大祟',
        summaryHint: '比对本地残碑或残档，追查古异从何而来。',
        mvuKeywords: ['百年失名古异', '焚录旧劫', '痛极异化'],
      },
      {
        key: 'taboo', label: '讳·伪名死结', shortLabel: '讳',
        action: '探查铁桩与灵核的逆流倒钩',
        fact: '覆名铁桩挂有灵脉倒钩，未唱破古兽原本职司真名前蛮力硬拔必受乱墨反噬；须先以残卷唱名卸去盲字锁力，方可断桩镇压',
        summaryHint: '观察异物和灵核之间的墨流，查明何时能动手。',
        mvuKeywords: ['灵脉倒钩', '原本职司真名', '卸去盲字锁力'],
      },
    ],
    variants: [
      {
        id: 'high-ape', label: '旧神社 · 鬼面猿', subtitle: '旧神社深层裂隙 · 鬼面猿',
        trueName: '断碑镇山兽',
        candidates: [
          { name: '食人山魈', isTrue: false }, { name: '断碑镇山兽', isTrue: true }, { name: '血怨古猿', isTrue: false },
        ],
        backlashName: '覆名铁桩反伤', backlashEffect: '无视格挡直扣 30 体力，全队侵蚀 +15',
        backlashDamage: 30, backlashErosion: 15, branches: [HIGH_RESOLUTION],
      },
      {
        id: 'high-miasma', label: '疗养院 · 吞名瘴兽', subtitle: '废弃疗养院外围 · 吞名瘴兽',
        trueName: '盲字瘴兽',
        candidates: [
          { name: '疫病尸魔', isTrue: false }, { name: '怨灵集合体', isTrue: false }, { name: '盲字瘴兽', isTrue: true },
        ],
        backlashName: '覆名铁桩反伤', backlashEffect: '无视格挡直扣 30 体力，全队侵蚀 +15',
        backlashDamage: 30, backlashErosion: 15, branches: [HIGH_RESOLUTION],
      },
    ],
  },
};

export const REGISTER_CASES = Object.values(REGISTER_CASE_BY_ID);

export interface RegisterCaseProgress {
  discovered?: boolean;
  inspected: Partial<Record<ExamKey, boolean>>;
  wrongNames: string[];
  solvedVariantId?: RegisterVariantId;
  solvedBranchId?: ResolutionBranchId;
  solvedAt?: string;
}

export type RegisterProgressStore = Partial<Record<RegisterCaseId, RegisterCaseProgress>>;
export const REGISTER_STORAGE_KEY = 'koi_register_progress_v1';
type RegisterStorage = Pick<Storage, 'getItem' | 'setItem'>;

function storageKey(scopeKey?: string): string {
  return scopeKey ? `${REGISTER_STORAGE_KEY}:${scopeKey}` : REGISTER_STORAGE_KEY;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function loadRegisterProgress(scopeKey?: string, storage?: RegisterStorage): RegisterProgressStore {
  try {
    const saved = (storage ?? globalThis.localStorage)?.getItem(storageKey(scopeKey));
    if (!saved) return {};
    const raw = asRecord(JSON.parse(saved));
    const store: RegisterProgressStore = {};
    for (const caseDef of REGISTER_CASES) {
      const entry = raw[caseDef.id];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const { discovered, inspected, wrongNames, solvedVariantId, solvedBranchId, solvedAt } = asRecord(entry);
      const savedExams = asRecord(inspected);
      const progress: RegisterCaseProgress = {
        ...(discovered === true ? { discovered: true } : {}),
        inspected: {},
        wrongNames: Array.isArray(wrongNames) ? wrongNames.filter((name): name is string => typeof name === 'string') : [],
      };
      for (const { key } of caseDef.exams) {
        const value = savedExams[key];
        if (typeof value === 'boolean') progress.inspected[key] = value;
      }
      const variant = caseDef.variants.find(item => item.id === solvedVariantId);
      if (variant) {
        progress.solvedVariantId = variant.id;
        const branch = variant.branches.find(item => item.id === solvedBranchId);
        if (branch) progress.solvedBranchId = branch.id;
        if (typeof solvedAt === 'string') progress.solvedAt = solvedAt;
      }
      store[caseDef.id] = progress;
    }
    return store;
  } catch {
    return {};
  }
}

export function saveRegisterProgress(store: RegisterProgressStore, scopeKey?: string, storage?: RegisterStorage): void {
  try {
    (storage ?? globalThis.localStorage)?.setItem(storageKey(scopeKey), JSON.stringify(store));
  } catch {
    // The caller can still use the in-memory progress with storage unavailable.
  }
}

export function markCaseDiscovered(store: RegisterProgressStore, caseId: RegisterCaseId): RegisterProgressStore {
  const progress = store[caseId];
  if (progress?.discovered) return store;
  return { ...store, [caseId]: { inspected: {}, wrongNames: [], ...progress, discovered: true } };
}

export function markExamInspected(store: RegisterProgressStore, caseId: RegisterCaseId, examKey: ExamKey): RegisterProgressStore {
  const progress = store[caseId] ?? { inspected: {}, wrongNames: [] };
  if (progress.inspected[examKey] && progress.discovered) return store;
  return { ...store, [caseId]: { ...progress, discovered: true, inspected: { ...progress.inspected, [examKey]: true } } };
}

export function markWrongChant(store: RegisterProgressStore, caseId: RegisterCaseId, name: string): RegisterProgressStore {
  const progress = store[caseId] ?? { inspected: {}, wrongNames: [] };
  if (progress.wrongNames.includes(name) && progress.discovered) return store;
  return {
    ...store,
    [caseId]: {
      ...progress,
      discovered: true,
      wrongNames: progress.wrongNames.includes(name) ? progress.wrongNames : [...progress.wrongNames, name],
    },
  };
}

export function markCaseSolved(
  store: RegisterProgressStore,
  caseId: RegisterCaseId,
  variantId: RegisterVariantId,
  branchId: ResolutionBranchId,
  solvedAt = new Date().toISOString(),
): RegisterProgressStore {
  const variant = REGISTER_CASE_BY_ID[caseId].variants.find(item => item.id === variantId);
  if (!variant?.branches.some(branch => branch.id === branchId)) return store;
  const progress = store[caseId] ?? { inspected: {}, wrongNames: [] };
  if (progress.solvedVariantId === variantId && progress.solvedBranchId === branchId && progress.solvedAt && progress.discovered) return store;
  return { ...store, [caseId]: { ...progress, discovered: true, solvedVariantId: variantId, solvedBranchId: branchId, solvedAt } };
}

export function isRegisterCaseUnlocked(
  caseId: RegisterCaseId,
  context: Pick<ActiveRegisterContext, 'caseId' | 'isMatchedLive'>,
  progress: RegisterCaseProgress | undefined,
): boolean {
  if (context.isMatchedLive && context.caseId === caseId) return true;
  if (!progress) return false;
  return Boolean(
    progress.discovered
    || progress.solvedVariantId
    || progress.wrongNames.length > 0
    || Object.values(progress.inspected).some(Boolean),
  );
}

export function resolveUnlockedRegisterCaseIds(
  context: Pick<ActiveRegisterContext, 'caseId' | 'isMatchedLive'>,
  store: RegisterProgressStore,
): RegisterCaseId[] {
  return REGISTER_CASES
    .filter(item => isRegisterCaseUnlocked(item.id, context, store[item.id]))
    .map(item => item.id);
}

export interface ActiveRegisterContext {
  caseId: RegisterCaseId;
  variantId: RegisterVariantId;
  isMatchedLive: boolean;
  needsLockAlert: boolean;
}

export function resolveActiveRegisterContext(
  statData: StatData,
  options?: { scenePath?: string; enemyId?: EnemyId | null },
): ActiveRegisterContext {
  const { 当前地点: location, 当前委托: quest } = statData.世界;
  const { 战斗中: inCombat, 敌方名称: enemyName } = statData.战局;
  const scenePath = options?.scenePath ?? '';
  const enemyId = options?.enemyId;
  const battleName = inCombat || enemyId != null ? enemyName : '';
  const battleCase = enemyId != null
    ? REGISTER_CASES.find(item => item.enemyId === enemyId)
    : REGISTER_CASES.find(item => item.enemyMatch.test(battleName));
  const questCase = REGISTER_CASES.find(item => item.questMatch.test(quest.名称));
  const sceneCase = REGISTER_CASES.find(item => item.sceneMatch.test(location))
    ?? REGISTER_CASES.find(item => item.sceneMatch.test(scenePath));
  const matchedCase = battleCase ?? questCase ?? sceneCase;
  const caseDef = matchedCase ?? REGISTER_CASE_BY_ID.flower;
  const miasma = /疗养院|瘴兽/;
  const variantId = caseDef.id === 'high' && [battleName, location, scenePath].some(value => miasma.test(value))
    ? 'high-miasma'
    : caseDef.variants[0].id;
  const hasOpenLock = quest.规则锁状态 !== '已勘破' && quest.规则锁状态 !== '无需破锁';
  // A completed quest for a different case does not unlock the current battle's enemy.
  const hasDifferentBattleLock = battleCase != null && questCase != null && battleCase.id !== questCase.id;
  return {
    caseId: caseDef.id,
    variantId,
    isMatchedLive: matchedCase != null,
    needsLockAlert: matchedCase != null && (hasOpenLock || hasDifferentBattleLock),
  };
}

export function deriveCaseView(caseDef: RegisterCase, statData: StatData, progress: RegisterCaseProgress | undefined, isMatchedLive: boolean) {
  const quest = statData.世界.当前委托;
  const mvuUnlocked = isMatchedLive && quest.规则锁状态 === '已勘破';
  const mvuText = `${quest.核心规则与弱点}\n${quest.进度}`;
  const inspected: Record<ExamKey, boolean> = { vessel: false, lore: false, taboo: false };
  for (const exam of caseDef.exams) {
    inspected[exam.key] = progress?.inspected[exam.key] === true || mvuUnlocked
      || exam.mvuKeywords.some(keyword => mvuText.includes(keyword));
  }
  const inspectedCount = Object.values(inspected).filter(Boolean).length;
  return {
    inspected,
    inspectedCount,
    allInspected: inspectedCount === 3,
    isUnlocked: progress?.solvedVariantId != null || mvuUnlocked,
    wrongNames: progress?.wrongNames ?? [],
  };
}

export function buildInspectPrompt(caseDef: RegisterCase, examKey: ExamKey): string {
  const exam = caseDef.exams.find(entry => entry.key === examKey);
  if (!exam) throw new RangeError(`Unknown register exam: ${examKey}`);
  return `【残卷勘验结果】${exam.action}：查明${exam.fact}。（请同步更新 /世界/当前委托 对应线索进度；凑齐三考后将 /世界/当前委托/规则锁状态 设为 已勘破）`;
}

export function buildChantSuccessPrompt(_caseDef: RegisterCase, variant: RegisterVariant, branch: ResolutionBranch, playerName?: string): string {
  const who = sanitizePlayerName(playerName) || '<user>';
  return `【唱名破锁成功】${who}执削箓短刀唱破伪箓真名「${variant.trueName}」，并选择${branch.label}（${branch.detail}）破除核心规则锁！（请将 /世界/当前委托/规则锁状态 设为 已勘破，解除敌方最后 1 层护盾与 1 点生命锁死）`;
}

export function buildChantWrongPrompt(_caseDef: RegisterCase, variant: RegisterVariant, wrongName: string, playerName?: string): string {
  const who = sanitizePlayerName(playerName) || '<user>';
  return `【妄呼错名反噬】${who}误信流言呼出假名「${wrongName}」，触怒错页伪箓，当场触发${variant.backlashName}（${variant.backlashEffect}）！`;
}

export type ChantEvaluationResult =
  | { correct: true; variant: RegisterVariant; branch: ResolutionBranch; prompt: string }
  | {
    correct: false;
    variant: RegisterVariant;
    wrongName: string;
    prompt: string;
    backlash: {
      name: string;
      effect: string;
      damage: number;
      erosion: number;
      extraHero?: '江晚照';
      extraErosion?: number;
      restoreShield?: true;
    };
  };

export function evaluateChantAttempt(
  caseDef: RegisterCase,
  variantId: RegisterVariantId,
  candidateName: string,
  branchId: ResolutionBranchId,
  playerName?: string,
): ChantEvaluationResult {
  const variant = caseDef.variants.find(entry => entry.id === variantId);
  if (!variant) throw new RangeError(`Unknown register variant for ${caseDef.id}: ${variantId}`);
  if (candidateName === variant.trueName) {
    const branch = variant.branches.find(entry => entry.id === branchId);
    if (!branch) throw new RangeError(`Unknown resolution branch for ${variantId}: ${branchId}`);
    return { correct: true, variant, branch, prompt: buildChantSuccessPrompt(caseDef, variant, branch, playerName) };
  }
  return {
    correct: false,
    variant,
    wrongName: candidateName,
    prompt: buildChantWrongPrompt(caseDef, variant, candidateName, playerName),
    backlash: {
      name: variant.backlashName,
      effect: variant.backlashEffect,
      damage: variant.backlashDamage,
      erosion: variant.backlashErosion,
      ...(variant.backlashExtraHero && { extraHero: variant.backlashExtraHero, extraErosion: variant.backlashExtraErosion }),
      ...(variant.backlashRestoreShield && { restoreShield: true }),
    },
  };
}
