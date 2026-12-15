/**
 * 环境音：按地点 × 昼夜的程序化氛围层（成熟商业 Galgame 方向：温润、柔和、零高频刺耳）。
 *
 * 设计准则：
 * - 常驻底色只来自两份自制的「低频空气」噪声——布朗噪声（室内暖木、深色空间）
 *   与粉红噪声（风、户外、木质空间的呼吸）。室内截止 ≤ 420Hz，户外 ≤ 680Hz，
 *   增益 0.012–0.025，只做不抢戏的空间底，始终低在对白与 BGM 之下。
 * - 偶发细节（挂钟、门铃、瓷响、钟琴、铜风铃、软轴键盘）一律纯 sine、软起音、
 *   指数自然衰减；需要空间感的只送一点点 bus.reverb。唱名集中在 220–880Hz，
 *   没有任何刺耳的高频能量。
 * - 禁止 square / sawtooth；任何常驻振荡器频点 ≤ 900Hz。
 * - 换场 1.1s 余弦交叉淡化；同刻最多两层存活；dispose 停表、停源、断链，不留泄漏。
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

/* ────────────────────────── 常量 ────────────────────────── */

/** 噪声循环长度（秒）。 */
const LOOP_SECONDS = 5;
/** 循环首尾交叉淡化长度（秒），防接缝咔哒。 */
const LOOP_FADE_SECONDS = 0.25;
/** 任何常驻振荡器的频率硬上限（LFO 只用个位数 Hz，常驻纯音 85Hz，远低于此）。 */
const STEADY_OSC_CEILING = 900;
/** 偶发音的默认低通上限，所有事件都低于它。 */
const WARM_CUTOFF = 900;
/** 换场交叉淡化时长。 */
const FADE_SECONDS = 1.1;
/** 指数渐变的最低电平。 */
const SILENT = 0.0001;
/** 底色总线天花板：所有常驻噪声叠加后的最高显示电平。 */
const BED_CEILING = 0.06;

interface Layer {
  key: AmbienceKey;
  /** 常驻源（循环噪声、LFO 振荡器、极低纯音）。 */
  sources: AudioScheduledSourceNode[];
  /** 常驻中间节点（滤波、增益、削波器）。 */
  extras: AudioNode[];
  /** 本层触发过、尚未回收的一次性节点。 */
  events: Set<AudioNode>;
  /** 本层所有计时器 id（重复调度 + 错开小延时 + 回收保险）。 */
  timers: Set<number>;
  /** 底色总线：常驻噪声都汇入这里。 */
  bed: GainNode;
  /** 层输出（淡入淡出作用在这里，1s 后连到 bus.amb）。 */
  master: GainNode;
  alive: boolean;
}

let brownCache: AudioBuffer | null = null;
let pinkCache: AudioBuffer | null = null;
let current: Layer | null = null;
let desiredKey: AmbienceKey | null = null;

/* ────────────────────────── 小工具 ────────────────────────── */

const rand = (min: number, max: number): number => min + Math.random() * (max - min);
const randInt = (min: number, max: number): number => Math.floor(rand(min, max + 1));

function disconnectNode(node: AudioNode): void {
  try {
    node.disconnect();
  } catch {
    // 已断开
  }
}

function stopSource(source: AudioScheduledSourceNode): void {
  try {
    source.stop();
  } catch {
    // 未 start 或已 stop
  }
  try {
    source.disconnect();
  } catch {
    // 已断开
  }
}

/** 软削波（tanh）曲线：把峰值圆润地压进 ±1，杜绝数字过载与硬削高频。 */
function softClipCurve(drive: number): Float32Array<ArrayBuffer> {
  const steps = 2048;
  const curve = new Float32Array(steps);
  const norm = Math.tanh(drive);
  for (let i = 0; i < steps; i += 1) {
    const x = (i / (steps - 1)) * 2 - 1;
    curve[i] = x === 0 ? 0 : Math.tanh(drive * x) / norm;
  }
  return curve;
}

