/**
 * BGM：温润留白式毛毡钢琴（Felt Piano）+ 极轻暖色空气底垫。
 * 参考成熟商业 Galgame（Key 社 / 魔法使之夜）的配乐手法：不铺满、不咬字，
 * 只在安静的空气上零星点几粒琴音，把注意力留给台词。
 *
 * 两层结构：
 *  1. Air Pad —— 仅 2 个低中频纯 sine（根音 + 五度），经 420Hz 低通（Q=0.5）
 *     + 0.04Hz ±50Hz 极慢呼吸；单声部增益 0.018 / 0.011，不疲劳、不抢戏；
 *  2. Felt Piano —— 每 2.6~4.8s（tension 3.6~6.0s）从当前 mood 的音高池随机轻触 1 个音，
 *     30% 概率 160~240ms 后轻跟一个协和音，随后留出自然安静呼吸；连续两次不重复同一音。
 *     'tension' 额外叠加 1.15s 一次的极柔低频心跳（54 → 38Hz）。
 *
 * 换 mood 一律「交叉淡入淡出」：旧层 1.4s 指数衰减后销毁，新层 1.6s 柔和淡入，
 * 绝不对频率做任何滑音（原版那种换调滑音听感像警报声）。
 */
import { getBus, getOptions } from './context';

export type BgmMood = 'title' | 'daily-day' | 'daily-night' | 'tension' | 'reveal';

/** 层总增益目标。 */
const LAYER_LEVEL = 1;
/** 旧层指数衰减时间常数：约 1.4s 后只剩 ~3%。 */
const FADE_OUT_TC = 0.4;
/** 1.4s 淡出结束后再延迟片刻才剪断，避免可闻的尾音切口。 */
const FADE_OUT_DELAY = 1.4;
/** 新层淡入时长。 */
const FADE_IN = 1.6;

/** 毛毡钢琴：单音峰值 0.055（经 bgm 总线后落点温润清晰）；二次泛音峰值 0.008；层混响 send 0.48。 */
const PIANO_LEVEL = 0.055;
const PIANO_OVERTONE_LEVEL = 0.008;
const PIANO_FILTER_START = 980;
const PIANO_FILTER_END = 380;
/** 三次时间常数 ≈ 1.2s：980Hz 指数回落至 380Hz 的"毛毡化"过程。 */
const PIANO_FILTER_TC = 0.3;
const PIANO_ATTACK = 0.02;
const PIANO_DECAY = 2.6;
const PIANO_END = 0.0001;
const PIANO_SEND = 0.48;

/** 琴音间隔：常规 2.6~4.8s，tension 3.6~6.0s。 */
const NOTE_GAP: readonly [number, number] = [2.6, 4.8];
const TENSION_NOTE_GAP: readonly [number, number] = [3.6, 6.0];
/** 第二个协和音的跟随延迟与概率。 */
const FOLLOW_DELAY: readonly [number, number] = [0.16, 0.24];
const FOLLOW_CHANCE = 0.3;

/** tension 心跳。 */
const HEARTBEAT_PERIOD = 1.15;
const HEARTBEAT_FROM = 54;
const HEARTBEAT_TO = 38;
const HEARTBEAT_ATTACK = 0.024;
const HEARTBEAT_DECAY = 0.28;
const HEARTBEAT_LEVEL = 0.028;

interface MoodPalette {
  /** 底垫：根音、五度（Hz）。 */
  pad: readonly [number, number];
  /** 琴音音高池（Hz）。 */
  notes: readonly number[];
}

/** 五套 mood 的调性与音高池。 */
const PALETTES: Record<BgmMood, MoodPalette> = {
  // Dmaj9 暮色怀旧
  title: { pad: [146.83, 220.0], notes: [293.66, 369.99, 440.0, 554.37, 659.25] },
  // Gmaj9 晴朗午后
  'daily-day': { pad: [196.0, 293.66], notes: [293.66, 392.0, 440.0, 493.88, 587.33] },
  // Bm9 静夜微光
  'daily-night': { pad: [123.47, 185.0], notes: [246.94, 293.66, 369.99, 440.0, 554.37] },
  // Am9 悬疑屏息
  tension: { pad: [110.0, 164.81], notes: [220.0, 261.63, 329.63, 493.88] },
  // Fmaj9 澄明揭晓
  reveal: { pad: [174.61, 261.63], notes: [261.63, 329.63, 349.23, 440.0, 523.25, 659.25] },
};

