import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test, type TestContext } from 'node:test';
import { runInNewContext } from 'node:vm';
import { applyDisplayMode, resolveLayoutMetrics, type LayoutTier } from './display.ts';
import {
  enterFullscreen, exitFullscreen, getFullscreenMode, isPseudoFullscreenActive,
  subscribeFullscreen, toggleFullscreenMode, type FullscreenMode,
} from './fullscreen.ts';
import { applyLiteMode, applyPerfTier, getPerfTier, isLiteMode, resolvePerfTier, type PerfTier } from './liteMode.ts';
import { loadSettings } from './settings.ts';

type LayoutInput = Parameters<typeof resolveLayoutMetrics>[0];
const desktop: LayoutInput = {
  mode: 'auto', width: 1280, height: 800, coarsePointer: false, fullscreen: false,
};

const layoutCases: Array<[string, Partial<LayoutInput>, LayoutTier, boolean, boolean, number]> = [
  ['desktop', {}, 'lg', false, false, 1280],
  ['tablet', { width: 820, height: 1180, coarsePointer: true }, 'md', false, false, 820],
  ['SillyTavern sidepane', { width: 540, height: 760 }, 'sm', true, false, 540],
  ['phone portrait', { width: 390, height: 844, coarsePointer: true }, 'sm', true, false, 390],
  ['compact phone', { width: 360, height: 640, coarsePointer: true }, 'sm', true, false, 360],
  ['phone landscape', { width: 667, height: 375, coarsePointer: true }, 'md', true, true, 667],
  ['desktop mode on a phone', { mode: 'desktop', width: 600, height: 520 }, 'sm', true, true, 600],
  ['desktop mode on a midsize viewport', { mode: 'desktop', width: 601, height: 521 }, 'md', false, false, 601],
  ['auto mobile cutoff', { width: 768 }, 'md', true, false, 768],
  ['large layout cutoff', { width: 1024 }, 'lg', false, false, 1024],
  ['boxed mobile', { mode: 'mobile' }, 'sm', true, false, 430],
  ['mobile mode at the box cutoff', { mode: 'mobile', width: 768 }, 'sm', true, false, 768],
  ['mobile fullscreen on a wide display', { mode: 'mobile', fullscreen: true }, 'lg', false, false, 1280],
  ['mobile fullscreen on a short viewport', {
    mode: 'mobile', fullscreen: true, width: 667, height: 375, coarsePointer: true,
  }, 'md', true, true, 667],
];

test('layout metrics cover device sizes, display modes and exact breakpoints', () => {
  for (const [name, overrides, layout, mobile, short, effectiveWidth] of layoutCases) {
    const input = { ...desktop, ...overrides };
    assert.deepEqual(resolveLayoutMetrics(input), { layout, mobile, short, touch: input.coarsePointer, effectiveWidth }, name);
  }
});

type PerfInput = Parameters<typeof resolvePerfTier>[0];
const fastDevice: PerfInput = {
  preference: 'auto', cores: 8, memory: 8, reducedMotion: false, coarsePointer: false, width: 1280,
};
const perfCases: Array<[string, Partial<PerfInput>, PerfTier]> = [
  ['fast desktop', {}, 'full'],
  ['coarse pointer', { coarsePointer: true }, 'balanced'],
  ['narrow viewport cutoff', { width: 1024 }, 'balanced'],
  ['above viewport cutoff', { width: 1025 }, 'full'],
  ['four cores', { cores: 4 }, 'lite'],
  ['four GiB memory', { memory: 4 }, 'lite'],
  ['reduced motion', { reducedMotion: true, coarsePointer: true }, 'lite'],
  ['manual full', { preference: 'full', reducedMotion: true, cores: 2, width: 390 }, 'full'],
  ['manual balanced', { preference: 'balanced', memory: 2 }, 'balanced'],
  ['manual lite', { preference: 'lite' }, 'lite'],
  ['forced lite', { forcedLite: '1', preference: 'full' }, 'lite'],
  ['forced full', { forcedLite: '0', preference: 'lite', reducedMotion: true }, 'full'],
  ['URL lite takes priority over force-off', { urlLite: true, forcedLite: '0', preference: 'full' }, 'lite'],
];

test('performance tiers respect URL and storage overrides, explicit settings, and auto signals', () => {
  for (const [name, overrides, expected] of perfCases) {
    assert.equal(resolvePerfTier({ ...fastDevice, ...overrides }), expected, name);
  }
  assert.equal(resolvePerfTier({ ...fastDevice, preference: undefined }), 'full');
});

