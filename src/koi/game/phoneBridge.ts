import { stripThinking, VARIABLE_BLOCK_RE } from '../script/parser.ts';
import { getSillyTavernContext, getTavernFn } from './api.ts';
import type { StatData } from './mvuState.ts';
import {
  buildPhoneMemoryDigest,
  buildPhoneSystemPrompt,
  createDefaultPhoneData,
  DEFAULT_PHONE_API_CONFIG,
  extractPersonaTagBlock,
  formatContactChatLog,
  formatContactWorldbookEntry,
  formatMapBookmarkIntent,
  getContactWorldbookEntryName,
  normalizePhoneData,
  PHONE_API_STORAGE_KEY,
  PHONE_CHAT_VAR_KEY,
  PHONE_CONTACT_ENTRY_PREFIX,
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
  hasWorldbook: boolean;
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

interface WorldbookEntryLike {
  name: string;
  enabled?: boolean;
  content?: string;
  [key: string]: unknown;
}

type ChatWorldbookName = (chatName?: string) => Promise<string | null> | string | null;
type WorldbookUpdater = (entries: WorldbookEntryLike[]) => WorldbookEntryLike[];

// Tavern Helper worldbook shapes: _reference/yaoguai2/@types/function/worldbook.d.ts.
function getWorldbookApis() {
  return {
    getOrCreate: getTavernFn<ChatWorldbookName>('getOrCreateChatWorldbook'),
    getName: getTavernFn<ChatWorldbookName>('getChatWorldbookName'),
    read: getTavernFn<(name: string) => Promise<WorldbookEntryLike[]> | WorldbookEntryLike[]>('getWorldbook'),
    update: getTavernFn<(name: string, updater: WorldbookUpdater) => unknown>('updateWorldbookWith'),
  };
}

async function resolveChatWorldbookName(apis: ReturnType<typeof getWorldbookApis>, create: boolean) {
  if (!create && apis.getName) return apis.getName('current');
  return (await apis.getOrCreate?.('current')) ?? (await apis.getName?.('current')) ?? null;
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
  const worldbook = getWorldbookApis();
  return {
    scopeId: getChatScopeId(),
    hasChatVars: Boolean(read && (upsert || replace)),
    hasDigestInject: Boolean((inject && uninject) || extension),
    hasHostGenerate: Boolean(getContextMethod('generateRaw') || getTavernFn('generateRaw')),
    hasCustomApi: hasCustomApi(apiConfig ?? loadPhoneApiConfig()),
    hasWorldbook: Boolean((worldbook.getOrCreate || worldbook.getName) && worldbook.read && worldbook.update),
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

type WorldbookSyncOptions = { playerName?: string; preserveExistingPersona?: boolean };
let worldbookWriteChain = Promise.resolve();

function queueWorldbookWrite(updater: WorldbookUpdater, create = true): Promise<string | undefined> {
  const scope = getChatScopeId();
  const pending = worldbookWriteChain.then(async () => {
    try {
      const apis = getWorldbookApis();
      if (!apis.update || scope !== getChatScopeId()) return undefined;
      const name = await resolveChatWorldbookName(apis, create);
      if (!name || scope !== getChatScopeId()) return undefined;
      await apis.update(name, updater);
      return name;
    } catch {
      // A failed host write must not block later writes or local phone data.
      return undefined;
    }
  });
  worldbookWriteChain = pending.then(() => undefined);
  return pending;
}

function buildContactEntry(
  contact: PhoneContact, options?: WorldbookSyncOptions, existing?: WorldbookEntryLike,
): WorldbookEntryLike {
  const preservePersonaBlock = options?.preserveExistingPersona && typeof existing?.content === 'string'
    ? extractPersonaTagBlock(existing.content)
    : null;
  return {
    ...existing,
    name: getContactWorldbookEntryName(contact),
    enabled: contact.worldbookEnabled,
    content: formatContactWorldbookEntry(contact, options?.playerName, { preservePersonaBlock }),
    strategy: { type: 'constant', keys: [], keys_secondary: { logic: 'and_any', keys: [] }, scan_depth: 'same_as_global' },
    position: { type: 'at_depth', depth: 1, role: 'system', order: 210 },
    probability: 100,
    recursion: { prevent_incoming: true, prevent_outgoing: true, delay_until: null },
  };
}

function upsertContactEntries(
  entries: WorldbookEntryLike[], contacts: readonly PhoneContact[], options?: WorldbookSyncOptions, removeStale = false,
): WorldbookEntryLike[] {
  const pending = new Map(contacts.map(contact => [getContactWorldbookEntryName(contact), contact]));
  const updated = entries.flatMap(entry => {
    const contact = pending.get(entry.name);
    if (contact) {
      pending.delete(entry.name);
      return [buildContactEntry(contact, options, entry)];
    }
    return removeStale && entry.name.startsWith(PHONE_CONTACT_ENTRY_PREFIX) ? [] : [entry];
  });
  for (const contact of pending.values()) updated.push(buildContactEntry(contact, options));
  return updated;
}

export async function syncContactToWorldbook(
  contact: PhoneContact, options?: WorldbookSyncOptions,
): Promise<{ synced: boolean; entryName: string; worldbookName?: string }> {
  const entryName = getContactWorldbookEntryName(contact);
  const worldbookName = await queueWorldbookWrite(entries => upsertContactEntries(entries, [contact], options));
  return worldbookName ? { synced: true, entryName, worldbookName } : { synced: false, entryName };
}

export async function syncAllContactsToWorldbook(
  state: PhoneDataState, options?: WorldbookSyncOptions,
): Promise<{ synced: boolean; count: number; worldbookName?: string }> {
  const worldbookName = await queueWorldbookWrite(entries => upsertContactEntries(entries, state.contacts, options, true));
  return worldbookName ? { synced: true, count: state.contacts.length, worldbookName } : { synced: false, count: 0 };
}

export async function deleteContactFromWorldbook(contactId: string): Promise<{ deleted: boolean; entryName: string }> {
  const entryName = getContactWorldbookEntryName(contactId);
  let deleted = false;
  const worldbookName = await queueWorldbookWrite(entries => {
    const retained = entries.filter(entry => entry.name !== entryName);
    deleted = retained.length !== entries.length;
    return deleted ? retained : entries;
  }, false);
  return { deleted: Boolean(worldbookName) && deleted, entryName };
}

export async function readContactWorldbookEntry(
  contact: PhoneContact, playerName?: string,
): Promise<{ content: string; source: 'worldbook' | 'local' }> {
  try {
    const apis = getWorldbookApis();
    const scope = getChatScopeId();
    const name = apis.read ? await resolveChatWorldbookName(apis, false) : null;
    if (name && apis.read && scope === getChatScopeId()) {
      const entries = await apis.read(name);
      const entry = Array.isArray(entries) && entries.find(item => item.name === getContactWorldbookEntryName(contact));
      const content = entry && typeof entry.content === 'string' ? entry.content.trim() : '';
      if (content && scope === getChatScopeId()) {
        if (!content.includes('<聊天>')) {
          const chat = formatContactChatLog(contact.messages, contact.name, playerName);
          return { content: `${content}\n\n<聊天>\n${chat}\n</聊天>`.replaceAll('{{', '｛｛'), source: 'worldbook' };
        }
        const preservePersonaBlock = extractPersonaTagBlock(content);
        if (preservePersonaBlock) {
          return { content: formatContactWorldbookEntry(contact, playerName, { preservePersonaBlock }), source: 'worldbook' };
        }
      }
    }
  } catch {
    // The local persona and current messages still work without a readable worldbook.
  }
  return { content: formatContactWorldbookEntry(contact, playerName), source: 'local' };
}

interface CharacterLoreData {
  character_book?: { entries?: unknown };
  extensions?: { character_book?: { entries?: unknown } };
  data?: Omit<CharacterLoreData, 'data'>;
}

export function readCharacterLoreContext(bindName: string, maxChars = 1200): string {
  const name = bindName.trim().toLowerCase();
  const limit = Math.trunc(maxChars);
  if (!name || !Number.isFinite(limit) || limit <= 0) return '';

  const matchesName = (value: unknown): boolean => typeof value === 'string' && value.toLowerCase().includes(name);
  const matchesKeys = (value: unknown): boolean => Array.isArray(value) ? value.some(matchesName) : matchesName(value);
  const seen = new Set<string>();
  let result = '';
  const appendEntries = (entries: unknown) => {
    if (!Array.isArray(entries) && !isSnapshot(entries)) return;
    for (const [id, entry] of Object.entries(entries)) {
      if (!isSnapshot(entry) || entry.enabled === false || entry.disable === true || entry.disabled === true) continue;
      if (![entry.keys, entry.key].some(matchesKeys) && !matchesName(entry.comment)) continue;
      if ([id, entry.name, entry.comment].some(value => {
        if (typeof value !== 'string') return false;
        const label = value.trim();
        return label.startsWith(PHONE_CONTACT_ENTRY_PREFIX) || label === PHONE_DIGEST_PROMPT_ID;
      })) continue;

      const content = typeof entry.content === 'string' ? entry.content.trim() : '';
      if (!content || content.startsWith('【夜讯私信备忘】') || seen.has(content)) continue;
      seen.add(content);
      result = `${result}${result ? '\n\n' : ''}${content}`.slice(0, limit);
      if (result.length >= limit) return;
    }
  };

  try {
    const data = getTavernFn<(name: 'current') => CharacterLoreData | null>('getCharData')?.('current');
    // The raw helper type places the book in data.character_book. Some hosts expose it in extensions.
    appendEntries(data?.extensions?.character_book?.entries ?? data?.data?.character_book?.entries
      ?? data?.character_book?.entries ?? data?.data?.extensions?.character_book?.entries);
  } catch {
    // The global book can still be available when the character helper fails.
  }
  if (result.length < limit) {
    try {
      const host = (window.parent ?? window) as Window & { world_info?: { entries?: unknown } };
      appendEntries(host.world_info?.entries);
    } catch {
      // Browser previews and cross-origin parents may not expose world info.
    }
  }
  return result.replace(/[\uD800-\uDBFF]$/, '').trimEnd();
}

interface StoryFloor {
  is_hidden?: boolean;
  name?: string;
  role?: string;
  message?: string;
}

export async function readRecentStoryContext(maxFloors = 10, maxChars = 3200): Promise<string> {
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
  let digest = '';
  if (state.syncDigestToStory) {
    digest = inspectPhoneCapabilities().hasWorldbook
      ? state.mapBookmark ? formatMapBookmarkIntent(state.mapBookmark) : ''
      : buildPhoneMemoryDigest(state, statData, options);
  }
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
  customPhonePrompt?: string;
  contactEntryOverride?: string;
  fetchImpl?: typeof fetch;
}): Promise<{ reply: string; channel: PhoneHostChannel }> {
  const { contact, statData, playerName, recentStoryOverride, customPhonePrompt, contactEntryOverride, fetchImpl } = params;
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

  const scope = getChatScopeId();
  const story = recentStoryOverride ?? await readRecentStoryContext(10, 3200);
  if (scope !== getChatScopeId()) throw new Error('聊天已切换，请在当前聊天重试');
  const contactEntryContent = contactEntryOverride ?? (await readContactWorldbookEntry(contact, playerName)).content;
  if (scope !== getChatScopeId()) throw new Error('聊天已切换，请在当前聊天重试');
  const systemPrompt = buildPhoneSystemPrompt(contact, statData, story, playerName, {
    customPrompt: customPhonePrompt, contactEntryContent, characterLore: readCharacterLoreContext(contact.name),
  });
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