interface AudioVoice {
  sources: OscillatorNode[];
  nodes: AudioNode[];
}

interface BgmLayer {
  mood: BgmMood;
  /** 层总增益，交叉淡入淡出作用于此（同时驱动干声与混响 send）。 */
  out: GainNode;
  /** 常驻节点（Air Pad 的滤波 / 增益 / 混响 send），销毁时统一 disconnect。 */
  nodes: AudioNode[];
  /** 常驻振荡器（Air Pad + LFO），销毁时统一 stop + disconnect。 */
  sources: OscillatorNode[];
  /** 下一粒琴音 / 下一记心跳的定时器。 */
  noteTimer: number;
  beatTimer: number;
  /** 当前这次调度里等待跟随音的定时器。 */
  followTimer: number;
  /** 正在发声尚未结束的一次性发声组（结束即自动移除，长时间游玩零内存增长）。 */
  voices: Set<AudioVoice>;
  /** 延迟销毁的定时器。 */
  fadeTimer: number;
  alive: boolean;
  /** 上一个发出的琴音，用来保证连续两次不重复。 */
  lastNote: number;
}

let layer: BgmLayer | null = null;
let desiredMood: BgmMood = 'title';

/* ------------------------------------------------------------------ */
/* 小工具                                                              */
/* ------------------------------------------------------------------ */

function safeStop(node: AudioScheduledSourceNode): void {
  try {
    node.stop();
  } catch {
    // 已经停过或从未 start
  }
}

function safeDisconnect(node: AudioNode): void {
  try {
    node.disconnect();
  } catch {
    // 已经断开
  }
}

function clearTimer(id: number): void {
  if (id) window.clearTimeout(id);
}

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/** 音高池共用常量，必然非空；兜底取首项只为让类型明确。 */
function randomFrom(pool: readonly number[]): number {
  return pool[Math.floor(Math.random() * pool.length)] ?? 0;
}

/** 新层 1.6s 柔和淡入（不用 setValueCurveAtTime，避免中途快切 mood 时触发 Web Audio 曲线冲突异常）。 */
function fadeInGain(ctx: BaseAudioContext, gain: GainNode): void {
  const at = ctx.currentTime;
  gain.gain.cancelScheduledValues(at);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(LAYER_LEVEL, at + FADE_IN);
}

/* ------------------------------------------------------------------ */
/* 第一层：Air Pad                                                     */
/* ------------------------------------------------------------------ */

function buildPad(ctx: AudioContext, palette: MoodPalette, target: AudioNode, nodes: AudioNode[], sources: OscillatorNode[]): void {
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  filter.Q.value = 0.5;
  filter.connect(target);
  nodes.push(filter);

  // 0.04Hz（25 秒一个来回）±50Hz 的呼吸：琴房窗帘被风轻推的那种起伏
  const lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.value = 0.04;
  const lfoAmount = ctx.createGain();
  lfoAmount.gain.value = 50;
  lfo.connect(lfoAmount);
  lfoAmount.connect(filter.frequency);
  sources.push(lfo);
  nodes.push(lfoAmount);

  const voices: ReadonlyArray<readonly [number, number]> = [
    [palette.pad[0], 0.018],
    [palette.pad[1], 0.011],
  ];
  for (const [frequency, peak] of voices) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    const gain = ctx.createGain();
    gain.gain.value = peak;
    osc.connect(gain);
    gain.connect(filter);
    sources.push(osc);
    nodes.push(gain);
  }
}

/* ------------------------------------------------------------------ */
/* 第二层：Felt Piano                                                  */
/* ------------------------------------------------------------------ */

