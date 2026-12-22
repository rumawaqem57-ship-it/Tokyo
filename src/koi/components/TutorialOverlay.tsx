import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { HEROINES } from '../playback/characters';
import type { TutorialStep } from '../game/tutorial';

function GuideAvatar() {
  return <img className="koi-tut-avatar" src={HEROINES.林栖.avatar} alt="" draggable={false} />;
}

function trapTab(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== 'Tab') return;
  const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
  const first = buttons[0];
  const last = buttons[buttons.length - 1];
  if ((event.shiftKey && document.activeElement === first) || (!event.shiftKey && document.activeElement === last)) {
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  }
}

export function ExperienceGateModal({ onStart, onVeteran }: { onStart: () => void; onVeteran: () => void }) {
  const titleId = useId();
  const subtitleId = useId();
  return (
    <div className="koi-tut-gate" onClick={event => event.stopPropagation()}>
      <section className="koi-tut-gate-card" role="dialog" aria-modal="true" aria-labelledby={titleId}
        aria-describedby={subtitleId} onKeyDown={trapTab}>
        <GuideAvatar />
        <div>
          <h2 id={titleId}>新任执笔人入职指引</h2>
          <p id={subtitleId}>首次来到暮川事务所？花 1 分钟快速掌握《逢魔残卷》与卡牌战斗核心。</p>
          <div className="koi-tut-actions">
            <button type="button" className="koi-tut-primary" data-testid="tutorial-gate-start"
              autoFocus onClick={onStart}>我是新手，带我演练一遍</button>
            <button type="button" data-testid="tutorial-gate-veteran" onClick={onVeteran}>我是老手，直接开始</button>
          </div>
        </div>
      </section>
    </div>
  );
}

type Rect = { left: number; top: number; right: number; bottom: number };
type Placement = { rings: Rect[]; card: CSSProperties };
type Side = 'top' | 'bottom' | 'left' | 'right';

function inset(rect: Rect, amount: number): Rect {
  return { left: rect.left + amount, right: rect.right - amount, top: rect.top + amount, bottom: rect.bottom - amount };
}

function intersect(a: Rect, b: Rect): Rect {
  return {
    left: Math.max(a.left, b.left), right: Math.min(a.right, b.right),
    top: Math.max(a.top, b.top), bottom: Math.min(a.bottom, b.bottom),
  };
}

function visibleRect(element: HTMLElement, viewport: Rect): Rect | null {
  let rect = intersect(element.getBoundingClientRect(), viewport);
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(parent);
    if (overflowX === 'visible' && overflowY === 'visible') continue;
    const clip = parent.getBoundingClientRect();
    rect = intersect(rect, {
      left: overflowX === 'visible' ? rect.left : clip.left,
      right: overflowX === 'visible' ? rect.right : clip.right,
      top: overflowY === 'visible' ? rect.top : clip.top,
      bottom: overflowY === 'visible' ? rect.bottom : clip.bottom,
    });
  }
  return rect.right > rect.left && rect.bottom > rect.top ? rect : null;
}

function outside(area: Rect, obstacle: Rect): Record<Side, Rect> {
  return {
    top: { ...area, bottom: Math.min(area.bottom, obstacle.top) },
    bottom: { ...area, top: Math.max(area.top, obstacle.bottom) },
    left: { ...area, right: Math.min(area.right, obstacle.left) },
    right: { ...area, left: Math.max(area.left, obstacle.right) },
  };
}

function placeCard(viewport: Rect, rings: Rect[], step: TutorialStep, small: boolean, naturalHeight: number): CSSProperties {
  const margin = small ? 12 : 16;
  const safe = inset(viewport, margin);
  const fullWidth = Math.min(380, safe.right - safe.left);
  const primary = rings[0];
  const requested = step.preferSide === 'auto' ? undefined : step.preferSide;
  const verticalSide = primary && (primary.top + primary.bottom < viewport.top + viewport.bottom) ? 'bottom' : 'top';
  const preferred: Side = step.interactive ? 'top' : small ? verticalSide : requested ?? verticalSide;
  const sides = [...new Set<Side>([preferred, 'top', 'bottom', 'left', 'right'])];
  const obstacles = rings.map(ring => inset(ring, -10));
  let areas = obstacles.length ? sides.map(side => outside(safe, obstacles[0])[side]) : [safe];
  for (const obstacle of obstacles.slice(1)) {
    areas = areas.flatMap(area => Object.values(outside(area, obstacle)));
  }
  const fits = (area: Rect) => area.right - area.left >= fullWidth && area.bottom - area.top >= naturalHeight;
  const area = areas.find(fits) ?? areas
    .filter(rect => rect.right - rect.left >= Math.min(small ? fullWidth : 220, fullWidth) && rect.bottom > rect.top)
    .sort((a, b) => (b.bottom - b.top) - (a.bottom - a.top))[0] ?? safe;
  const width = Math.min(fullWidth, area.right - area.left);
  const height = Math.min(naturalHeight, area.bottom - area.top);
  const anchorX = small || step.interactive || !primary ? (safe.left + safe.right) / 2 : (primary.left + primary.right) / 2;
  const anchorY = step.interactive ? area.top : small
    ? (preferred === 'bottom' ? area.bottom - height : area.top)
    : primary ? (primary.top + primary.bottom - height) / 2 : (area.top + area.bottom - height) / 2;
  return {
    left: Math.max(area.left, Math.min(anchorX - width / 2, area.right - width)),
    top: Math.max(area.top, Math.min(anchorY, area.bottom - height)),
    width,
    maxHeight: area.bottom - area.top,
  };
}

