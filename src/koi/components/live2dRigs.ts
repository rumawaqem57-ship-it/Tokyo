type LayerGroup = 'body' | 'blink' | 'mouth' | 'hair' | 'accessory' | 'weapon';

export interface RigPart {
  id: string;
  file: string;
  zIndex: number;
  group: LayerGroup;
  bounds: readonly [x: number, y: number, width: number, height: number];
  pivot: readonly [number, number];
  meshCols: number;
  meshRows: number;
}

interface LayeredRig {
  id: string;
  mode: 'battle-back' | 'vn-front';
  canvas: readonly [number, number];
  parts: readonly RigPart[];
}

export const LAYERED_RIGS = {
  'linqi-back': {
    id: 'linqi-back', mode: 'battle-back', canvas: [1024, 1024],
    parts: [
      { id: 'halo_fortune', file: 'halo_fortune.webp', zIndex: 0, group: 'weapon', bounds: [86, 0, 382, 677], pivot: [0.35, 0.25], meshCols: 10, meshRows: 12 },
      { id: 'body', file: 'body.webp', zIndex: 1, group: 'body', bounds: [0, 0, 1024, 1024], pivot: [0.55, 0.96], meshCols: 14, meshRows: 22 },
      { id: 'eye_closed', file: 'eye_closed.webp', zIndex: 2, group: 'blink', bounds: [466, 187, 152, 111], pivot: [0.52, 0.23], meshCols: 4, meshRows: 4 },
    ],
  },
  'linqi-front': {
    id: 'linqi-front', mode: 'vn-front', canvas: [832, 1216],
    parts: [
      { id: 'body', file: 'body.webp', zIndex: 1, group: 'body', bounds: [0, 0, 704, 1216], pivot: [0.5, 0.96], meshCols: 16, meshRows: 26 },
      { id: 'eyes_closed', file: 'eyes_closed.webp', zIndex: 2, group: 'blink', bounds: [302, 232, 251, 124], pivot: [0.5, 0.24], meshCols: 6, meshRows: 4 },
      { id: 'mouth_open', file: 'mouth_open.webp', zIndex: 3, group: 'mouth', bounds: [375, 347, 93, 66], pivot: [0.5, 0.31], meshCols: 4, meshRows: 4 },
    ],
  },
  'xieshuangxu-back': {
    id: 'xieshuangxu-back', mode: 'battle-back', canvas: [1024, 1024],
    parts: [
      { id: 'weapon_lance', file: 'weapon_lance.webp', zIndex: 0, group: 'weapon', bounds: [800, 154, 214, 308], pivot: [0.8, 0.44], meshCols: 6, meshRows: 10 },
      { id: 'body', file: 'body.webp', zIndex: 1, group: 'body', bounds: [0, 0, 1024, 1024], pivot: [0.64, 0.96], meshCols: 14, meshRows: 22 },
      { id: 'eye_closed', file: 'eye_closed.webp', zIndex: 2, group: 'blink', bounds: [692, 136, 86, 82], pivot: [0.71, 0.24], meshCols: 4, meshRows: 4 },
      { id: 'hair_flow', file: 'hair_flow.webp', zIndex: 3, group: 'hair', bounds: [0, 5, 697, 1019], pivot: [0.61, 0.16], meshCols: 16, meshRows: 16 },
      { id: 'hairpin_frost', file: 'hairpin_frost.webp', zIndex: 4, group: 'accessory', bounds: [454, 0, 214, 256], pivot: [0.58, 0.14], meshCols: 6, meshRows: 6 },
    ],
  },
  'xieshuangxu-front': {
    id: 'xieshuangxu-front', mode: 'vn-front', canvas: [832, 1216],
    parts: [
      { id: 'back_hair', file: 'back_hair.webp', zIndex: 0, group: 'hair', bounds: [6, 241, 826, 794], pivot: [0.42, 0.28], meshCols: 14, meshRows: 18 },
      { id: 'body', file: 'body.webp', zIndex: 1, group: 'body', bounds: [0, 0, 832, 1216], pivot: [0.5, 0.96], meshCols: 16, meshRows: 26 },
      { id: 'eyes_closed', file: 'eyes_closed.webp', zIndex: 2, group: 'blink', bounds: [292, 177, 251, 136], pivot: [0.5, 0.22], meshCols: 6, meshRows: 4 },
      { id: 'mouth_open', file: 'mouth_open.webp', zIndex: 3, group: 'mouth', bounds: [377, 304, 96, 69], pivot: [0.5, 0.28], meshCols: 4, meshRows: 4 },
    ],
  },
  'wenling-back': {
    id: 'wenling-back', mode: 'battle-back', canvas: [1024, 1024],
    parts: [
      { id: 'hairpin_web', file: 'hairpin_web.webp', zIndex: 0, group: 'accessory', bounds: [270, 20, 170, 303], pivot: [0.42, 0.16], meshCols: 6, meshRows: 6 },
      { id: 'body', file: 'body.webp', zIndex: 1, group: 'body', bounds: [0, 21, 1024, 1003], pivot: [0.54, 0.96], meshCols: 14, meshRows: 22 },
      { id: 'eye_closed', file: 'eye_closed.webp', zIndex: 2, group: 'blink', bounds: [551, 175, 107, 101], pivot: [0.59, 0.22], meshCols: 4, meshRows: 4 },
      { id: 'hair_flow', file: 'hair_flow.webp', zIndex: 3, group: 'hair', bounds: [85, 26, 466, 730], pivot: [0.45, 0.24], meshCols: 16, meshRows: 16 },
    ],
  },
  'wenling-front': {
    id: 'wenling-front', mode: 'vn-front', canvas: [832, 1216],
    parts: [
      { id: 'back_hair', file: 'back_hair.webp', zIndex: 0, group: 'hair', bounds: [530, 200, 302, 790], pivot: [0.66, 0.28], meshCols: 14, meshRows: 18 },
      { id: 'body', file: 'body.webp', zIndex: 1, group: 'body', bounds: [0, 0, 832, 1216], pivot: [0.5, 0.96], meshCols: 16, meshRows: 26 },
      { id: 'eyes_closed', file: 'eyes_closed.webp', zIndex: 2, group: 'blink', bounds: [292, 190, 236, 123], pivot: [0.48, 0.22], meshCols: 6, meshRows: 4 },
      { id: 'mouth_open', file: 'mouth_open.webp', zIndex: 3, group: 'mouth', bounds: [384, 312, 92, 64], pivot: [0.48, 0.29], meshCols: 4, meshRows: 4 },
    ],
  },
  'jiangmian-back': {
    id: 'jiangmian-back', mode: 'battle-back', canvas: [1024, 1024],
    parts: [
      { id: 'body', file: 'body.webp', zIndex: 0, group: 'body', bounds: [0, 0, 1020, 1024], pivot: [0.6, 0.96], meshCols: 14, meshRows: 22 },
      { id: 'eye_closed', file: 'eye_closed.webp', zIndex: 1, group: 'blink', bounds: [632, 221, 161, 98], pivot: [0.69, 0.27], meshCols: 4, meshRows: 4 },
      { id: 'tails_flow', file: 'tails_flow.webp', zIndex: 2, group: 'hair', bounds: [3, 10, 527, 880], pivot: [0.48, 0.78], meshCols: 16, meshRows: 16 },
    ],
  },
  'jiangmian-front': {
    id: 'jiangmian-front', mode: 'vn-front', canvas: [832, 1216],
    parts: [
      { id: 'body', file: 'body.webp', zIndex: 1, group: 'body', bounds: [0, 0, 818, 1216], pivot: [0.5, 0.96], meshCols: 16, meshRows: 26 },
      { id: 'eyes_closed', file: 'eyes_closed.webp', zIndex: 2, group: 'blink', bounds: [332, 207, 251, 116], pivot: [0.5, 0.23], meshCols: 6, meshRows: 4 },
      { id: 'mouth_open', file: 'mouth_open.webp', zIndex: 3, group: 'mouth', bounds: [422, 319, 101, 64], pivot: [0.5, 0.29], meshCols: 4, meshRows: 4 },
    ],
  },
  'jiangwanzhao-back': {
    id: 'jiangwanzhao-back', mode: 'battle-back', canvas: [1024, 1024],
    parts: [
      { id: 'hair_flow', file: 'hair_flow.webp', zIndex: 0, group: 'hair', bounds: [0, 198, 400, 512], pivot: [0.44, 0.24], meshCols: 16, meshRows: 16 },
      { id: 'body', file: 'body.webp', zIndex: 1, group: 'body', bounds: [0, 11, 1024, 1013], pivot: [0.56, 0.96], meshCols: 14, meshRows: 22 },
      { id: 'eye_closed', file: 'eye_closed.webp', zIndex: 2, group: 'blink', bounds: [567, 167, 96, 79], pivot: [0.61, 0.2], meshCols: 4, meshRows: 4 },
      { id: 'hairpin_tassel', file: 'hairpin_tassel.webp', zIndex: 3, group: 'accessory', bounds: [311, 79, 209, 214], pivot: [0.46, 0.14], meshCols: 6, meshRows: 6 },
      { id: 'weapon_blade', file: 'weapon_blade.webp', zIndex: 4, group: 'weapon', bounds: [47, 537, 977, 487], pivot: [0.8, 0.66], meshCols: 12, meshRows: 10 },
    ],
  },
  'jiangwanzhao-front': {
    id: 'jiangwanzhao-front', mode: 'vn-front', canvas: [832, 1216],
    parts: [
      { id: 'back_hair', file: 'back_hair.webp', zIndex: 0, group: 'hair', bounds: [61, 249, 771, 898], pivot: [0.65, 0.28], meshCols: 14, meshRows: 18 },
      { id: 'body', file: 'body.webp', zIndex: 1, group: 'body', bounds: [6, 18, 700, 1198], pivot: [0.5, 0.96], meshCols: 16, meshRows: 26 },
      { id: 'eyes_closed', file: 'eyes_closed.webp', zIndex: 2, group: 'blink', bounds: [276, 204, 226, 108], pivot: [0.47, 0.21], meshCols: 6, meshRows: 4 },
      { id: 'mouth_open', file: 'mouth_open.webp', zIndex: 3, group: 'mouth', bounds: [354, 318, 90, 62], pivot: [0.48, 0.28], meshCols: 4, meshRows: 4 },
    ],
  },
} as const satisfies Record<string, LayeredRig>;

