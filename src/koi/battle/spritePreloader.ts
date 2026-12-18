import { HEROINES, portraitFor, type HeroId } from '../playback/characters';
import type { EnemyId } from './combat-engine.d.ts';
import { CARD_ART_URLS, heroCardArtUrls } from './cardAssets';
import { ENEMY_ASSETS } from './enemyAssets';
import { LOCATION_IMAGES } from '../playback/locationImages';
import { TITLE_BG } from '../titleAssets';

export const SPRITE_MIRRORS = ['https://cdn.jsdelivr.net/', 'https://fastly.jsdelivr.net/', 'https://testingcf.jsdelivr.net/'];
const MIRROR_DELAYS = [0, 1200, 2600];
let preferredOrigin = SPRITE_MIRRORS[0];

const decodedCache = new Map<string, HTMLImageElement>();
const inflightCache = new Map<string, Promise<HTMLImageElement>>();
let backgroundScheduled = false;
let initialWarmScheduled = false;

function spriteKey(url: string): string {
  const origin = SPRITE_MIRRORS.find(mirror => url.startsWith(mirror));
  return origin ? url.slice(origin.length) : url;
}

export function getCachedSprite(url: string): HTMLImageElement | null {
  const img = decodedCache.get(spriteKey(url));
  return img?.complete && img.naturalWidth > 0 ? img : null;
}

export function getPreferredSpriteUrl(url: string): string {
  const cached = getCachedSprite(url);
  if (cached?.currentSrc || cached?.src) return cached.currentSrc || cached.src;
  const origin = SPRITE_MIRRORS.find(mirror => url.startsWith(mirror));
  return origin ? preferredOrigin + url.slice(origin.length) : url;
}

export function loadSpriteImage(url: string, options?: { cors?: boolean }): Promise<HTMLImageElement> {
  const cached = getCachedSprite(url);
  if (cached) return Promise.resolve(cached);

  const key = spriteKey(url);
  const inflight = inflightCache.get(key);
  if (inflight) return inflight;

  const isJsDelivr = SPRITE_MIRRORS.some(origin => url.startsWith(origin));
  const useCors = options?.cors ?? isJsDelivr;
  const origins = isJsDelivr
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
      img.src = origin ? origin + key : url;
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

function heroSpriteUrls({ backPortrait, attackPortrait, portrait }: (typeof HEROINES)[HeroId]) {
  return [backPortrait, attackPortrait, portrait];
}

export function warmBattleSprites(activeParty: readonly HeroId[], activeEnemyId?: EnemyId | null): void {
  if (typeof Image === 'undefined') return;

  for (const url of [
    ...activeParty.flatMap(id => heroSpriteUrls(HEROINES[id])),
    ENEMY_ASSETS[activeEnemyId ?? 'flower'],
    ...activeParty.flatMap(heroCardArtUrls),
    ...CARD_ART_URLS.slice(-4),
  ]) {
    void loadSpriteImage(url).catch(() => {});
  }

  if (backgroundScheduled) return;
  backgroundScheduled = true;
  const warmAll = () => {
    const urls = [...Object.values(HEROINES).flatMap(heroSpriteUrls), ...Object.values(ENEMY_ASSETS), ...CARD_ART_URLS];
    const warmNext = async () => {
      let url: string | undefined;
      while ((url = urls.shift()) !== undefined) {
        if (getCachedSprite(url) || inflightCache.has(spriteKey(url))) continue;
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
  const priorityUrls = [
    TITLE_BG,
    firstScene?.day,
    firstScene?.night,
    HEROINES.林栖.portrait,
    portraitFor(HEROINES.林栖, '害怕'),
    portraitFor(HEROINES.林栖, '惊讶'),
    HEROINES.谢霜序.portrait,
    portraitFor(HEROINES.谢霜序, '伤心'),
  ].filter((u): u is string => Boolean(u));

  for (const url of priorityUrls) {
    void loadSpriteImage(url, { cors: false }).catch(() => {});
  }

  const secondaryUrls = [
    HEROINES.温绫.portrait,
    HEROINES.姜眠.portrait,
    HEROINES.江晚照.portrait,
    ...Object.values(HEROINES).map(h => h.avatar),
    LOCATION_IMAGES['商店街/街道']?.day,
    LOCATION_IMAGES['商店街/城西旧花店']?.day,
    LOCATION_IMAGES['商店街/城西旧花店']?.night,
    LOCATION_IMAGES['温绫的咖啡馆/吧台']?.day,
  ].filter((u): u is string => Boolean(u));

  const warmSecondary = () => {
    const queue = [...secondaryUrls];
    const worker = async () => {
      let next: string | undefined;
      while ((next = queue.shift()) !== undefined) {
        if (getCachedSprite(next)) continue;
        await loadSpriteImage(next, { cors: false }).catch(() => {});
      }
    };
    for (let i = 0; i < 2; i += 1) void worker();
  };

  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(warmSecondary);
  else window.setTimeout(warmSecondary, 450);
}