const boot = readFileSync(new URL('./index.html', import.meta.url), 'utf8').match(/<script>([\s\S]*?)<\/script>/)![1];

function mockViewport({
  width = 1280, height = 800, coarsePointer = false, reducedMotion = false,
  urlLite = false, visualViewport,
}: {
  width?: number;
  height?: number;
  coarsePointer?: boolean;
  reducedMotion?: boolean;
  urlLite?: boolean;
  visualViewport?: { width: number; height: number; offsetTop: number };
} = {}) {
  return {
    innerWidth: width, innerHeight: height, visualViewport,
    location: { search: urlLite ? '?lite=1' : '' },
    matchMedia: (query: string) => ({ matches: query === '(pointer: coarse)' ? coarsePointer : reducedMotion }),
  };
}

function bootWith(
  window: ReturnType<typeof mockViewport>,
  options: { settings?: string; forcedLite?: string | null; cores?: number; memory?: number; fullscreen?: string } = {},
) {
  const dataset: Record<string, string> = options.fullscreen ? { fullscreen: options.fullscreen } : {};
  const styles = new Map<string, string>();
  const document = Object.assign(new EventTarget(), {
    documentElement: { dataset, style: { setProperty: styles.set.bind(styles) } },
  });
  const navigator = { hardwareConcurrency: options.cores ?? 8, deviceMemory: options.memory ?? 8 };
  const localStorage = { getItem: (key: string) => key === 'koi-settings' ? options.settings : options.forcedLite };
  runInNewContext(boot, { document, localStorage, navigator, URLSearchParams, window });
  return { dataset, document, styles, localStorage, navigator };
}

test('first paint and runtime viewport/performance metrics agree', t => {
  for (const [name, overrides, layout, mobile, short] of layoutCases) {
    const input = { ...desktop, ...overrides };
    const { dataset } = bootWith(mockViewport(input), {
      settings: JSON.stringify({ display: input.mode }),
      fullscreen: input.fullscreen ? 'immersive' : undefined,
    });
    assert.equal(dataset.layout, layout, name);
    assert.equal(dataset.mobile, String(mobile), name);
    assert.equal(dataset.short, String(short), name);
    assert.equal(dataset.touch, String(input.coarsePointer), name);
  }
  for (const [name, overrides, tier] of perfCases) {
    const input = { ...fastDevice, ...overrides };
    const { dataset } = bootWith(mockViewport(input), {
      settings: JSON.stringify({ perf: input.preference }),
      forcedLite: input.forcedLite,
      cores: input.cores,
      memory: input.memory,
    });
    assert.equal(dataset.perf, tier, name);
    assert.equal(dataset.lite, String(tier === 'lite'), name);
  }

  const window = mockViewport({
    width: 667, height: 800, coarsePointer: true,
    visualViewport: { width: 540, height: 356.6, offsetTop: 15 },
  });
  const env = bootWith(window, { settings: '{broken', forcedLite: '0' });
  assert.equal(env.dataset.layout, 'sm');
  assert.equal(env.dataset.short, 'true');
  assert.equal(env.styles.get('--vv-bottom'), '428px');
  assert.equal(env.dataset.perf, 'full');
  installGlobals(t, { window, document: env.document, localStorage: env.localStorage, navigator: env.navigator });
  const firstPaint = { ...env.dataset };
  applyDisplayMode('auto');
  applyPerfTier('auto');
  assert.deepEqual(env.dataset, firstPaint);
  assert.equal(env.styles.get('--vv-bottom'), '428px');
  assert.equal(loadSettings().perf, 'auto');
  assert.equal(getPerfTier(), 'full');
  assert.equal(isLiteMode(), false);
  applyLiteMode();
  assert.equal(env.dataset.lite, 'false');
});

function installGlobals(t: TestContext, values: Record<string, unknown>, cleanup?: () => Promise<void>) {
  const entries = Object.entries(values);
  const originals = entries.map(([name]) => Object.getOwnPropertyDescriptor(globalThis, name));
  for (const [name, value] of entries) {
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  }
  t.after(async () => {
    try {
      await cleanup?.();
    } finally {
      entries.forEach(([name], index) => {
        const original = originals[index];
        if (original) Object.defineProperty(globalThis, name, original);
        else Reflect.deleteProperty(globalThis, name);
      });
    }
  });
}

