/**
 * BGM：drone 模式（3 个持续音 + 慢扫滤波 + 卷积混响）。
 * 设计取舍：不做旋律、不做和弦进行，只做一层"空气垫"——
 * 不可能跑调，也不会抢台词，符合用户拍板的「drone 优先」。
 */
import { getBus, getOptions } from './context';

export type BgmMood = 'title' | 'daily-day' | 'daily-night' | 'tension' | 'reveal';

/** 每个 mood 三个持续音（Hz）：根音 / 五度 / 延伸音。 */
const MOOD_TONES: Record<BgmMood, [number, number, number]> = {
  title: [146.83, 220.0, 329.63], // D3 A3 E4
  'daily-day': [146.83, 220.0, 369.99], // D3 A3 F#4
  'daily-night': [123.47, 185.0, 246.94], // B2 F#3 B3
  tension: [110.0, 164.81, 220.0], // A2 E3 A3
  reveal: [174.61, 261.63, 349.23], // F3 C4 F4
};

/** 每声部峰值；三声部叠加后经 bgmBus（≈0.2）落到实际约 0.03。 */
const VOICE_GAIN = [0.05, 0.042, 0.03];

interface Drone {
  oscs: OscillatorNode[];
  gains: GainNode[];
  filter: BiquadFilterNode;
  lfo: OscillatorNode;
  lfoAmount: GainNode;
  out: GainNode;
  send: GainNode;
  beatTimer: number;
  alive: boolean;
  mood: BgmMood;
}

let drone: Drone | null = null;
let desiredMood: BgmMood = 'title';

function buildDrone(ctx: AudioContext, dest: AudioNode, reverb: AudioNode): Drone {
  const out = ctx.createGain();
  out.gain.value = 0.0001;
  out.connect(dest);

  const send = ctx.createGain();
  send.gain.value = 0.35;
  out.connect(send);
  send.connect(reverb);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 820;
  filter.Q.value = 0.6;
  filter.connect(out);

  // 慢扫滤波：让垫子有呼吸感，0.05Hz ≈ 20 秒一个来回
  const lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.value = 0.05;
  const lfoAmount = ctx.createGain();
  lfoAmount.gain.value = 420;
  lfo.connect(lfoAmount);
  lfoAmount.connect(filter.frequency);
  lfo.start();

  const tones = MOOD_TONES[desiredMood];
  const types: OscillatorType[] = ['sine', 'triangle', 'sine'];
  const oscs: OscillatorNode[] = [];
  const gains: GainNode[] = [];

  tones.forEach((freq, index) => {
    const osc = ctx.createOscillator();
    osc.type = types[index];
    osc.frequency.value = freq;
    // 极轻失谐制造拍频，听感更宽
    osc.detune.value = index === 1 ? 4 : index === 2 ? -5 : 0;
    const gain = ctx.createGain();
    gain.gain.value = VOICE_GAIN[index];
    osc.connect(gain);
    gain.connect(filter);
    osc.start();
    oscs.push(osc);
    gains.push(gain);
  });

  const layer: Drone = {
    oscs,
    gains,
    filter,
    lfo,
    lfoAmount,
    out,
    send,
    beatTimer: 0,
    alive: true,
    mood: desiredMood,
  };

  const at = ctx.currentTime;
  out.gain.setValueAtTime(0.0001, at);
  out.gain.linearRampToValueAtTime(1, at + 1.6);
  return layer;
}

/** tension 用的心跳低频：0.9 秒一次。 */
function startHeartbeat(layer: Drone, ctx: AudioContext): void {
  if (layer.beatTimer) return;
  const beat = () => {
    if (!layer.alive) return;
    const at = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(58, at);
    osc.frequency.exponentialRampToValueAtTime(42, at + 0.22);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(0.055, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.28);
    osc.connect(gain);
    gain.connect(layer.out);
    osc.start(at);
    osc.stop(at + 0.3);
    osc.onended = () => {
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {
        // 已断开
      }
    };
    layer.beatTimer = window.setTimeout(beat, 900);
  };
  beat();
}

function stopHeartbeat(layer: Drone): void {
  if (layer.beatTimer) window.clearTimeout(layer.beatTimer);
  layer.beatTimer = 0;
}

function applyMood(ctx: AudioContext, layer: Drone, mood: BgmMood): void {
  if (layer.mood === mood) return;
  layer.mood = mood;
  const tones = MOOD_TONES[mood];
  // 0.9 秒滑音：换调不硬切，像同一片空气换了颜色
  layer.oscs.forEach((osc, index) => {
    const at = ctx.currentTime;
    osc.frequency.cancelScheduledValues(at);
    osc.frequency.setValueAtTime(osc.frequency.value, at);
    osc.frequency.linearRampToValueAtTime(tones[index], at + 1.2);
  });

  if (mood === 'tension') startHeartbeat(layer, ctx);
  else stopHeartbeat(layer);
}

function disposeDrone(ctx: BaseAudioContext, layer: Drone): void {
  layer.alive = false;
  stopHeartbeat(layer);
  const at = ctx.currentTime;
  layer.out.gain.cancelScheduledValues(at);
  layer.out.gain.setTargetAtTime(0.0001, at, 0.25);
  window.setTimeout(
    () => {
      for (const osc of [...layer.oscs, layer.lfo]) {
        try {
          osc.stop();
        } catch {
          // 已停止
        }
        try {
          osc.disconnect();
        } catch {
          // 已断开
        }
      }
      for (const node of [...layer.gains, layer.filter, layer.lfoAmount, layer.out, layer.send]) {
        try {
          node.disconnect();
        } catch {
          // 已断开
        }
      }
    },
    900,
  );
}

function stopDrone(): void {
  if (!drone) return;
  const layer = drone;
  drone = null;
  const ctx = layer.out.context;
  disposeDrone(ctx, layer);
}

export function setBgmMood(mood: BgmMood): void {
  desiredMood = mood;
  const bus = getBus();
  if (!bus) return;
  if (!getOptions().enabled) {
    stopDrone();
    return;
  }
  if (bus.ctx.state !== 'running') return;

  if (!drone) drone = buildDrone(bus.ctx, bus.bgm, bus.reverb);
  applyMood(bus.ctx, drone, mood);
}

/** 解锁 / 总开关变化后重新拉起。 */
export function refreshBgm(): void {
  const mood = desiredMood;
  if (!getOptions().enabled) {
    stopDrone();
    return;
  }
  const bus = getBus();
  if (!bus || bus.ctx.state !== 'running') return;
  if (drone) {
    applyMood(bus.ctx, drone, mood);
    return;
  }
  drone = buildDrone(bus.ctx, bus.bgm, bus.reverb);
  applyMood(bus.ctx, drone, mood);
}

export function currentMood(): BgmMood {
  return drone?.mood ?? desiredMood;
}
