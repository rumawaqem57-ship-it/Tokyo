import { HEROINES, portraitFor, type HeroId } from '../playback/characters';
import type { EnemyId } from './combat-engine.d.ts';
import { CARD_ART_URLS, heroCardArtUrls } from './cardAssets';
import { ENEMY_ASSETS, STREET_VARIANT_ASSETS, VANGUARD_ASSETS } from './enemyAssets';
import { LOCATION_IMAGES } from '../playback/locationImages';
import { TITLE_BG } from '../titleAssets';
import { LAYERED_RIGS, layeredRigFor, rigPartUrl, type LayeredRigId } from '../components/live2dRigs';
import { isLiteMode } from '../liteMode';

export const SPRITE_MIRRORS = ['https://cdn.jsdelivr.net/', 'https://fastly.jsdelivr.net/', 'https://testingcf.jsdelivr.net/'];
const MIRROR_DELAYS = [0, 1200, 2600];
let preferredOrigin = SPRITE_MIRRORS[0];

const decodedCache = new Map<string, HTMLImageElement>();
const inflightCache = new Map<string, Promise<HTMLImageElement>>();
let backgroundScheduled = false;
let initialWarmScheduled = false;

function mirrorOrigin(url: string) {
  return SPRITE_MIRRORS.find(mirror => url.startsWith(mirror));
}

export function spriteCacheKey(url: string, useCors: boolean): string {
  const origin = mirrorOrigin(url);
  return (useCors ? 'cors:' : 'plain:') + (origin ? 'jsdelivr:' + url.slice(origin.length) : url);
}

function decodedSprite(url: string, useCors: boolean) {
  const img = decodedCache.get(spriteCacheKey(url, useCors));
  return img?.complete && img.naturalWidth > 0 ? img : null;
}

export function getCachedSprite(url: string, options?: { cors?: boolean }): HTMLImageElement | null {
  const useCors = options?.cors ?? Boolean(mirrorOrigin(url));
  return decodedSprite(url, useCors) ?? (useCors ? null : decodedSprite(url, true));
}

export function getPreferredSpriteUrl(url: string): string {
  const cached = decodedSprite(url, true) ?? decodedSprite(url, false);
  if (cached?.currentSrc || cached?.src) return cached.currentSrc || cached.src;
  const origin = mirrorOrigin(url);
  return origin ? preferredOrigin + url.slice(origin.length) : url;
}

export function loadSpriteImage(url: string, options?: { cors?: boolean }): Promise<HTMLImageElement> {
  const origin = mirrorOrigin(url);
  const useCors = options?.cors ?? Boolean(origin);
  const cached = getCachedSprite(url, { cors: useCors });
  if (cached) return Promise.resolve(cached);

  const key = spriteCacheKey(url, useCors);
  const inflight = inflightCache.get(key);
  if (inflight) return inflight;
  if (!useCors) {
    const corsRequest = inflightCache.get(spriteCacheKey(url, true));
    if (corsRequest) return corsRequest.catch(() => loadSpriteImage(url, { cors: false }));
  }

  const assetPath = origin ? url.slice(origin.length) : url;
  const origins = origin
    ? [preferredOrigin, ...SPRITE_MIRRORS.filter(origin => origin !== preferredOrigin)]
    : [null];
  const request = new Promise<HTMLImageElement>((resolve, reject) => {
    const attempts: HTMLImageElement[] = [];
    const timers: number[] = [];
    let winner: HTMLImageElement | undefined;
    let failures = 0;
    let settled = false;

    const finish = (img?: HTMLImageElement, origin?: string | null) => {
      settled = true;
      timers.forEach(timer => window.clearTimeout(timer));
      for (const attempt of attempts) {
        attempt.onload = attempt.onerror = null;
        if (attempt !== img) attempt.removeAttribute('src');
      }
      if (!img?.complete || img.naturalWidth <= 0) {
        reject(new Error(`立绘加载失败：${url}`));
        return;
      }
      decodedCache.set(key, img);
      if (origin) preferredOrigin = origin;
      resolve(img);
    };

    const start = (origin: string | null) => {
      if (winner || settled) return;
      const img = new Image();
      attempts.push(img);
      if (useCors) img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.onload = async () => {
        if (winner || settled) return;
        winner = img;
        await img.decode?.().catch(() => {});
        if (!settled) finish(img, origin);
      };
      img.onerror = () => {
        if (++failures === origins.length && !winner && !settled) finish();
      };
      img.src = origin ? origin + assetPath : url;
    };

    timers.push(window.setTimeout(() => finish(), 9000));
    origins.forEach((origin, index) => {
      if (index === 0) start(origin);
      else timers.push(window.setTimeout(() => start(origin), MIRROR_DELAYS[index]));
    });
  }).finally(() => inflightCache.delete(key));

  inflightCache.set(key, request);
  return request;
}

function heroSpriteUrls({ backPortrait, attackPortrait, truePortrait, portrait }: (typeof HEROINES)[HeroId]) {
  return [backPortrait, attackPortrait, truePortrait, portrait];
}