function createShaper(ctx: AudioContext, drive: number): WaveShaperNode {
  const shaper = ctx.createWaveShaper();
  shaper.curve = softClipCurve(drive);
  shaper.oversample = '2x';
  return shaper;
}

/* ────────────────────────── 噪声底 ────────────────────────── */

/** 极端样本保护：万一溢出到 ±1 之外也静默夹住，绝不产生爆音。 */
function sanitize(buffer: AudioBuffer): AudioBuffer {
  for (let ch = 0; ch < buffer.numberOfChannels; ch += 1) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < data.length; i += 1) {
      const v = data[i];
      data[i] = v > 1 ? 1 : v < -1 ? -1 : v;
    }
  }
  return buffer;
}

/**
 * 首尾无缝循环交叉淡化：输入长度 = length + fade 的原始采样 raw，
 * 把尾部 [length .. length+fade) 按余弦淡出叠回头部 [0 .. fade)，输出长度为 length 的无缝循环缓冲。
 */
function finalizeSeamlessLoop(ctx: AudioContext, raw: Float32Array, length: number, fade: number, targetRms: number): AudioBuffer {
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  let mean = 0;
  for (let i = 0; i < raw.length; i += 1) mean += raw[i];
  mean /= raw.length;
  for (let i = 0; i < raw.length; i += 1) raw[i] -= mean;

  for (let i = 0; i < length; i += 1) data[i] = raw[i];
  const count = Math.min(fade, Math.floor(length / 2));
  for (let i = 0; i < count; i += 1) {
    const blend = 0.5 - 0.5 * Math.cos((Math.PI * (i + 1)) / (count + 1)); // 0 → 1
    data[i] = raw[i] * blend + raw[length + i] * (1 - blend);
  }

  let energy = 0;
  for (let i = 0; i < length; i += 1) energy += data[i] * data[i];
  const rms = Math.sqrt(energy / length);
  if (!(rms > 0) || !Number.isFinite(rms)) {
    data.fill(0);
    return buffer;
  }
  const scale = targetRms / rms;
  for (let i = 0; i < length; i += 1) data[i] *= scale;
  return sanitize(buffer);
}

/**
 * 一阶积分布朗噪声（-6dB/倍频程的暖色尾音），5s 无缝循环。
 * 预热 1s 让泄漏积分进入稳态，再做去均值、首尾余弦无缝拼接与 RMS 归一化。
 */
export function getBrownNoise(ctx: AudioContext): AudioBuffer {
  if (brownCache && brownCache.sampleRate === ctx.sampleRate) return brownCache;

  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(rate * LOOP_SECONDS));
  const fade = Math.floor(rate * LOOP_FADE_SECONDS);
  const raw = new Float32Array(length + fade);
  const step = 0.02;

  let last = 0;
  for (let i = 0; i < rate; i += 1) last = (last + step * (Math.random() * 2 - 1)) / 1.02;
  for (let i = 0; i < raw.length; i += 1) {
    last = (last + step * (Math.random() * 2 - 1)) / 1.02;
    raw[i] = last;
  }

  brownCache = finalizeSeamlessLoop(ctx, raw, length, fade, 0.22);
  return brownCache;
}

/**
 * 粉红噪声：Paul Kellet（1997）滤波器的浮点实现，5s 无缝循环。
 */
export function getPinkNoise(ctx: AudioContext): AudioBuffer {
  if (pinkCache && pinkCache.sampleRate === ctx.sampleRate) return pinkCache;

  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(rate * LOOP_SECONDS));
  const fade = Math.floor(rate * LOOP_FADE_SECONDS);
  const raw = new Float32Array(length + fade);

  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    raw[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.1;
    b6 = white * 0.115926;
  }

  pinkCache = finalizeSeamlessLoop(ctx, raw, length, fade, 0.18);
  return pinkCache;
}

/* ────────────────────────── 层内登记 ────────────────────────── */

function trackTimer(layer: Layer, id: number): number {
  layer.timers.add(id);
  return id;
}