/** 合成一粒毛毡钢琴音：基频 sine + 二次泛音 triangle → 专属低通 → 包络。 */
function createPianoVoice(
  ctx: AudioContext,
  frequency: number,
  startAt: number,
  nodes: AudioNode[],
  sources: OscillatorNode[],
): BiquadFilterNode {
  // 琴槌敲下最暖的一瞬是 980Hz，1.2s 内指数柔化回落至 380Hz——毛毡吸收高频的真实质感
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 0.5;
  filter.frequency.setValueAtTime(PIANO_FILTER_START, startAt);
  filter.frequency.setTargetAtTime(PIANO_FILTER_END, startAt, PIANO_FILTER_TC);
  nodes.push(filter);

  // 2.6s 之内指数衰减至 0.0001
  const envelope = ctx.createGain();
  envelope.gain.setValueAtTime(0, startAt);
  envelope.gain.linearRampToValueAtTime(PIANO_LEVEL, startAt + PIANO_ATTACK);
  envelope.gain.exponentialRampToValueAtTime(PIANO_END, startAt + PIANO_DECAY);
  envelope.connect(filter);
  nodes.push(envelope);

  // 基频
  const body = ctx.createOscillator();
  body.type = 'sine';
  body.frequency.value = frequency;
  const bodyGain = ctx.createGain();
  bodyGain.gain.value = 1;
  body.connect(bodyGain);
  bodyGain.connect(envelope);
  sources.push(body);
  nodes.push(bodyGain);

  // 二次泛音：峰值 0.005，提供木质敲击的轻微"棱角"，随后被低通吃掉
  const overtone = ctx.createOscillator();
  overtone.type = 'triangle';
  overtone.frequency.value = frequency * 2;
  const overtoneGain = ctx.createGain();
  overtoneGain.gain.value = PIANO_OVERTONE_LEVEL / PIANO_LEVEL;
  overtone.connect(overtoneGain);
  overtoneGain.connect(envelope);
  sources.push(overtone);
  nodes.push(overtoneGain);

  return filter;
}

/** 弹一粒音：汇入层输出 current.out（统一受淡入淡出控制，并由层 send 送入混响）。 */
function playNote(current: BgmLayer, frequency: number, delay: number): void {
  const bus = getBus();
  if (!bus || !current.alive) return;
  const ctx = bus.ctx;
  const startAt = ctx.currentTime + Math.max(0, delay);
  const nodes: AudioNode[] = [];
  const sources: OscillatorNode[] = [];

  const tone = createPianoVoice(ctx, frequency, startAt, nodes, sources);
  tone.connect(current.out);

  const voice: AudioVoice = { sources, nodes };
  current.voices.add(voice);

  // 两条振荡器都结束时，整组一次性节点只清理一次并从集合移除
  let remaining = sources.length;
  const onVoiceEnd = () => {
    remaining -= 1;
    if (remaining > 0) return;
    current.voices.delete(voice);
    for (const node of nodes) safeDisconnect(node);
  };
  for (const source of sources) {
    source.start(startAt);
    source.stop(startAt + PIANO_DECAY + 0.05);
    source.onended = onVoiceEnd;
  }

  current.lastNote = frequency;
}

/** 从音高池挑一个音：避开上一次发过的音。 */
function pickNote(pool: readonly number[], last: number): number {
  const candidates = pool.filter((freq) => freq !== last);
  return candidates.length > 0 ? randomFrom(candidates) : randomFrom(pool);
}

/** 从音高池挑一个协和音：与主音相差三度 / 六度 / 九度等，避免小二度与半音。 */
function pickConsonant(pool: readonly number[], root: number, last: number): number {
  const allowed = pool.filter((freq) => {
    if (freq === root || freq === last) return false;
    const semitones = Math.abs(12 * Math.log2(freq / root)) % 12;
    return [3, 4, 5, 7, 9].some((step) => Math.abs(semitones - step) < 0.35 || Math.abs(semitones - step - 12) < 0.35);
  });
  const source = allowed.length > 0 ? allowed : pool.filter((freq) => freq !== root && freq !== last);
  return randomFrom(source.length > 0 ? source : pool);
}

