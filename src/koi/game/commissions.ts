import { ENEMIES, ENEMY_PROFILES, HEROES, UNLOCK_CATALOG } from '../battle/combat-engine.generated.mjs';
import type { EnemyId } from '../battle/combat-engine.d.ts';
import { HERO_IDS, type HeroId } from '../playback/characters.ts';
import { normalizeThreatClass, type StatData } from './mvuState.ts';

export const COMMISSION_CATEGORIES = { anomaly: '怪谈调查', patrol: '巡夜讨伐', urgent: '紧急预警', date: '约会邀约' } as const;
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

/** 约会委托不占 EnemyId，用单独结构体 */
interface DateCommission {
  id: string;
  title: string;
  client: string;
  locationPath: string;
  locationLabel: string;
  phase: '昼' | '夜';
  rewardText: string;
  summary: string;
  events: readonly [string, string, string]; // 三个随机事件池
  recommendedParty: readonly HeroId[];
  tiltDeg: number;
}

const DATE_COMMISSIONS: readonly DateCommission[] = [
  {
    id: 'date_shuangxu',
    title: '谢霜序的旧神社踩点邀约',
    client: '谢霜序',
    locationPath: '公园/旧神社',
    locationLabel: '北郊 · 旧神社',
    phase: '昼',
    rewardText: '好感度 +15（已恋情 +10）',
    summary: '谢霜序以「踩点搜证」为名发出私人邀约——她在找一条裂隙潮汐的规律，但真正的原因只有你知道。',
    events: [
      '踩点时她在鸟居下发现了你落在路边的一张委托登记条，故意不吭声，看你翻了半天才敢回来捡。她嘴上说「顺手捡的」，走路却比平时快了一点。',
      '她在旧档案馆翻出一本缺页的地方志，非说是你案卷里缺的那本。两人对着泛黄的纸页坐了一下午，她忽然低声说了句「这里以前是座庙」。',
      '她约你在雨天的茶馆见面，给你看了一张没有写地址的纸条——上面只有一个模糊的地名轮廓，她说「这是我还没找到的东西」。',
    ],
    recommendedParty: ['谢霜序'],
    tiltDeg: -0.5,
  },
  {
    id: 'date_wenyang',
    title: '温绫的咖啡与拓片之约',
    client: '温绫',
    locationPath: '温绫的咖啡馆/吧台',
    locationLabel: '织语咖啡馆 · 吧台',
    phase: '昼',
    rewardText: '好感度 +15（已恋情 +10）',
    summary: '温绫以「书肆新到拓片需要鉴定」为名邀你到咖啡馆——她煮了新咖啡豆，顺便想听听你最近在查什么。',
    events: [
      '她请你品一杯刚烘好的浅烘豆，聊了一下午产地和处理法。散场时她把杯子推过来：「你尝出来的那个果酸调，我记下来了。」',
      '书肆来了一批旧拓片，她借机教你怎么看纸背的墨迹走向。你无意中说出一个地名，她的手指顿了一下，没接话，只是笑了笑。',
      '她带你去听地下乐队排练，散场时手里多了两张票根。她说：「下一场演出，你要是想来，我给你留前排。」',
    ],
    recommendedParty: ['温绫'],
    tiltDeg: 0.3,
  },
  {
    id: 'date_jiangmian',
    title: '姜眠的夜市与贝斯之约',
    client: '姜眠',
    locationPath: '商店街/街道',
    locationLabel: '商店街 · 夜市',
    phase: '夜',
    rewardText: '好感度 +15（已恋情 +10）',
    summary: '姜眠说「监控拍到你翻墙进花园」要挟你请客——其实只是想找个借口让你陪她逛夜市、吃炸鱿鱼。',
    events: [
      '她非要带你去尝刚出锅的炸鱿鱼，边吃边讲乐队下一场演出的事。你说「你讲这些我听不懂」，她把筷子一放：「那你看着我讲。」',
      '她说监控拍到你翻墙进花园，以此要挟你请客。你们一路吃到江边步道，她忽然说：「其实我翻墙进来过很多次，今天带你走正门。」',
      '夜跑带你绕了三条巷子，最后在你常去的那家书店门口停下。她喘着气说：「跑完了。现在陪我进去坐一会儿，就当你欠我的。」',
    ],
    recommendedParty: ['姜眠'],
    tiltDeg: 0.9,
  },
  {
    id: 'date_jiangwanzhao',
    title: '江晚照的档案馆之约',
    client: '江晚照',
    locationPath: '公园/步道',
    locationLabel: '城南 · 旧档案馆外的步道',
    phase: '昼',
    rewardText: '好感度 +15（已恋情 +10）',
    summary: '江晚照以「查一份 1970 年代地方志」为名约你在档案馆见面——她说那里有一批待销毁的旧志，或许对你有用。',
    events: [
      '她带你查一份 1970 年代的地方志，聊到一半忽然说起小时候的事——她说她小时候也住在老街，后来搬走了，再没回来过。',
      '她说整理旧物时翻出一张照片，问你认不认得照片上的人。照片里是个年轻女人，站在暮川事务所门口，背景是你现在看到的那扇门。',
      '雨天约在图书馆，各自看各自的书。散场时她说：「你看的是侦探小说，我看的是地方志。我们看的东西不一样，但坐在同一张桌子上。」',
    ],
    recommendedParty: ['江晚照'],
    tiltDeg: -0.8,
  },
];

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

export const COMMISSIONS: readonly CommissionItem[] = [
  ...STANDARD_COMMISSIONS.map((item, index) => ({
    ...item, code: 'NO.0' + (index + 1), phase: '夜' as const,
    enemyId: item.id, tier: normalizeThreatClass(ENEMY_PROFILES[item.id].tier),
    weaknesses: ENEMIES[item.id].weaknesses, ruleLockNeeded: ENEMIES[item.id].ruleLock,
  })),
  ...DATE_COMMISSIONS.map((item, index) => ({
    ...item,
    code: 'DATE.' + (index + 1),
    category: 'date' as const,
    tier: '未接触' as StatData['世界']['当前委托']['怪异阶级'],
    drops: [] as readonly string[],
    ruleLockNeeded: false,
    tabooTip: '',
    weaknesses: [] as readonly string[],
    enemyId: undefined as EnemyId | undefined,
    // 每次加载随机抽取三个约会事件之一展示给玩家
    summary: item.events[Math.floor(Math.random() * item.events.length)],
    isCustomLive: false as const,
  })),
];

const NAME_HINTS: Record<EnemyId, RegExp> = {
  flower: /白桔梗|花店/, platform: /站台|23[:：]45/, mirror: /镜/,
  street: /秽鬼|食影/, high: /神社|恶妖|狂化/, hunter: /篡录|执剪|陆鸢|猎手|灰烬|退魔/,
};

export function countCommissionsByCategory(items: readonly CommissionItem[]) {
  const counts = { all: items.length, anomaly: 0, patrol: 0, urgent: 0, date: 0 };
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
