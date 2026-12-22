import { extractPlayable, VARIABLE_BLOCK_RE } from '../script/parser.ts';

export type BattleExitOutcome = 'victory' | 'disengage';

export interface BattleSnapshot {
  /** null 保留上一态，true/false 表示楼层明确给出了战斗状态。 */
  signal: boolean | null;
  enemyName: string;
  weakness: string | null;
  highThreat: boolean;
  exitOutcome: BattleExitOutcome;
}

const FIELD_NAMES: Record<string, 'active' | 'enemyName' | 'weakness' | 'intent'> = {
  战斗中: 'active', active: 'active',
  敌方名称: 'enemyName', enemyName: 'enemyName',
  敌方弱点: 'weakness', weakness: 'weakness',
  下回合意图: 'intent', intent: 'intent', nextIntent: 'intent',
};

interface BattleVariables {
  active?: boolean;
  enemyName?: string | null;
  weakness?: string | null;
  intent?: string | null;
}

function readField(fields: BattleVariables, path: string, value: unknown): void {
  const [root, name, extra] = path.replace(/^\//, '').split(/[/.]/);
  if (extra !== undefined || (root !== '战局' && root !== 'battle') || !Object.hasOwn(FIELD_NAMES, name)) return;
  const field = FIELD_NAMES[name];
  if (field === 'active') {
    if (typeof value === 'boolean') fields.active = value;
  } else if (typeof value === 'string' || value === null) {
    fields[field] = typeof value === 'string' ? value.trim() : null;
  }
}

function readVariables(fields: BattleVariables, payload: unknown): void {
  if (Array.isArray(payload)) {
    for (const entry of payload) readVariables(fields, entry);
    return;
  }
  if (!payload || typeof payload !== 'object') return;
  const obj = payload as Record<string, unknown>;
  if (typeof obj.path === 'string' && (obj.op === 'add' || obj.op === 'replace' || obj.op === undefined)) {
    const root = obj.path.replace(/^\//, '');
    if (root === '战局' || root === 'battle') readVariables(fields, { [root]: obj.value });
    else readField(fields, obj.path, obj.value);
  }
  for (const [path, value] of Object.entries(obj)) {
    if ((path === '战局' || path === 'battle') && value && typeof value === 'object') {
      for (const [name, field] of Object.entries(value)) readField(fields, path + '/' + name, field);
    } else {
      readField(fields, path, value);
    }
  }
}

// 兼容旧变量块的 _.set(path, value) 和 _.set(path, oldValue, newValue)，只读取字面量。
const SET_CALL = /_\s*\.\s*set\s*\(\s*(['"])([^'"\r\n]+)\1\s*,\s*("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|true|false|null)(?:\s*,\s*("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|true|false|null))?\s*\)/g;

function readSetCalls(fields: BattleVariables, payload: string): void {
  for (const [, , path, value, next] of payload.matchAll(SET_CALL)) {
    const literal = next ?? value;
    try {
      const parsed = literal.startsWith("'") ? literal.slice(1, -1).replace(/\\(['\\])/g, '$1') : JSON.parse(literal);
      readField(fields, path, parsed);
    } catch {
      // 单个非法字面量不影响同一块的其余更新。
    }
  }
}

function parseVariables(raw: string): BattleVariables {
  const fields: BattleVariables = {};
  // 独立读取变量块，保留被外层思维链包裹的结构化更新。
  for (const block of raw.matchAll(VARIABLE_BLOCK_RE)) {
    const payloads = [...block[2].matchAll(VARIABLE_BLOCK_RE)].map(match => match[2]);
    for (const payload of payloads.length ? payloads : [block[2]]) {
      const json = payload.trim().replace(/^```(?:json)?\s*|\s*```$/gi, '');
      try {
        readVariables(fields, JSON.parse(json) as unknown);
      } catch {
        if (block[1].toLowerCase() === 'updatevariable') readSetCalls(fields, json);
      }
    }
  }
  return fields;
}

const START = /\[(?:battle|combat)\s*:\s*start([^\]]*)\]/i;
const END = /\[(?:battle|combat)\s*:\s*end[^\]]*\]|【\s*(?:战斗结束|讨伐成功|讨伐完成|撤离成功|脱离战斗)\s*】/i;
const ENTER = /【\s*(?:进入战斗|战斗开始|遭遇战|交锋开始)\s*】|敌方护盾\s*[:：]|【(?:蓄力|重击|怨气侵蚀|妖障再生|破防僵直)[^】]{0,20}】/;
const THREAT = /蓄力|即死|抹杀|致命|重击|侵蚀|失控|脱墨|暴走|危机/;
const DISENGAGE = /撤离|脱离战斗|脱身|暂避|逃离|disengage|retreat/i;
const NON_COMBAT = /^非战斗状态/;

export function detectBattleState(raw: string): BattleSnapshot {
  const fields = parseVariables(raw);
  const body = extractPlayable(raw);
  const start = body.match(START);
  const bodyIntent = body.match(/下回合意图\s*[:：][ \t]*([^\r\n]*)/)?.[1]?.trim();
  const intent = fields.intent ?? bodyIntent ?? '';
  let signal = fields.active ?? null;
  if (signal === null) {
    if (END.test(body) || NON_COMBAT.test(intent) || NON_COMBAT.test(bodyIntent ?? '')) signal = false;
    else if (start || ENTER.test(body) || intent || bodyIntent !== undefined) signal = true;
  }

  const taggedEnemy = start?.[1].match(/^\s*[|｜]\s*(.*)/)?.[1].trim();
  const bodyEnemy = body.match(/敌方(?:名称)?\s*[:：][ \t]*([^\r\n，。,；;|｜\[\]【】<>]{2,18})/)?.[1].trim();
  const bodyWeakness = body.match(/敌方弱点\s*[:：][ \t]*([^\r\n，。,；;|｜\[\]【】<>]{1,18})/)?.[1].trim();
  const weakness = fields.weakness === undefined ? bodyWeakness : fields.weakness;
  const details = body + '\n' + intent;
  return {
    signal,
    enemyName: fields.enemyName || taggedEnemy || bodyEnemy || '未知目标',
    weakness: weakness && !/^(?:无|未勘破)$/.test(weakness) ? weakness : null,
    highThreat: THREAT.test(details),
    exitOutcome: DISENGAGE.test(details) ? 'disengage' : 'victory',
  };
}
