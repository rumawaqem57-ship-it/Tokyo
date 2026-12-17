/**
 * 短音效：全部实时合成，零素材。
 *
 * 审美参照成熟商业 Galgame（魔法使之夜 / Key 社）：温润、短促、不刺耳。
 * 三条铁律：
 *   1. 不出裸方波；噪声只用一阶积分生成的布朗噪声，且必定过 <= 600Hz 低通，绝不喷射白噪声 whoosh。
 *   2. 每个音都有 5~16ms 软起音，防咔哒与爆音；峰值克制（打字 0.022 / 翻页 0.026），久听不累。
 *   3. 一次性节点的 onended 里完整 disconnect（含混响 send、滤波器、噪声源），不留悬挂图。
 */
import { getBus, getOptions } from './context';

export type SfxName = 'type' | 'advance' | 'back' | 'click' | 'clue' | 'deduce' | 'truth' | 'overturn' | 'error'
  | 'battle-enter' | 'battle-exit'
  | 'hit-light' | 'hit-heavy' | 'hit-multi' | 'hit-player' | 'shield-break' | 'guard' | 'resonance';

/* ------------------------------------------------------------------ */
/* 噪声与基础工具                                                       */
/* ------------------------------------------------------------------ */

let noiseCache: AudioBuffer | null = null;

/**
 * 2 秒温暖布朗噪声（一阶积分 + 归一化）。
 * 低频能量远多于白噪声，听感像布料/纸页的“沙”，而不是“嘶”。
 * 缓存复用；只允许经 lowpass 后以极低峰值使用。
 */
function getBrownNoise(ctx: AudioContext): AudioBuffer {
  if (noiseCache) return noiseCache;
  const length = Math.floor(ctx.sampleRate * 2);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  let last = 0;
  let peak = 0;
  for (let i = 0; i < length; i += 1) {
    // 一阶积分：leaky integrator，0.02 泄漏系数压住直流漂移
    last = last + 0.02 * (Math.random() * 2 - 1) - 0.004 * last;
    data[i] = last;
    const abs = Math.abs(last);
    if (abs > peak) peak = abs;
  }
  // 归一化到 ±1，再乘 0.85 留余量
  const scale = peak > 1e-6 ? 0.85 / peak : 0;
  for (let i = 0; i < length; i += 1) data[i] *= scale;
  // 首尾各 30ms 淡入淡出，循环接缝不咔哒
  const fade = Math.min(Math.floor(0.03 * ctx.sampleRate), Math.floor(length / 2));
  for (let i = 0; i < fade; i += 1) {
    const k = i / fade;
    data[i] *= k;
    data[length - 1 - i] *= k;
  }

  noiseCache = buffer;
  return buffer;
}

/** 统一回收：逐个 disconnect，已断开的吞掉异常。 */
function disconnectAll(nodes: AudioNode[]): void {
  for (const node of nodes) {
    try {
      node.disconnect();
    } catch {
      // 已断开
    }
  }
}

/** 当 ctx 真的在跑时才出声；其它状态静默跳过。 */
function liveCtx(ctx: AudioContext): boolean {
  return ctx.state === 'running';
}

/* ------------------------------------------------------------------ */
/* 合成原语                                                             */
/* ------------------------------------------------------------------ */

interface ToneOptions {
  freq: number;
  /** 起音时刻（ctx 时间轴） */
  at: number;
  /** 从起音到衰减到接近静音的总时长 */
  duration: number;
  /** 峰值 */
  peak: number;
  /** 软起音时长，默认 6ms */
  attack?: number;
  type?: 'sine' | 'triangle';
  /** 频率滑到目标值（指数滑音） */
  glideTo?: number;
  /** 滑音时长；缺省 = duration * 0.6 */
  glideTime?: number;
  /** 送进混响的湿声量 0–1 */
  wet?: number;
  /** 叠加的柔和泛音（正弦，自带 1400Hz 低通） */
  harmonics?: { ratio: number; peak: number; decay?: number; lowpass?: number }[];
}

/**
 * 一次性“轻触”音：软起音 → 峰值 → 指数衰减到静音。
 * 纯 sine / triangle，起落平滑，never 硬切。
 */
