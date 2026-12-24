import {
  createContext,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import {
  clampOrbPosition,
  clampPanelRect,
  clearStoredOrbPosition,
  computeCollapsedOrbPosition,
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
  /** 在手机屏幕覆盖柔和暖光 */
  eyeCare?: boolean;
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

const MORPH_EXPAND_MS = 350;
const CONTENT_UNMOUNT_MS = 360;

function readViewport(): ViewportSize {
  if (typeof window === 'undefined') return { width: 1280, height: 800 };
  const vv = window.visualViewport;
  return {
    width: Math.round(vv?.width ?? window.innerWidth),
    height: Math.round(vv?.height ?? window.innerHeight),
  };
}

function getOrbSize(viewport: ViewportSize): number {
  return viewport.width <= 600 || viewport.height <= 560 ? 48 : ORB_SIZE;
}

function getInitialPosition(viewport: ViewportSize, initial?: InitialOrbPosition): OrbPosition {
  const size = getOrbSize(viewport);
  const fallback = size === ORB_SIZE ? undefined : { right: 12, bottom: viewport.height <= 560 ? 148 : 196 };
  return resolveInitialOrbPosition(viewport, initial ?? fallback, size);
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
 * - 桌面端可拖动顶栏，最小化时收回面板右下角，支持 prefers-reduced-motion 与 .st-reduce-motion；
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
  eyeCare = false,
  reduceMotion = false,
  className = '',
  ariaLabel = '打开悬浮小手机',
  onResetHandler,
  onMinimizeHandler,
}: FloatingPhoneOrbProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const orbRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const minimizeRef = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const suppressOrbClick = useRef(false);
  const [viewport, setViewport] = useState(readViewport);
  const [orbPos, setOrbPos] = useState(() => {
    const stored = storageKey ? readStoredOrbPosition(storageKey) : null;
    return stored ? clampOrbPosition(stored, viewport, getOrbSize(viewport)) : getInitialPosition(viewport, initialPosition);
  });
  const [panelPos, setPanelPos] = useState<OrbPosition | null>(null);
  const [internalExpanded, setInternalExpanded] = useState(defaultExpanded);
  const isExpanded = controlledExpanded ?? internalExpanded;
  const [phase, setPhase] = useState<MorphPhase>(isExpanded ? 'expanded' : 'collapsed');
  const [dragging, setDragging] = useState(false);
  const [clockText, setClockText] = useState(() => formatNowTime());
  const dragRef = useRef<{
    target: 'orb' | 'panel';
    pointerId: number;
    startX: number;
    startY: number;
    origin: OrbPosition;
    position?: OrbPosition;
  } | null>(null);

  const activeOrbSize = getOrbSize(viewport);
  const isSheetMode = activeOrbSize !== ORB_SIZE;
  const panelOpen = phase === 'expanding' || phase === 'expanded';
  const anchoredRect = computeExpandedPanelRect(orbPos, viewport, {
    width: panelWidth,
    height: panelHeight,
    orbSize: activeOrbSize,
  });
  const panelRect = panelPos
    ? clampPanelRect({ ...anchoredRect, left: panelPos.x, top: panelPos.y }, viewport)
    : anchoredRect;

  useEffect(() => {
    if (!panelOpen) return;
    setClockText(formatNowTime());
    const id = window.setInterval(() => setClockText(formatNowTime()), 5_000);
    return () => window.clearInterval(id);
  }, [panelOpen]);

  useEffect(() => {
    const syncViewport = () => {
      const next = readViewport();
      setViewport(next);
      setOrbPos(prev => clampOrbPosition(prev, next, getOrbSize(next)));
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
    const next = readViewport();
    setViewport(next);
    setPanelPos(null);
    setOrbPos(getInitialPosition(next, initialPosition));
  }, [initialPosition, storageKey]);

  useEffect(() => {
    onResetHandler?.(resetPosition);
  }, [onResetHandler, resetPosition]);

  const setExpandedState = useCallback((next: boolean) => {
    if (controlledExpanded === undefined) setInternalExpanded(next);
    onExpandedChange?.(next);
  }, [controlledExpanded, onExpandedChange]);

  useLayoutEffect(() => {
    if (isExpanded === panelOpen) return;

    const previousLayer = isExpanded ? orbRef.current : panelRef.current;
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && previousLayer?.contains(focused)) {
      focused.blur();
      restoreFocus.current = true;
    }

    dragRef.current = null;
    setDragging(false);
    if (!isExpanded && !isSheetMode) {
      // Keep the panel's last desktop position for reopening and save its lower-right orb anchor.
      const next = computeCollapsedOrbPosition(panelRect, viewport, activeOrbSize);
      setPanelPos({ x: panelRect.left, y: panelRect.top });
      setOrbPos(next);
      if (storageKey) writeStoredOrbPosition(storageKey, next);
    }

    const skipMotion = detectReducedMotion(reduceMotion, frameRef.current);
    if (isExpanded) setPhase(skipMotion ? 'expanded' : 'expanding');
    else setPhase(skipMotion ? 'collapsed' : 'collapsing');
  }, [activeOrbSize, isExpanded, isSheetMode, panelOpen, panelRect, reduceMotion, storageKey, viewport]);

  useLayoutEffect(() => {
    if (!restoreFocus.current) return;
    restoreFocus.current = false;
    (panelOpen ? minimizeRef.current : orbRef.current)?.focus({ preventScroll: true });
  }, [panelOpen]);

  useEffect(() => {
    if (phase !== 'expanding' && phase !== 'collapsing') return;
    const done = () => setPhase(phase === 'expanding' ? 'expanded' : 'collapsed');
    if (detectReducedMotion(reduceMotion, frameRef.current)) {
      done();
      return;
    }
    const timer = window.setTimeout(done, phase === 'expanding' ? MORPH_EXPAND_MS : CONTENT_UNMOUNT_MS);
    return () => window.clearTimeout(timer);
  }, [phase, reduceMotion]);

  const minimizePanel = useCallback(() => {
    if (isExpanded) setExpandedState(false);
  }, [isExpanded, setExpandedState]);

  useEffect(() => {
    onMinimizeHandler?.(minimizePanel);
  }, [minimizePanel, onMinimizeHandler]);

  useEffect(() => {
    if (!panelOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !frameRef.current?.closest('[inert]')) {
        event.stopPropagation();
        minimizePanel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [minimizePanel, panelOpen]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLElement>, target: 'orb' | 'panel') => {
    event.stopPropagation();
    if ((event.pointerType === 'mouse' && event.button !== 0) || dragRef.current) return;
    if (target === 'panel' && (isSheetMode || phase !== 'expanded')) return;
    if (target === 'orb') suppressOrbClick.current = false;

    dragRef.current = {
      target,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origin: target === 'orb' ? orbPos : { x: panelRect.left, y: panelRect.top },
    };
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      // Synthetic pointer events may have no active pointer to capture.
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const session = dragRef.current;
    if (!session || session.pointerId !== event.pointerId) return;
    event.stopPropagation();

    const dx = event.clientX - session.startX;
    const dy = event.clientY - session.startY;
    if (!session.position && !isDragMoved(dx, dy, DRAG_THRESHOLD_PX)) return;
    const next = { x: session.origin.x + dx, y: session.origin.y + dy };
    setDragging(true);
    if (session.target === 'panel') {
      if (isSheetMode) return;
      const rect = clampPanelRect({ ...panelRect, left: next.x, top: next.y }, viewport);
      session.position = { x: rect.left, y: rect.top };
      setPanelPos(session.position);
    } else {
      suppressOrbClick.current = true;
      session.position = clampOrbPosition(next, viewport, activeOrbSize);
      setPanelPos(null);
      setOrbPos(session.position);
    }
  };

  const finishDrag = (event: ReactPointerEvent<HTMLElement>) => {
    const session = dragRef.current;
    if (!session || session.pointerId !== event.pointerId) return;
    event.stopPropagation();
    dragRef.current = null;
    setDragging(false);

    if (!session.position) return;
    if (session.target === 'panel') {
      if (isSheetMode) return;
      const rect = clampPanelRect({ ...panelRect, left: session.position.x, top: session.position.y }, viewport);
      const next = computeCollapsedOrbPosition(rect, viewport, activeOrbSize);
      setPanelPos({ x: rect.left, y: rect.top });
      setOrbPos(next);
      if (storageKey) writeStoredOrbPosition(storageKey, next);
    } else {
      const next = clampOrbPosition(session.position, viewport, activeOrbSize);
      setOrbPos(next);
      if (storageKey) writeStoredOrbPosition(storageKey, next);
    }
  };

  const frameStyle: CSSProperties | undefined = isSheetMode ? undefined : {
    left: panelOpen ? panelRect.left : orbPos.x,
    top: panelOpen ? panelRect.top : orbPos.y,
    width: panelOpen ? panelRect.width : activeOrbSize,
    height: panelOpen ? panelRect.height : activeOrbSize,
    borderRadius: panelOpen ? PANEL_RADIUS : activeOrbSize / 2,
  };
  const orbStyle: CSSProperties | undefined = isSheetMode
    ? { left: orbPos.x, top: orbPos.y, width: activeOrbSize, height: activeOrbSize }
    : undefined;
  const rootClasses = [
    'koi-phone-root',
    isSheetMode && 'is-sheet-mode',
    reduceMotion && 'st-reduce-motion',
    className,
  ].filter(Boolean).join(' ');
  const frameClasses = [
    'koi-phone-frame',
    panelOpen && 'is-expanded',
    dragging && 'is-dragging',
    eyeCare && 'is-eye-care',
  ].filter(Boolean).join(' ');

  return (
    <div className={rootClasses} onClick={event => event.stopPropagation()}>
      <div ref={frameRef} className={frameClasses} style={frameStyle} data-phone-phase={phase}>
        <button
          ref={orbRef}
          type="button"
          className="koi-phone-orb"
          style={orbStyle}
          aria-label={ariaLabel}
          aria-expanded={panelOpen}
          aria-hidden={panelOpen}
          tabIndex={panelOpen ? -1 : undefined}
          data-testid="floating-phone-orb"
          data-tutorial-target="phone-orb"
          onPointerDown={event => handlePointerDown(event, 'orb')}
          onPointerMove={handlePointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          onLostPointerCapture={finishDrag}
          onClick={event => {
            if (!isExpanded && (event.detail === 0 || !suppressOrbClick.current)) setExpandedState(true);
          }}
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
        <section
          ref={panelRef}
          className="koi-phone-panel"
          role="dialog"
          aria-label="悬浮手机面板"
          aria-hidden={!panelOpen}
          inert={!panelOpen}
          data-testid="floating-phone-panel"
        >
          <div className="koi-phone-panel__inner">
            <header
              className="koi-phone-bar"
              onPointerDown={event => handlePointerDown(event, 'panel')}
              onPointerMove={handlePointerMove}
              onPointerUp={finishDrag}
              onPointerCancel={finishDrag}
              onLostPointerCapture={finishDrag}
            >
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
                  ref={minimizeRef}
                  type="button"
                  className="koi-phone-bar__min"
                  aria-label="最小化悬浮手机"
                  title="最小化"
                  data-testid="floating-phone-minimize"
                  onPointerDown={event => event.stopPropagation()}
                  onClick={event => {
                    event.stopPropagation();
                    minimizePanel();
                  }}
                >
                  —
                </button>
              </div>
            </header>

            <div className="koi-phone-content">
              {phase !== 'collapsed' && (children != null ? (
                <PhoneClockContext value={clockText}>{children}</PhoneClockContext>
              ) : (
                <div className="koi-phone-placeholder">
                  <span className="koi-phone-placeholder__eyebrow">FLOATING PANEL SLOT</span>
                  <h3>自定义内容插槽</h3>
                  <p>当前未传入自定义内容。你可以通过 <code>children</code> 传入任意 React 组件或手机应用界面。</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
