import { useEffect, useState } from 'react';
import { getTavernEvents, getTavernFn, getTavernGlobal } from './api.ts';
import { canonicalHero, HERO_IDS, type HeroId } from '../playback/characters.ts';
import { COMBAT_RULES } from '../battle/combat-engine.generated.mjs';
import { resolvePlayerMacro, sanitizePlayerName } from '../playerName.ts';

export const CONTRACT_STAGES = ['日常盟友', '血脉定契', '记忆共感', '生死共鸣'] as const;
const LOCK_STATES = ['无需破锁', '未勘破', '线索收集中', '已勘破'] as const;
const THREAT_CLASSES = ['未接触', '街头秽鬼', '规则怪谈', '高位恶妖', '灰烬退魔师', '已讨伐'] as const;

export interface LootItem {
  readonly 类型: string;
  readonly 数量: number;
  readonly 用途: string;
}

export interface HeroineState {
  readonly 好感度: number;
  readonly 契约阶段: typeof CONTRACT_STAGES[number];
  readonly 侵蚀度: number;
  readonly 激情: number;
  readonly 当前状态: string;
  readonly 共鸣战技: string;
}

export interface StatData {
  readonly 世界: Readonly<{
    当前时间: string;
    当前地点: string;
    事务所资金: number;
    当前委托: Readonly<{
      名称: string;
      表层要求: string;
      怪异阶级: typeof THREAT_CLASSES[number];
      规则锁状态: typeof LOCK_STATES[number];
      核心规则与弱点: string;
      进度: string;
    }>;
  }>;
  readonly 战局: Readonly<{
    战斗中: boolean;
    敌方名称: string;
    敌方生命: number;
    敌方最大生命: number;
    敌方护盾: number;
    敌方弱点: string;
    下回合意图: string;
    在场搭档: readonly HeroId[];
  }>;
  readonly 守境者: Readonly<{
    体力: number;
    灵力: number;
    守境武装: string;
    血脉共鸣: string;
    战利品与灵材: Readonly<Record<string, LootItem>>;
  }>;
  readonly 女主: Readonly<Record<HeroId, HeroineState>>;
}