function touch(ctx: AudioContext, out: AudioNode, opts: ToneOptions): void {
  const { freq, at, duration, peak, attack = 0.006, type = 'sine', glideTo, glideTime, wet = 0, harmonics } = opts;
  const bus = getBus();
  const nodes: AudioNode[] = [];

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(peak, at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(duration, attack + 0.01));
  gain.connect(out);
  nodes.push(gain);

  let send: GainNode | null = null;
  if (wet > 0 && bus) {
    send = ctx.createGain();
    send.gain.value = wet;
    gain.connect(send);
    send.connect(bus.reverb);
    nodes.push(send);
  }

  const osc = ctx.createOscillator();
  osc.type = type;
  const slide = Math.max(0.001, glideTime ?? duration * 0.6);
  if (glideTo != null && glideTo > 0) {
    osc.frequency.setValueAtTime(freq, at);
    osc.frequency.exponentialRampToValueAtTime(glideTo, at + slide);
  } else {
    osc.frequency.setValueAtTime(freq, at);
  }
  osc.connect(gain);
  nodes.push(osc);

  if (harmonics) {
    for (const h of harmonics) {
      const hOsc = ctx.createOscillator();
      hOsc.type = 'sine';
      hOsc.frequency.setValueAtTime(freq * h.ratio, at);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = h.lowpass ?? 1400;
      lp.Q.value = 0.4;

      const hGain = ctx.createGain();
      const hDur = Math.max(attack + 0.01, h.decay ?? duration * 0.7);
      hGain.gain.setValueAtTime(0.0001, at);
      hGain.gain.linearRampToValueAtTime(h.peak, at + Math.max(attack, 0.008));
      hGain.gain.exponentialRampToValueAtTime(0.0001, at + hDur);

      hOsc.connect(lp);
      lp.connect(hGain);
      hGain.connect(gain);
      nodes.push(hOsc, lp, hGain);

      hOsc.start(at);
      hOsc.stop(at + hDur + 0.03);
      hOsc.onended = () => disconnectAll([hOsc, lp, hGain]);
    }
  }

  osc.start(at);
  osc.stop(at + duration + 0.03);
  osc.onended = () => disconnectAll(nodes);
}

interface RustleOptions {
  at: number;
  peak: number;
  duration: number;
  /** lowpass 截止，必须 <= 600 */
  cutoff: number;
  attack?: number;
}

/**
 * 布朗噪声的极轻摩挲：只经 lowpass（<= 600Hz），慢起慢落。
 * 纸页 / 布料 / 木质的“呼”声，不透气、不刺耳。
 */
