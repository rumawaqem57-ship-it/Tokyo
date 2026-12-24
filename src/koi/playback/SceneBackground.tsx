import { useEffect, useState } from 'react';
import type { SceneLocation } from '../script/types';
import { imagesFor, themeFor } from './locations';
import { getCachedSprite, loadSpriteImage } from '../battle/spritePreloader';

interface Props {
  location?: SceneLocation;
  playerName?: string;
  deferPreload?: boolean;
}

const SCRIM = 'linear-gradient(rgba(9, 11, 16, 0.22), rgba(9, 11, 16, 0.42))';

/**
 * 场景背景（双层防闪黑 + 三镜像竞速）：
 * - 底层始终铺昼夜氛围渐变与上一张已就绪背景，切景绝不闪黑；
 * - 新图通过 loadSpriteImage 竞速解码完成后再平滑交叉淡入；
 * - 超过 320ms 仍在拉取时显示极轻的「场景载入中…」，避免玩家误判卡死。
 */
export default function SceneBackground({ location, playerName, deferPreload }: Props) {
  const theme = themeFor(location, playerName);
  const images = imagesFor(location, playerName);
  const phase = location?.phase ?? '昼';
  const targetUrl = phase === '夜' ? images.night : images.day;
  const gradient = phase === '夜' ? theme.night : theme.day;

  const [active, setActive] = useState<{ src: string; key: string } | null>(() => {
    if (!targetUrl) return null;
    const cached = getCachedSprite(targetUrl, { cors: false });
    return cached ? { src: cached.currentSrc || cached.src, key: `${location?.path ?? 'default'}-${phase}` } : null;
  });
  const [prevSrc, setPrevSrc] = useState<string | null>(null);
  const [showHint, setShowHint] = useState(false);

  useEffect(() => {
    const nextKey = `${location?.path ?? 'default'}-${phase}`;
    if (!targetUrl) {
      setShowHint(false);
      setActive(null);
      return;
    }

    const cached = getCachedSprite(targetUrl, { cors: false });
    if (cached) {
      const resolved = cached.currentSrc || cached.src;
      setShowHint(false);
      setActive(curr => {
        if (curr?.src === resolved && curr.key === nextKey) return curr;
        if (curr?.src && curr.src !== resolved) setPrevSrc(curr.src);
        return { src: resolved, key: nextKey };
      });
      return;
    }

    let cancelled = false;
    const hintTimer = window.setTimeout(() => {
      if (!cancelled) setShowHint(true);
    }, 320);

    void loadSpriteImage(targetUrl, { cors: false }).then(
      img => {
        if (cancelled) return;
        window.clearTimeout(hintTimer);
        setShowHint(false);
        const resolved = img.currentSrc || img.src;
        setActive(curr => {
          if (curr?.src && curr.src !== resolved) setPrevSrc(curr.src);
          return { src: resolved, key: nextKey };
        });
      },
      () => {
        if (cancelled) return;
        window.clearTimeout(hintTimer);
        setShowHint(false);
      },
    );

    return () => {
      cancelled = true;
      window.clearTimeout(hintTimer);
    };
  }, [targetUrl, location?.path, phase]);

  // 顺手后台预热同一地点的另一时段（昼↔夜），切时段不等待
  useEffect(() => {
    if (deferPreload) return;
    const sibling = phase === '夜' ? images.day : images.night;
    if (sibling && !getCachedSprite(sibling, { cors: false })) {
      void loadSpriteImage(sibling, { cors: false }).catch(() => {});
    }
  }, [images.day, images.night, phase, deferPreload]);

  return (
    <div className="koi-bg" style={{ background: gradient }} aria-hidden>
      {prevSrc && (
        <div
          className="koi-bg__layer koi-bg__layer--prev"
          data-phase={phase}
          style={{ backgroundImage: `${SCRIM}, url(${prevSrc})` }}
        />
      )}
      {active && (
        <div
          className="koi-bg__layer is-ready"
          data-phase={phase}
          key={active.key}
          style={{ backgroundImage: `${SCRIM}, url(${active.src})` }}
        />
      )}
      <div className="koi-bg__tint" data-phase={phase} />
      {showHint && (
        <span className="koi-bg__loading" role="status" aria-live="polite">
          <i aria-hidden />
          场景载入中…
        </span>
      )}
    </div>
  );
}
