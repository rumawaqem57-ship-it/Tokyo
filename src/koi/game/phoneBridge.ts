import { stripThinking, VARIABLE_BLOCK_RE } from '../script/parser.ts';
import { getSillyTavernContext, getTavernFn } from './api.ts';
import type { StatData } from './mvuState.ts';
import {
  buildPhoneMemoryDigest,
  buildPhoneSystemPrompt,
  createDefaultPhoneData,
  DEFAULT_PHONE_API_CONFIG,
  normalizePhoneData,
  PHONE_API_STORAGE_KEY,
  PHONE_CHAT_VAR_KEY,
  PHONE_DIGEST_PROMPT_ID,
  pickDemoReply,
  resetPhoneData,
  sanitizePhoneReply,
  savePhoneData,
  type PhoneApiConfig,
  type PhoneContact,
  type PhoneDataState,
} from './phoneStore.ts';

export type PhoneHostChannel = 'api' | 'host' | 'demo';

export interface PhoneHostCapabilities {
  scopeId: string;
  hasChatVars: boolean;
  hasDigestInject: boolean;
  hasHostGenerate: boolean;
  hasCustomApi: boolean;
}

type PromptMessage = { role: 'system' | 'assistant' | 'user'; content: string };

interface PhoneHostContext {
  getCurrentChatId?: () => unknown;
  chatId?: unknown;
  generateRaw?: (input: { prompt: string; systemPrompt: string }) => unknown;
  setExtensionPrompt?: (id: string, text: string, position: number, depth: number, scan: boolean, role: number) => void;
}

const CHAT_VARIABLES = { type: 'chat' } as const;
type ChatVariableScope = typeof CHAT_VARIABLES;
type ReadChatVariables = (scope: ChatVariableScope) => Record<string, unknown> | undefined;
type WriteChatVariables = (data: Record<string, unknown>, scope: ChatVariableScope) => void;

function getChatVariableApis() {
  return {
    read: getTavernFn<ReadChatVariables>('getVariables'),
    replace: getTavernFn<WriteChatVariables>('replaceVariables'),
    upsert: getTavernFn<WriteChatVariables>('insertOrAssignVariables'),
  };
}

interface DigestPrompt {
  id: string;
  position: 'in_chat';
  depth: number;
  role: 'system';
  content: string;
  should_scan: boolean;
}

function getDigestApis() {
  return {
    inject: getTavernFn<(prompts: DigestPrompt[]) => void>('injectPrompts'),
    uninject: getTavernFn<(ids: string[]) => void>('uninjectPrompts'),
    extension: getContextMethod('setExtensionPrompt'),
  };
}

function getContextMethod<K extends 'generateRaw' | 'setExtensionPrompt'>(name: K): PhoneHostContext[K] | undefined {
  try {
    const ctx = getSillyTavernContext<PhoneHostContext>();
    const method = ctx?.[name];
    if (typeof method === 'function') return method.bind(ctx) as PhoneHostContext[K];
  } catch {
    // Host properties can be inaccessible.
  }
  return undefined;
}

function normalizeScopeId(value: unknown): string | undefined {
  if (typeof value === 'string') return value.trim().slice(0, 128) || undefined;
  return typeof value === 'number' && Number.isFinite(value) ? String(value) : undefined;
}

export function getChatScopeId(): string {
  try {
    const ctx = getSillyTavernContext<PhoneHostContext>();
    return normalizeScopeId(ctx?.getCurrentChatId?.() ?? ctx?.chatId) ?? 'demo';
  } catch {
    return 'demo';
  }
}

function normalizeApiConfig(raw: unknown): PhoneApiConfig {
  if (typeof raw !== 'object' || raw === null) return { ...DEFAULT_PHONE_API_CONFIG };
  const { mode, baseUrl, apiKey, model } = raw as Partial<PhoneApiConfig>;
  return {
    mode: mode === 'host' || mode === 'api' ? mode : DEFAULT_PHONE_API_CONFIG.mode,
    baseUrl: typeof baseUrl === 'string' ? baseUrl.trim() : '',
    apiKey: typeof apiKey === 'string' ? apiKey.trim() : '',
    model: typeof model === 'string' ? model.trim() : '',
  };
}

export function loadPhoneApiConfig(storage?: Pick<Storage, 'getItem'> | null): PhoneApiConfig {
  try {
    const raw = (storage === undefined ? window.localStorage : storage)?.getItem(PHONE_API_STORAGE_KEY);
    if (raw != null) return normalizeApiConfig(JSON.parse(raw));
  } catch {
    // Storage can be blocked or contain invalid JSON.
  }
  return { ...DEFAULT_PHONE_API_CONFIG };
}

