/**
 * 环境音：按地点 × 昼夜的程序化氛围层。
 * 换场时旧层 800ms 淡出、新层淡入；同刻最多两层存活。
 */
import { getBus, getOptions } from './context';

export type AmbienceKey =
  | 'apartment-day'
  | 'apartment-night'
  | 'store-day'
  | 'store-night'
  | 'cafe-day'
  | 'cafe-night'
  | 'restaurant-day'
  | 'restaurant-night'
  | 'school-day'
  | 'classroom-night'
  | 'lab'
  | 'club'
  | 'netcafe'
  | 'shrine-day'
  | 'shrine-night'
  | 'street-day'
  | 'street-night';

interface Layer {
  key: AmbienceKey;
  gain: GainNode;
  sources: AudioScheduledSourceNode[];
  extras: AudioNode[];
  timer: number;
  alive: boolean;
}

let noiseCache: AudioBuffer | null = null;
let current: Layer | null = null;
let desiredKey: AmbienceKey | null = null;

/** 4 秒白噪，循环播放时听不出接缝。 */
function getNoise(ctx: AudioContext): AudioBuffer {
  if (noiseCache) return noiseCache;
  const length = Math.floor(ctx.sampleRate * 4);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  noiseCache = buffer;
  return buffer;
}

function addLfo(
  layer: Layer,
  ctx: AudioContext,
  rate: number,
  depth: number,
  target: AudioParam,
  type: OscillatorType = 'sine',
): void {
  const lfo = ctx.createOscillator();
  lfo.type = type;
  lfo.frequency.value = rate;
  const amount = ctx.createGain();
  amount.gain.value = depth;
  lfo.connect(amount);
  amount.connect(target);
  lfo.start();
  layer.sources.push(lfo);
  layer.extras.push(amount);
}

interface NoiseOptions {
  type: BiquadFilterType;
  freq: number;
  q?: number;
  gain: number;
  sweep?: { rate: number; depth: number };
}

function addNoise(layer: Layer, ctx: AudioContext, opts: NoiseOptions): void {
  const source = ctx.createBufferSource();
  source.buffer = getNoise(ctx);
  source.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = opts.type;
  filter.frequency.value = opts.freq;
  filter.Q.value = opts.q ?? 0.7;

  const gain = ctx.createGain();
  gain.gain.value = opts.gain;

  source.connect(filter);
  filter.connect(gain);
  gain.connect(layer.gain);
  source.start();

  if (opts.sweep) addLfo(layer, ctx, opts.sweep.rate, opts.sweep.depth, filter.frequency);
  layer.sources.push(source);
  layer.extras.push(filter, gain);
}

interface ToneOptions {
  freq: number;
  type: OscillatorType;
  gain: number;
  am?: { rate: number; depth: number; type?: OscillatorType };
}

function addTone(layer: Layer, ctx: AudioContext, opts: ToneOptions): void {
  const osc = ctx.createOscillator();
  osc.type = opts.type;
  osc.frequency.value = opts.freq;

  const gain = ctx.createGain();
  gain.gain.value = opts.gain;

  osc.connect(gain);
  gain.connect(layer.gain);
  osc.start();

  if (opts.am) addLfo(layer, ctx, opts.am.rate, opts.am.depth, gain.gain, opts.am.type ?? 'sine');
  layer.sources.push(osc);
  layer.extras.push(gain);
}