export function warmBattleSprites(activeParty: readonly HeroId[], activeEnemyId?: EnemyId | null): void {
  if (typeof Image === 'undefined') return;

  const activeVanguard = activeEnemyId && activeEnemyId !== 'street'
    ? VANGUARD_ASSETS[activeEnemyId]
    : !activeEnemyId ? VANGUARD_ASSETS.flower : null;
  if (activeVanguard) void loadSpriteImage(activeVanguard).catch(() => {});
  if (activeEnemyId === 'street') {
    for (const variant of STREET_VARIANT_ASSETS) {
      void loadSpriteImage(variant.src).catch(() => {});
    }
  }

  for (const url of [
    ...activeParty.flatMap(id => heroSpriteUrls(HEROINES[id])),
    ENEMY_ASSETS[activeEnemyId ?? 'flower'],
    ...activeParty.flatMap(heroCardArtUrls),
    ...CARD_ART_URLS.slice(-4),
  ]) {
    void loadSpriteImage(url).catch(() => {});
  }

  if (!isLiteMode()) {
    for (const id of activeParty) {
      const rigId = layeredRigFor(HEROINES[id].slug, 'back');
      if (!rigId) continue;
      for (const part of LAYERED_RIGS[rigId].parts) {
        void loadSpriteImage(rigPartUrl(rigId, part), { cors: true }).catch(() => {});
      }
    }
  }

  if (backgroundScheduled) return;
  backgroundScheduled = true;
  const warmAll = () => {
    const urls = [
      ...Object.values(HEROINES).flatMap(heroSpriteUrls),
      ...Object.values(ENEMY_ASSETS),
      ...Object.values(VANGUARD_ASSETS),
      ...STREET_VARIANT_ASSETS.map(v => v.src),
      ...CARD_ART_URLS,
    ];
    const warmNext = async () => {
      let url: string | undefined;
      while ((url = urls.shift()) !== undefined) {
        if (getCachedSprite(url) || inflightCache.has(spriteCacheKey(url, Boolean(mirrorOrigin(url))))) continue;
        await loadSpriteImage(url).catch(() => {});
      }
    };
    for (let worker = 0; worker < 3; worker++) void warmNext();
  };
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(warmAll);
  else window.setTimeout(warmAll, 250);
}

/** 标题页与开场黄金窗口静默预热：优先拉首幕场景与主角立绘，再低并发预热常用图。 */
export function warmInitialAssets(extraUrls: readonly string[] = []): void {
  if (typeof Image === 'undefined') return;

  for (const url of extraUrls) {
    if (url) void loadSpriteImage(url, { cors: false }).catch(() => {});
  }

  if (initialWarmScheduled) return;
  initialWarmScheduled = true;

  const firstScene = LOCATION_IMAGES['暮川事务所/一楼事务所'];
  for (const url of [TITLE_BG, firstScene?.day, firstScene?.night]) {
    if (url) void loadSpriteImage(url, { cors: false }).catch(() => {});
  }
  for (const url of [
    HEROINES.林栖.portrait,
    portraitFor(HEROINES.林栖, '害怕'),
    portraitFor(HEROINES.林栖, '惊讶'),
    HEROINES.谢霜序.portrait,
    portraitFor(HEROINES.谢霜序, '伤心'),
  ]) {
    void loadSpriteImage(url).catch(() => {});
  }

  const secondaryPortraits = [
    HEROINES.温绫.portrait,
    HEROINES.姜眠.portrait,
    HEROINES.江晚照.portrait,
  ];
  const secondaryScenesAndAvatars = [
    ...Object.values(HEROINES).map(h => h.avatar),
    LOCATION_IMAGES['商店街/街道']?.day,
    LOCATION_IMAGES['商店街/城西旧花店']?.day,
    LOCATION_IMAGES['商店街/城西旧花店']?.night,
    LOCATION_IMAGES['温绫的咖啡馆/吧台']?.day,
  ].filter((u): u is string => Boolean(u));

  const warmSecondary = () => {
    const firstRigs: readonly LayeredRigId[] = ['linqi-front', 'xieshuangxu-front'];
    const otherRigs = Object.values(HEROINES).flatMap(hero => {
      const rigId = layeredRigFor(hero.slug, 'front');
      return rigId && !firstRigs.includes(rigId) ? [rigId] : [];
    });
    const layerUrls = (isLiteMode() ? [] : [...firstRigs, ...otherRigs]).flatMap(rigId =>
      LAYERED_RIGS[rigId].parts.map(part => ({ url: rigPartUrl(rigId, part), cors: true })),
    );
    const queue = [
      ...layerUrls,
      ...secondaryPortraits.map(url => ({ url, cors: undefined })),
      ...secondaryScenesAndAvatars.map(url => ({ url, cors: false })),
    ];
    const worker = async () => {
      let next: (typeof queue)[number] | undefined;
      while ((next = queue.shift()) !== undefined) {
        await loadSpriteImage(next.url, { cors: next.cors }).catch(() => {});
      }
    };
    for (let i = 0; i < 2; i += 1) void worker();
  };

  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(warmSecondary);
  else window.setTimeout(warmSecondary, 450);
}