/** 一次性音回收：从层登记表移除并断开所有中转节点。 */
function recycle(layer: Layer, nodes: AudioNode[]): void {
  for (const node of nodes) {
    disconnectNode(node);
    layer.events.delete(node);
  }
}

/** 登记一次性节点；层已销毁则返回 false，调用方不再 start。 */
function claimEvent(layer: Layer, nodes: AudioNode[]): boolean {
  if (!layer.alive) return false;
  for (const node of nodes) layer.events.add(node);
  return true;
}

/** 慢速 LFO → AudioParam（纯 sine，个位数 Hz，只调制滤波截止）。 */
function addLfo(layer: Layer, ctx: AudioContext, rate: number, depth: number, target: AudioParam): void {
  if (!(rate > 0) || rate * 4 > STEADY_OSC_CEILING) return;
  const lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.value = rate;
  const amount = ctx.createGain();
  amount.gain.value = depth;
  lfo.connect(amount);
  amount.connect(target);
  try {
    lfo.start();
  } catch {
    disconnectNode(amount);
    disconnectNode(lfo);
    return;
  }
  layer.sources.push(lfo);
  layer.extras.push(amount);
}

/* ────────────────────────── 常驻底色 ────────────────────────── */

interface NoiseOptions {
  kind: 'brown' | 'pink';
  type: 'lowpass' | 'bandpass';
  freq: number;
  /** 仅 bandpass 有意义；一律 ≤ 0.8，宽而温和。 */
  q?: number;
  gain: number;
  /** 慢呼吸调制滤波截止：rate（Hz）/ depth（±Hz）。 */
  sweep?: { rate: number; depth: number };
}

/** 常驻空气底色：循环噪声 → 温和滤波 → 底色总线。 */
function addNoise(layer: Layer, ctx: AudioContext, opts: NoiseOptions): void {
  const source = ctx.createBufferSource();
  source.buffer = opts.kind === 'brown' ? getBrownNoise(ctx) : getPinkNoise(ctx);
  source.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = opts.type;
  filter.frequency.value = opts.freq;
  filter.Q.value = Math.min(0.8, Math.max(0.3, opts.q ?? 0.5));

  const gain = ctx.createGain();
  gain.gain.value = opts.gain;

  source.connect(filter);
  filter.connect(gain);
  gain.connect(layer.bed);
  try {
    source.start();
  } catch {
    disconnectNode(gain);
    disconnectNode(filter);
    disconnectNode(source);
    return;
  }

  layer.sources.push(source);
  layer.extras.push(filter, gain);
  if (opts.sweep) addLfo(layer, ctx, opts.sweep.rate, opts.sweep.depth, filter.frequency);
}

/** 常驻极低纯音（冷柜压缩机一类）：纯 sine 85Hz，绝无高频。 */
function addTone(layer: Layer, ctx: AudioContext, freq: number, gainValue: number): void {
  if (freq > STEADY_OSC_CEILING) return;
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.value = freq;
  const gain = ctx.createGain();
  gain.gain.value = gainValue;
  osc.connect(gain);
  gain.connect(layer.bed);
  try {
    osc.start();
  } catch {
    disconnectNode(gain);
    disconnectNode(osc);
    return;
  }
  layer.sources.push(osc);
  layer.extras.push(gain);
}

/* ────────────────────────── 一次性声音 ────────────────────────── */

interface PingOptions {
  /** 主音（Hz）。 */
  freq: number;
  /** 第二音（双音门铃）。 */
  freq2?: number;
  /** 两音间隔（秒），默认 0.18s。 */
  gap?: number;
  /** 起音后滑向的频率（挂钟的"木质"下行）。 */
  glideTo?: number;
  /** 第二音是否也做 glide（默认只有第一音）。 */
  glideSecond?: boolean;
  /** 软起音时长（秒）。 */
  attack: number;
  /** 指数衰减时长（秒，从起音峰值算起）。 */
  decay: number;
  /** 峰值。 */
  peak: number;
  /** 本事件低通上限，默认 900Hz。 */
  cutoff?: number;
  /** 混响送出比例（0–1），默认不送。 */
  reverb?: number;
  /** 错开延迟（秒）。 */
  delay?: number;
}