// 初值来自《逢魔町》V4.4 card/mvu-init.json。
export const DEFAULT_STAT_DATA: StatData = {
  "世界": {
    "当前时间": "下午 14:15 · 昼",
    "当前地点": "暮川事务所/一楼事务所",
    "事务所资金": 1800,
    "当前委托": {
      "名称": "城西老街的白桔梗",
      "表层要求": "前往城西老街探查早该歇业却在傍晚垂下逢魔迷障、亮灯摆花的旧花店，查明执念源头并平息异变",
      "怪异阶级": "未接触",
      "规则锁状态": "未勘破",
      "核心规则与弱点": "尚未勘破（信封残留湿冷的花香与界境浊气，抽屉里的镇境短刀随之轻鸣；需先查清旧花店的执念载体与禁忌规则方可破锁）",
      "进度": "谢霜序刚携染有花境气息的浅牛皮委托信封与定金登门，邀<user>趁日落逢魔前同去查探"
    }
  },
  "战局": {
    "战斗中": false,
    "敌方名称": "无",
    "敌方生命": 0,
    "敌方最大生命": 0,
    "敌方护盾": 0,
    "敌方弱点": "无",
    "下回合意图": "非战斗状态",
    "在场搭档": [
      "林栖",
      "谢霜序"
    ]
  },
  "守境者": {
    "体力": 100,
    "灵力": 30,
    "守境武装": "镇境短刀·封鞘（牌槽外破锁与12灵划裂撤退工具；1格刻铭遗物位空置，可铭刻破冰刃/断丝铭/镇魂纹/回响铃/引灯匣）",
    "血脉共鸣": "人间净秽锚点（V7.0 守境构筑战法。共享体力和0～30灵力，每轮回12灵，最多出6张牌。常驻秘技每轮限用1次。普通牌与回合结束各减1敌动，迅速牌不扣敌动。搭档满5激情可共鸣真名仪式）",
    "战利品与灵材": {
      "守境旧护符": {
        "类型": "家传灵具",
        "数量": 1,
        "用途": "牌槽外应急：免除一次致命敌伤留1体，或将触及100侵蚀的搭档拉回65避免本次暴走"
      }
    }
  },
  "女主": {
    "林栖": {
      "好感度": 80,
      "契约阶段": "日常盟友",
      "侵蚀度": 5,
      "激情": 0,
      "当前状态": "家宅福运护持中 · 裹着针织开衫在一楼看家",
      "共鸣战技": "调查：家宅鉴物 ｜ 弱点：福运 ｜ 常态：金障护宅、暖茶回气（挂福运共鸣） ｜ 仪式：座敷福运·万邪不侵"
    },
    "谢霜序": {
      "好感度": 55,
      "契约阶段": "日常盟友",
      "侵蚀度": 20,
      "激情": 0,
      "当前状态": "神力残存35% · 携旧花店委托信登门",
      "共鸣战技": "调查：寒霜溯痕 ｜ 弱点：极寒 ｜ 常态：霜缚冰刺、凛风障壁（叠寒霜引爆） ｜ 仪式：凛冬神域·吹雪葬"
    },
    "温绫": {
      "好感度": 65,
      "契约阶段": "日常盟友",
      "侵蚀度": 10,
      "激情": 0,
      "当前状态": "街区蛛网哨戒中 · 隔壁织语咖啡馆营业",
      "共鸣战技": "调查：千丝听风 ｜ 弱点：丝缚 ｜ 常态：冷丝反制、破绽牵引（易伤+丝线） ｜ 仪式：络新妇·天罗缚魔阵"
    },
    "姜眠": {
      "好感度": 60,
      "契约阶段": "日常盟友",
      "侵蚀度": 5,
      "激情": 0,
      "当前状态": "双尾敛息 · 午后戴着耳机补觉偷懒中",
      "共鸣战技": "调查：夜猫巡踪 ｜ 弱点：极速 ｜ 常态：双尾疾抓（2槽追击）、影步破械 ｜ 仪式：百年猫又·双尾裂魂斩"
    },
    "江晚照": {
      "好感度": 45,
      "契约阶段": "日常盟友",
      "侵蚀度": 30,
      "激情": 0,
      "当前状态": "借守境气场压制鬼气 · 北窗书案修补旧书",
      "共鸣战技": "调查：执念共鸣 ｜ 弱点：破魔 ｜ 常态：赤鬼重劈、镇恶鬼威（高蚀增伤） ｜ 仪式：般若鬼面·破魔狂斩"
    }
  }
};

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function string(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function integer(value: unknown): number | undefined {
  const number = typeof value === 'string' && /^[+-]?\d+(?:\.\d+)?$/.test(value.trim()) ? Number(value) : value;
  return typeof number === 'number' && Number.isFinite(number) ? Math.trunc(number) : undefined;
}

function bounded(value: unknown, max: number, fallback: number): number {
  const number = integer(value);
  return number === undefined ? fallback : Math.min(max, Math.max(0, number));
}

function enumeration<T extends string>(value: unknown, choices: readonly T[], fallback: T): T {
  return choices.find(choice => choice === value) ?? fallback;
}

function boolean(value: unknown): boolean | undefined {
  if (value === true || value === 'true' || value === 1) return true;
  if (value === false || value === 'false' || value === 0) return false;
  return undefined;
}

function readParty(value: unknown): HeroId[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const party = value.flatMap(name => {
    const id = typeof name === 'string' ? canonicalHero(name.trim()) : undefined;
    return id ? [id] : [];
  });
  return [...new Set(party)].slice(0, 3);
}

function readLoot(value: unknown): StatData['守境者']['战利品与灵材'] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return DEFAULT_STAT_DATA.守境者.战利品与灵材;
  return Object.fromEntries(Object.entries(record(value)).flatMap(([name, payload]) => {
    const item = record(payload);
    if (!Object.keys(item).length) return [];
    const count = bounded(item.数量, Number.MAX_SAFE_INTEGER, 1);
    return count > 0 ? [[name, { 类型: string(item.类型, '灵材'), 数量: count, 用途: string(item.用途, '用途未记录') }]] : [];
  }));
}

export interface MvuSnapshot {
  readonly statData: StatData;
  readonly checked: boolean;
  readonly ready: boolean;
  readonly battleSignal: boolean | undefined;
  readonly canPlan: boolean;
}

