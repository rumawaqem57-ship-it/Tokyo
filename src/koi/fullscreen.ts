import { useEffect, useSyncExternalStore } from 'react';

export type FullscreenMode = 'none' | 'native' | 'pseudo' | 'immersive';

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => void | Promise<void>;
};

let mode: FullscreenMode = 'none';
let entering: Promise<FullscreenMode> | undefined;
let cancelEntry = false;
let restoreFrame: (() => void) | undefined;
const listeners = new Set<(mode: FullscreenMode) => void>();

export function getFullscreenMode(): FullscreenMode {
  return mode;
}

export function isPseudoFullscreenActive(): boolean {
  return mode === 'pseudo';
}

export function subscribeFullscreen(fn: (mode: FullscreenMode) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

function setMode(next: FullscreenMode): FullscreenMode {
  if (mode === next) return mode;
  mode = next;
  document.documentElement.dataset.fullscreen = next === 'none' ? '' : next;
  for (const listener of listeners) listener(next);
  document.dispatchEvent(new Event('koi-fullscreen-change'));
  return next;
}

function nativeElement(): Element | null | undefined {
  return document.fullscreenElement ?? (document as FullscreenDocument).webkitFullscreenElement;
}

function syncNative(): void {
  if (mode === 'pseudo' || mode === 'immersive') return;
  if (nativeElement()) setMode('native');
  else if (mode === 'native') setMode('none');
}

async function tryEnter(): Promise<FullscreenMode> {
  const root = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void | Promise<void> };
  const request = (document.fullscreenEnabled !== false && root.requestFullscreen) || root.webkitRequestFullscreen;
  if (request) {
    try {
      await request.call(root);
      return setMode('native');
    } catch {
      // A host can allow the API to be called but still reject the request.
    }
  }
  if (cancelEntry) return mode;

  try {
    const frame = window.frameElement as HTMLIFrameElement | null;
    if (frame) {
      const bodyStyle = window.parent.document.body.style;
      const frameStyle = frame.style.cssText;
      const bodyOverflow = bodyStyle.overflow;
      restoreFrame = () => {
        frame.style.cssText = frameStyle;
        bodyStyle.overflow = bodyOverflow;
      };
      frame.style.cssText = 'position:fixed;inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;z-index:99999;border:0;margin:0;padding:0;background:#0b0d11;';
      bodyStyle.overflow = 'hidden';
    }
  } catch {
    restoreFrame?.();
    restoreFrame = undefined;
  }
  return setMode(restoreFrame ? 'pseudo' : 'immersive');
}

export async function enterFullscreen(): Promise<FullscreenMode> {
  if (entering) return entering;
  if (mode !== 'none') return mode;
  cancelEntry = false;
  entering = tryEnter();
  try {
    return await entering;
  } finally {
    entering = undefined;
  }
}

export async function exitFullscreen(): Promise<void> {
  if (mode === 'none' && entering) {
    cancelEntry = true;
    await entering;
  }
  if (mode === 'pseudo') {
    restoreFrame?.();
    restoreFrame = undefined;
  } else if (mode === 'native' && nativeElement()) {
    const doc = document as FullscreenDocument;
    const exit = doc.exitFullscreen ?? doc.webkitExitFullscreen;
    try {
      await exit?.call(doc);
    } catch {
      if (nativeElement()) return;
    }
  }
  setMode('none');
}

export async function toggleFullscreenMode(): Promise<FullscreenMode> {
  if (mode === 'none') return enterFullscreen();
  await exitFullscreen();
  return mode;
}

export function useFullscreen(): {
  mode: FullscreenMode;
  active: boolean;
  toggle: () => Promise<FullscreenMode>;
  exit: () => Promise<void>;
} {
  const current = useSyncExternalStore(subscribeFullscreen, getFullscreenMode);
  useEffect(() => {
    const exit = () => { void exitFullscreen(); };
    document.addEventListener('fullscreenchange', syncNative);
    document.addEventListener('webkitfullscreenchange', syncNative);
    window.addEventListener('pagehide', exit);
    syncNative();
    return () => {
      document.removeEventListener('fullscreenchange', syncNative);
      document.removeEventListener('webkitfullscreenchange', syncNative);
      window.removeEventListener('pagehide', exit);
      exit();
    };
  }, []);
  return { mode: current, active: current !== 'none', toggle: toggleFullscreenMode, exit: exitFullscreen };
}