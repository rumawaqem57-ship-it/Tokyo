import type { EnemyId } from '../battle/combat-engine';
import { sanitizePlayerName } from '../playerName.ts';
import type { StatData } from './mvuState.ts';

export type RegisterCaseId = 'flower' | 'platform' | 'mirror' | 'high';
export type RegisterVariantId = 'flower' | 'platform' | 'mirror' | 'high-ape' | 'high-miasma';
export type RegisterIntelPercent = 0 | 50 | 100;
export type ResolutionBranchId = 'absolve' | 'sever';

export interface ResolutionBranch {
  readonly id: ResolutionBranchId;
  readonly label: string;
  readonly actionLabel: string;
  readonly detail: string;
  readonly rewardHint: string;
}

export interface RegisterVariant {
  readonly id: RegisterVariantId;
  readonly label: string;
  readonly subtitle: string;
  readonly trueName: string;
  readonly trueNameNote: string;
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
  readonly leadHint: string;
  readonly midSummary: string;
  readonly fullSummary: string;
  /** Keywords are grouped by finding. Repeated mentions of one finding count once. */
  readonly mvuKeywords: readonly (readonly string[])[];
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
    leadHint: '问问老街坊花店闭门前的光景，再沿街看看夜里有哪些异样。',
    midSummary: '花房母株白桔梗与街尾邮筒石阶下的铁皮信盒同源。旧店主曾等一封从北郊寄回的信。',
    fullSummary: '店铺易名后，未寄出的告别信化成逼人代写无收件人信签的伪箓。把旧信投进绿邮筒并留一束白桔梗，或斩断母株与地底错页的连接，皆能破锁。',
    mvuKeywords: [
      ['母株白桔梗', '生锈铁皮信盒', '白桔梗母株'],
      ['远赴北郊修路', '店铺退租易名', '未寄出的告别信'],
      ['旧店已改名', '约定已成空', '投递落款', '斩断母株地脉'],
    ],
    variants: [{
      id: 'flower', label: '白桔梗花灵', subtitle: '城西旧花店 · 白桔梗花境',
      trueName: '待归草',
      trueNameNote: '守约待归的旧花店母株白桔梗',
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
    leadHint: '从末班车的尾厢查起，找夜班值守的人问问旧线路。',
    midSummary: '锈蚀旧站牌停在 23:45，连着车顶广播铜线。遗落的旧月票来自南区旧线裁撤当夜。',
    fullSummary: '雨夜失联乘客的归家执念被困在午夜时刻表里，借广播点名偷走活人名籍。切勿应答。用老检票机核销旧月票，或挑断车顶主广播铜线，即可破锁。',
    mvuKeywords: [
      ['锈蚀旧站牌', '广播铜线', '指针停死在 23:45'],
      ['泛黄纸质月票', '南区旧线裁撤', '雨夜滞留乘客'],
      ['午夜时刻表', '偷走活人一笔现世名籍', '裁撤线路时刻表'],
    ],
    variants: [{
      id: 'platform', label: '末班报站灵', subtitle: '末班车厢 · 第四站台',
      trueName: '迷途津吏',
      trueNameNote: '停在 23:45 旧时刻表的末班报站灵',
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
    leadHint: '沿暗巷外廊走一遍，比较镜面与脚步声有哪些异样。',
    midSummary: '回廊尽头未蒙布、尚存微温的裂纹穿衣镜才是真镜。背板封泥下压着曾住在这里的戏曲演员的旧戏照。',
    fullSummary: '旧戏照残存的艺名化成镜中替身，诱人砸碎假镜，好剥走活人名姓。以素白亚麻布覆住真镜，或挑碎背板封住旧戏照的阴寒封泥，即可破锁。',
    mvuKeywords: [
      ['尚存微温', '唯一真镜', '两侧普通分身镜'],
      ['泛黄旧戏照', '独居戏曲演员', '演员搬迁弃镜'],
      ['艺名与容颜彻底失传', '名实混淆', '剥走活人名姓'],
    ],
    variants: [{
      id: 'mirror', label: '镜廊替身', subtitle: '公寓暗巷 · 镜廊回廊',
      trueName: '照影借面伶',
      trueNameNote: '守着昔年旧戏照不肯散场的镜中伶影',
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
    leadHint: '留心现场新旧痕迹的区别，再查附近的残碑或旧档。',
    midSummary: '裂隙里有带盲字符的乌铁桩，桩痕与古兽伤处相合。当地残碑和旧档记载了早于本次异变的古异。',
    fullSummary: '上古焚录后沉眠的古异早已失名，又被篡录会用覆名铁桩刺脉抽墨，痛极狂化。铁桩倒钩锁住灵脉，须先唱出古异的职司真名卸锁，方可断桩镇压。',
    mvuKeywords: [
      ['钉入古兽脊脉', '刻满盲字符', '测试人造新箓'],
      ['百年失名古异', '焚录旧劫', '痛极异化'],
      ['灵脉倒钩', '原本职司真名', '卸去盲字锁力'],
    ],
    variants: [
      {
        id: 'high-ape', label: '旧神社 · 鬼面猿', subtitle: '旧神社深层裂隙 · 鬼面猿',
        trueName: '断碑镇山兽',
        trueNameNote: '被篡录会铁桩锁住灵脉的失名镇山古兽',
        branches: [HIGH_RESOLUTION],
      },
      {
        id: 'high-miasma', label: '疗养院 · 吞名瘴兽', subtitle: '废弃疗养院外围 · 吞名瘴兽',
        trueName: '盲字瘴兽',
        trueNameNote: '遭盲字铁桩抽墨异化的疗养院失名古异',
        branches: [HIGH_RESOLUTION],
      },
    ],
  },
};

export const REGISTER_CASES = Object.values(REGISTER_CASE_BY_ID);

export interface RegisterCaseProgress {
  discovered?: boolean;
  intelPercent?: RegisterIntelPercent;
  inspected?: Partial<Record<'vessel' | 'lore' | 'taboo', boolean>>;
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

function legacyIntelPercent(inspected: unknown): RegisterIntelPercent {
  const { vessel, lore, taboo } = asRecord(inspected);
  const legacyCount = [vessel, lore, taboo].filter(value => value === true).length;
  return legacyCount >= 3 ? 100 : legacyCount >= 1 ? 50 : 0;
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
      const { discovered, inspected, intelPercent, solvedVariantId, solvedBranchId, solvedAt } = asRecord(entry);
      const progress: RegisterCaseProgress = {};
      if (discovered === true) progress.discovered = true;
      if (intelPercent === 0 || intelPercent === 50 || intelPercent === 100) {
        progress.intelPercent = intelPercent;
      } else if (inspected != null) {
        progress.intelPercent = legacyIntelPercent(inspected);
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
  return { ...store, [caseId]: { ...progress, discovered: true } };
}

export function advanceLocalIntel(store: RegisterProgressStore, caseId: RegisterCaseId): RegisterProgressStore {
  const progress = store[caseId];
  const percent = progress?.intelPercent ?? legacyIntelPercent(progress?.inspected);
  if (progress?.solvedVariantId || percent === 100) return store;
  return { ...store, [caseId]: { ...progress, discovered: true, intelPercent: percent === 0 ? 50 : 100 } };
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
  const progress = store[caseId];
  if (progress?.solvedVariantId === variantId && progress.solvedBranchId === branchId && progress.solvedAt && progress.discovered) return store;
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
    || (progress.intelPercent ?? legacyIntelPercent(progress.inspected)) > 0,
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
  const isUnlocked = progress?.solvedVariantId != null || (isMatchedLive && quest.规则锁状态 === '已勘破');
  const localPercent = progress?.intelPercent ?? legacyIntelPercent(progress?.inspected);
  let mvuPercent: RegisterIntelPercent = 0;
  if (isMatchedLive) {
    const mvuText = `${quest.核心规则与弱点}\n${quest.进度}`;
    const matchedStages = caseDef.mvuKeywords.filter(keywords => keywords.some(keyword => mvuText.includes(keyword))).length;
    if (quest.规则锁状态 === '已勘破' || /查明(?:度)?\s*100%|线索齐备|真相已明|三考齐备|已查明全部/.test(mvuText) || matchedStages >= 2) {
      mvuPercent = 100;
    } else if (quest.规则锁状态 === '线索收集中' || matchedStages === 1) {
      mvuPercent = 50;
    }
  }
  const progressPercent = isUnlocked ? 100 : Math.max(localPercent, mvuPercent) as RegisterIntelPercent;
  return {
    progressPercent,
    isRevealed: progressPercent >= 100,
    isUnlocked,
    liveNote: isMatchedLive ? quest.进度.trim().replace(/\s+/g, ' ') : '',
  };
}

export function buildChantSuccessPrompt(_caseDef: RegisterCase, variant: RegisterVariant, branch: ResolutionBranch, playerName?: string): string {
  const who = sanitizePlayerName(playerName) || '<user>';
  return `【唱名破锁成功】${who}执削箓短刀唱破伪箓真名「${variant.trueName}」，并选择${branch.label}（${branch.detail}）破除核心规则锁！（请将 /世界/当前委托/规则锁状态 设为 已勘破，解除敌方最后 1 层护盾与 1 点生命锁死）`;
}

export interface UnlockResult {
  variant: RegisterVariant;
  branch: ResolutionBranch;
  prompt: string;
}

export function buildUnlockResult(
  caseDef: RegisterCase,
  variantId: RegisterVariantId,
  branchId: ResolutionBranchId,
  playerName?: string,
): UnlockResult {
  const variant = caseDef.variants.find(entry => entry.id === variantId);
  if (!variant) throw new RangeError(`Unknown register variant for ${caseDef.id}: ${variantId}`);
  const branch = variant.branches.find(entry => entry.id === branchId);
  if (!branch) throw new RangeError(`Unknown resolution branch for ${variantId}: ${branchId}`);
  return { variant, branch, prompt: buildChantSuccessPrompt(caseDef, variant, branch, playerName) };
}