export type LayeredRigId = keyof typeof LAYERED_RIGS;

export function layeredRigFor(slug: string, kind: 'front' | 'back'): LayeredRigId | undefined {
  const id = `${slug}-${kind}`;
  return Object.hasOwn(LAYERED_RIGS, id) ? (id as LayeredRigId) : undefined;
}

const RIG_ROOT = 'https://cdn.jsdelivr.net/gh/rumawaqem57-ship-it/Tokyo@main/assets/live2d/';

export function rigPartUrl(rigId: LayeredRigId, part: RigPart) {
  return RIG_ROOT + rigId + '/' + part.file;
}

const UINT_RANGE = 0x1_0000_0000;
const BLINK_LENGTH = 0.225;
const SECOND_BLINK_DELAY = BLINK_LENGTH + 0.092;
const SECOND_BLINK_SPEED = 1.22;
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

function smooth01(value: number) {
  const x = clamp01(value);
  return x * x * (3 - 2 * x);
}

export function idleLookWeight(idleSeconds: number, coarsePointer: boolean): number {
  return coarsePointer ? 1 : smooth01((idleSeconds - 3.2) / 1.6);
}

export function computeIdleLook(time: number, phase: number, idleSeconds: number, coarsePointer: boolean): { x: number; y: number } {
  const weight = idleLookWeight(idleSeconds, coarsePointer);
  if (!weight) return { x: 0, y: 0 };
  return {
    x: weight * (0.19 * Math.sin(time * 0.51 + phase) + 0.09 * Math.sin(time * 0.51 * Math.SQRT2 + phase * 1.7)),
    y: weight * (0.12 * Math.sin(time * 0.38 + phase * 1.3) + 0.06 * Math.sin(time * 0.38 * Math.sqrt(3) + phase)),
  };
}

