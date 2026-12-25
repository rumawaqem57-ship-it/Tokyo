import { ENEMIES, ENEMY_PROFILES, HEROES, UNLOCK_CATALOG } from '../battle/combat-engine.generated.mjs';
import type { EnemyId } from '../battle/combat-engine.d.ts';
import { HERO_IDS, type HeroId } from '../playback/characters.ts';
import { normalizeThreatClass, type StatData } from './mvuState.ts';

export const COMMISSION_CATEGORIES = { anomaly: '怪谈调查', patrol: '巡夜讨伐', urgent: '紧急预警' } as const;
export type CommissionCategory = keyof typeof COMMISSION_CATEGORIES;
export type CommissionFilter = 'all' | CommissionCategory;

export interface CommissionItem {
  id: string;
  code: string;
  title: string;
  category: CommissionCategory;
  tier: StatData['世界']['当前委托']['怪异阶级'];
  client: string;
  locationPath: string;
  locationLabel: string;
  phase: '昼' | '夜';
  rewardText: string;
  drops: readonly string[];
  summary: string;
  ruleLockNeeded: boolean;
  tabooTip: string;
  weaknesses: readonly string[];
  enemyId?: EnemyId;
  recommendedParty: readonly HeroId[];
  tiltDeg: number;
  isCustomLive?: boolean;
}

type StandardCommission = Omit<CommissionItem, 'code' | 'tier' | 'phase' | 'enemyId' | 'weaknesses' | 'ruleLockNeeded'> & { id: EnemyId };

const STANDARD_COMMISSIONS: readonly StandardCommission[] = [
  {
    id: 'flower', title: '城西老街的白桔梗', category: 'anomaly', client: '谢霜序转交',
    locationPath: '界境裂痕/白桔梗花境', locationLabel: '商店街 · 城西旧花店', rewardText: '¥1,800 ~ 2,200',
    drops: ['残存古名墨晶', '净魂灵材'], recommendedParty: ['林栖', '谢霜序'], tiltDeg: -1.1,
    summary: '老街尽头锈死三年的旧花店入夜渗出脱墨错页气、亮灯摆满白桔梗，误入者时间感遭篡改，醒来只剩指缝花泥。',
    tabooTip: '未三考破锁前切忌乱砍花海或火烧橱窗，需查清旧器邮筒信盒、旧典与花房母株唱名破锁。',
  },
  {
    id: 'platform', title: '午夜 23:45 的第 4 站台', category: 'anomaly', client: '南区车站夜班值守',
    locationPath: '界境裂痕/第四站台', locationLabel: '车站 · 末班车厢', rewardText: '¥2,000 ~ 2,400',
    drops: ['残存古名墨晶', '高纯古名墨核'], recommendedParty: ['温绫', '江晚照'], tiltDeg: 0.8,
    summary: '南区电车站每逢 23:45 驶入已被撤销编号的空绿皮电车，尾节车厢会滑入失真广播逐一点名的脱墨错页站台。',
    tabooTip: '听到失真广播点名或背后拍肩时严禁回头应答；蓄力回合削盾或布丝阵可打断。',
  },
  {
    id: 'mirror', title: '旧廊镜中替身', category: 'anomaly', client: '老商厦物业匿名函',
    locationPath: '界境裂痕/镜廊回廊', locationLabel: '公寓暗巷 · 复古回廊', rewardText: '¥2,200 ~ 2,500',
    drops: ['净魂灵材', '高纯古名墨核'], recommendedParty: ['林栖', '姜眠'], tiltDeg: -0.6,
    summary: '入夜后潮湿外廊被冷雾拉伸为半蒙白布穿衣镜回廊，裂纹镜中倒影慢半拍微笑，企图剥走凝视者名姓取而代之。',
    tabooTip: '未三考认准真镜前严禁砸碎假镜；单段重击易遭折射，多段连击更稳。',
  },
  {
    id: 'street', title: '夜巷食影秽鬼清剿', category: 'patrol', client: '老街街坊联名',
    locationPath: '商店街/雨夜旧巷', locationLabel: '商店街 · 路灯盲区', rewardText: '¥600 ~ 1,000',
    drops: ['微光墨晶'], recommendedParty: ['谢霜序', '姜眠'], tiltDeg: 1.2,
    summary: '近期路灯频闪盲区频现脱墨碎影拉长独行人影子、模仿湿脚步声，街坊夜间不敢独自归家。',
    tabooTip: '无核心规则锁，每 3 轮生出影壳，多段连击、极寒或丝缚可迅速清壳。',
  },
  {
    id: 'high', title: '北郊旧神社·狂化恶妖镇压', category: 'patrol', client: '稽名署协查',
    locationPath: '旧神社/深处鸟居', locationLabel: '旧神社 · 深处鸟居', rewardText: '¥4,000+',
    drops: ['高纯古名墨核', '守境古铭文碎片'], recommendedParty: ['谢霜序', '江晚照'], tiltDeg: -0.9,
    summary: '北郊旧神社裂隙附近的百年古异因正名脱墨且遭篡录会私打覆名铁桩而狂化，散发强烈乱墨低语压迫。',
    tabooTip: '未明核心前勿盲目强拔覆名铁桩；半血后震裂护甲进入二阶段狂蚀。',
  },
  {
    id: 'hunter', title: '篡录会·执剪猎手拦截', category: 'urgent', client: '温绫 · 夜航书肆急报',
    locationPath: '废弃疗养院/外围暗道', locationLabel: '废弃疗养院 · 外围暗道', rewardText: '¥2,500 ~ 3,500',
    drops: ['篡录会剪名密件', '高阶朱砂拓符'], recommendedParty: ['温绫', '姜眠'], tiltDeg: 0.7,
    summary: '篡录会特种执剪执行组携封妖铁索与引浊钉桩潜入旧区，疑在追猎落单古灵并剪页掠夺真名。',
    tabooTip: '器械专盯当前侵蚀最高搭档，用影步破械或两次削盾拆毁即可令其失衡破防。',
  },
];

