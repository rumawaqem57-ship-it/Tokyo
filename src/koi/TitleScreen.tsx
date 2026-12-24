import { useEffect, useState } from 'react';
import SettingsPanel from './components/SettingsPanel';
import GalleryPanel from './components/GalleryPanel';
import { TITLE_BG } from './titleAssets';
import { getCachedSprite, loadSpriteImage, warmInitialAssets } from './battle/spritePreloader';
import { playSfx, unlockAudio } from './audio';
import type { KoiSettings } from './settings';

interface Props {
  hasProgress: boolean;
  progressLabel: number;
  onStartNew: () => void;
  onContinue: () => void;
  settings: KoiSettings;
  onSettingsChange: (patch: Partial<KoiSettings>) => void;
}

interface MenuItem {
  id: string;
  no: string;
  label: string;
  action: () => void;
  primary?: boolean;
  disabled?: boolean;
  note?: string;
}

/**
 * 标题页（现代构成主义）：
 * - 直接直出可操作主界面，不阻塞玩家选择；
 * - 完整剧场开场动画安排在点击「01 开始游戏」进入正文第一幕前播放。
 */
export default function TitleScreen({
  hasProgress,
  progressLabel,
  onStartNew,
  onContinue,
  settings,
  onSettingsChange,
}: Props) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [bgSrc, setBgSrc] = useState<string | null>(() => {
    const cached = getCachedSprite(TITLE_BG, { cors: false });
    return cached ? (cached.currentSrc || cached.src) : null;
  });

  useEffect(() => {
    warmInitialAssets();
    if (bgSrc) return;
    let cancelled = false;
    void loadSpriteImage(TITLE_BG, { cors: false }).then(
      img => {
        if (!cancelled) setBgSrc(img.currentSrc || img.src);
      },
      () => {},
    );
    return () => { cancelled = true; };
  }, [bgSrc]);

  useEffect(() => {
    if (!settingsOpen && !galleryOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (settingsOpen) setSettingsOpen(false);
      else setGalleryOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [settingsOpen, galleryOpen]);

  const items: MenuItem[] = [
    {
      id: 'start',
      no: '01',
      label: '开始游戏',
      action: onStartNew,
      primary: true,
    },
    {
      id: 'continue',
      no: '02',
      label: '继续游戏',
      action: onContinue,
      disabled: !hasProgress,
      note: hasProgress ? `第 ${progressLabel} 句` : undefined,
    },
    {
      id: 'settings',
      no: '03',
      label: '环境设定',
      action: () => setSettingsOpen(true),
    },
    {
      id: 'gallery',
      no: '04',
      label: 'CG 回忆',
      action: () => setGalleryOpen(true),
    },
  ];

  return (
    <main className="koi-title is-ready">
      <div
        className={`koi-title__bg ${bgSrc ? 'is-loaded' : ''}`}
        style={bgSrc ? { backgroundImage: `url(${bgSrc})` } : undefined}
        aria-hidden
      />
      <div className="koi-title__scrim" aria-hidden />
      <div className="koi-title__dots" aria-hidden />

      {/* 现代构成主义 1px 基准框线与角标 */}
      <div className="koi-title__rail koi-title__rail--top" aria-hidden />
      <div className="koi-title__rail koi-title__rail--left" aria-hidden />
      <div className="koi-title__rail koi-title__rail--bottom" aria-hidden />
      <div className="koi-title__geom" aria-hidden>
        <i />
        <i />
        <i />
      </div>

      <h1 className="koi-title__name">逢魔町</h1>
      <nav className="koi-title__menu" aria-label="主菜单">
        {items.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            className={`koi-menu__item ${item.primary ? 'is-primary' : ''} ${item.disabled ? 'is-disabled' : ''}`}
            style={{ animationDelay: `${80 + idx * 55}ms` }}
            disabled={item.disabled}
            onClick={() => {
              unlockAudio();
              playSfx('click');
              item.action();
            }}
          >
            <span className="koi-menu__no">{item.no}</span>
            <span className="koi-menu__label">{item.label}</span>
            {item.note ? <span className="koi-menu__note">{item.note}</span> : null}
            {item.primary ? (
              <span className="koi-menu__arrow" aria-hidden>
                →
              </span>
            ) : null}
          </button>
        ))}
      </nav>

      <footer className="koi-title__foot">
        <span className="koi-title__status">
          {!bgSrc ? '正在载入画面…' : hasProgress ? `当前进度 · 第 ${progressLabel} 句` : '准备就绪'}
        </span>
        <span className="koi-title__mode-tag">
          {settings.theme === 'dark' ? '深色终端' : '浅色画廊'}
        </span>
      </footer>

      {settingsOpen && (
        <SettingsPanel
          settings={settings}
          onChange={onSettingsChange}
          onClose={() => setSettingsOpen(false)}
          onHome={() => setSettingsOpen(false)}
        />
      )}

      {galleryOpen && <GalleryPanel onClose={() => setGalleryOpen(false)} />}
    </main>
  );
}
