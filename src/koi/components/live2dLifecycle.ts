import { getTavernEvents, getTavernFn } from '../game/api';
import { computeIdleLook, idleLookWeight } from './live2dRigs';

export function openSpriteContext(canvas: HTMLCanvasElement) {
  const attributes: WebGLContextAttributes = {
    alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power',
  };
  const gl2 = canvas.getContext('webgl2', attributes);
  const gl = gl2 ?? canvas.getContext('webgl', attributes);
  return gl ? { gl, webgl2: Boolean(gl2) } : null;
}

export function releaseSpriteContext(canvas: HTMLCanvasElement, gl: WebGLRenderingContext, dispose?: () => void) {
  try {
    dispose?.();
  } catch {
    // The driver can already have discarded the resources.
  }
  canvas.width = 0;
  canvas.height = 0;
  try {
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    // The extension is optional and the context may already be lost.
  }
}

export function subscribeSpriteChatChange(teardown: () => void) {
  const on = getTavernFn<(event: string, callback: () => void) => { stop?: () => void }>('eventOn');
  const event = getTavernEvents()?.CHAT_CHANGED;
  if (!on || !event) return;
  try {
    const handle = on(event, () => {
      try { teardown(); } catch { /* The host can tear the iframe down first. */ }
    });
    return () => {
      try { handle?.stop?.(); } catch { /* The host can remove the listener first. */ }
    };
  } catch {
    // The optional Tavern Helper event is unavailable.
  }
}

interface CanvasLifecycle {
  canPaint: () => boolean;
  paint: (now: number, width: number, height: number) => void;
  resetTiming: () => void;
  contextLost: () => void;
  contextRestored: () => void;
  dispose: () => void;
}

export function bindSpriteCanvas(canvas: HTMLCanvasElement, lifecycle: CanvasLifecycle) {
  let width = canvas.clientWidth;
  let height = canvas.clientHeight;
  let raf: number | undefined;
  let inView = true;
  let pageCached = false;
  let lost = false;
  let disposed = false;
  const canPaint = () => !disposed && !lost && !pageCached && inView && !document.hidden
    && width > 0 && height > 0 && lifecycle.canPaint();

  function stop() {
    if (raf !== undefined) window.cancelAnimationFrame(raf);
    raf = undefined;
    lifecycle.resetTiming();
  }

  function sync() {
    if (!canPaint()) stop();
    else if (raf === undefined) raf = window.requestAnimationFrame(draw);
  }

  function draw(now: number) {
    raf = undefined;
    if (canPaint()) lifecycle.paint(now, width, height);
    sync();
  }

  function onResize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    sync();
  }

  const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(([entry]) => {
    if (!entry || disposed) return;
    ({ width, height } = entry.contentRect);
    sync();
  });
  if (resize) resize.observe(canvas);
  else window.addEventListener('resize', onResize);

  const intersection = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => {
    if (!entry || disposed) return;
    inView = entry.isIntersecting && entry.intersectionRatio > 0;
    sync();
  });
  intersection?.observe(canvas);

  function onContextLost(event: Event) {
    event.preventDefault();
    if (disposed || lost) return;
    lost = true;
    stop();
    lifecycle.contextLost();
  }

  function onContextRestored() {
    if (disposed || !lost) return;
    lost = false;
    lifecycle.contextRestored();
    sync();
  }

  function onPageHide(event: PageTransitionEvent) {
    if (event.persisted) {
      pageCached = true;
      stop();
    } else {
      dispose();
    }
  }

  function onPageShow(event: PageTransitionEvent) {
    if (!event.persisted) return;
    pageCached = false;
    sync();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    stop();
    resize?.disconnect();
    intersection?.disconnect();
    if (!resize) window.removeEventListener('resize', onResize);
    document.removeEventListener('visibilitychange', sync);
    window.removeEventListener('pagehide', onPageHide);
    window.removeEventListener('pageshow', onPageShow);
    canvas.removeEventListener('webglcontextlost', onContextLost);
    canvas.removeEventListener('webglcontextrestored', onContextRestored);
    lifecycle.dispose();
  }

  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pagehide', onPageHide);
  window.addEventListener('pageshow', onPageShow);
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);
  return { sync, dispose };
}

export function trackSpriteLook() {
  const coarse = window.matchMedia('(pointer: coarse)');
  let lastPointerAt = performance.now();
  let mouseX = 0;
  let mouseY = 0;
  const onMove = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return;
    lastPointerAt = performance.now();
    const nx = (event.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    const ny = (event.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    mouseX = Math.tanh(Math.max(-1, Math.min(1, nx)) * 0.85);
    mouseY = Math.tanh(Math.max(-1, Math.min(1, ny)) * 0.85);
  };
  const onLeave = () => { mouseX = 0; mouseY = 0; };
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerleave', onLeave, { passive: true });
  return {
    sample(time: number, phase: number, now: number) {
      const idleSeconds = (now - lastPointerAt) / 1000;
      const mouseWeight = 1 - idleLookWeight(idleSeconds, coarse.matches);
      const idle = computeIdleLook(time, phase, idleSeconds, coarse.matches);
      return { x: mouseX * mouseWeight + idle.x, y: mouseY * mouseWeight + idle.y };
    },
    dispose() {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerleave', onLeave);
    },
  };
}