function mockFullscreen(t: TestContext, {
  frame, restricted = false, request,
}: {
  frame?: { style: { cssText: string } };
  restricted?: boolean;
  request?: () => Promise<void>;
} = {}) {
  const bodyStyle = { overflow: 'scroll' };
  const root = { dataset: { fullscreen: '' }, requestFullscreen: request };
  const doc = Object.assign(new EventTarget(), {
    documentElement: root,
    fullscreenElement: null as typeof root | null,
    async exitFullscreen() { doc.fullscreenElement = null; },
  });
  installGlobals(t, {
    document: doc,
    window: {
      get frameElement() {
        if (restricted) throw new Error('Cross-origin frame');
        return frame ?? null;
      },
      parent: { document: { body: { style: bodyStyle } } },
    },
  }, exitFullscreen);
  return { doc, root, bodyStyle };
}

test('native requests win and toggle exits through the browser', async t => {
  const frame = { style: { cssText: 'height:520px' } };
  const { doc, root, bodyStyle } = mockFullscreen(t, {
    frame, request: async () => { doc.fullscreenElement = root; },
  });
  assert.equal(await toggleFullscreenMode(), 'native');
  assert.equal(root.dataset.fullscreen, 'native');
  assert.equal(frame.style.cssText, 'height:520px');
  assert.equal(bodyStyle.overflow, 'scroll');
  assert.equal(await toggleFullscreenMode(), 'none');
  assert.equal(doc.fullscreenElement, null);
  assert.equal(root.dataset.fullscreen, '');
});

test('async native rejection uses the same-origin frame and restores its original inline styles', async t => {
  const original = 'height:520px;width:100%;display:block;outline:1px solid red;';
  const frame = { style: { cssText: original } };
  const { doc, root, bodyStyle } = mockFullscreen(t, {
    frame,
    request: async () => { throw new Error('Fullscreen denied'); },
  });
  const modes: FullscreenMode[] = [];
  let events = 0;
  const unsubscribe = subscribeFullscreen(value => modes.push(value));
  t.after(unsubscribe);
  doc.addEventListener('koi-fullscreen-change', () => { events++; });

  assert.deepEqual(await Promise.all([enterFullscreen(), enterFullscreen()]), ['pseudo', 'pseudo']);
  assert.equal(isPseudoFullscreenActive(), true);
  assert.equal(getFullscreenMode(), 'pseudo');
  assert.equal(root.dataset.fullscreen, 'pseudo');
  assert.match(frame.style.cssText, /position:fixed;inset:0;width:100vw;height:100dvh;/);
  assert.match(frame.style.cssText, /z-index:99999;/);
  assert.equal(bodyStyle.overflow, 'hidden');
  assert.equal(await enterFullscreen(), 'pseudo');
  await exitFullscreen();
  assert.equal(frame.style.cssText, original);
  assert.equal(bodyStyle.overflow, 'scroll');
  assert.equal(isPseudoFullscreenActive(), false);
  assert.equal(getFullscreenMode(), 'none');
  assert.equal(root.dataset.fullscreen, '');
  assert.deepEqual(modes, ['pseudo', 'none']);
  assert.equal(events, 2);
  unsubscribe();
  await enterFullscreen();
  await exitFullscreen();
  assert.deepEqual(modes, ['pseudo', 'none']);
});

test('restricted iframe falls back to in-document immersion and toggles off again', async t => {
  const { root, bodyStyle } = mockFullscreen(t, { restricted: true });
  assert.equal(await toggleFullscreenMode(), 'immersive');
  assert.equal(getFullscreenMode(), 'immersive');
  assert.equal(root.dataset.fullscreen, 'immersive');
  assert.equal(bodyStyle.overflow, 'scroll');
  assert.equal(isPseudoFullscreenActive(), false);
  assert.equal(await toggleFullscreenMode(), 'none');
  assert.equal(root.dataset.fullscreen, '');
});

test('exit while a native request is pending cancels fallback fullscreen', async t => {
  let rejectNative!: (reason: Error) => void;
  const { root } = mockFullscreen(t, {
    request: () => new Promise((_resolve, reject) => { rejectNative = reject; }),
  });
  const entering = enterFullscreen();
  const exiting = exitFullscreen();
  rejectNative(new Error('Fullscreen denied'));
  assert.equal(await entering, 'none');
  await exiting;
  assert.equal(root.dataset.fullscreen, '');
});