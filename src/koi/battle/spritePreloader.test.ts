import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { extname } from 'node:path';
import { test } from 'node:test';

const koiUrl = new URL('../', import.meta.url).href;
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.startsWith(koiUrl) && specifier.startsWith('.') && !extname(specifier)) {
      return nextResolve(specifier + '.ts', context);
    }
    return nextResolve(specifier, context);
  },
});
const { getCachedSprite, getPreferredSpriteUrl, loadSpriteImage, SPRITE_MIRRORS, spriteCacheKey } =
  await import('./spritePreloader.ts').finally(() => hooks.deregister());

test('sprite cache keys normalize mirrors independently for each CORS mode', () => {
  const [url, mirror] = SPRITE_MIRRORS.map(origin => origin + 'gh/example/portrait.webp');
  assert.equal(spriteCacheKey(url, true), spriteCacheKey(mirror, true));
  assert.equal(spriteCacheKey(url, false), spriteCacheKey(mirror, false));
  assert.notEqual(spriteCacheKey(url, true), spriteCacheKey(mirror, false));
});

test('plain downloads cannot satisfy CORS requests, and plain callers can safely reuse CORS downloads', async t => {
  const images: TestImage[] = [];
  class TestImage {
    src = '';
    crossOrigin: string | undefined;
    complete = false;
    naturalWidth = 0;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;

    constructor() { images.push(this); }
    async decode() {}
    removeAttribute() { this.src = ''; }
    finish() {
      this.complete = true;
      this.naturalWidth = 128;
      this.onload?.();
    }
  }

  const globals = { Image: TestImage, window: { setTimeout, clearTimeout } };
  for (const [name, value] of Object.entries(globals)) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    });
  }

  const [url, mirror] = SPRITE_MIRRORS.map(origin => origin + 'gh/example/isolated.webp');
  const plainRequest = loadSpriteImage(url, { cors: false });
  assert.equal(loadSpriteImage(mirror, { cors: false }), plainRequest);
  const corsRequest = loadSpriteImage(mirror);
  assert.notEqual(corsRequest, plainRequest);
  assert.equal(loadSpriteImage(url, { cors: true }), corsRequest);
  assert.equal(images.length, 2);
  const [plain, cors] = images;
  assert.equal(plain.crossOrigin, undefined);
  assert.equal(cors.crossOrigin, 'anonymous');

  plain.finish();
  assert.equal(await plainRequest, plain);
  assert.equal(getCachedSprite(url, { cors: true }), null);
  assert.equal(getCachedSprite(mirror), null);
  assert.equal(getCachedSprite(mirror, { cors: false }), plain);
  assert.equal(getPreferredSpriteUrl(mirror), plain.src);
  cors.src = mirror; // Represent the CORS request succeeding on a different mirror.
  cors.finish();
  assert.equal(await corsRequest, cors);
  assert.equal(getCachedSprite(url), cors);
  assert.equal(getCachedSprite(mirror, { cors: false }), plain);
  assert.equal(getPreferredSpriteUrl(url), mirror);

  const corsOnlyUrl = 'https://assets.example.test/cors-only.webp';
  const corsOnly = loadSpriteImage(corsOnlyUrl, { cors: true });
  const plainWhilePending = loadSpriteImage(corsOnlyUrl, { cors: false });
  assert.equal(images.length, 3);
  images[2].finish();
  assert.equal(await plainWhilePending, await corsOnly);
  assert.equal(getCachedSprite(corsOnlyUrl, { cors: false }), images[2]);
  assert.equal(await loadSpriteImage(corsOnlyUrl, { cors: false }), images[2]);
  assert.equal(images.length, 3);

  const retryUrl = 'https://assets.example.test/plain-retry.webp';
  const failedCors = loadSpriteImage(retryUrl, { cors: true });
  const rejection = assert.rejects(failedCors);
  const plainRetry = loadSpriteImage(retryUrl, { cors: false });
  images[3].onerror?.();
  await rejection;
  assert.equal(images.length, 5);
  assert.equal(images[4].crossOrigin, undefined);
  images[4].finish();
  assert.equal(await plainRetry, images[4]);
  assert.equal(getCachedSprite(retryUrl, { cors: true }), null);
});