/** 一次性短音（门铃/餐具/键盘/风铃），自己回收。 */
function blip(
  ctx: AudioContext,
  out: AudioNode,
  freq: number,
  duration: number,
  peak: number,
  type: OscillatorType = 'triangle',
): void {
  const at = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(peak, at + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
  osc.connect(gain);
  gain.connect(out);
  osc.start(at);
  osc.stop(at + duration + 0.02);
  osc.onended = () => {
    try {
      osc.disconnect();
      gain.disconnect();
    } catch {
      // 已断开
    }
  };
}

/** 随机间隔的偶发事件；层销毁时由 dispose 清掉。 */
function schedule(layer: Layer, minMs: number, maxMs: number, fn: () => void): void {
  const again = () => {
    if (!layer.alive) return;
    layer.timer = window.setTimeout(
      () => {
        if (!layer.alive) return;
        try {
          fn();
        } catch {
          // 单次失败不影响后续
        }
        again();
      },
      minMs + Math.random() * (maxMs - minMs),
    );
  };
  again();
}

function buildLayer(ctx: AudioContext, key: AmbienceKey): Layer {
  const gain = ctx.createGain();
  gain.gain.value = 0.0001;
  const layer: Layer = { key, gain, sources: [], extras: [], timer: 0, alive: true };

  switch (key) {
    case 'apartment-day':
      addNoise(layer, ctx, { type: 'lowpass', freq: 380, q: 0.7, gain: 0.012, sweep: { rate: 0.08, depth: 60 } });
      break;

    case 'apartment-night':
      addTone(layer, ctx, { freq: 4300, type: 'triangle', gain: 0.006, am: { rate: 7.5, depth: 0.004, type: 'square' } });
      addNoise(layer, ctx, { type: 'bandpass', freq: 4000, q: 6, gain: 0.004 });
      break;

    case 'store-day':
      addTone(layer, ctx, { freq: 58, type: 'sine', gain: 0.02 });
      addNoise(layer, ctx, { type: 'lowpass', freq: 300, q: 0.8, gain: 0.01 });
      break;

    case 'store-night':
      addTone(layer, ctx, { freq: 58, type: 'sine', gain: 0.026 });
      addNoise(layer, ctx, { type: 'lowpass', freq: 320, q: 0.8, gain: 0.013 });
      schedule(layer, 5000, 11000, () => {
        blip(ctx, layer.gain, 880, 0.18, 0.03);
        blip(ctx, layer.gain, 660, 0.22, 0.026);
      });
      break;

    case 'cafe-day':
      addNoise(layer, ctx, { type: 'lowpass', freq: 500, q: 0.7, gain: 0.012 });
      addNoise(layer, ctx, { type: 'highpass', freq: 2000, q: 0.6, gain: 0.005 });
      schedule(layer, 7000, 15000, () => {
        addOneShotNoise(ctx, layer.gain, 0.02, 0.42);
      });
      break;

    case 'cafe-night':
      addNoise(layer, ctx, { type: 'lowpass', freq: 420, q: 0.7, gain: 0.009 });
      schedule(layer, 9000, 18000, () => blip(ctx, layer.gain, 1320, 0.3, 0.018));
      break;

    case 'restaurant-day':
      addNoise(layer, ctx, { type: 'bandpass', freq: 600, q: 1, gain: 0.016, sweep: { rate: 0.22, depth: 140 } });
      schedule(layer, 3500, 9000, () => {
        blip(ctx, layer.gain, 2100 + Math.random() * 900, 0.12, 0.016, 'sine');
      });
      break;

    case 'restaurant-night':
      addNoise(layer, ctx, { type: 'bandpass', freq: 550, q: 1.1, gain: 0.011, sweep: { rate: 0.18, depth: 120 } });
      break;

    case 'school-day':
      addNoise(layer, ctx, { type: 'bandpass', freq: 500, q: 1.2, gain: 0.015, sweep: { rate: 0.3, depth: 120 } });
      break;

    case 'classroom-night':
      addTone(layer, ctx, { freq: 100, type: 'sine', gain: 0.004 });
      addNoise(layer, ctx, { type: 'highpass', freq: 6000, q: 0.5, gain: 0.003 });
      break;

    case 'lab':
      addNoise(layer, ctx, { type: 'lowpass', freq: 700, q: 0.7, gain: 0.014 });
      addTone(layer, ctx, { freq: 120, type: 'sine', gain: 0.006 });
      break;

    case 'club':
      addNoise(layer, ctx, { type: 'lowpass', freq: 260, q: 0.6, gain: 0.013, sweep: { rate: 0.1, depth: 40 } });
      addTone(layer, ctx, { freq: 92, type: 'sine', gain: 0.004 });
      break;

    case 'netcafe':
      addNoise(layer, ctx, { type: 'lowpass', freq: 500, q: 0.7, gain: 0.018 });
      schedule(layer, 400, 1500, () => {
        blip(ctx, layer.gain, 1500 + Math.random() * 1200, 0.05, 0.012, 'square');
      });
      break;

    case 'shrine-day':
      addNoise(layer, ctx, { type: 'bandpass', freq: 1200, q: 0.6, gain: 0.02, sweep: { rate: 0.07, depth: 600 } });
      break;

    case 'shrine-night':
      addNoise(layer, ctx, { type: 'bandpass', freq: 1000, q: 0.6, gain: 0.014, sweep: { rate: 0.06, depth: 500 } });
      addTone(layer, ctx, { freq: 4400, type: 'triangle', gain: 0.004, am: { rate: 8, depth: 0.003, type: 'square' } });
      schedule(layer, 20000, 40000, () => {
        [1568, 2093, 2637].forEach((freq, i) => {
          window.setTimeout(() => {
            if (layer.alive) blip(ctx, layer.gain, freq, 1.6, 0.014, 'sine');
          }, i * 180);
        });
      });
      break;

    case 'street-day':
      addNoise(layer, ctx, { type: 'lowpass', freq: 600, q: 0.7, gain: 0.014, sweep: { rate: 0.05, depth: 180 } });
      break;

    case 'street-night':
      addNoise(layer, ctx, { type: 'lowpass', freq: 400, q: 0.7, gain: 0.01, sweep: { rate: 0.04, depth: 120 } });
      schedule(layer, 12000, 26000, () => addOneShotNoise(ctx, layer.gain, 0.012, 1.4));
      break;
  }

  return layer;
}

/** 蒸汽/车流这类"一段噪声"，用完自回收。 */
function addOneShotNoise(ctx: AudioContext, out: AudioNode, peak: number, duration: number): void {
  const at = ctx.currentTime;
  const source = ctx.createBufferSource();
  source.buffer = getNoise(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = 1600;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(peak, at + duration * 0.25);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(out);
  source.start(at);
  source.stop(at + duration + 0.05);
  source.onended = () => {
    try {
      source.disconnect();
      filter.disconnect();
      gain.disconnect();
    } catch {
      // 已断开
    }
  };
}

function dispose(layer: Layer): void {
  layer.alive = false;
  if (layer.timer) window.clearTimeout(layer.timer);
  const ctx = layer.gain.context;
  const at = ctx.currentTime;
  layer.gain.gain.cancelScheduledValues(at);
  layer.gain.gain.setTargetAtTime(0.0001, at, 0.2);
  window.setTimeout(
    () => {
      for (const source of layer.sources) {
        try {
          source.stop();
        } catch {
          // 已停止
        }
        try {
          source.disconnect();
        } catch {
          // 已断开
        }
      }
      try {
        layer.gain.disconnect();
      } catch {
        // 已断开
      }
    },
    900,
  );
}

/** 切环境音；相同 key 且已在播时直接返回。 */
export function setAmbience(key: AmbienceKey | null): void {
  desiredKey = key;

  const bus = getBus();
  if (!bus) return;
  const opts = getOptions();

  if (!key || !opts.enabled || !opts.ambience) {
    if (current) {
      dispose(current);
      current = null;
    }
    return;
  }

  if (current?.key === key) return;
  // 未解锁（还没用户手势）时先记住，解锁后由 refreshAudio 补建
  if (bus.ctx.state !== 'running') return;

  const previous = current;
  const layer = buildLayer(bus.ctx, key);
  layer.gain.connect(bus.amb);
  const at = bus.ctx.currentTime;
  layer.gain.gain.setValueAtTime(0.0001, at);
  layer.gain.gain.linearRampToValueAtTime(1, at + 0.9);
  current = layer;
  if (previous) dispose(previous);
}

/** 解锁 / 开关变化后重建当前环境音。 */
export function refreshAmbience(): void {
  if (!desiredKey) return;
  if (current) {
    dispose(current);
    current = null;
  }
  const key = desiredKey;
  desiredKey = null;
  setAmbience(key);
}

export function currentAmbience(): AmbienceKey | null {
  return current?.key ?? desiredKey;
}
