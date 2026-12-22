import { useEffect, useState } from 'react';
import { playSfx } from '../audio';

interface Props {
  onArchive: () => void;
  onRegister: () => void;
  registerAlert?: boolean;
  tutorialForceOpen?: boolean;
  onChapters: () => void;
  onRegenerate: () => void;
  onFullscreen: () => void;
  fullscreenActive: boolean;
  onSettings: () => void;
}

function isSmallLayout(): boolean {
  return typeof document !== 'undefined' && document.documentElement.dataset.layout === 'sm';
}

/**
 * 构成主义顶部工具栏：
 * - 大/中屏：一体式深炭直角几何条 + 悬停标签提示；
 * - 小屏（data-layout="sm"）：默认收起防顶栏撞车，仅露菜单按钮，点开呈 2 列紧凑浮层。
 */
export default function TopNav({ onArchive, onRegister, registerAlert, onChapters, onRegenerate, onFullscreen, fullscreenActive, onSettings, tutorialForceOpen }: Props) {
  const [open, setOpen] = useState(() => !isSmallLayout());
  const expanded = open || tutorialForceOpen === true;
  const fullscreenLabel = fullscreenActive ? '退出全屏' : '全屏';

  useEffect(() => {
    const sync = () => {
      if (isSmallLayout()) setOpen(false);
    };
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, []);

  const run = (fn: () => void) => () => {
    if (isSmallLayout()) setOpen(false);
    fn();
  };

  return (
    <div
      className={`koi-nav ${expanded ? 'is-open' : 'is-collapsed'}`}
      onClick={event => {
        event.stopPropagation();
        if ((event.target as HTMLElement).closest('button')) playSfx('click');
      }}
    >
      <div className="koi-nav__strip" inert={!expanded}>
        <button type="button" className="koi-nav__btn" aria-label="角色档案" data-tip="角色档案" onClick={run(onArchive)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" aria-hidden>
            <circle cx="9" cy="8" r="3" />
            <path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" />
            <circle cx="17" cy="9" r="2.2" />
            <path d="M15.6 14.6c2.2.2 4 1.8 4.5 4.4" />
          </svg>
          <span className="koi-nav__lbl">档案</span>
        </button>
        <button
          type="button"
          className={`koi-nav__btn koi-nav__btn--register${registerAlert ? ' has-alert' : ''}`}
          aria-label="逢魔残卷"
          data-tip={registerAlert ? '逢魔残卷 · 待破锁' : '逢魔残卷'}
          data-testid="topnav-register-btn"
          data-tutorial-target="topnav-register"
          onClick={run(onRegister)}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M5 4.5h9.5a2.5 2.5 0 0 1 2.5 2.5v12.5H7.5A2.5 2.5 0 0 0 5 22V4.5Z" />
            <path d="M17 7h2v12.5H7.5" />
            <path d="M8.5 9h5M8.5 12.5h4" />
          </svg>
          <span className="koi-nav__lbl">残卷</span>
          {registerAlert && <i className="koi-nav__dot" aria-hidden />}
        </button>
        <button type="button" className="koi-nav__btn" aria-label="章节回看" data-tip="章节回看" onClick={run(onChapters)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <circle cx="12" cy="12" r="8" />
            <path d="M12 7.5V12l3 2" />
          </svg>
          <span className="koi-nav__lbl">章节</span>
        </button>
        <button type="button" className="koi-nav__btn" aria-label="重生成对话" data-tip="重生成" onClick={run(onRegenerate)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M4 12a8 8 0 0 1 13.7-5.6L20 8" />
            <path d="M20 4v4h-4" />
            <path d="M20 12a8 8 0 0 1-13.7 5.6L4 16" />
            <path d="M4 20v-4h4" />
          </svg>
          <span className="koi-nav__lbl">重生成</span>
        </button>
        <button type="button" className="koi-nav__btn" aria-label={fullscreenLabel} data-tip={fullscreenLabel} onClick={run(onFullscreen)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            {fullscreenActive ? (
              <>
                <path d="M9 4v5H4" />
                <path d="M15 4v5h5" />
                <path d="M20 15h-5v5" />
                <path d="M4 15h5v5" />
              </>
            ) : (
              <>
                <path d="M4 9V4h5" />
                <path d="M15 4h5v5" />
                <path d="M20 15v5h-5" />
                <path d="M9 20H4v-5" />
              </>
            )}
          </svg>
          <span className="koi-nav__lbl">{fullscreenLabel}</span>
        </button>
        <button type="button" className="koi-nav__btn is-accent" aria-label="环境设定" data-tip="环境设定" onClick={run(onSettings)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <circle cx="12" cy="12" r="3" />
            <path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6" />
          </svg>
          <span className="koi-nav__lbl">设定</span>
        </button>
      </div>

      <button
        type="button"
        className="koi-nav__toggle"
        aria-label={expanded ? '收起菜单' : '展开菜单'}
        aria-expanded={expanded}
        onClick={() => setOpen(value => !value)}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="m9 6 6 6-6 6" />
        </svg>
      </button>
    </div>
  );
}