export const COMMISSIONS: readonly CommissionItem[] = STANDARD_COMMISSIONS.map((item, index) => ({
  ...item, code: 'NO.0' + (index + 1), phase: '夜', enemyId: item.id, tier: normalizeThreatClass(ENEMY_PROFILES[item.id].tier),
  weaknesses: ENEMIES[item.id].weaknesses, ruleLockNeeded: ENEMIES[item.id].ruleLock,
}));

const NAME_HINTS: Record<EnemyId, RegExp> = {
  flower: /白桔梗|花店/, platform: /站台|23[:：]45/, mirror: /镜/,
  street: /秽鬼|食影/, high: /神社|恶妖|狂化/, hunter: /篡录|执剪|陆鸢|猎手|灰烬|退魔/,
};

export function countCommissionsByCategory(items: readonly CommissionItem[]) {
  const counts = { all: items.length, anomaly: 0, patrol: 0, urgent: 0 };
  for (const item of items) counts[item.category]++;
  return counts;
}

export function filterCommissions(items: readonly CommissionItem[], {
  category, query, hideDone, completedIds,
}: {
  category: CommissionFilter;
  query: string;
  hideDone: boolean;
  completedIds: readonly string[];
}): CommissionItem[] {
  const keyword = query.trim().toLowerCase();
  const hiddenIds = hideDone ? new Set(completedIds) : undefined;
  return items.filter(item =>
    (category === 'all' || item.category === category) &&
    !hiddenIds?.has(item.id) &&
    (!keyword || [
      item.code, item.title, item.locationLabel, item.client, item.tier, ...item.weaknesses, ...item.drops,
    ].some(value => value.toLowerCase().includes(keyword))),
  );
}

export function analyzePartyTactics(item: CommissionItem, party: readonly HeroId[]) {
  const partyWeaknesses = new Set(party.map(id => HEROES[id].weakness));
  const coveredWeaknesses: string[] = [];
  const missingWeaknesses: string[] = [];
  for (const weakness of item.weaknesses) {
    (partyWeaknesses.has(weakness) ? coveredWeaknesses : missingWeaknesses).push(weakness);
  }

  const synergies = UNLOCK_CATALOG.duoSynergies
    .filter(combo => combo.party.every(id => party.includes(id)))
    .map(({ name, party, block, frost, damage, heal, mp, cleanse, mechanicSummary }) => ({
      name,
      party,
      summary: [
        block && `格挡+${block}`, frost && `寒霜+${frost}`, damage && `伤害+${damage}`,
        heal && `回复+${heal}`, mp && `灵力+${mp}`,
        cleanse && `${cleanse.heroId}侵蚀−${cleanse.amount}`, mechanicSummary,
      ].filter(Boolean).join(' · '),
    }));
  return { coveredWeaknesses, missingWeaknesses, allCovered: missingWeaknesses.length === 0, synergies };
}

interface UniPhoneBridge {
  openApp?: (id: string) => void;
}

function readUniPhoneBridge(host: Window): UniPhoneBridge | null {
  try {
    const bridge = (host as Window & { __twUniPhoneExt?: UniPhoneBridge }).__twUniPhoneExt;
    return typeof bridge?.openApp === 'function' ? bridge : null;
  } catch {
    return null;
  }
}