interface VoiceSpan {
  start: number;
  stop: number;
}

/**
 * 一个偶发单音（可双音）：纯 sine → 低通 → 软削波 → 层总线（+ 可选混响送）。
 * 软起音 + 指数衰减，结束即回收；层销毁时也会被统一清理。
 */
function ping(ctx: AudioContext, layer: Layer, opts: PingOptions): void {
  if (!layer.alive) return;

  const base = ctx.currentTime + Math.max(0, opts.delay ?? 0);
  const cutoff = Math.min(WARM_CUTOFF, Math.max(80, opts.cutoff ?? WARM_CUTOFF));
  const gap = opts.gap ?? 0.18;
  const span: VoiceSpan = {
    start: base,
    stop: base + gap + opts.attack + opts.decay + 0.03,
  };

  const nodes: AudioNode[] = [];
  const ended = () => recycle(layer, nodes);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  filter.Q.value = 0.5;

  const shaper = createShaper(ctx, 1.15);

  const out = ctx.createGain();
  out.gain.value = 1;

  out.connect(layer.bed);
  filter.connect(shaper);
  shaper.connect(out);
  nodes.push(filter, shaper, out);

  if (opts.reverb && opts.reverb > 0) {
    const bus = getBus();
    if (bus) {
      const send = ctx.createGain();
      send.gain.value = Math.min(1, opts.reverb);
      out.connect(send);
      send.connect(bus.reverb);
      nodes.push(send);
    }
  }

  const voices: Array<{ freq: number; at: number; glide?: number }> =
    opts.freq2 !== undefined
      ? [
          { freq: opts.freq, at: base, glide: opts.glideTo },
          { freq: opts.freq2, at: base + gap, glide: opts.glideSecond ? opts.glideTo : undefined },
        ]
      : [{ freq: opts.freq, at: base, glide: opts.glideTo }];

  const voiceSchedules: Array<{ osc: OscillatorNode; at: number; stopAt: number }> = [];

  for (const voice of voices) {
    const at = voice.at;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(Math.min(STEADY_OSC_CEILING, voice.freq), at);
    if (voice.glide !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, Math.min(STEADY_OSC_CEILING, voice.glide)),
        at + Math.min(0.12, opts.decay),
      );
    }

    const env = ctx.createGain();
    env.gain.value = 0;
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(opts.peak, at + opts.attack);
    env.gain.exponentialRampToValueAtTime(SILENT, at + opts.attack + opts.decay);
    env.gain.setValueAtTime(0, at + opts.attack + opts.decay + 0.001);

    osc.connect(env);
    env.connect(filter);
    nodes.push(osc, env);
    voiceSchedules.push({ osc, at, stopAt: at + opts.attack + opts.decay + 0.03 });
  }

  if (!claimEvent(layer, nodes)) {
    recycle(layer, nodes);
    return;
  }

  try {
    for (const item of voiceSchedules) {
      item.osc.start(item.at);
      item.osc.stop(item.stopAt);
    }
  } catch {
    ended();
    return;
  }

  // 每个振荡器都会 onended；用计数器保证只回收一次
  let left = voiceSchedules.length;
  const onEnd = () => {
    left -= 1;
    if (left <= 0) ended();
  };
  for (const item of voiceSchedules) item.osc.onended = onEnd;

  // 回收保险：onended 因故不触发时也能按时断开
  const guardMs = (span.stop - ctx.currentTime) * 1000 + 400;
  trackTimer(
    layer,
    window.setTimeout(() => ended(), Math.max(0, guardMs)),
  );
}

interface SweepOptions {
  kind: 'brown' | 'pink';
  /** 截止上限（Hz）。 */
  cutoff: number;
  peak: number;
  /** 总时长（秒）。 */
  duration: number;
  q?: number;
}