export function savePhoneApiConfig(config: PhoneApiConfig, storage?: Pick<Storage, 'setItem'> | null): void {
  try {
    (storage === undefined ? window.localStorage : storage)
      ?.setItem(PHONE_API_STORAGE_KEY, JSON.stringify(normalizeApiConfig(config)));
  } catch {
    // The current settings can still be used in memory.
  }
}

function hasCustomApi(config: PhoneApiConfig): boolean {
  return Boolean(config.baseUrl.trim() && config.model.trim());
}

export function inspectPhoneCapabilities(apiConfig?: PhoneApiConfig): PhoneHostCapabilities {
  const { read, replace, upsert } = getChatVariableApis();
  const { inject, uninject, extension } = getDigestApis();
  return {
    scopeId: getChatScopeId(),
    hasChatVars: Boolean(read && (upsert || replace)),
    hasDigestInject: Boolean((inject && uninject) || extension),
    hasHostGenerate: Boolean(getContextMethod('generateRaw') || getTavernFn('generateRaw')),
    hasCustomApi: hasCustomApi(apiConfig ?? loadPhoneApiConfig()),
  };
}

function resolveStorageScope(scopeId?: string): { key: string; useChatVars: boolean } {
  const active = getChatScopeId();
  const resolved = normalizeScopeId(scopeId) ?? active;
  return {
    key: `${PHONE_CHAT_VAR_KEY}:${resolved}`,
    // The helper always operates on the active chat. An explicit inactive scope is local only.
    useChatVars: active === 'demo' || resolved === active,
  };
}

