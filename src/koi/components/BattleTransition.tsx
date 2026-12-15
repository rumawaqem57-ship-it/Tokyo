import { useLayoutEffect, useRef, useState } from 'react';
import { isLiteMode } from '../liteMode';

export type BattleTransitionKind = 'enter' | 'exit-victory' | 'exit-disengage';

export interface BattleTransitionRequest {
  id: number;
  kind: BattleTransitionKind;
  enemyName?: string;
  weakness?: string | null;
  highThreat?: boolean;
}

interface Props {
  request: BattleTransitionRequest;
  onMidpoint: (id: number) => void;
  onDone: (id: number, settle: boolean) => void;
}

function readTier() {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || isLiteMode()) return 'minimal';
  return document.documentElement.dataset.mobile === 'true' ? 'mobile' : 'full';
}

export default function BattleTransition({ request, onMidpoint, onDone }: Props) {
  const [tier] = useState(readTier);
  const midpointFiredRef = useRef(false);
  const skipRef = useRef<() => void>(() => {});
  const entering = request.kind === 'enter';
  const disengaging = request.kind === 'exit-disengage';
  const duration = tier === 'minimal' ? 280 : entering ? 1050 : 850;
  const midpoint = tier === 'minimal' ? 120 : entering ? 300 : 260;

  useLayoutEffect(() => {
    midpointFiredRef.current = false;
    let finished = false;
    const cut = () => {
      if (midpointFiredRef.current) return;
      midpointFiredRef.current = true;
      onMidpoint(request.id);
    };
    const finish = () => {
      if (finished) return;
      finished = true;
      window.clearTimeout(midpointTimer);
      window.clearTimeout(doneTimer);
      cut();
      onDone(request.id, entering && tier !== 'minimal');
    };
    const midpointTimer = window.setTimeout(cut, midpoint);
    const doneTimer = window.setTimeout(finish, duration);
    skipRef.current = finish;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' && event.key !== ' ' && event.key !== 'Enter') return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) finish();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.clearTimeout(midpointTimer);
      window.clearTimeout(doneTimer);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [request.id, midpoint, duration, entering, tier, onMidpoint, onDone]);

  const eyebrow = entering
    ? request.highThreat ? 'HIGH THREAT // 高危遭遇' : 'ENCOUNTER // 界境交锋'
    : disengaging ? 'DISENGAGED // 脱离战局' : 'BATTLE CLEAR // 讨伐完成';

  return (
    <div
      className={'koi-btx' + (entering && tier === 'full' ? ' koi-btx__pulse' : '')}
      data-kind={request.kind}
      data-tier={tier}
      data-threat={request.highThreat ? 'high' : 'normal'}
      role="presentation"
      onClick={event => {
        event.stopPropagation();
        skipRef.current();
      }}
    >
      {tier !== 'minimal' && (entering ? (
        <>
          <div className="koi-btx__pane--top" aria-hidden />
          {tier === 'full' && <div className="koi-btx__pane--bot" aria-hidden />}
          <div className="koi-btx__slash" aria-hidden />
        </>
      ) : (
        <>
          <div className="koi-btx__veil" aria-hidden />
          <div className="koi-btx__beam" aria-hidden />
        </>
      ))}
      <div className="koi-btx__card">
        <div className={entering ? 'koi-btx__eyebrow koi-btx__rule' : 'koi-btx__eyebrow koi-btx__diamond'}>{eyebrow}</div>
        {entering && <strong className="koi-btx__title">{request.enemyName || '未知目标'}</strong>}
        <span className={entering ? 'koi-btx__weakness' : 'koi-btx__subtitle'}>
          {entering
            ? request.weakness ? '弱点 · ' + request.weakness : '弱点未明'
            : disengaging ? '暂避锋芒 · 返回日常' : '界境归于平静 · 返回日常'}
        </span>
      </div>
    </div>
  );
}