/**
 * 一段"空气掠过"（远处车流 / 暖风起伏）：噪声切片 → 柔和低通（截止随包络开合）
 * → 慢起慢落包络，用完自回收。
 */
function airSweep(ctx: AudioContext, layer: Layer, opts: SweepOptions): void {
  if (!layer.alive) return;

  const start = ctx.currentTime;
  const duration = Math.max(0.2, opts.duration);
  const cutoff = Math.min(WARM_CUTOFF, Math.max(80, opts.cutoff));

  const source = ctx.createBufferSource();
  source.buffer = opts.kind === 'brown' ? getBrownNoise(ctx) : getPinkNoise(ctx);
  source.loop = true;
  // 随机循环起点，每次掠过的"纹理"都不同
  const loopLen = source.buffer.duration;
  const offset = Math.random() * Math.max(0, loopLen - duration - 0.05);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = Math.min(0.8, Math.max(0.3, opts.q ?? 0.45));
  filter.frequency.setValueAtTime(cutoff * 0.65, start);
  filter.frequency.linearRampToValueAtTime(cutoff, start + duration * 0.45);
  filter.frequency.linearRampToValueAtTime(cutoff * 0.6, start + duration);

  const env = ctx.createGain();
  env.gain.setValueAtTime(SILENT, start);
  env.gain.linearRampToValueAtTime(opts.peak, start + duration * 0.45);
  env.gain.linearRampToValueAtTime(SILENT, start + duration);

  source.connect(filter);
  filter.connect(env);
  env.connect(layer.bed);

  const nodes: AudioNode[] = [source, filter, env];
  const ended = () => recycle(layer, nodes);
  if (!claimEvent(layer, nodes)) {
    recycle(layer, nodes);
    return;
  }

  try {
    source.start(start, offset, duration + 0.08);
    source.stop(start + duration + 0.08);
  } catch {
    ended();
    return;
  }
  source.onended = ended;
  trackTimer(
    layer,
    window.setTimeout(() => ended(), (duration + 0.4) * 1000),
  );
}

/* ────────────────────────── 调度 ────────────────────────── */

/**
 * 偶发事件调度：首响在 1/3 区间内（不刚进场景就撞事件），之后每次间隔在
 * [minMs, maxMs] 内均匀抖动。所有计时器都登记进层，dispose 时统一清掉。
 */
function schedule(layer: Layer, minMs: number, maxMs: number, fn: () => void): void {
  const run = () => {
    if (!layer.alive) return;
    try {
      fn();
    } catch {
      // 单次失败不影响后续
    }
  };

  const loop = () => {
    if (!layer.alive) return;
    const id = window.setTimeout(() => {
      layer.timers.delete(id);
      run();
      loop();
    }, rand(minMs, maxMs));
    trackTimer(layer, id);
  };

  const first = window.setTimeout(() => {
    layer.timers.delete(first);
    run();
    loop();
  }, rand(minMs, maxMs) / 3);
  trackTimer(layer, first);
}

/** 错开音用的小延时；同样登记进层。 */
function later(layer: Layer, ms: number, fn: () => void): void {
  if (!layer.alive) return;
  const id = window.setTimeout(() => {
    layer.timers.delete(id);
    if (layer.alive) fn();
  }, ms);
  trackTimer(layer, id);
}

/* ────────────────────────── 配方 ────────────────────────── */