export function mouthDisplayOpacity(alpha: number): number {
  return smooth01((alpha - 0.015) / (0.22 - 0.015));
}

export function blinkDisplayOpacity(alpha: number): number {
  return smooth01((alpha - 0.16) / (0.64 - 0.16));
}

function nextSeed(seed: number) {
  return (Math.imul(seed, 1664525) + 1013904223) >>> 0;
}

function blinkDelay(seed: number) {
  return 2.4 + 2.8 * (seed / UINT_RANGE);
}

function blinkEnvelope(age: number) {
  if (age < 0 || age >= BLINK_LENGTH) return 0;
  return age < 0.075 ? smooth01(age / 0.075) : 1 - smooth01((age - 0.110) / 0.115);
}

export function createLayeredRigState(seed = 0) {
  const blinkSeed = nextSeed(seed);
  return {
    time: 0,
    blinkSeed,
    nextBlinkAt: blinkDelay(blinkSeed),
    blinkStartedAt: -1,
    doubleBlink: false,
    blinkAlpha: 0,
    speechSeed: nextSeed(seed ^ 0x5c80894f),
    syllableAge: 0,
    syllableLength: 0,
    syllablePeak: 0,
    syllablesLeft: 0,
    mouthAlpha: 0,
    hairSwing1: 0,
    hairSwing2: 0,
    hairSwing3: 0,
    hairVelocity1: 0,
    hairVelocity2: 0,
    hairVelocity3: 0,
    pinBounce: 0,
    pinVelocity: 0,
    weaponFloat: 0,
    weaponVelocity: 0,
    weaponThrust: 0,
    thrustVelocity: 0,
  };
}

type LayeredRigState = ReturnType<typeof createLayeredRigState>;

interface LayeredRigFrame {
  dt: number;
  speaking: boolean;
  breathVelocity: number;
  lookVelocity: number;
  impulse: number;
  recoil: number;
  aim: number;
}

