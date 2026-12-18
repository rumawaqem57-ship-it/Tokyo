import { getTavernFn } from './api.ts';
import { getChatScopeId } from './phoneBridge.ts';

export type SendMode = 'text' | 'structured' | 'commission' | 'retry-generation';
export type SendResult = { ok: true } | { ok: false; written: boolean; error: string };

type Message = { role: string; message: string; message_id: number };
type Create = (messages: { role: 'user'; message: string }[]) => Promise<void>;

function errorMessage(e: unknown): string {
  if (e instanceof Error && e.message) return e.message;
  const text = String(e ?? '').trim();
  return text || '未知发送错误';
}

/**
 * 统一向酒馆写入用户消息并触发 AI 生成：
 * - 返回 `{ ok: false, written, error }` 严格区分「尚未写入」与「已写入但生成失败」；
 * - 委托模式（`commission` / `retry-generation`）按当前聊天末楼对账，绝不把 `/trigger` 的空返回值当作已有 AI 回复，
 *   并在重试或末楼已存在同文本用户消息时跳过写入，避免重复插入用户楼层。
 */
export async function sendMessage(text: string, mode: SendMode): Promise<SendResult> {
  const content = text.trim();
  const commission = mode === 'commission' || mode === 'retry-generation';
  let written = mode === 'retry-generation';
  const slash = getTavernFn<(command: string) => Promise<unknown>>('triggerSlash');
  if (!content) return { ok: false, written, error: '消息内容为空' };
  if (!slash) return { ok: false, written, error: '酒馆助手缺少 triggerSlash，无法触发生成' };

  const read = getTavernFn<(range: string) => Message[] | Promise<Message[]>>('getChatMessages');
  const getLast = getTavernFn<() => number | Promise<number>>('getLastMessageId');
  const scope = getChatScopeId();
  const checkChat = () => {
    if (getChatScopeId() !== scope) throw new Error('聊天已切换，请回原聊天核对委托');
  };
  async function latest(): Promise<Message> {
    if (!read || !getLast) throw new Error('缺少 getChatMessages 或 getLastMessageId，无法核对委托消息');
    const id = await getLast();
    if (typeof id !== 'number' || !Number.isFinite(id) || id < 0) {
      throw new Error('无法读取酒馆最新楼层，请先核对聊天记录');
    }
    const msg = (await read(`${id}-${id}`))?.[0];
    checkChat();
    if (!msg) throw new Error('无法读取酒馆最新楼层，请先核对聊天记录');
    return msg;
  }
  const matches = (msg: Message) => msg.role === 'user' && String(msg.message ?? '').trim() === content;

  try {
    let last = commission ? await latest() : null;
    if (last && written && !matches(last)) {
      written = false;
      throw new Error('最新消息已变化，请核对酒馆聊天，未重复发送');
    }
    // 即使手机被手动收起过，或上一次写入后接口才报错，也不要再追加相同的用户楼层。
    if (last && matches(last)) written = true;

    if (!written) {
      const before = last;
      const create = mode !== 'text' && getTavernFn<Create>('createChatMessages');
      try {
        if (create) await create([{ role: 'user', message: content }]);
        else await slash('/send ' + content);
        written = true;
      } catch (writeErr) {
        // 写入接口抛错时，对账一次末楼：若实际已写入则标 written=true，防止重试重复插入。
        if (commission) {
          try {
            const after = await latest();
            if (matches(after)) written = true;
          } catch {
            // 保持原错误与当前 written 状态
          }
        }
        throw writeErr;
      }
      checkChat();
      if (before) {
        last = await latest();
        if (!matches(last)) {
          written = last.message_id !== before.message_id;
          throw new Error('酒馆末楼未找到本次委托，请核对聊天记录');
        }
      }
    }

    await slash('/trigger await=true');
    if (last) {
      const reply = await latest();
      if (reply.role !== 'assistant' || !String(reply.message ?? '').trim() || reply.message_id <= last.message_id) {
        throw new Error('酒馆未返回新的 AI 回复，请检查模型连接或生成是否被中止');
      }
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, written, error: errorMessage(e) };
  }
}
