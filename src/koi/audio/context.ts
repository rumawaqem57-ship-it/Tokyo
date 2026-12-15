/**
 * 音频总线：懒建单例 + 三支路增益。
 * 铁律：任何一步失败都返回 null，调用方静默跳过——声音绝不能影响播放。
 */

export interface KoiAudioBus {
  ctx: AudioContext;
  master: GainNode;
  /** 背景音乐支路 */
  bgm: GainNode;
  /** 环境音支路 */
  amb: GainNode;
  /** 音效支路 */
  sfx: GainNode;
  /** 共享卷积混响（湿声总入口） */
  reverb: ConvolverNode;
}

export interface AudioOptions {
  /** 总开关；false 时所有声音立即静音 */
  enabled: boolean;
  /** 环境音开关 */
  ambience: boolean;
  /** 打字音开关 */
  typing: boolean;
}

let bus: KoiAudioBus | null = null;
let failed = false;

/** 音量记为 0–1 的原始比例，AudioContext 未建时也要能记住 */
let bgmLevel = 0.4;
let seLevel = 0.6;

let options: AudioOptions = { enabled: true, ambience: true, typing: true };

const clamp01 = (value: number) => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));

/**
 * 程序生成暖色阻尼房间脉冲响应（IR）：
 * 对立体声噪声逐采样施加随时间收紧的一阶低通滤波，模拟木质/毛毡房间高频快速吸收，
 * 彻底消除原版白噪声混响带来的金属嘶声与高频刺耳感。
 */
function makeImpulse(ctx: AudioContext, seconds: number, decay: number): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(rate * seconds));
  const buffer = ctx.createBuffer(2, length, rate);
  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);
    let lp = 0;
    for (let i = 0; i < length; i += 1) {
      const progress = i / length;
      const white = Math.random() * 2 - 1;
      // 越往混响尾端低通越深（0.38 → 0.08），高频自然消散
      const alpha = 0.08 + 0.3 * (1 - progress);
      lp += alpha * (white - lp);
      data[i] = lp * Math.pow(1 - progress, decay) * 1.35;
    }
  }
  return buffer;
}

/** 取总线；首次调用时创建。老浏览器/被策略禁用 → 永久返回 null。 */
export function getBus(): KoiAudioBus | null {
  if (bus) return bus;
  if (failed) return null;
  try {
    const Ctor: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) {
      failed = true;
      return null;
    }
    const ctx = new Ctor();

    const master = ctx.createGain();
    master.gain.value = 0.88;

    // 全局柔和防刺耳高频滚降（3000Hz Q=0.5），物理拦截 3.5–8kHz 耳道敏感区毛刺
    const warmthFilter = ctx.createBiquadFilter();
    warmthFilter.type = 'lowpass';
    warmthFilter.frequency.value = 3000;
    warmthFilter.Q.value = 0.5;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -20;
    compressor.knee.value = 24;
    compressor.ratio.value = 3.5;
    compressor.attack.value = 0.008;
    compressor.release.value = 0.28;

    master.connect(warmthFilter);
    warmthFilter.connect(compressor);
    compressor.connect(ctx.destination);

    const bgm = ctx.createGain();
    bgm.gain.value = bgmLevel * 0.42;
    bgm.connect(master);

    const amb = ctx.createGain();
    amb.gain.value = seLevel * 0.36;
    amb.connect(master);

    const sfx = ctx.createGain();
    sfx.gain.value = seLevel * 0.72;
    sfx.connect(master);

    const reverb = ctx.createConvolver();
    reverb.buffer = makeImpulse(ctx, 2.2, 2.8);
    const reverbDamp = ctx.createBiquadFilter();
    reverbDamp.type = 'lowpass';
    reverbDamp.frequency.value = 1700;
    reverbDamp.Q.value = 0.5;
    const wet = ctx.createGain();
    wet.gain.value = 0.42;
    reverb.connect(reverbDamp);
    reverbDamp.connect(wet);
    wet.connect(master);

    bus = { ctx, master, bgm, amb, sfx, reverb };
    applyOptions();
    return bus;
  } catch {
    failed = true;
    return null;
  }
}

/** 必须在用户手势内调用（标题页开始按钮 / 播放页首次点击）。 */
export function unlockAudio(): void {
  const current = getBus();
  if (!current) return;
  if (current.ctx.state !== 'running') {
    void current.ctx.resume().catch(() => {});
  }
}

/** 0–100 的两个滑杆值 → 总线增益（平滑过渡，不爆音）。 */
export function setGain(bgmPct: number, sePct: number): void {
  bgmLevel = clamp01(bgmPct / 100);
  seLevel = clamp01(sePct / 100);
  if (!bus) return;
  const now = bus.ctx.currentTime;
  bus.bgm.gain.setTargetAtTime(bgmLevel * 0.42, now, 0.06);
  bus.amb.gain.setTargetAtTime(seLevel * 0.36, now, 0.06);
  bus.sfx.gain.setTargetAtTime(seLevel * 0.72, now, 0.06);
}

export function getOptions(): AudioOptions {
  return options;
}

/** 上下文是否已经建过（用于避免在未解锁时就创建）。 */
export function isBuilt(): boolean {
  return !!bus;
}

/** 总开关 / 环境音 / 打字音 三态集中下发。 */
export function setAudioOptions(next: Partial<AudioOptions>): void {
  options = { ...options, ...next };
  applyOptions();
}

function applyOptions(): void {
  if (!bus) return;
  const now = bus.ctx.currentTime;
  const target = options.enabled ? 0.9 : 0;
  bus.master.gain.setTargetAtTime(target, now, 0.08);
}

/** 页面切到后台时挂起，省电也避免奇怪的重复音。 */
export function suspendAll(): void {
  if (bus && bus.ctx.state === 'running') void bus.ctx.suspend().catch(() => {});
}

export function resumeAll(): void {
  if (bus && bus.ctx.state === 'suspended' && options.enabled) void bus.ctx.resume().catch(() => {});
}

/** 供 CDP 断言用；不参与任何逻辑。 */
export function debugState() {
  return {
    built: !!bus,
    failed,
    state: bus?.ctx.state ?? 'none',
    bgm: bgmLevel,
    se: seLevel,
    options,
  };
}