function buildLayer(ctx: AudioContext, key: AmbienceKey): Layer {
  const layer: Layer = {
    key,
    sources: [],
    extras: [],
    events: new Set<AudioNode>(),
    timers: new Set<number>(),
    bed: ctx.createGain(),
    master: ctx.createGain(),
    alive: true,
  };

  // 底色总线：软削波保护，避免多路低频叠加过载，同时保持各路配方设定的真实增益（1.0）
  const bedClip = createShaper(ctx, 1.05);
  const bedCeil = ctx.createGain();
  bedCeil.gain.value = 1;
  layer.bed.connect(bedClip);
  bedClip.connect(bedCeil);
  bedCeil.connect(layer.master);
  layer.extras.push(layer.bed, bedClip, bedCeil);

  // 层输出：淡入淡出作用在这里；由 setAmbience 接到 bus.amb
  layer.extras.push(layer.master);

  switch (key) {
    /* ── 公寓 ─────────────────────────────────────────── */
    case 'apartment-day':
      // 温暖室内底色（布朗低通 300Hz，0.06Hz 慢呼吸 ±35Hz）
      addNoise(layer, ctx, {
        kind: 'brown',
        type: 'lowpass',
        freq: 300,
        q: 0.5,
        gain: 0.02,
        sweep: { rate: 0.06, depth: 35 },
      });
      // 窗外极轻微的粉红风声
      addNoise(layer, ctx, { kind: 'pink', type: 'lowpass', freq: 520, q: 0.45, gain: 0.008 });
      break;

    case 'apartment-night':
      // 静谧深夜房间空气
      addNoise(layer, ctx, { kind: 'brown', type: 'lowpass', freq: 220, q: 0.5, gain: 0.016 });
      // 每 10–18s 极轻的木质挂钟/窗檐轻叩：360→280Hz，12ms 起音，90ms 衰减
      schedule(layer, 10000, 18000, () => {
        ping(ctx, layer, {
          freq: 360,
          glideTo: 280,
          attack: 0.012,
          decay: 0.09,
          peak: 0.007,
          cutoff: 900,
          reverb: 0.18,
        });
      });
      break;

    /* ── 便利店 ───────────────────────────────────────── */
    case 'store-day':
      // 柔和低频冷柜暖风 + 极轻 85Hz 压缩机铺垫
      addNoise(layer, ctx, { kind: 'brown', type: 'lowpass', freq: 240, q: 0.5, gain: 0.02 });
      addTone(layer, ctx, 85, 0.003);
      break;

    case 'store-night':
      addNoise(layer, ctx, { kind: 'brown', type: 'lowpass', freq: 240, q: 0.5, gain: 0.02 });
      addTone(layer, ctx, 85, 0.003);
      // 每 18–32s 极轻柔的远处便利店双音门铃：587.33Hz → 440Hz，间隔 180ms，900Hz 低通
      schedule(layer, 18000, 32000, () => {
        ping(ctx, layer, {
          freq: 587.33,
          freq2: 440,
          gap: 0.18,
          attack: 0.018,
          decay: 0.45,
          peak: 0.008,
          cutoff: 900,
          reverb: 0.3,
        });
      });
      break;

    /* ── 咖啡馆 ───────────────────────────────────────── */
    case 'cafe-day':
    case 'cafe-night':
      // 温暖木质空间感：粉红低通 380Hz，慢呼吸
      addNoise(layer, ctx, {
        kind: 'pink',
        type: 'lowpass',
        freq: 380,
        q: 0.45,
        gain: 0.016,
        sweep: { rate: 0.05, depth: 30 },
      });
      // 每 11–22s 柔和木杯轻放声：460–560Hz 纯 sine，12ms 起音，0.12s 衰减
      schedule(layer, 11000, 22000, () => {
        ping(ctx, layer, {
          freq: rand(460, 560),
          attack: 0.012,
          decay: 0.12,
          peak: 0.007,
          cutoff: 900,
          reverb: 0.15,
        });
      });
      if (key === 'cafe-day') {
        // 每 14–26s 柔和暖风起伏：粉红噪声，620Hz 低通，1.4s 软包络
        schedule(layer, 14000, 26000, () => {
          airSweep(ctx, layer, { kind: 'pink', cutoff: 620, peak: 0.01, duration: 1.4, q: 0.4 });
        });
      }
      break;

    /* ── 家庭餐厅 ─────────────────────────────────────── */
    case 'restaurant-day':
    case 'restaurant-night':
      // 柔和低中频暖流：粉红带通 340Hz Q=0.65，0.1Hz 慢起伏（夜更轻更慢）
      addNoise(layer, ctx, {
        kind: 'pink',
        type: 'bandpass',
        freq: 340,
        q: 0.65,
        gain: key === 'restaurant-day' ? 0.016 : 0.012,
        sweep: { rate: 0.1, depth: 18 },
      });
      // 偶发柔和低音瓷器轻响：520–660Hz
      schedule(layer, key === 'restaurant-day' ? 7000 : 11000, key === 'restaurant-day' ? 14000 : 21000, () => {
        ping(ctx, layer, {
          freq: rand(520, 660),
          attack: 0.014,
          decay: 0.16,
          peak: 0.006,
          cutoff: 900,
          reverb: 0.2,
        });
      });
      break;

    /* ── 学校 ─────────────────────────────────────────── */
    case 'school-day':
      // 午后操场柔和微风：粉红低通 560Hz，0.07Hz 慢呼吸
      addNoise(layer, ctx, {
        kind: 'pink',
        type: 'lowpass',
        freq: 560,
        q: 0.45,
        gain: 0.016,
        sweep: { rate: 0.07, depth: 55 },
      });
      // 每 28–48s 极远的柔和钟琴泛音：C5 / E5 / D5 依次错开 160ms，1.2s 长衰减，送混响
      schedule(layer, 28000, 48000, () => {
        [523.25, 659.25, 587.33].forEach((freq, i) => {
          later(layer, i * 160, () => {
            ping(ctx, layer, {
              freq,
              attack: 0.025,
              decay: 1.2,
              peak: 0.006,
              cutoff: 900,
              reverb: 0.5,
            });
          });
        });
      });
      break;

    case 'classroom-night':
      // 夜晚空教室的静谧空气
      addNoise(layer, ctx, { kind: 'brown', type: 'lowpass', freq: 200, q: 0.5, gain: 0.014 });
      break;

    /* ── 室内日常 ─────────────────────────────────────── */
    case 'lab':
      // 柔和通风底噪
      addNoise(layer, ctx, {
        kind: 'brown',
        type: 'lowpass',
        freq: 280,
        q: 0.5,
        gain: 0.016,
        sweep: { rate: 0.04, depth: 15 },
      });
      break;

    case 'club':
      addNoise(layer, ctx, {
        kind: 'brown',
        type: 'lowpass',
        freq: 240,
        q: 0.5,
        gain: 0.016,
        sweep: { rate: 0.06, depth: 20 },
      });
      break;

    case 'netcafe':
      // 柔和主机风声
      addNoise(layer, ctx, {
        kind: 'brown',
        type: 'lowpass',
        freq: 290,
        q: 0.5,
        gain: 0.018,
        sweep: { rate: 0.05, depth: 18 },
      });
      // 每 1.0–2.6s 沉稳软轴键盘的闷响 thock：230–310Hz，6ms 起音，32ms 衰减；偶尔连敲两三下
      schedule(layer, 1000, 2600, () => {
        const taps = randInt(1, 3);
        for (let i = 0; i < taps; i += 1) {
          later(layer, i * randInt(60, 130), () => {
            ping(ctx, layer, {
              freq: rand(230, 310),
              attack: 0.006,
              decay: 0.032,
              peak: 0.006,
              cutoff: 900,
            });
          });
        }
      });
      break;

    /* ── 神社 ─────────────────────────────────────────── */
    case 'shrine-day':
      // 林间微风：粉红低通 580Hz，0.05Hz 慢呼吸 ±110Hz
      addNoise(layer, ctx, {
        kind: 'pink',
        type: 'lowpass',
        freq: 580,
        q: 0.45,
        gain: 0.018,
        sweep: { rate: 0.05, depth: 110 },
      });
      break;

    case 'shrine-night':
      addNoise(layer, ctx, {
        kind: 'pink',
        type: 'lowpass',
        freq: 460,
        q: 0.45,
        gain: 0.014,
        sweep: { rate: 0.05, depth: 90 },
      });
      // 每 20–38s 远处温润的铜风铃：587.33 / 783.99 / 880Hz 依次错开，24ms 起音，1.8s 衰减
      schedule(layer, 20000, 38000, () => {
        const chimes: Array<[number, number]> = [
          [587.33, 0],
          [783.99, 0.21],
          [880, 0.41],
        ];
        for (const [freq, delay] of chimes) {
          later(layer, delay * 1000, () => {
            ping(ctx, layer, {
              freq,
              attack: 0.024,
              decay: 1.8,
              peak: 0.007,
              cutoff: 900,
              reverb: 0.55,
            });
          });
        }
      });
      break;

    /* ── 街道 ─────────────────────────────────────────── */
    case 'street-day':
    case 'street-night':
      // 远街空气底色
      addNoise(layer, ctx, {
        kind: 'brown',
        type: 'lowpass',
        freq: key === 'street-day' ? 360 : 280,
        q: 0.5,
        gain: key === 'street-day' ? 0.018 : 0.014,
        sweep: { rate: 0.045, depth: key === 'street-day' ? 30 : 22 },
      });
      // 每 12–24s 远处柔和车流低频掠过：布朗低通 320Hz，2.6s 慢起慢落
      schedule(layer, 12000, 24000, () => {
        airSweep(ctx, layer, { kind: 'brown', cutoff: 320, peak: 0.011, duration: 2.6, q: 0.45 });
      });
      break;

    default:
      break;
  }

  return layer;
}

