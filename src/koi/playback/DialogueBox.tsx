import type { MutableRefObject } from 'react';
import type { ScriptLine } from '../script/types';
import { resolvePlayerMacro, sanitizePlayerName } from '../playerName';
import { TypingText } from './TypingText';

interface Props {
  line: ScriptLine;
  index: number;
  total: number;
  cps: number;
  paused?: boolean;
  playerName?: string;
  skipRef: MutableRefObject<boolean>;
  onTypingChange: (typing: boolean) => void;
}

/**
 * 现代构成主义宽幅对话框：
 * - 顶部 1px 基准线 + 左侧主强调色竖标说话人铭牌 + 右侧等宽句数进度；
 * - 旁白模式自动隐藏说话人铭牌，切为纯净叙事排版；
 * - 深炭半透明底板确保白天/亮背景与夜景下均高对比易读。
 */
export default function DialogueBox({ line, index, total, cps, paused, playerName, skipRef, onTypingChange }: Props) {
  const isNarrator = line.type === 'narrator';
  const isUser = line.speaker === '<user>';
  const cleanPlayer = sanitizePlayerName(playerName);
  const displayName = isUser
    ? (cleanPlayer || '你')
    : (line.speaker ? resolvePlayerMacro(line.speaker, cleanPlayer) : line.speaker);
  const displayText = resolvePlayerMacro(line.text, cleanPlayer);
  const tag = isUser ? '你的话' : line.type === 'thought' ? '心声' : line.emotion;
  const countText = `${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;

  return (
    <section className={`koi-dialog ${isNarrator ? 'is-narrator' : ''} ${isUser ? 'is-user' : ''}`}>
      <header className="koi-dialog__head">
        {!isNarrator && displayName ? (
          <div className="koi-dialog__speaker">
            <span className="koi-dialog__flag" aria-hidden />
            <span className="koi-dialog__name">{displayName}</span>
            {tag && <span className="koi-dialog__emotion">{tag}</span>}
          </div>
        ) : (
          <div className="koi-dialog__speaker is-narrator-label">
            <span className="koi-dialog__flag is-muted" aria-hidden />
            <span className="koi-dialog__narrator-tag">旁白</span>
          </div>
        )}
        <span className="koi-dialog__count">{countText}</span>
      </header>

      <div className="koi-dialog__body">
        <p className={`koi-dialog__text ${line.type === 'thought' ? 'is-thought' : ''}`}>
          <TypingText
            key={index}
            text={displayText}
            cps={cps}
            paused={paused}
            speaker={isNarrator ? undefined : displayName}
            skipRef={skipRef}
            onTypingChange={onTypingChange}
          />
        </p>
        <span className="koi-dialog__next" aria-hidden />
      </div>
    </section>
  );
}