interface SpotlightProps {
  steps: readonly TutorialStep[];
  stepIndex: number;
  practicePlays: number;
  onPrev: () => void;
  onNext: () => void;
  onSkip: () => void;
  onFinish: () => void;
}

export function TutorialSpotlightOverlay({ steps, stepIndex, practicePlays, onPrev, onNext, onSkip, onFinish }: SpotlightProps) {
  const step = steps[stepIndex];
  const last = stepIndex === steps.length - 1;
  const titleId = useId();
  const bodyId = useId();
  const card = useRef<HTMLElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const primaryButton = useRef<HTMLButtonElement>(null);
  const [placement, setPlacement] = useState<Placement | null>(null);

  useLayoutEffect(() => {
    if (!step) return;
    const panel = card.current;
    const main = panel?.closest('main');
    if (!panel || !main) return;
    const selectors = typeof step.targetSelector === 'string' ? [step.targetSelector] : step.targetSelector;
    const findTargets = () => selectors.flatMap(selector => Array.from(main.querySelectorAll<HTMLElement>(selector)));
    if (step.id === 'reg-chant') findTargets()[0]?.scrollIntoView({ block: 'nearest' });
    const measure = () => {
      const screen = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
      const viewport = intersect(screen, main.getBoundingClientRect());
      const small = viewport.right - viewport.left <= 760 || document.documentElement.dataset.layout === 'sm';
      const rings = findTargets().map(target => visibleRect(target, viewport)).filter(rect => rect !== null);
      const naturalHeight = (content.current?.getBoundingClientRect().height ?? 180) + 2;
      const next = { rings, card: placeCard(viewport, rings, step, small, naturalHeight) };
      setPlacement(previous => JSON.stringify(previous) === JSON.stringify(next) ? previous : next);
    };
    let frame = 0;
    let until = performance.now() + 320;
    const track = () => {
      frame = 0;
      measure();
      if (performance.now() < until) frame = requestAnimationFrame(track);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(track);
    };
    const followLayout = () => {
      until = performance.now() + 320;
      schedule();
    };
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
    [main, ...findTargets(), content.current].forEach(element => { if (element) observer?.observe(element); });
    const mutations = new MutationObserver(schedule);
    mutations.observe(main, { childList: true, subtree: true });
    window.addEventListener('resize', followLayout);
    window.addEventListener('scroll', schedule, true);
    measure();
    schedule();
    primaryButton.current?.focus({ preventScroll: true });
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      mutations.disconnect();
      window.removeEventListener('resize', followLayout);
      window.removeEventListener('scroll', schedule, true);
    };
  }, [step]);

  if (!step) return null;
  return (
    <div className="koi-tut-spotlight" data-interactive={step.interactive || undefined} data-step={step.id}>
      {!step.interactive && <div className="koi-tut-blocker" data-dim={!placement?.rings.length || undefined}
        onClick={event => event.stopPropagation()} aria-hidden />}
      {placement?.rings.map((rect, index) => (
        <div key={index} className={index === 0 ? 'koi-tut-focus' : 'koi-tut-ring'} aria-hidden
          style={{ left: rect.left, top: rect.top, width: rect.right - rect.left, height: rect.bottom - rect.top }} />
      ))}
      <section ref={card} className="koi-tut-card" style={placement?.card}
        role={step.interactive ? 'region' : 'dialog'} aria-modal={step.interactive ? undefined : true}
        aria-labelledby={titleId} aria-describedby={bodyId} onClick={event => event.stopPropagation()}
        onKeyDown={step.interactive ? undefined : trapTab}>
        <div className="koi-tut-content" ref={content}>
          <div className="koi-tut-guide">
            <GuideAvatar />
            <div>
              <p className="koi-tut-progress">林栖 · {step.actLabel} · {stepIndex + 1} / {steps.length}</p>
              <h2 id={titleId}>{step.title}</h2>
            </div>
          </div>
          <p id={bodyId} className="koi-tut-body">{step.body}</p>
          {step.interactive && practicePlays > 0 && <p className="koi-tut-count" role="status">已试打 {practicePlays} 次</p>}
          <div className="koi-tut-actions">
            <button type="button" onClick={onSkip}>跳过教程</button>
            <button type="button" onClick={onPrev} disabled={stepIndex === 0}>上一步</button>
            <button ref={primaryButton} type="button" className="koi-tut-primary" onClick={last ? onFinish : onNext}>
              {last ? (step.interactive ? '完成教程，正式开始' : '完成教程') : '下一步'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