/* ────────────────────────── 生命周期 ────────────────────────── */

/** 关闭一层：立刻停掉后续定时器，让当前底色在 1.1s 内平滑交叉淡出，淡出结束后统一停源断链。 */
function dispose(layer: Layer): void {
  layer.alive = false;
  for (const id of layer.timers) window.clearTimeout(id);
  layer.timers.clear();

  const ctx = layer.master.context as AudioContext;
  const gain = layer.master.gain;
  const at = ctx.currentTime;
  try {
    gain.cancelScheduledValues(at);
    const level = gain.value;
    gain.setValueAtTime(Math.max(SILENT, Number.isFinite(level) ? level : SILENT), at);
    gain.linearRampToValueAtTime(SILENT, at + FADE_SECONDS);
  } catch {
    // 忽略调度失败
  }

  window.setTimeout(() => {
    for (const source of layer.sources) stopSource(source);
    layer.sources.length = 0;

    for (const node of layer.events) disconnectNode(node);
    layer.events.clear();

    for (const node of layer.extras) disconnectNode(node);
    layer.extras.length = 0;

    disconnectNode(layer.bed);
    disconnectNode(layer.master);
  }, FADE_SECONDS * 1000 + 150);
}

/** 新层淡入：先生成偶发事件（层内第一响也有 1/3 区间保护），1.1s 平滑进入。 */
function fadeIn(layer: Layer, ctx: AudioContext): void {
  const gain = layer.master.gain;
  const at = ctx.currentTime;
  try {
    gain.cancelScheduledValues(at);
    gain.setValueAtTime(SILENT, at);
    gain.linearRampToValueAtTime(1, at + FADE_SECONDS);
  } catch {
    gain.value = 1;
  }
}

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
  // 未解锁（还没用户手势）时先记住，解锁后由 refreshAmbience 补建
  if (bus.ctx.state !== 'running') return;

  const previous = current;
  current = null;
  if (previous) dispose(previous);

  const ctx = bus.ctx;
  try {
    const layer = buildLayer(ctx, key);
    layer.master.connect(bus.amb);
    fadeIn(layer, ctx);
    current = layer;
  } catch {
    // 任何一步失败都静默跳过，环境音绝不能影响播放
    current = null;
  }
}

/** 解锁 / 开关变化后重建当前环境音。 */
export function refreshAmbience(): void {
  const key = desiredKey;
  if (!key) return;
  if (current) {
    dispose(current);
    current = null;
  }
  desiredKey = null;
  setAmbience(key);
}

export function currentAmbience(): AmbienceKey | null {
  return current?.key ?? desiredKey;
}
