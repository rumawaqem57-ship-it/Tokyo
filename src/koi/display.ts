import { useEffect } from 'react';
import type { DisplayMode } from './settings';

export type LayoutTier = 'lg' | 'md' | 'sm';

export function resolveLayoutMetrics({ mode, width, height, coarsePointer, fullscreen }: {
  mode: DisplayMode;
  width: number;
  height: number;
  coarsePointer: boolean;
  fullscreen: boolean;
}) {
  const boxed = mode === 'mobile' && !fullscreen;
  const effectiveWidth = boxed && width > 768 ? 430 : width;
  const layout: LayoutTier = boxed || effectiveWidth <= 600 ? 'sm' : effectiveWidth < 1024 ? 'md' : 'lg';
  const mobile = boxed || effectiveWidth <= (mode === 'desktop' ? 600 : 768);
  return { layout, mobile, short: height <= 520, touch: coarsePointer, effectiveWidth };
}

export function applyDisplayMode(mode: DisplayMode): void {
  const root = document.documentElement;
  const vv = window.visualViewport;
  const { layout, mobile, short, touch } = resolveLayoutMetrics({
    mode,
    width: vv?.width ?? window.innerWidth,
    height: vv?.height ?? window.innerHeight,
    coarsePointer: window.matchMedia('(pointer: coarse)').matches,
    fullscreen: Boolean(root.dataset.fullscreen),
  });
  Object.assign(root.dataset, { displayMode: mode, layout, mobile: String(mobile), short: String(short), touch: String(touch) });
  const kbInset = vv ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0;
  root.style.setProperty('--vv-bottom', `${kbInset}px`);
}

export function useDisplayMode(mode: DisplayMode): void {
  useEffect(() => {
    const vv = window.visualViewport;
    const pointer = window.matchMedia('(pointer: coarse)');
    let raf: number | undefined;
    const schedule = () => {
      if (raf !== undefined) return;
      raf = requestAnimationFrame(() => {
        raf = undefined;
        applyDisplayMode(mode);
      });
    };
    applyDisplayMode(mode);
    window.addEventListener('resize', schedule);
    vv?.addEventListener('resize', schedule);
    vv?.addEventListener('scroll', schedule);
    document.addEventListener('fullscreenchange', schedule);
    document.addEventListener('koi-fullscreen-change', schedule);
    pointer.addEventListener('change', schedule);
    return () => {
      if (raf !== undefined) cancelAnimationFrame(raf);
      window.removeEventListener('resize', schedule);
      vv?.removeEventListener('resize', schedule);
      vv?.removeEventListener('scroll', schedule);
      document.removeEventListener('fullscreenchange', schedule);
      document.removeEventListener('koi-fullscreen-change', schedule);
      pointer.removeEventListener('change', schedule);
    };
  }, [mode]);
}