function scheduleNote(current: BgmLayer): void {
  if (!current.alive) return;
  const palette = PALETTES[current.mood];
  const [gapMin, gapMax] = current.mood === 'tension' ? TENSION_NOTE_GAP : NOTE_GAP;

  const first = pickNote(palette.notes, current.lastNote);
  if (!Number.isFinite(first)) return;
  playNote(current, first, 0);

  if (Math.random() < FOLLOW_CHANCE) {
    const follow = pickConsonant(palette.notes, first, current.lastNote);
    const delay = randomBetween(FOLLOW_DELAY[0], FOLLOW_DELAY[1]);
    current.followTimer = window.setTimeout(() => {
      current.followTimer = 0;
      if (!current.alive) return;
      playNote(current, follow, 0);
    }, delay * 1000);
  }

  const next = randomBetween(gapMin, gapMax) * 1000;
  current.noteTimer = window.setTimeout(() => {
    current.noteTimer = 0;
    scheduleNote(current);
  }, next);
}

/* ------------------------------------------------------------------ */
/* tension：极柔心跳                                                    */
/* ------------------------------------------------------------------ */

function startHeartbeat(current: BgmLayer): void {
  if (current.beatTimer || current.mood !== 'tension') return;
  const beat = () => {
    if (!current.alive) return;
    const bus = getBus();
    if (!bus) return;
    const ctx = bus.ctx;
    const at = ctx.currentTime + 0.01;
    const length = HEARTBEAT_ATTACK + HEARTBEAT_DECAY + 0.02;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(HEARTBEAT_FROM, at);
    osc.frequency.exponentialRampToValueAtTime(HEARTBEAT_TO, at + HEARTBEAT_ATTACK + HEARTBEAT_DECAY * 0.8);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(HEARTBEAT_LEVEL, at + HEARTBEAT_ATTACK);
    gain.gain.exponentialRampToValueAtTime(PIANO_END, at + HEARTBEAT_ATTACK + HEARTBEAT_DECAY);
    osc.connect(gain);
    gain.connect(current.out);
    const voice: AudioVoice = { sources: [osc], nodes: [gain] };
    current.voices.add(voice);
    osc.start(at);
    osc.stop(at + length);
    osc.onended = () => {
      current.voices.delete(voice);
      safeDisconnect(osc);
      safeDisconnect(gain);
    };
    current.beatTimer = window.setTimeout(beat, HEARTBEAT_PERIOD * 1000);
  };
  beat();
}

/* ------------------------------------------------------------------ */
/* 层生命周期                                                          */
/* ------------------------------------------------------------------ */

function buildLayer(ctx: AudioContext, mood: BgmMood, dest: AudioNode, reverb: AudioNode): BgmLayer {
  const out = ctx.createGain();
  out.gain.value = 0.0001;
  out.connect(dest);

  const send = ctx.createGain();
  send.gain.value = PIANO_SEND;
  out.connect(send);
  send.connect(reverb);

  const nodes: AudioNode[] = [out, send];
  const sources: OscillatorNode[] = [];

  buildPad(ctx, PALETTES[mood], out, nodes, sources);
  for (const source of sources) source.start();

  const current: BgmLayer = {
    mood,
    out,
    nodes,
    sources,
    noteTimer: 0,
    beatTimer: 0,
    followTimer: 0,
    voices: new Set<AudioVoice>(),
    fadeTimer: 0,
    alive: true,
    lastNote: 0,
  };

  fadeInGain(ctx, out);
  // 第一粒琴音等淡入过半、空气垫先立住再出现
  current.noteTimer = window.setTimeout(
    () => {
      current.noteTimer = 0;
      scheduleNote(current);
    },
    FADE_IN * 600,
  );
  if (mood === 'tension') startHeartbeat(current);
  return current;
}

/** 清掉层上的全部 setTimeout（音程调度 / 心跳 / 跟随音）；发声组留给 destroyLayer 撤回。 */
function stopScheduling(current: BgmLayer): void {
  current.alive = false;
  clearTimer(current.noteTimer);
  clearTimer(current.beatTimer);
  clearTimer(current.followTimer);
  current.noteTimer = 0;
  current.beatTimer = 0;
  current.followTimer = 0;
}

/**
 * 撤回一组尚未发声的节点：对还没到开始时间的振荡器先 stop 再 disconnect，
 * 这样即使节点已经排程也绝不会漏出声音。
 */