function isSnapshot(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function loadScopedPhoneData(
  scopeId?: string, storage?: Pick<Storage, 'getItem'> | null,
): { state: PhoneDataState; source: 'chat-vars' | 'local' | 'default' } {
  const { key, useChatVars } = resolveStorageScope(scopeId);
  if (useChatVars) {
    try {
      const read = getTavernFn<ReadChatVariables>('getVariables');
      const raw = read?.(CHAT_VARIABLES)?.[PHONE_CHAT_VAR_KEY];
      if (isSnapshot(raw)) return { state: normalizePhoneData(raw), source: 'chat-vars' };
    } catch {
      // Try the same chat's local cache.
    }
  }

  try {
    const raw = (storage === undefined ? window.localStorage : storage)?.getItem(key);
    if (raw != null) {
      const parsed: unknown = JSON.parse(raw);
      if (isSnapshot(parsed)) return { state: normalizePhoneData(parsed), source: 'local' };
    }
  } catch {
    // Storage can be blocked or contain invalid JSON.
  }
  return { state: createDefaultPhoneData(), source: 'default' };
}

export function saveScopedPhoneData(
  state: PhoneDataState, scopeId?: string, storage?: Pick<Storage, 'setItem'> | null,
): { persistedToChatVars: boolean } {
  const { key, useChatVars } = resolveStorageScope(scopeId);
  const snapshot = normalizePhoneData(state);
  let persistedToChatVars = false;

  if (useChatVars) {
    const { read, replace, upsert } = getChatVariableApis();
    try {
      if (read && upsert) {
        upsert({ [PHONE_CHAT_VAR_KEY]: snapshot }, CHAT_VARIABLES);
        persistedToChatVars = true;
      } else if (read && replace) {
        const current = read(CHAT_VARIABLES);
        replace({ ...current, [PHONE_CHAT_VAR_KEY]: snapshot }, CHAT_VARIABLES);
        persistedToChatVars = true;
      }
    } catch {
      // The local cache can still persist the snapshot.
    }
  }

  savePhoneData(snapshot, key, storage);
  return { persistedToChatVars };
}

export function clearScopedPhoneData(
  scopeId?: string, storage?: Pick<Storage, 'removeItem'> | null,
): PhoneDataState {
  const { key, useChatVars } = resolveStorageScope(scopeId);
  if (useChatVars) {
    const { read, replace, upsert } = getChatVariableApis();
    const remove = getTavernFn<(key: string, scope: ChatVariableScope) => unknown>('deleteVariable');
    if (remove) {
      try {
        remove(PHONE_CHAT_VAR_KEY, CHAT_VARIABLES);
        return resetPhoneData(key, storage);
      } catch {
        // Try another supported variable write.
      }
    }
    try {
      if (read && replace) {
        const current = { ...read(CHAT_VARIABLES) };
        delete current[PHONE_CHAT_VAR_KEY];
        replace(current, CHAT_VARIABLES);
      } else if (upsert) {
        // Upsert-only hosts can mark the snapshot absent without touching other variables.
        upsert({ [PHONE_CHAT_VAR_KEY]: null }, CHAT_VARIABLES);
      }
    } catch {
      // Still clear the local copy.
    }
  }
  return resetPhoneData(key, storage);
}

interface StoryFloor {
  is_hidden?: boolean;
  name?: string;
  role?: string;
  message?: string;
}

export async function readRecentStoryContext(maxFloors = 6, maxChars = 1400): Promise<string> {
  const limit = Math.trunc(maxFloors);
  if (!(limit > 0) || !(maxChars > 0)) return '';

  try {
    const getLast = getTavernFn<() => number | Promise<number>>('getLastMessageId');
    const getMessages = getTavernFn<(
      range: string, options: { hide_state: 'unhidden'; include_swipes: false },
    ) => StoryFloor[] | Promise<StoryFloor[]>>('getChatMessages');
    if (!getLast || !getMessages) return '';

    const scope = getChatScopeId();
    const last = await getLast();
    if (!Number.isSafeInteger(last) || last < 0 || scope !== getChatScopeId()) return '';

    let windowSize = limit;
    while (true) {
      const start = Math.max(0, last - windowSize + 1);
      const floors = await getMessages(`${start}-${last}`, { hide_state: 'unhidden', include_swipes: false });
      if (!Array.isArray(floors) || scope !== getChatScopeId()) return '';

      const visible = floors.filter(floor => floor && !floor.is_hidden && typeof floor.message === 'string');
      if (visible.length >= limit || start === 0) {
        const lines = visible.slice(-limit).flatMap(floor => {
          const text = stripThinking(floor.message ?? '')
            .replace(/<konatan_planning~?[^>]*>[\s\S]*?<\/konatan_planning~?\s*>/gi, '')
            .replace(VARIABLE_BLOCK_RE, '')
            .replace(/<options\b[^>]*>[\s\S]*?(?:<\/options\s*>|$)/gi, '')
            .replace(/<\/?content\b[^>]*>/gi, '')
            .trim();
          const name = floor.name?.trim() || (floor.role === 'user' ? '玩家' : '旁白');
          return text ? [`${name}：${text}`] : [];
        });
        return lines.join('\n').slice(-maxChars).trimStart();
      }
      // Hidden floors can make the initial window too short.
      windowSize *= 2;
    }
  } catch {
    return '';
  }
}

type DigestSyncMethod = 'injectPrompts' | 'extensionPrompt';
let lastDigestSync: { signature: string; method: DigestSyncMethod } | undefined;

export function syncPhoneDigestToHost(
  state: PhoneDataState, statData?: StatData, options?: { playerName?: string; force?: boolean },
): { synced: boolean; digest: string; method: DigestSyncMethod | 'none' } {
  const digest = state.syncDigestToStory ? buildPhoneMemoryDigest(state, statData, options) : '';
  const signature = `${getChatScopeId()}|${digest}`;
  const { inject, uninject, extension } = getDigestApis();

  if (uninject && inject) {
    const method = 'injectPrompts';
    if (!options?.force && lastDigestSync?.method === method && lastDigestSync.signature === signature) {
      return { synced: true, digest, method };
    }
    try {
      if (lastDigestSync?.method === 'extensionPrompt') extension?.(PHONE_DIGEST_PROMPT_ID, '', 1, 1, false, 0);
      uninject([PHONE_DIGEST_PROMPT_ID]);
      if (digest) {
        inject([{
          id: PHONE_DIGEST_PROMPT_ID, position: 'in_chat', depth: 1, role: 'system',
          content: digest, should_scan: false,
        }]);
      }
      lastDigestSync = { signature, method };
      return { synced: true, digest, method };
    } catch {
      // The native prompt hook can still be available.
    }
  }

  if (extension) {
    const method = 'extensionPrompt';
    if (!options?.force && lastDigestSync?.method === method && lastDigestSync.signature === signature) {
      return { synced: true, digest, method };
    }
    try {
      extension(PHONE_DIGEST_PROMPT_ID, digest, 1, 1, false, 0);
      lastDigestSync = { signature, method };
      return { synced: true, digest, method };
    } catch {
      // The host can refuse prompt updates.
    }
  }

  lastDigestSync = undefined;
  return { synced: false, digest, method: 'none' };
}

const MISSING_API = '请先在设置中填写副 API 地址与模型名';
const MISSING_HOST = '未检测到酒馆生成接口，请改用自动模式或配置独立副 API';

function getCompletionsUrl(baseUrl: string): string {
  try {
    const url = new URL(baseUrl.trim());
    if ((url.protocol !== 'http:' && url.protocol !== 'https:') || url.username || url.password) throw new Error();
    const path = url.pathname.replace(/\/+$/, '');
    url.pathname = path.endsWith('/chat/completions') ? path : `${path}/chat/completions`;
    url.hash = '';
    return url.href;
  } catch {
    throw new Error('请填写有效的副 API 地址');
  }
}

async function requestCustomReply(
  config: PhoneApiConfig, messages: PromptMessage[], fetchImpl: typeof fetch,
): Promise<unknown> {
  const url = getCompletionsUrl(config.baseUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const apiKey = config.apiKey.trim();
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

    let response: Response;
    try {
      response = await fetchImpl(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({ model: config.model.trim(), messages }),
        signal: controller.signal,
      });
    } catch {
      throw new Error('副 API 请求失败，请检查地址与网络');
    }
    if (!response.ok) throw new Error(`副 API 请求失败（HTTP ${response.status}）`);

    try {
      const data = await response.json() as { choices?: { message?: { content?: unknown } }[] } | null;
      return data?.choices?.[0]?.message?.content;
    } catch {
      throw new Error('副 API 返回了无法读取的回复');
    }
  } catch (error) {
    if (controller.signal.aborted) throw new Error('副 API 请求超时');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

type HelperGenerate = (input: { ordered_prompts: PromptMessage[]; should_silence: true }) => unknown;

function getGeneratedText(result: unknown): unknown {
  if (typeof result === 'string') return result;
  if (!isSnapshot(result)) return undefined;
  return [result.text, result.content, result.message].find(value => typeof value === 'string');
}

export async function requestPhoneAiReply(params: {
  contact: PhoneContact;
  statData: StatData;
  apiConfig: PhoneApiConfig;
  playerName?: string;
  recentStoryOverride?: string;
  fetchImpl?: typeof fetch;
}): Promise<{ reply: string; channel: PhoneHostChannel }> {
  const { contact, statData, playerName, recentStoryOverride, fetchImpl } = params;
  const config = normalizeApiConfig(params.apiConfig);
  const useApi = config.mode === 'api' || (config.mode === 'auto' && hasCustomApi(config));
  if (useApi && !hasCustomApi(config)) throw new Error(MISSING_API);

  const native = useApi ? undefined : getContextMethod('generateRaw');
  const helper = useApi ? null : getTavernFn<HelperGenerate>('generateRaw');
  if (!useApi && !native && !helper) {
    if (config.mode === 'host') throw new Error(MISSING_HOST);
    const lastUserText = contact.messages.filter(message => message.sender === 'self').at(-1)?.text;
    return { reply: pickDemoReply(contact, statData, lastUserText), channel: 'demo' };
  }

  const story = recentStoryOverride ?? await readRecentStoryContext();
  const systemPrompt = buildPhoneSystemPrompt(contact, statData, story, playerName);
  const history: PromptMessage[] = contact.messages.slice(-12).map(message => ({
    role: message.sender === 'self' ? 'user' : 'assistant',
    content: message.text.replaceAll('{{', '｛｛'),
  }));
  const messages: PromptMessage[] = [{ role: 'system', content: systemPrompt }, ...history];

  let raw: unknown;
  if (useApi) {
    raw = await requestCustomReply(config, messages, fetchImpl ?? fetch);
  } else {
    const prompt = history.map(message => {
      const speaker = message.role === 'user' ? playerName?.trim() || '玩家' : contact.name;
      return `${speaker}：${message.content}`;
    }).join('\n').replaceAll('{{', '｛｛');
    try {
      raw = native ? await native({ prompt, systemPrompt }) : undefined;
    } catch {
      if (!helper) throw new Error('酒馆生成失败，请稍后重试');
    }
    if (raw === undefined && helper) {
      try {
        raw = await helper({ ordered_prompts: messages, should_silence: true });
      } catch {
        throw new Error('酒馆生成失败，请稍后重试');
      }
    }
    raw = getGeneratedText(raw);
  }

  const reply = typeof raw === 'string' ? sanitizePhoneReply(raw) : null;
  if (!reply) throw new Error('回复为空或包含剧情控制标记，请重试');
  return { reply, channel: useApi ? 'api' : 'host' };
}
