/**
 * 短音效：全部实时合成，零素材。
 * 约定：一次性节点的 onended 里 disconnect，不留悬挂图。
 */
import { getBus, getOptions } from './context';

export type SfxName =
  | 'type'
  | 'advance'
  | 'back'
  | 'click'
  | 'clue'
  | 'deduce'
  | 'truth'
  | 'overturn'
  | 'error';

let noiseCache: AudioBuffer | null = null;

/** 1 秒白噪声，复用到所有噪声类音效。 */
function getNoise(ctx: AudioContext): AudioBuffer {
  if (noiseCache) return noiseCache;
  const length = Math.floor(ctx.sampleRate);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  noiseCache = buffer;
  return buffer;
}

function cleanup(...nodes: AudioNode[]) {
  return () => {
    for (const node of nodes) {
      try {
        node.disconnect();
      } catch {
        // 已断开
      }
    }
  };
}

interface PingOptions {
  freq: number;
  at: number;
  duration: number;
  peak: number;
  type?: OscillatorType;
  /** 送进共享混响的湿声量 0–1 */
  wet?: number;
}

/** 单个衰减音：起音 2ms、指数衰减到静音。 */
function ping(ctx: AudioContext, out: AudioNode, opts: PingOptions): void {
  const { freq, at, duration, peak, type = 'sine', wet = 0 } = opts;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(peak, at + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);

  osc.connect(gain);
  gain.connect(out);

  let sendGain: GainNode | null = null;
  const bus = getBus();
  if (wet > 0 && bus) {
    sendGain = ctx.createGain();
    sendGain.gain.value = wet;
    gain.connect(sendGain);
    sendGain.connect(bus.reverb);
  }

  osc.start(at);
  osc.stop(at + duration + 0.02);
  const done = cleanup(osc, gain, ...(sendGain ? [sendGain] : []));
  osc.onended = done;
}

/** 噪声扫频：推进/回退/点击都用它。 */
function whoosh(
  ctx: AudioContext,
  out: AudioNode,
  from: number,
  to: number,
  peak: number,
  duration: number,
  q = 1.2,
): void {
  const at = ctx.currentTime;
  const source = ctx.createBufferSource();
  source.buffer = getNoise(ctx);
  source.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(Math.max(60, to), at + duration);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(peak, at + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(out);

  source.start(at);
  source.stop(at + duration + 0.03);
  source.onended = cleanup(source, filter, gain);
}

/** 打字音：极短三角波脉冲。 */
function typeTick(ctx: AudioContext, out: AudioNode): void {
  const at = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(780 + Math.random() * 520, at);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(0.045, at + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.014);

  osc.connect(gain);
  gain.connect(out);
  osc.start(at);
  osc.stop(at + 0.02);
  osc.onended = cleanup(osc, gain);
}

/** 音阶（等十二平均律，从 A4=440 起算的常用音高）。 */
const HZ = {
  E5: 659.25,
  B5: 987.77,
  C5: 523.25,
  E4: 329.63,
  G4: 392.0,
  B4: 493.88,
  D5: 587.33,
  F5: 698.46,
  A5: 880.0,
  G5: 783.99,
};

export function playSfx(name: SfxName): void {
  const bus = getBus();
  if (!bus) return;
  if (bus.ctx.state !== 'running') return;
  if (!getOptions().enabled) return;
  if (name === 'type' && !getOptions().typing) return;

  const { ctx } = bus;
  const out = bus.sfx;
  const now = ctx.currentTime;

  switch (name) {
    case 'type':
      typeTick(ctx, out);
      break;

    case 'advance':
      whoosh(ctx, out, 900, 300, 0.075, 0.12);
      break;

    case 'back':
      whoosh(ctx, out, 300, 900, 0.06, 0.12);
      break;

    case 'click':
      ping(ctx, out, { freq: 620, at: now, duration: 0.045, peak: 0.03, type: 'sine' });
      break;

    case 'clue':
      ping(ctx, out, { freq: HZ.E5, at: now, duration: 0.22, peak: 0.055, type: 'triangle', wet: 0.25 });
      ping(ctx, out, { freq: HZ.B5, at: now + 0.07, duration: 0.3, peak: 0.045, type: 'triangle', wet: 0.3 });
      break;

    case 'deduce':
      [HZ.C5, HZ.E5, HZ.G5].forEach((freq, i) => {
        ping(ctx, out, { freq, at: now + i * 0.07, duration: 0.4, peak: 0.05, type: 'triangle', wet: 0.35 });
      });
      break;

    case 'truth':
      [HZ.C5, HZ.E5, HZ.G5, HZ.B5, HZ.F5].forEach((freq, i) => {
        ping(ctx, out, { freq, at: now + i * 0.11, duration: 1.1, peak: 0.05, type: 'triangle', wet: 0.5 });
      });
      ping(ctx, out, { freq: 130.81, at: now, duration: 1.6, peak: 0.06, type: 'sine', wet: 0.2 });
      break;

    case 'overturn':
      ping(ctx, out, { freq: HZ.G5, at: now, duration: 0.3, peak: 0.04, type: 'triangle', wet: 0.3 });
      ping(ctx, out, { freq: 698.46 * Math.pow(2, -1 / 12), at: now + 0.1, duration: 0.45, peak: 0.04, type: 'triangle', wet: 0.3 });
      whoosh(ctx, out, 1200, 400, 0.03, 0.25);
      break;

    case 'error':
      ping(ctx, out, { freq: 220, at: now, duration: 0.1, peak: 0.03, type: 'square' });
      ping(ctx, out, { freq: 196, at: now + 0.12, duration: 0.14, peak: 0.03, type: 'square' });
      break;
  }
}

/** 生成中の低频嗡：常驻循环，可开可关。 */
let generatingNodes: { osc: OscillatorNode; gain: GainNode; filter: BiquadFilterNode } | null = null;

export function setGenerating(on: boolean): void {
  const bus = getBus();
  if (!bus) return;
  const { ctx } = bus;

  if (on) {
    if (generatingNodes || ctx.state !== 'running' || !getOptions().enabled) return;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 58;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 220;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.05, ctx.currentTime + 0.4);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(bus.sfx);
    osc.start();
    generatingNodes = { osc, gain, filter };
    return;
  }

  if (!generatingNodes) return;
  const { osc, gain, filter } = generatingNodes;
  generatingNodes = null;
  const at = ctx.currentTime;
  gain.gain.cancelScheduledValues(at);
  gain.gain.setTargetAtTime(0.0001, at, 0.12);
  osc.stop(at + 0.6);
  osc.onended = cleanup(osc, gain, filter);
}