function cancelVoice(sources: OscillatorNode[], nodes: AudioNode[]): void {
  for (const source of sources) {
    safeStop(source);
    safeDisconnect(source);
  }
  for (const node of nodes) safeDisconnect(node);
}

/** 1.4s 指数衰减 → 剪断所有振荡器与滤波/增益节点。 */
function fadeOutLayer(ctx: AudioContext, current: BgmLayer): void {
  stopScheduling(current);
  const at = ctx.currentTime;
  const curVal = Number.isFinite(current.out.gain.value) ? Math.max(0.0001, current.out.gain.value) : LAYER_LEVEL;
  current.out.gain.cancelScheduledValues(at);
  current.out.gain.setValueAtTime(curVal, at);
  current.out.gain.setTargetAtTime(0, at, FADE_OUT_TC);
  current.fadeTimer = window.setTimeout(
    () => {
      current.fadeTimer = 0;
      destroyLayer(current);
    },
    (FADE_OUT_DELAY + 0.05) * 1000,
  );
}

/** 立即剪断：停振荡器、断开全部一次性节点（含尚未开始的排程音）。 */
function destroyLayer(current: BgmLayer): void {
  stopScheduling(current);
  for (const voice of current.voices) cancelVoice(voice.sources, voice.nodes);
  current.voices.clear();
  for (const source of current.sources) {
    safeStop(source);
    safeDisconnect(source);
  }
  for (const node of current.nodes) safeDisconnect(node);
  current.nodes = [];
  current.sources = [];
}

/** 清掉层上所有定时器（含延迟销毁）并开始淡出；调用方负责安排销毁。 */
function disposeLayer(ctx: BaseAudioContext, current: BgmLayer): void {
  if (layer === current) layer = null;
  clearTimer(current.fadeTimer);
  clearTimer(current.noteTimer);
  clearTimer(current.beatTimer);
  clearTimer(current.followTimer);
  current.fadeTimer = 0;
  stopScheduling(current);

  const at = ctx.currentTime;
  const curVal = Number.isFinite(current.out.gain.value) ? Math.max(0.0001, current.out.gain.value) : LAYER_LEVEL;
  current.out.gain.cancelScheduledValues(at);
  current.out.gain.setValueAtTime(curVal, at);
  current.out.gain.setTargetAtTime(0, at, FADE_OUT_TC);
}

/** 把某个 mood 平滑切到前台：旧层淡出，新层淡入。 */
function switchTo(ctx: AudioContext, mood: BgmMood, dest: AudioNode, reverb: AudioNode): void {
  const previous = layer;
  const next = buildLayer(ctx, mood, dest, reverb);
  layer = next;
  if (previous) fadeOutLayer(ctx, previous);
}

function stopAll(): void {
  const current = layer;
  if (!current) return;
  const ctx = getBus()?.ctx;
  if (!ctx) {
    destroyLayer(current);
    return;
  }
  // disposeLayer 内部会把 layer 置空，并清掉旧层的一切定时器后才安排销毁
  disposeLayer(ctx, current);
  current.fadeTimer = window.setTimeout(
    () => {
      current.fadeTimer = 0;
      destroyLayer(current);
    },
    (FADE_OUT_DELAY + 0.05) * 1000,
  );
}

/* ------------------------------------------------------------------ */
/* 对外接口                                                            */
/* ------------------------------------------------------------------ */

export function setBgmMood(mood: BgmMood): void {
  desiredMood = mood;
  const bus = getBus();
  if (!bus) return;
  if (!getOptions().enabled) {
    stopAll();
    return;
  }
  if (bus.ctx.state !== 'running') return;
  if (layer?.mood === mood) return;
  switchTo(bus.ctx, mood, bus.bgm, bus.reverb);
}

/** 解锁 / 总开关变化后重新拉起。 */
export function refreshBgm(): void {
  if (!getOptions().enabled) {
    stopAll();
    return;
  }
  const bus = getBus();
  if (!bus || bus.ctx.state !== 'running') return;
  if (layer?.mood === desiredMood) return;
  switchTo(bus.ctx, desiredMood, bus.bgm, bus.reverb);
}

export function currentMood(): BgmMood {
  return layer?.mood ?? desiredMood;
}