export function getUniPhoneBridge(): UniPhoneBridge | null {
  if (typeof window === 'undefined') return null;
  return readUniPhoneBridge(window) ?? readUniPhoneBridge(window.parent);
}

export function resolveBoardCommissions(statData: StatData): { items: CommissionItem[]; activeId: string | null } {
  const world = statData.世界;
  const quest = world.当前委托;
  const title = quest.名称.trim();
  const items = [...COMMISSIONS];
  if (!title || title === '无') return { items, activeId: null };
  const match = items.find(item => item.title === title) ?? items.find(item => item.enemyId && NAME_HINTS[item.enemyId].test(title));
  if (match) return { items, activeId: match.id };

  const weaknesses = [...new Set(HERO_IDS.map(id => HEROES[id].weakness))].filter(weakness =>
    quest.核心规则与弱点.includes(weakness) || (statData.战局.战斗中 && statData.战局.敌方弱点.includes(weakness)));
  const party = statData.战局.在场搭档.slice(0, 3);
  items.unshift({
    id: 'live-custom', code: 'LIVE', isCustomLive: true, title, tier: quest.怪异阶级,
    category: quest.怪异阶级 === '篡录会猎手' ? 'urgent' : /街头秽鬼|高位恶妖/.test(quest.怪异阶级) ? 'patrol' : 'anomaly',
    client: '委托人未注明', locationPath: world.当前地点, locationLabel: world.当前地点.split('/').join(' · '),
    phase: world.当前时间.includes('夜') ? '夜' : '昼', rewardText: '待确认', drops: [], summary: quest.表层要求,
    ruleLockNeeded: quest.规则锁状态 !== '无需破锁', tabooTip: quest.核心规则与弱点, weaknesses,
    recommendedParty: party.length ? party : HERO_IDS.slice(0, 1), tiltDeg: -0.7,
  });
  return { items, activeId: 'live-custom' };
}

export function buildAcceptCommissionPrompt(item: CommissionItem, party: readonly HeroId[], isContinuing: boolean): string {
  const partners = party.join('、');
  return isContinuing
    ? `我核对完暮川事务所委托栏上【${item.title}】的当前案卷记录，带着${partners}继续推进调查。`
    : `我从暮川事务所的委托栏上揭下【${item.title}】委托单，招呼${partners}一同整备出发，前往${item.locationLabel}展开调查。`;
}

export interface CommissionDispatchOptions {
  retryGeneration?: boolean;
}

export type CommissionDispatchResult =
  | { ok: true; demo?: boolean }
  | { ok: false; written: boolean; error: string };

export interface CommissionRetryState {
  commissionId: string;
  prompt: string;
  written: boolean;
  error: string;
}

/** 根据当前委托/编队生成的文本与上次失败记录，判断本次是否应走“仅重试生成”而不重复写入消息。 */
export function resolveCommissionDispatchMode(
  retry: CommissionRetryState | null,
  commissionId: string,
  prompt: string,
): 'commission' | 'retry-generation' {
  return retry && retry.written && retry.commissionId === commissionId && retry.prompt === prompt
    ? 'retry-generation'
    : 'commission';
}

export function formatCommissionFailure(result: { written: boolean; error: string }): string {
  return result.written
    ? `委托消息已写入酒馆，但 AI 生成失败：${result.error}`
    : `发送失败（尚未写入酒馆消息）：${result.error}`;
}

export async function runCommissionDispatch(deps: {
  available: boolean;
  isGenerating: boolean;
  item: CommissionItem;
  party: readonly HeroId[];
  active: boolean;
  retryGeneration?: boolean;
  acceptDemo: (item: CommissionItem, party: readonly HeroId[]) => void;
  send: (text: string, mode: 'commission' | 'retry-generation') => Promise<{ ok: true } | { ok: false; written: boolean; error: string }>;
  notify: (msg: string) => void;
}): Promise<CommissionDispatchResult> {
  const { available, isGenerating, item, party, active, retryGeneration, acceptDemo, send, notify } = deps;
  if (!available) {
    acceptDemo(item, party);
    notify(`已受托「${item.title}」（本地演示）`);
    return { ok: true, demo: true };
  }
  if (isGenerating) {
    const error = '请等待当前楼层生成完成';
    notify(error);
    return { ok: false, written: false, error };
  }
  const prompt = buildAcceptCommissionPrompt(item, party, active);
  const mode = retryGeneration ? 'retry-generation' : 'commission';
  const result = await send(prompt, mode);
  if (!result.ok) {
    notify(formatCommissionFailure(result));
    return result;
  }
  return { ok: true };
}
