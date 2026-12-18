import { useEffect, useState } from 'react';
import { getHostWindows, getSillyTavernContext } from './api.ts';

const OPTION_PROMPT_IDS = new Set([
  '046af93d-0c63-4561-b0b2-052cd265fecd', // 小猫之神 3.7 Full
  'e8d8ed8b-99f5-465e-91ba-895ff28322b5', // Izumi 1029
]);
const SCRIPT_CONFIG_RE = /RegexBinding|FinalRequestProcessing|ChatSquash/i;
const EXCLUDED_NAME_RE = /说明|教程|防截断|思维链|思考|正则|总结|摘要|弹幕|吐槽|破甲|防抢话|历史回顾|文风/;
const OPTION_NAME_RE = /(?:行动选项|选项栏|回应选项|剧情选项|<options>)/i;
const OPTION_FORMAT_RE = /(?:<option\b|选项[一二三四1-4]|给出\s*\d+\s*个.*选项|提供.*选项)/i;
const OPTION_BAN_RE = /(?:不要|严禁|禁止|不得|无需|切勿)[^\n。]*<options\b/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function numericCharacterId(value: unknown): number | undefined {
  if (typeof value !== 'number' && (typeof value !== 'string' || value.trim() === '')) return undefined;
  const id = Number(value);
  return Number.isFinite(id) ? id : undefined;
}

function isOptionPrompt(prompt: Record<string, unknown>, identifier: string): boolean {
  if (OPTION_PROMPT_IDS.has(identifier)) return true;
  if (prompt.marker || identifier === 'SPresetSettings') return false;

  const name = typeof prompt.name === 'string' ? prompt.name : '';
  const content = typeof prompt.content === 'string' ? prompt.content : '';
  if (EXCLUDED_NAME_RE.test(name) || SCRIPT_CONFIG_RE.test(`${identifier}\n${name}\n${content}`)) return false;

  const instructions = content.replace(/\{\{\/\/[\s\S]*?\}\}/g, '');
  if (OPTION_BAN_RE.test(instructions)) return false;
  return OPTION_NAME_RE.test(name) || (/<options\b/i.test(instructions) && OPTION_FORMAT_RE.test(instructions));
}

/** 按当前角色和预设共用顺序表判断选项条目的启用状态。 */
export function detectPresetOptionsEnabled(settings: unknown, characterId?: unknown): boolean {
  if (!isRecord(settings) || !Array.isArray(settings.prompts)) return false;

  const tables = Array.isArray(settings.prompt_order) ? settings.prompt_order.filter(isRecord) : [];
  const priority = [numericCharacterId(characterId), 100001, 100000];
  let order: unknown[] | undefined;
  for (const id of priority) {
    if (id === undefined) continue;
    const table = tables.find(entry => numericCharacterId(entry.character_id) === id && Array.isArray(entry.order));
    if (table && Array.isArray(table.order)) {
      order = table.order;
      break;
    }
  }

  return settings.prompts.some((prompt: unknown) => {
    if (!isRecord(prompt) || typeof prompt.identifier !== 'string' || !isOptionPrompt(prompt, prompt.identifier)) return false;
    if (!order) return prompt.enabled === true;
    return order.some(entry => isRecord(entry) && entry.identifier === prompt.identifier && entry.enabled === true);
  });
}

const PRESET_EVENTS = [
  'SETTINGS_UPDATED',
  'OAI_PRESET_CHANGED_AFTER',
  'SETTINGS_LOADED_AFTER',
  'CHAT_CHANGED',
  'GENERATION_STARTED',
  'MESSAGE_RECEIVED',
] as const;
const CATGOD_PROMPTS_EVENT = 'catgod-oracle:prompts';

type EventTypes = Partial<Record<(typeof PRESET_EVENTS)[number], string>>;
interface PresetHostContext {
  chatCompletionSettings?: unknown;
  characterId?: unknown;
  eventTypes?: EventTypes;
  event_types?: EventTypes;
  eventSource?: {
    on?: (event: string, listener: () => void) => void;
    removeListener?: (event: string, listener: () => void) => void;
    off?: (event: string, listener: () => void) => void;
  };
}

export function isPresetOptionsEnabled(): boolean {
  try {
    const context = getSillyTavernContext<PresetHostContext>();
    return detectPresetOptionsEnabled(context?.chatCompletionSettings, context?.characterId);
  } catch {
    return false;
  }
}

export function usePresetOptionsEnabled(available: boolean): boolean {
  const [enabled, setEnabled] = useState(() => available ? isPresetOptionsEnabled() : null);

  useEffect(() => {
    if (!available) {
      setEnabled(null);
      return;
    }

    const refresh = () => setEnabled(isPresetOptionsEnabled());
    const windows = getHostWindows();
    for (const scope of windows) scope.addEventListener(CATGOD_PROMPTS_EVENT, refresh);

    const context = getSillyTavernContext<PresetHostContext>();
    const eventSource = context?.eventSource;
    const removeListener = eventSource?.removeListener ?? eventSource?.off;
    const events = new Set<string>();
    if (typeof eventSource?.on === 'function' && typeof removeListener === 'function') {
      for (const key of PRESET_EVENTS) {
        const event = context?.eventTypes?.[key] ?? context?.event_types?.[key];
        if (typeof event !== 'string' || events.has(event)) continue;
        eventSource.on(event, refresh);
        events.add(event);
      }
    }
    refresh();

    return () => {
      for (const event of events) removeListener?.call(eventSource, event, refresh);
      for (const scope of windows) scope.removeEventListener(CATGOD_PROMPTS_EVENT, refresh);
    };
  }, [available]);

  return available && (enabled ?? isPresetOptionsEnabled());
}