export function normalizeStatData(value: unknown): MvuSnapshot {
  const data = record(value);
  const world = record(data.世界);
  const quest = record(world.当前委托);
  const battle = record(data.战局);
  const hunter = record(data.守境者);
  const heroes = record(data.女主);
  const initial = DEFAULT_STAT_DATA;
  const initialQuest = initial.世界.当前委托;
  const initialBattle = initial.战局;
  const initialHunter = initial.守境者;
  const battleSignal = boolean(battle.战斗中);
  const party = readParty(battle.在场搭档);
  const statData: StatData = {
    世界: {
      当前时间: string(world.当前时间, initial.世界.当前时间),
      当前地点: string(world.当前地点, initial.世界.当前地点),
      事务所资金: bounded(world.事务所资金, 9_999_999, initial.世界.事务所资金),
      当前委托: {
        名称: string(quest.名称, initialQuest.名称),
        表层要求: string(quest.表层要求, initialQuest.表层要求),
        怪异阶级: enumeration(quest.怪异阶级, THREAT_CLASSES, initialQuest.怪异阶级),
        规则锁状态: enumeration(quest.规则锁状态, LOCK_STATES, initialQuest.规则锁状态),
        核心规则与弱点: string(quest.核心规则与弱点, initialQuest.核心规则与弱点),
        进度: string(quest.进度, initialQuest.进度),
      },
    },
    战局: {
      战斗中: battleSignal ?? initialBattle.战斗中,
      敌方名称: string(battle.敌方名称, initialBattle.敌方名称),
      敌方生命: bounded(battle.敌方生命, 9999, initialBattle.敌方生命),
      敌方最大生命: bounded(battle.敌方最大生命, 9999, initialBattle.敌方最大生命),
      敌方护盾: bounded(battle.敌方护盾, 20, initialBattle.敌方护盾),
      敌方弱点: string(battle.敌方弱点, initialBattle.敌方弱点),
      下回合意图: string(battle.下回合意图, initialBattle.下回合意图),
      在场搭档: party ?? initialBattle.在场搭档,
    },
    守境者: {
      体力: bounded(hunter.体力, COMBAT_RULES.maxHp, initialHunter.体力),
      灵力: bounded(hunter.灵力, COMBAT_RULES.maxMp, initialHunter.灵力),
      守境武装: string(hunter.守境武装, initialHunter.守境武装),
      血脉共鸣: string(hunter.血脉共鸣, initialHunter.血脉共鸣),
      战利品与灵材: readLoot(hunter.战利品与灵材),
    },
    女主: Object.fromEntries(HERO_IDS.map(id => {
      const hero = record(heroes[id]);
      const defaults = initial.女主[id];
      return [id, {
        好感度: bounded(hero.好感度, 100, defaults.好感度),
        契约阶段: enumeration(hero.契约阶段, CONTRACT_STAGES, defaults.契约阶段),
        侵蚀度: bounded(hero.侵蚀度, COMBAT_RULES.criticalErosion, defaults.侵蚀度),
        激情: bounded(hero.激情, COMBAT_RULES.maxPassion, defaults.激情),
        当前状态: string(hero.当前状态, defaults.当前状态),
        共鸣战技: string(hero.共鸣战技, defaults.共鸣战技),
      } satisfies HeroineState];
    })) as StatData['女主'],
  };
  return {
    statData,
    checked: true,
    ready: [world, battle, hunter, heroes].some(section => Object.keys(section).length > 0),
    battleSignal,
    canPlan: battleSignal === true && Boolean(party?.length) && (integer(battle.敌方最大生命) ?? 0) > 0 &&
      [hunter.体力, hunter.灵力, battle.敌方生命, battle.敌方护盾].every(value => integer(value) !== undefined),
  };
}

/** 把 MVU 状态树中所有可见文本里的 <user> / {{user}} 占位宏替换为当前玩家名。 */
export function resolveStatDataMacros(statData: StatData, playerName?: string): StatData {
  const clean = sanitizePlayerName(playerName);
  if (!clean) return statData;
  const r = (value: string) => resolvePlayerMacro(value, clean);
  return {
    世界: {
      ...statData.世界,
      当前时间: r(statData.世界.当前时间),
      当前地点: r(statData.世界.当前地点),
      当前委托: {
        ...statData.世界.当前委托,
        名称: r(statData.世界.当前委托.名称),
        表层要求: r(statData.世界.当前委托.表层要求),
        核心规则与弱点: r(statData.世界.当前委托.核心规则与弱点),
        进度: r(statData.世界.当前委托.进度),
      },
    },
    战局: {
      ...statData.战局,
      敌方名称: r(statData.战局.敌方名称),
      敌方弱点: r(statData.战局.敌方弱点),
      下回合意图: r(statData.战局.下回合意图),
    },
    守境者: {
      ...statData.守境者,
      守境武装: r(statData.守境者.守境武装),
      血脉共鸣: r(statData.守境者.血脉共鸣),
      战利品与灵材: Object.fromEntries(
        Object.entries(statData.守境者.战利品与灵材).map(([name, item]) => [
          r(name),
          { ...item, 类型: r(item.类型), 用途: r(item.用途) },
        ]),
      ),
    },
    女主: Object.fromEntries(
      HERO_IDS.map(id => {
        const hero = statData.女主[id];
        return [id, {
          ...hero,
          当前状态: r(hero.当前状态),
          共鸣战技: r(hero.共鸣战技),
        }];
      }),
    ) as StatData['女主'],
  };
}