function rustle(ctx: AudioContext, out: AudioNode, opts: RustleOptions): void {
  const { at, peak, duration, cutoff, attack = 0.012 } = opts;
  const source = ctx.createBufferSource();
  source.buffer = getBrownNoise(ctx);
  source.loop = true;
  // 每次从缓存里错开一个随机起点，听感不重复
  const offset = Math.random() * 1.2;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = Math.min(600, cutoff);
  filter.Q.value = 0.5;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(peak, at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(out);

  source.start(at, offset);
  source.stop(at + duration + 0.03);
  source.onended = () => disconnectAll([source, filter, gain]);
}

/* ------------------------------------------------------------------ */
/* 打字音：角色确定性声线                                               */
/* ------------------------------------------------------------------ */

/** 各角色的固定温暖声线音高（Hz），优先于哈希。 */
const SPEAKER_PITCH: Record<string, number> = {
  藤枝心春: 450,
  黒川涟: 370,
  七海澄子: 430,
  何清: 340,
  你: 320,
};

/** 角色名 → 330~480Hz 的确定性音高；未登记的名字落进 340~470Hz。 */
function speakerPitch(name: string): number {
  const fixed = SPEAKER_PITCH[name];
  if (fixed != null) return fixed;
  // FNV-1a 32 位，逐码元累加，跨引擎稳定
  let hash = 0x811c9dc5;
  for (let i = 0; i < name.length; i += 1) {
    hash ^= name.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  const t = (hash % 131) / 130; // 0..1
  return 340 + t * 130;
}

/** 打字音时间节流（秒）：快速出字时更像均匀点触，而非机关枪。 */
const TYPE_GAP = 0.068;
let lastTypeAt = -Infinity;
/** 相邻两次微幅交替 ×1.025 / ×0.975，制造自然呼吸感。 */
let typeAccent = 0;

/** 打字音：毛毡木槌轻触，纯 sine，26ms 内轻落到 0.92 倍音高，28ms 指数衰减。 */
function typeTap(ctx: AudioContext, out: AudioNode, speaker?: string): void {
  if (ctx.currentTime - lastTypeAt < TYPE_GAP) return;
  lastTypeAt = ctx.currentTime;

  const base = speaker ? speakerPitch(speaker) : 285;
  typeAccent = typeAccent === 0 ? 1 : 0;
  const freq = typeAccent === 1 ? base * 1.025 : base * 0.975;
  const at = ctx.currentTime + 0.002;

  touch(ctx, out, {
    freq: freq * 1.04,
    glideTo: freq * 0.96,
    glideTime: 0.026,
    at,
    attack: 0.005,
    duration: 0.028,
    peak: 0.022,
    type: 'sine',
  });
}

/* ------------------------------------------------------------------ */
/* 翻页 / 回退 / 点击                                                   */
/* ------------------------------------------------------------------ */

/** 翻页推进：柔和纸页 + 木键轻落。sine 440→320，叠一缕 520Hz 低通的布朗摩挲。 */
function advance(ctx: AudioContext, out: AudioNode): void {
  const at = ctx.currentTime + 0.002;
  touch(ctx, out, {
    freq: 440,
    glideTo: 320,
    glideTime: 0.04,
    at,
    attack: 0.006,
    duration: 0.044,
    peak: 0.026,
    type: 'sine',
  });
  rustle(ctx, out, { at, peak: 0.01, duration: 0.036, cutoff: 520, attack: 0.01 });
}

/** 上一句回退：柔和反向木键，sine 320→430。 */
function back(ctx: AudioContext, out: AudioNode): void {
  const at = ctx.currentTime + 0.002;
  touch(ctx, out, {
    freq: 320,
    glideTo: 430,
    glideTime: 0.036,
    at,
    attack: 0.006,
    duration: 0.042,
    peak: 0.022,
    type: 'sine',
  });
}

/** 按钮点击：圆润玻璃/木质微铃，C5 主体 + 极轻 G5 泛音。 */
function click(ctx: AudioContext, out: AudioNode): void {
  const at = ctx.currentTime + 0.002;
  touch(ctx, out, {
    freq: 523.25,
    at,
    attack: 0.005,
    duration: 0.038,
    peak: 0.024,
    type: 'sine',
    harmonics: [{ ratio: 783.99 / 523.25, peak: 0.008, decay: 0.026, lowpass: 1400 }],
  });
}

/* ------------------------------------------------------------------ */
/* 叙事音效：澄澈圆润的正弦铃                                         */
/* ------------------------------------------------------------------ */

/** 常用音高（A4=440 为基准）。 */
const HZ = {
  C4: 261.63,
  E4: 329.63,
  G4: 392.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  A5: 880.0,
  B5: 987.77,
  C6: 1046.5,
};

interface BellOptions {
  freq: number;
  at: number;
  duration: number;
  peak: number;
  wet: number;
}

/** 柔和正弦铃（10~16ms 软起音 + 1400Hz 柔化泛音），叙事音效的通用音符。 */
function bell(ctx: AudioContext, out: AudioNode, o: BellOptions): void {
  touch(ctx, out, {
    freq: o.freq,
    at: o.at,
    attack: 0.013,
    duration: o.duration,
    peak: o.peak,
    type: 'sine',
    wet: o.wet,
    // 八度泛音极轻，只为增加“玻璃感”，不抢主音
    harmonics: [{ ratio: 2, peak: o.peak * 0.18, decay: o.duration * 0.55, lowpass: 1400 }],
  });
}

function clue(ctx: AudioContext, out: AudioNode): void {
  const now = ctx.currentTime + 0.002;
  // 两颗珍珠：纯四度上行，短混响
  bell(ctx, out, { freq: HZ.E5, at: now, duration: 0.3, peak: 0.032, wet: 0.22 });
  bell(ctx, out, { freq: HZ.A5, at: now + 0.085, duration: 0.42, peak: 0.028, wet: 0.26 });
}

function deduce(ctx: AudioContext, out: AudioNode): void {
  const now = ctx.currentTime + 0.002;
  // 三音台阶：C5–E5–G5，温和推进
  const seq: { freq: number; peak: number }[] = [
    { freq: HZ.C5, peak: 0.03 },
    { freq: HZ.E5, peak: 0.03 },
    { freq: HZ.G5, peak: 0.027 },
  ];
  seq.forEach((s, i) => {
    bell(ctx, out, { freq: s.freq, at: now + i * 0.085, duration: 0.5, peak: s.peak, wet: 0.28 });
  });
}

function truth(ctx: AudioContext, out: AudioNode): void {
  const now = ctx.currentTime + 0.002;
  // 揭晓：C 大调琶音上行 + 低音托底，长混响但不锐
  const arp = [HZ.C5, HZ.E5, HZ.G5, HZ.B5, HZ.E5 * 2];
  arp.forEach((freq, i) => {
    bell(ctx, out, { freq, at: now + i * 0.115, duration: 1.1, peak: i === 4 ? 0.022 : 0.028, wet: 0.38 });
  });
  touch(ctx, out, {
    freq: HZ.C4,
    at: now,
    attack: 0.016,
    duration: 1.4,
    peak: 0.03,
    type: 'sine',
    wet: 0.2,
  });
}

function overturn(ctx: AudioContext, out: AudioNode): void {
  const now = ctx.currentTime + 0.002;
  // 翻案：高音先亮一下，再下沉到属七，收束在下属，不用噪声 whoosh
  bell(ctx, out, { freq: HZ.B5, at: now, duration: 0.34, peak: 0.026, wet: 0.26 });
  bell(ctx, out, { freq: HZ.F5, at: now + 0.1, duration: 0.5, peak: 0.03, wet: 0.28 });
  bell(ctx, out, { freq: HZ.C5, at: now + 0.2, duration: 0.62, peak: 0.03, wet: 0.3 });
  touch(ctx, out, {
    freq: HZ.C4,
    at: now + 0.2,
    attack: 0.014,
    duration: 0.8,
    peak: 0.024,
    type: 'sine',
    wet: 0.2,
  });
}

function battleEnter(ctx: AudioContext, out: AudioNode): void {
  const at = ctx.currentTime + 0.002;
  rustle(ctx, out, { at, peak: 0.022, duration: 0.11, cutoff: 520 });
  touch(ctx, out, {
    at: at + 0.025,
    freq: 146.83,
    glideTo: 110,
    glideTime: 0.17,
    attack: 0.012,
    duration: 0.33,
    peak: 0.038,
    wet: 0.24,
    harmonics: [
      { ratio: 220 / 146.83, peak: 0.18, decay: 0.2, lowpass: 660 },
      { ratio: 2, peak: 0.06, decay: 0.16, lowpass: 660 },
    ],
  });
}

function battleExit(ctx: AudioContext, out: AudioNode): void {
  const at = ctx.currentTime + 0.002;
  const chord = [
    { freq: 293.66, peak: 0.026 },
    { freq: 369.99, peak: 0.022 },
    { freq: 440, peak: 0.024 },
  ];
  chord.forEach((note, index) => {
    const delay = index * 0.065;
    touch(ctx, out, { ...note, at: at + delay, attack: 0.014, duration: 0.75 - delay, wet: 0.35 });
  });
}

function error(ctx: AudioContext, out: AudioNode): void {
  const now = ctx.currentTime + 0.002;
  // 温暖低音木琴双叩：B3 → G3，triangle 经低通削掉泛音毛刺
  const knocks = [
    { freq: 246.94, at: now },
    { freq: 196.0, at: now + 0.095 },
  ];
  for (const k of knocks) {
    touch(ctx, out, {
      freq: k.freq,
      at: k.at,
      attack: 0.008,
      duration: 0.11,
      peak: 0.026,
      type: 'triangle',
      glideTo: k.freq * 0.97,
      glideTime: 0.05,
      harmonics: [{ ratio: 2, peak: 0.004, decay: 0.06, lowpass: 580 }],
    });
  }
}

/* ------------------------------------------------------------------ */
/* 对外入口                                                             */
/* ------------------------------------------------------------------ */

/**
 * 播放一枚 UI 音效。
 * @param name 音效名
 * @param speaker 打字音的说话人（决定确定性声线）；旁白缺省
 */
function hitImpactNoise(ctx: AudioContext, out: AudioNode, at: number, duration: number, cutoff: number, peak: number): void {
  const src = ctx.createBufferSource();
  src.buffer = getBrownNoise(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.min(600, cutoff), at);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(peak, at + 0.007);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(out);
  src.start(at);
  src.stop(at + duration + 0.02);
  src.onended = () => disconnectAll([src, filter, gain]);
}

function hitLight(ctx: AudioContext, out: AudioNode): void {
  const at = ctx.currentTime + 0.05;
  hitImpactNoise(ctx, out, at, 0.09, 460, 0.075);
  touch(ctx, out, { freq: 230, glideTo: 74, glideTime: 0.08, at, duration: 0.12, peak: 0.095, attack: 0.006, type: 'triangle' });
  touch(ctx, out, { freq: 1120, glideTo: 640, glideTime: 0.07, at: at + 0.01, duration: 0.1, peak: 0.032, attack: 0.005, type: 'sine', wet: 0.18 });
}

function hitHeavy(ctx: AudioContext, out: AudioNode): void {
  const at = ctx.currentTime + 0.08;
  // Sub-bass meaty thud + crunchy low-mid drop + metallic slash ring
  hitImpactNoise(ctx, out, at, 0.17, 560, 0.13);
  touch(ctx, out, { freq: 150, glideTo: 38, glideTime: 0.16, at, duration: 0.28, peak: 0.17, attack: 0.007, type: 'sine', wet: 0.15 });
  touch(ctx, out, { freq: 340, glideTo: 82, glideTime: 0.13, at: at + 0.008, duration: 0.21, peak: 0.11, attack: 0.006, type: 'triangle' });
  touch(ctx, out, {
    freq: 920, glideTo: 520, glideTime: 0.12, at: at + 0.015, duration: 0.22, peak: 0.038, attack: 0.006, type: 'sine', wet: 0.28,
    harmonics: [{ ratio: 1.5, peak: 0.016, decay: 0.14 }],
  });
}

function hitMulti(ctx: AudioContext, out: AudioNode): void {
  const base = ctx.currentTime + 0.04;
  [660, 840, 1080].forEach((freq, i) => {
    const at = base + i * 0.068;
    hitImpactNoise(ctx, out, at, 0.075, 480, 0.065);
    touch(ctx, out, { freq: 210 + i * 24, glideTo: 78, glideTime: 0.06, at, duration: 0.095, peak: 0.075, attack: 0.005, type: 'triangle' });
    touch(ctx, out, { freq, glideTo: freq * 0.72, glideTime: 0.06, at: at + 0.006, duration: 0.09, peak: 0.034, attack: 0.005, type: 'sine', wet: 0.16 });
  });
}

function shieldBreak(ctx: AudioContext, out: AudioNode): void {
  const at = ctx.currentTime + 0.09;
  hitImpactNoise(ctx, out, at, 0.22, 580, 0.13);
  touch(ctx, out, { freq: 132, glideTo: 42, glideTime: 0.18, at, duration: 0.3, peak: 0.15, attack: 0.006, type: 'sine' });
  [1480, 1860, 1180, 2180].forEach((freq, i) => {
    touch(ctx, out, {
      freq, glideTo: freq * 0.62, glideTime: 0.14, at: at + i * 0.026,
      duration: 0.22, peak: 0.032 - i * 0.004, attack: 0.005, type: 'sine', wet: 0.32,
    });
  });
}

function guardWard(ctx: AudioContext, out: AudioNode): void {
  const at = ctx.currentTime + 0.02;
  touch(ctx, out, { freq: 196, glideTo: 130, glideTime: 0.12, at, duration: 0.22, peak: 0.085, attack: 0.008, type: 'triangle', wet: 0.24 });
  touch(ctx, out, { freq: 392, at: at + 0.02, duration: 0.28, peak: 0.04, attack: 0.008, type: 'sine', wet: 0.32 });
  touch(ctx, out, { freq: 587, at: at + 0.055, duration: 0.3, peak: 0.03, attack: 0.008, type: 'sine', wet: 0.35 });
}

function hitPlayer(ctx: AudioContext, out: AudioNode): void {
  const at = ctx.currentTime + 0.015;
  hitImpactNoise(ctx, out, at, 0.16, 380, 0.125);
  touch(ctx, out, { freq: 118, glideTo: 34, glideTime: 0.15, at, duration: 0.25, peak: 0.165, attack: 0.006, type: 'sine', wet: 0.08 });
  touch(ctx, out, { freq: 215, glideTo: 66, glideTime: 0.12, at: at + 0.008, duration: 0.19, peak: 0.105, attack: 0.006, type: 'triangle' });
}

function resonanceChime(ctx: AudioContext, out: AudioNode): void {
  const base = ctx.currentTime + 0.02;
  [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
    touch(ctx, out, {
      freq, at: base + i * 0.045, duration: 0.36, peak: 0.036, attack: 0.008, type: 'sine', wet: 0.38,
      harmonics: [{ ratio: 2, peak: 0.01, decay: 0.16 }],
    });
  });
}

export function playSfx(name: SfxName, speaker?: string): void {
  const bus = getBus();
  if (!bus) return;
  if (!liveCtx(bus.ctx)) return;
  const opts = getOptions();
  if (!opts.enabled) return;
  if (name === 'type' && !opts.typing) return;

  const { ctx } = bus;
  const out = bus.sfx;

  try {
    switch (name) {
      case 'type':
        typeTap(ctx, out, speaker);
        break;
      case 'advance':
        advance(ctx, out);
        break;
      case 'back':
        back(ctx, out);
        break;
      case 'click':
        click(ctx, out);
        break;
      case 'clue':
        clue(ctx, out);
        break;
      case 'deduce':
        deduce(ctx, out);
        break;
      case 'truth':
        truth(ctx, out);
        break;
      case 'overturn':
        overturn(ctx, out);
        break;
      case 'battle-enter':
        battleEnter(ctx, out);
        break;
      case 'battle-exit':
        battleExit(ctx, out);
        break;
      case 'hit-light':
        hitLight(ctx, out);
        break;
      case 'hit-heavy':
        hitHeavy(ctx, out);
        break;
      case 'hit-multi':
        hitMulti(ctx, out);
        break;
      case 'hit-player':
        hitPlayer(ctx, out);
        break;
      case 'shield-break':
        shieldBreak(ctx, out);
        break;
      case 'guard':
        guardWard(ctx, out);
        break;
      case 'resonance':
        resonanceChime(ctx, out);
        break;
      case 'error':
        error(ctx, out);
        break;
    }
  } catch {
    // 声音绝不能影响播放
  }
}

/* ------------------------------------------------------------------ */
/* 生成等待：轻柔暖低频呼吸                                             */
/* ------------------------------------------------------------------ */

interface BreathNodes {
  osc: OscillatorNode;
  lfo: OscillatorNode;
  lfoGain: GainNode;
  filter: BiquadFilterNode;
  gain: GainNode;
}

let breath: BreathNodes | null = null;
/** 呼吸的峰值音量与节奏 */
const BREATH_PEAK = 0.016;
const BREATH_CYCLE = 2.6;
const BREATH_FADE_IN = 0.5;

/**
 * 生成等待音开关。
 * 开：110Hz sine → lowpass 180Hz 的暖低频，音量随 2.6s 周期缓缓起伏（“呼吸”），0.5s 软淡入。
 * 关：平滑淡出、停振荡器，onended 里完整回收。
 */
export function setGenerating(on: boolean): void {
  const bus = getBus();
  if (!bus) return;
  const { ctx } = bus;

  if (on) {
    if (breath || !liveCtx(ctx) || !getOptions().enabled) return;
    try {
      const at = ctx.currentTime;

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 110;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 180;
      filter.Q.value = 0.5;

      // 呼吸起伏：极慢 LFO 加减在 gain.gain 上（±40% 峰值），像轻缓的呼吸而不是嗡鸣
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.linearRampToValueAtTime(BREATH_PEAK, at + BREATH_FADE_IN);

      const lfoGain = ctx.createGain();
      lfoGain.gain.value = BREATH_PEAK * 0.4;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 1 / BREATH_CYCLE;

      lfo.connect(lfoGain);
      lfoGain.connect(gain.gain);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(bus.sfx);

      osc.start(at);
      lfo.start(at);

      breath = { osc, lfo, lfoGain, filter, gain };
    } catch {
      breath = null;
    }
    return;
  }

  if (!breath) return;
  const prev = breath;
  breath = null;
  try {
    const at = ctx.currentTime;
    prev.gain.gain.cancelScheduledValues(at);
    // setTargetAtTime 从当前值平滑淡出
    prev.gain.gain.setTargetAtTime(0.0001, at, 0.12);
    prev.osc.stop(at + 0.8);
    prev.lfo.stop(at + 0.8);
    prev.osc.onended = () => disconnectAll([prev.osc, prev.lfo, prev.lfoGain, prev.filter, prev.gain]);
  } catch {
    // 已停止
  }
}