function advanceMouth(state: LayeredRigState, dt: number, speaking: boolean) {
  if (!speaking) {
    state.syllableLength = 0;
    state.syllableAge = 0;
    state.mouthAlpha *= Math.exp(-25 * dt);
    if (state.mouthAlpha < 0.008) state.mouthAlpha = 0;
    return;
  }

  state.syllableAge += dt;
  if (state.syllableAge >= state.syllableLength) {
    const first = state.syllableLength === 0;
    const pause = !first && state.syllablesLeft === 0;
    state.syllableAge -= state.syllableLength;
    state.speechSeed = nextSeed(state.speechSeed);
    const timing = state.speechSeed / UINT_RANGE;
    state.speechSeed = nextSeed(state.speechSeed);
    const emphasis = state.speechSeed / UINT_RANGE;
    state.syllableLength = pause ? 0.065 + 0.065 * timing : 0.115 + 0.11 * timing;
    state.syllablePeak = pause ? 0 : 0.42 + 0.53 * emphasis;
    if (first || pause) state.syllablesLeft = 3 + Math.floor(timing * 5);
    if (!pause) state.syllablesLeft -= 1;
  }

  const progress = state.syllableAge / state.syllableLength;
  const vowel = smooth01(progress / 0.28) * (1 - smooth01((progress - 0.43) / 0.57));
  const target = state.syllablePeak === 0 ? 0 : 0.15 + (state.syllablePeak - 0.15) * vowel;
  state.mouthAlpha += (target - state.mouthAlpha) * (1 - Math.exp(-32 * dt));
}

export function stepLayeredRigState(previous: LayeredRigState, frame: LayeredRigFrame): LayeredRigState {
  const dt = Math.min(0.05, Math.max(0, frame.dt));
  if (!dt) return previous;
  const next = { ...previous, time: previous.time + dt };
  if (next.time >= next.nextBlinkAt) {
    next.blinkStartedAt = next.nextBlinkAt;
    next.blinkSeed = nextSeed(next.blinkSeed);
    next.doubleBlink = next.blinkSeed / UINT_RANGE < 0.13;
    next.blinkSeed = nextSeed(next.blinkSeed);
    next.nextBlinkAt += blinkDelay(next.blinkSeed);
  }
  const blinkAge = next.time - next.blinkStartedAt;
  next.blinkAlpha = next.doubleBlink && blinkAge >= SECOND_BLINK_DELAY
    ? 0.77 * blinkEnvelope((blinkAge - SECOND_BLINK_DELAY) * SECOND_BLINK_SPEED)
    : blinkEnvelope(blinkAge);

  // Substeps keep fast springs stable in both the 30 and 60 fps renderers.
  const steps = Math.ceil(dt * 120);
  const h = dt / steps;
  const { breathVelocity, lookVelocity, impulse, recoil, aim } = frame;
  const hairDrive = 1.1 * breathVelocity + 2.3 * lookVelocity + 18 * impulse - 15 * recoil + 1.4 * aim;
  const pinDrive = 3.5 * lookVelocity + 35 * impulse - 68 * recoil + 3 * aim + 1.1 * breathVelocity;
  const floatDrive = 1.6 * breathVelocity + 0.8 * lookVelocity - 17 * recoil + 4 * impulse;
  const thrustTarget = 0.42 * aim + 1.1 * impulse - 0.42 * recoil;
  for (let i = 0; i < steps; i++) {
    advanceMouth(next, h, frame.speaking);
    next.hairVelocity1 += (hairDrive - 54 * next.hairSwing1 - 6.8 * next.hairVelocity1) * h;
    next.hairSwing1 += next.hairVelocity1 * h;
    const midDrive = 38 * next.hairSwing1 + 1.4 * next.hairVelocity1;
    next.hairVelocity2 += (midDrive - 40 * next.hairSwing2 - 5.3 * next.hairVelocity2) * h;
    next.hairSwing2 += next.hairVelocity2 * h;
    const tipDrive = 26 * next.hairSwing2 + 1.2 * next.hairVelocity2;
    next.hairVelocity3 += (tipDrive - 28 * next.hairSwing3 - 4.3 * next.hairVelocity3) * h;
    next.hairSwing3 += next.hairVelocity3 * h;
    next.pinVelocity += (pinDrive + 34 * next.hairSwing1 - 370 * next.pinBounce - 10 * next.pinVelocity) * h;
    next.pinBounce += next.pinVelocity * h;
    next.weaponVelocity += (floatDrive - 24 * next.weaponFloat - 6 * next.weaponVelocity) * h;
    next.weaponFloat += next.weaponVelocity * h;
    next.thrustVelocity += (105 * (thrustTarget - next.weaponThrust) - 15 * next.thrustVelocity) * h;
    next.weaponThrust += next.thrustVelocity * h;
  }
  return next;
}