type MessageScope = { type: 'message'; message_id: number | 'latest' };
type MvuApi = {
  getMvuData?: (scope: MessageScope) => unknown;
  events?: Partial<Record<'VARIABLE_UPDATE_ENDED' | 'VARIABLE_INITIALIZED', string>>;
};
type EventOn = (event: string, listener: () => void) => { stop?: () => void } | undefined;
const INITIAL = { ...normalizeStatData(undefined), checked: false };

function readMessage(scope: MessageScope, mvu: MvuApi | null): MvuSnapshot {
  try {
    const snapshot = normalizeStatData(record(mvu?.getMvuData?.(scope)).stat_data);
    if (snapshot.ready) return snapshot;
  } catch {
    // MVU 可在初始化期间暂不可读，仍检查同一楼层的酒馆助手变量。
  }
  try {
    const getVariables = getTavernFn<(scope: MessageScope) => unknown>('getVariables');
    return normalizeStatData(record(getVariables?.(scope)).stat_data);
  } catch {
    return { ...INITIAL, checked: true };
  }
}

export function readMvuFloor(floorId: number): MvuSnapshot {
  return readMessage({ type: 'message', message_id: floorId }, getTavernGlobal<MvuApi>('Mvu'));
}

export function useMvuStatData(floorId: number | null, storyKey: string, connected: boolean): MvuSnapshot {
  const [read, setRead] = useState<{ floorId: number | null; storyKey: string; snapshot: MvuSnapshot }>();

  useEffect(() => {
    if (!connected) return;
    let disposed = false;
    let delay = 0;
    let retry = 0;
    const stops: (() => void)[] = [];
    const subscribed = new Set<string>();
    const scope: MessageScope = { type: 'message', message_id: floorId ?? 'latest' };
    const on = getTavernFn<EventOn>('eventOn');

    function subscribe(event?: string) {
      if (!on || !event || subscribed.has(event)) return;
      const stop = on(event, schedule);
      subscribed.add(event);
      if (stop?.stop) stops.push(() => stop.stop?.());
    }

    function refresh() {
      if (disposed) return;
      const mvu = getTavernGlobal<MvuApi>('Mvu');
      for (const event of [mvu?.events?.VARIABLE_UPDATE_ENDED, mvu?.events?.VARIABLE_INITIALIZED]) {
        try { subscribe(event); } catch { /* 等待宿主完成注册 */ }
      }
      setRead({ floorId, storyKey, snapshot: readMessage(scope, mvu) });
      return Boolean(mvu?.events?.VARIABLE_INITIALIZED && mvu.events.VARIABLE_UPDATE_ENDED);
    }

    function schedule() {
      // 事件载荷没有楼层 ID，等宿主写完后重新读取当前目标楼层。
      window.clearTimeout(delay);
      delay = window.setTimeout(refresh, 32);
    }

    const hostEvents = getTavernEvents();
    for (const event of [hostEvents?.CHAT_CHANGED, hostEvents?.MESSAGE_UPDATED]) {
      try { subscribe(event); } catch { /* 可选宿主事件 */ }
    }
    if (!refresh()) {
      const wait = getTavernFn<(name: string) => Promise<unknown>>('waitGlobalInitialized');
      if (wait) {
        void Promise.resolve().then(() => wait('Mvu')).then(() => refresh()).catch(() => undefined);
      } else {
        let attempts = 0;
        retry = window.setInterval(() => {
          if (refresh() || ++attempts >= 30) window.clearInterval(retry);
        }, 500);
      }
    }
    return () => {
      disposed = true;
      window.clearTimeout(delay);
      window.clearInterval(retry);
      for (const stop of stops) stop();
    };
  }, [floorId, storyKey, connected]);

  return connected && read?.floorId === floorId && read.storyKey === storyKey ? read.snapshot : INITIAL;
}
