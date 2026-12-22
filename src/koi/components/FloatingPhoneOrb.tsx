import {
  createContext,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import {
  clampOrbPosition,
  clearStoredOrbPosition,
  computeExpandedPanelRect,
  DEFAULT_ORB_STORAGE_KEY,
  DRAG_THRESHOLD_PX,
  formatNowTime,
  isDragMoved,
  ORB_SIZE,
  PANEL_HEIGHT,
  PANEL_RADIUS,
  PANEL_WIDTH,
  readStoredOrbPosition,
  resolveInitialOrbPosition,
  writeStoredOrbPosition,
  type InitialOrbPosition,
  type OrbPosition,
  type PanelRect,
  type ViewportSize,
} from '../game/phoneStore';

export const PhoneClockContext = createContext<string | undefined>(undefined);

export interface FloatingPhoneOrbProps {
  /** 面板内容区插槽；不传时显示内置占位示例页 */
  children?: ReactNode;
  /** 受控展开状态（可选；不传则由组件内部管理） */
  expanded?: boolean;
  /** 非受控模式初始展开状态 */
  defaultExpanded?: boolean;
  /** 展开/收起状态变更回调 */
  onExpandedChange?: (expanded: boolean) => void;
  /** 悬浮球初始位置配置（默认右下角 { right: 20, bottom: 24 }） */
  initialPosition?: InitialOrbPosition;
  /** 拖拽后位置持久化 localStorage 键名；传 null 禁用持久化 */
  storageKey?: string | null;
  /** 面板展开目标尺寸（默认 320×640，圆角 42px） */
  panelWidth?: number;
  panelHeight?: number;
  /** 未读角标数 */
  badgeCount?: number;
  /** 强制减弱动效（等价于挂载 st-reduce-motion 类） */
  reduceMotion?: boolean;
  /** 组件根节点附加类名（可传入 st-reduce-motion） */
  className?: string;
  /** 可访问名称 */
  ariaLabel?: string;
  /** 向外暴露“重置悬浮球位置”回调（供设置页一键复位） */
  onResetHandler?: (reset: () => void) => void;
  /** 向外暴露“最小化面板”回调（供手机内委托栏演练开战等动作自动收起） */
  onMinimizeHandler?: (minimize: () => void) => void;
}

type MorphPhase = 'collapsed' | 'expanding' | 'expanded' | 'collapsing';

const MORPH_EXPAND_MS = 340;
const MORPH_COLLAPSE_MS = 300;

function readViewport(): ViewportSize {
  if (typeof window === 'undefined') return { width: 1280, height: 800 };
  const vv = window.visualViewport;
  return {
    width: Math.round(vv?.width ?? window.innerWidth),
    height: Math.round(vv?.height ?? window.innerHeight),
  };
}

function detectReducedMotion(propValue: boolean, el: HTMLElement | null): boolean {
  if (propValue) return true;
  if (typeof document !== 'undefined') {
    if (
      document.documentElement.classList.contains('st-reduce-motion') ||
      document.body?.classList.contains('st-reduce-motion')
    ) {
      return true;
    }
  }
  if (el?.closest('.st-reduce-motion')) return true;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  return false;
}

/**
 * 独立可拖拽悬浮球 + 展开面板组件（React 18/19 通用）：
 * - 默认右下角 64×64px 圆形悬浮按钮，支持鼠标左键与移动端单指拖拽，移动 > 4px 判定为拖拽；
 * - 点击后从悬浮球当前坐标以平滑几何形变展开为 320×640px（圆角 42px）面板；
 * - 顶部 “—” 最小化按钮以反向动画收缩回悬浮球原位，支持 prefers-reduced-motion 与 .st-reduce-motion；
 * - 支持 children 插槽注入自定义内容，默认提供清晰占位页面；
 * - 监听窗口 resize 自动重新钳制球与面板位置，拖拽位置支持 localStorage 持久化。
 */
export default function FloatingPhoneOrb({
  children,
  expanded: controlledExpanded,
  defaultExpanded = false,
  onExpandedChange,
  initialPosition,
  storageKey = DEFAULT_ORB_STORAGE_KEY,
  panelWidth = PANEL_WIDTH,
  panelHeight = PANEL_HEIGHT,
  badgeCount = 0,
  reduceMotion = false,
  className = '',
  ariaLabel = '打开悬浮小手机',
  onResetHandler,
  onMinimizeHandler,
}: FloatingPhoneOrbProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState<ViewportSize>(() => readViewport());
  const [orbPos, setOrbPos] = useState<OrbPosition>(() => {
    const vp = readViewport();
    const sheet = vp.width <= 600 || vp.height <= 560;
    const sz = sheet ? 48 : ORB_SIZE;
    const stored = storageKey ? readStoredOrbPosition(storageKey) : null;
    if (stored) return clampOrbPosition(stored, vp, sz);
    const fallbackInit = sheet && !initialPosition ? { right: 12, bottom: vp.height <= 560 ? 148 : 196 } : initialPosition;
    return resolveInitialOrbPosition(vp, fallbackInit, sz);
  });

  const isControlled = controlledExpanded !== undefined;
  const [internalExpanded, setInternalExpanded] = useState(defaultExpanded);
  const isExpanded = isControlled ? controlledExpanded : internalExpanded;

  const [phase, setPhase] = useState<MorphPhase>(isExpanded ? 'expanded' : 'collapsed');
  const [morphToPanel, setMorphToPanel] = useState<boolean>(isExpanded);
  const [dragging, setDragging] = useState(false);
  const [clockText, setClockText] = useState(() => formatNowTime());

  const orbPosRef = useRef(orbPos);
  orbPosRef.current = orbPos;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const timerRef = useRef<number | null>(null);
  const raf1Ref = useRef<number | null>(null);
  const raf2Ref = useRef<number | null>(null);

  const dragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startOrbX: number;
    startOrbY: number;
    moved: boolean;
  } | null>(null);

  const clearScheduled = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (raf1Ref.current !== null) {
      window.cancelAnimationFrame(raf1Ref.current);
      raf1Ref.current = null;
    }
    if (raf2Ref.current !== null) {
      window.cancelAnimationFrame(raf2Ref.current);
      raf2Ref.current = null;
    }
  }, []);

  useEffect(() => clearScheduled, [clearScheduled]);

  // 顶部状态栏实时时钟（每 5 秒同步一次，展开时立即刷新）
  useEffect(() => {
    if (!isExpanded) return;
    setClockText(formatNowTime());
    const id = window.setInterval(() => setClockText(formatNowTime()), 5_000);
    return () => window.clearInterval(id);
  }, [isExpanded]);

  const isSheetMode = viewport.width <= 600 || viewport.height <= 560;
  const activeOrbSize = isSheetMode ? 48 : ORB_SIZE;

  // 监听视口尺寸变化，实时钳制悬浮球位置（面板矩形同步派生）
  useEffect(() => {
    const syncViewport = () => {
      const next = readViewport();
      const sz = next.width <= 600 || next.height <= 560 ? 48 : ORB_SIZE;
      setViewport(next);
      setOrbPos(prev => clampOrbPosition(prev, next, sz));
    };
    window.addEventListener('resize', syncViewport);
    window.visualViewport?.addEventListener('resize', syncViewport);
    return () => {
      window.removeEventListener('resize', syncViewport);
      window.visualViewport?.removeEventListener('resize', syncViewport);
    };
  }, []);

  const resetPosition = useCallback(() => {
    if (storageKey) clearStoredOrbPosition(storageKey);
    const vp = readViewport();
    const sz = vp.width <= 600 || vp.height <= 560 ? 48 : ORB_SIZE;
    setViewport(vp);
    setOrbPos(resolveInitialOrbPosition(vp, initialPosition, sz));
  }, [initialPosition, storageKey]);

  useEffect(() => {
    onResetHandler?.(resetPosition);
  }, [onResetHandler, resetPosition]);

  const setExpandedState = useCallback(
    (next: boolean) => {
      if (!isControlled) setInternalExpanded(next);
      onExpandedChange?.(next);
    },
    [isControlled, onExpandedChange],
  );

  const runExpand = useCallback(() => {
    clearScheduled();
    const skipMotion = detectReducedMotion(reduceMotion, rootRef.current);
    if (skipMotion) {
      setPhase('expanded');
      setMorphToPanel(true);
      return;
    }
    setPhase('expanding');
    setMorphToPanel(false);
    raf1Ref.current = window.requestAnimationFrame(() => {
      raf2Ref.current = window.requestAnimationFrame(() => {
        setMorphToPanel(true);
        timerRef.current = window.setTimeout(() => {
          setPhase('expanded');
          timerRef.current = null;
        }, MORPH_EXPAND_MS);
      });
    });
  }, [clearScheduled, reduceMotion]);

  const runCollapse = useCallback(() => {
    clearScheduled();
    const skipMotion = detectReducedMotion(reduceMotion, rootRef.current);
    if (skipMotion) {
      setPhase('collapsed');
      setMorphToPanel(false);
      return;
    }
    setPhase('collapsing');
    setMorphToPanel(true);
    raf1Ref.current = window.requestAnimationFrame(() => {
      raf2Ref.current = window.requestAnimationFrame(() => {
        setMorphToPanel(false);
        timerRef.current = window.setTimeout(() => {
          setPhase('collapsed');
          timerRef.current = null;
        }, MORPH_COLLAPSE_MS);
      });
    });
  }, [clearScheduled, reduceMotion]);

  // 同步外部受控 expanded 或内部状态变化到动画状态机
  useLayoutEffect(() => {
    const current = phaseRef.current;
    if (isExpanded && (current === 'collapsed' || current === 'collapsing')) {
      runExpand();
    } else if (!isExpanded && (current === 'expanded' || current === 'expanding')) {
      runCollapse();
    }
  }, [isExpanded, runCollapse, runExpand]);

  const openPanel = useCallback(() => {
    if (phaseRef.current === 'expanded' || phaseRef.current === 'expanding') return;
    setExpandedState(true);
  }, [setExpandedState]);

  const minimizePanel = useCallback(() => {
    if (phaseRef.current === 'collapsed' || phaseRef.current === 'collapsing') return;
    setExpandedState(false);
  }, [setExpandedState]);

  useEffect(() => {
    onMinimizeHandler?.(minimizePanel);
  }, [minimizePanel, onMinimizeHandler]);

  // Escape 快捷最小化
  useEffect(() => {
    if (phase === 'collapsed') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !rootRef.current?.closest('[inert]')) {
        event.stopPropagation();
        minimizePanel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [minimizePanel, phase]);

  // 统一 Pointer Events 拖拽（桌面鼠标左键 + 移动端单指触摸）
  const handleOrbPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (dragRef.current !== null) return;

    dragRef.current = {
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startOrbX: orbPosRef.current.x,
      startOrbY: orbPosRef.current.y,
      moved: false,
    };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // 某些合成事件环境不支持 capture，安全忽略
    }
  };

  const handleOrbPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const session = dragRef.current;
    if (!session || session.pointerId !== event.pointerId) return;
    event.stopPropagation();

    const dx = event.clientX - session.startClientX;
    const dy = event.clientY - session.startClientY;
    if (!session.moved) {
      if (!isDragMoved(dx, dy, DRAG_THRESHOLD_PX)) return;
      session.moved = true;
      setDragging(true);
    }

    const next = clampOrbPosition(
      { x: session.startOrbX + dx, y: session.startOrbY + dy },
      readViewport(),
      activeOrbSize,
    );
    orbPosRef.current = next;
    setOrbPos(next);
  };

  const finishDrag = (event: ReactPointerEvent<HTMLButtonElement>, cancelled: boolean) => {
    const session = dragRef.current;
    if (!session || session.pointerId !== event.pointerId) return;
    event.stopPropagation();
    dragRef.current = null;
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // ignore
    }

    const didMove = session.moved;
    setDragging(false);

    if (didMove) {
      if (storageKey) writeStoredOrbPosition(storageKey, orbPosRef.current);
      return;
    }
    if (!cancelled) openPanel();
  };

  const handleOrbKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openPanel();
    }
  };

  const panelRect: PanelRect = isSheetMode
    ? { left: 0, top: 0, width: viewport.width, height: viewport.height }
    : computeExpandedPanelRect(orbPos, viewport, {
        width: panelWidth,
        height: panelHeight,
        orbSize: activeOrbSize,
      });

  const shellStyle: CSSProperties = isSheetMode
    ? {
        left: '0px',
        top: '0px',
        width: '100%',
        height: '100%',
        borderRadius: '0px',
      }
    : morphToPanel
      ? {
          left: `${panelRect.left}px`,
          top: `${panelRect.top}px`,
          width: `${panelRect.width}px`,
          height: `${panelRect.height}px`,
          borderRadius: `${PANEL_RADIUS}px`,
        }
      : {
          left: `${orbPos.x}px`,
          top: `${orbPos.y}px`,
          width: `${activeOrbSize}px`,
          height: `${activeOrbSize}px`,
          borderRadius: `${activeOrbSize / 2}px`,
        };

  const orbStyle: CSSProperties = {
    left: `${orbPos.x}px`,
    top: `${orbPos.y}px`,
    width: `${activeOrbSize}px`,
    height: `${activeOrbSize}px`,
  };

  const rootClasses = [
    'koi-phone-root',
    isSheetMode ? 'is-sheet-mode' : '',
    reduceMotion ? 'st-reduce-motion' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      ref={rootRef}
      className={rootClasses}
      data-phone-phase={phase}
      onClick={event => event.stopPropagation()}
    >
      {phase === 'collapsed' ? (
        <button
          type="button"
          className={`koi-phone-orb ${dragging ? 'is-dragging' : ''}`}
          style={orbStyle}
          aria-label={ariaLabel}
          aria-expanded={false}
          data-testid="floating-phone-orb"
          data-tutorial-target="phone-orb"
          onPointerDown={handleOrbPointerDown}
          onPointerMove={handleOrbPointerMove}
          onPointerUp={event => finishDrag(event, false)}
          onPointerCancel={event => finishDrag(event, true)}
          onKeyDown={handleOrbKeyDown}
        >
          <span className="koi-phone-orb__ring" aria-hidden />
          <span className="koi-phone-orb__core" aria-hidden>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <rect x="6.5" y="2.75" width="11" height="18.5" rx="2.6" />
              <line x1="10.2" y1="5.4" x2="13.8" y2="5.4" />
              <circle cx="12" cy="18.2" r="0.8" fill="currentColor" stroke="none" />
            </svg>
            <span className="koi-phone-orb__dot" />
          </span>
          {badgeCount > 0 && (
            <span className="koi-phone-orb__badge" aria-label={`${badgeCount} 条未读消息`}>
              {badgeCount > 99 ? '99+' : badgeCount}
            </span>
          )}
        </button>
      ) : (
        <section
          className={`koi-phone-shell is-${phase} ${morphToPanel ? 'is-open-geo' : 'is-orb-geo'}`}
          style={shellStyle}
          role="dialog"
          aria-label="悬浮手机面板"
          data-testid="floating-phone-panel"
        >
          <div className={`koi-phone-shell__inner ${morphToPanel && phase !== 'collapsing' ? 'is-visible' : ''}`}>
            <header className="koi-phone-bar">
              <span className="koi-phone-bar__time">{clockText}</span>
              <span className="koi-phone-bar__island" aria-hidden>
                <span className="koi-phone-bar__cam" />
              </span>
              <div className="koi-phone-bar__right">
                <span className="koi-phone-bar__sig" aria-hidden>
                  <i />
                  <i />
                  <i />
                </span>
                <button
                  type="button"
                  className="koi-phone-bar__min"
                  aria-label="最小化悬浮手机"
                  title="最小化"
                  data-testid="floating-phone-minimize"
                  onClick={minimizePanel}
                >
                  —
                </button>
              </div>
            </header>

            <div className="koi-phone-content">
              {children != null ? (
                <PhoneClockContext value={clockText}>{children}</PhoneClockContext>
              ) : (
                <div className="koi-phone-placeholder">
                  <span className="koi-phone-placeholder__eyebrow">FLOATING PANEL SLOT</span>
                  <h3>自定义内容插槽</h3>
                  <p>当前未传入自定义内容。你可以通过 <code>children</code> 传入任意 React 组件或手机应用界面。</p>
                </div>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
