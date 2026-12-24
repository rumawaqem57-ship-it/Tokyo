import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { getCachedSprite, loadSpriteImage } from '../battle/spritePreloader';
import { usePerfTier } from '../liteMode';
import { bindSpriteCanvas, openSpriteContext, releaseSpriteContext, subscribeSpriteChatChange, trackSpriteLook } from './live2dLifecycle';

const ENEMY_FX = {
  none: { shaderId: 0, breathRate: 1.18 },
  flower: { shaderId: 1, breathRate: 1.22 },
  platform: { shaderId: 2, breathRate: 0 },
  mirror: { shaderId: 3, breathRate: 1.30 },
  high: { shaderId: 4, breathRate: 0.86 },
  street: { shaderId: 5, breathRate: 1.88 },
  hunter: { shaderId: 6, breathRate: 2.08 },
} as const;

export interface Live2DSpriteProps {
  src: string;
  alt?: string;
  className?: string;
  mode?: 'battle-back' | 'vn-front';
  active?: boolean;
  paused?: boolean;
  impulseKey?: number | string;
  aiming?: boolean;
  hitKey?: number | string;
  erosion?: number;
  enemyFx?: keyof typeof ENEMY_FX;
  featherBottom?: number;
  alignX?: number;
  scale?: number;
  style?: CSSProperties;
  onReady?: () => void;
  onError?: () => void;
}

const COLS = 20;
const ROWS = 28;

const BALANCED_FRAME_MS = 1000 / 30;
const MAX_PHYSICS_STEP = 1 / 120;
const TAU = 2 * Math.PI;

export function erosionStress(erosion: number) {
  return Number.isFinite(erosion) ? Math.min(1, Math.max(0, (erosion - 50) / 50)) : 0;
}

export function createLive2DPhysics(breathPhase = 0) {
  return {
    aim: 0,
    breathPhase,
    impulse: 0,
    impulseVel: 0,
    recoil: 0,
    recoilVel: 0,
    hairLag: 0,
    hairVel: 0,
    clothLag: 0,
    clothVel: 0,
  };
}

interface PhysicsFrame {
  dt: number;
  aiming: boolean;
  breathRate: number;
  stress: number;
  lookVelocity: number;
  attackKick?: number;
  hitKick?: number;
}

export function stepLive2DPhysics(previous: ReturnType<typeof createLive2DPhysics>, frame: PhysicsFrame) {
  const dt = Math.min(0.05, Math.max(0, frame.dt));
  const next = { ...previous };
  const attackKick = frame.attackKick ?? 0;
  const hitKick = frame.hitKick ?? 0;
  next.impulseVel = Math.min(5.5, next.impulseVel + attackKick);
  next.recoilVel = Math.min(9, next.recoilVel + hitKick);
  next.hairVel = Math.max(-6, next.hairVel - hitKick * 0.58);
  next.clothVel = Math.max(-3, next.clothVel - hitKick * 0.23);

  // Substeps keep the springs stable at both 30 and 60 fps.
  const steps = Math.max(1, Math.ceil(dt / MAX_PHYSICS_STEP));
  const step = dt / steps;
  for (let i = 0; i < steps; i++) {
    next.aim += (Number(frame.aiming) - next.aim) * (1 - Math.exp(-7.5 * step));
    const breathSpeed = (frame.breathRate + frame.stress) * (1 - 0.19 * next.aim);
    next.breathPhase = (next.breathPhase + breathSpeed * step) % TAU;
    const breathVelocity = Math.cos(next.breathPhase) * breathSpeed * (1 - 0.3 * next.aim);

    next.impulseVel += (-36 * next.impulse - 7.2 * next.impulseVel) * step;
    next.impulse += next.impulseVel * step;
    next.recoilVel += (-180 * next.recoil - 13.5 * next.recoilVel) * step;
    next.recoil += next.recoilVel * step;

    const hairDrive = 0.58 * breathVelocity + 2.15 * frame.lookVelocity
      + 2.9 * next.impulseVel - 3.0 * next.recoil;
    next.hairVel += (hairDrive - 68 * next.hairLag - 6.1 * next.hairVel) * step;
    next.hairLag += next.hairVel * step;

    const clothDrive = 0.32 * breathVelocity + 0.5 * frame.lookVelocity
      + 1.4 * next.impulseVel - 2.1 * next.recoil + 13 * next.hairLag + 0.7 * next.hairVel;
    next.clothVel += (clothDrive - 26 * next.clothLag - 3.7 * next.clothVel) * step;
    next.clothLag += next.clothVel * step;
  }
  return next;
}

const SHADER_PRECISION = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;

const VERT_SRC = `
ATTR vec2 a_uv;
VARY_OUT vec2 v_uv;
uniform vec2 u_canvas, u_image, u_look, u_lag;
uniform float u_alignX, u_scale, u_time, u_phase, u_amp, u_impulse, u_mode;
uniform float u_breath, u_aim, u_recoil, u_stress;
uniform mediump int u_enemyFx;

void main() {
  v_uv = a_uv;
  float u = a_uv.x, v = a_uv.y;
  float ia = max(.01, u_image.x / max(1., u_image.y));
  float ca = max(.01, u_canvas.x / max(1., u_canvas.y));
  vec2 box = (ia > ca ? vec2(1., ca / ia) : vec2(ia / ca, 1.)) * u_scale;

  float breathing = u_enemyFx == 2 ? 0. : 1.;
  float breathWeight = u_enemyFx == 4 ? 1.48 : 1.;
  float bw = sin(u_breath) * breathing * breathWeight * (1. - .32 * u_aim);
  vec2 chest = (a_uv - vec2(.5, .44)) / vec2(.3, .17);
  float cm = exp(-dot(chest, chest)) * u_amp;
  float dx = (u - .5) * .0058 * bw * cm;
  float dy = -.0028 * bw * cm;
  float hw = pow(clamp(1. - v, 0., 1.), 1.55);
  float hm = 1. - smoothstep(.14, .46, v);
  float sw = (sin(u_time * .78 + u_phase) * mix(.0046, .0038, u_mode)
    + sin(u_time * 1.64 + u_phase * 1.7) * .0012) * u_amp * breathing;
  float lk = mix(.42, .24, u_mode) * u_amp;
  float facing = mix(-1., 1., u_mode);
  float ag = sw + u_impulse * .022 + u_look.x * .019 * lk
    + facing * (.019 * u_aim - .047 * u_recoil) * u_amp;
  vec2 pivot = vec2(.5, 1.04);
  vec2 relative = vec2(u + dx, v + dy) - pivot;
  float c = cos(ag * hw), s = sin(ag * hw);
  vec2 sp = vec2(relative.x * c - relative.y * s, relative.x * s + relative.y * c) + pivot;
  sp.x += u_look.x * .014 * hm * lk;
  sp.y += u_look.y * .011 * hm * lk + sin(u_breath - .7) * .0012 * hm * u_amp * breathing;
  sp += vec2((u - .5) * .012 * u_aim - facing * .01 * u_recoil,
    .014 * u_aim + .006 * u_recoil) * hw * u_amp;

  // Keep the head, central face and bottom anchor clear of the secondary motion.
  float outer = smoothstep(.115, .36, abs(u - .5));
  float hair = outer * smoothstep(.12, .34, v) * (1. - smoothstep(.58, .85, v));
  float cloth = smoothstep(.09, .34, abs(u - .5)) * smoothstep(.41, .73, v)
    * (1. - smoothstep(.93, 1., v));
  sp += (vec2(.040, -.012 * sign(u - .5)) * u_lag.x * hair
    + vec2(.038, -.016 * sign(u - .5)) * u_lag.y * cloth) * u_amp;

  float tension = step(.6, u_stress) * mix(.28, 1., smoothstep(.6, 1., u_stress));
  sp += vec2(.0017, .0008) * sin(u_time * 18. + u_phase + u * 3.)
    * tension * outer * exp(-chest.y * chest.y) * u_amp;

  if (u_enemyFx == 1) {
    float petal = sin(v * 7. + u * 4. - u_breath + u_phase) * (hair + .55 * cloth);
    sp += vec2(.0052, -.0036) * petal * u_amp;
  } else if (u_enemyFx == 2) {
    float tick = mod(u_time + u_phase * .16 + 4., 5.4);
    float burst = smoothstep(0., .025, tick) * (1. - smoothstep(.12, .18, tick));
    float scan = clamp(tick / .18, 0., 1.);
    float band = 1. - smoothstep(.015, .14, abs(v - scan));
    sp.x += sin(v * 72. + tick * 100.) * .0078 * burst * band * u_amp;
  } else if (u_enemyFx == 4) {
    float heat = sin(v * 11. - u_time * .9 + u_phase) * outer * (1. - smoothstep(.88, 1., v));
    sp += vec2(.0038, .0013) * heat * u_amp;
    sp.y -= bw * .007 * hw * u_amp;
  }

  vec2 sc = vec2((1. - box.x) * u_alignX + sp.x * box.x, (1. - box.y) + sp.y * box.y);
  gl_Position = vec4(sc.x * 2. - 1., 1. - sc.y * 2., 0., 1.);
}`;

const FRAG_SRC = `
VARY_IN vec2 v_uv;
uniform sampler2D u_tex;
uniform vec2 u_lag;
uniform float u_featherBottom, u_time, u_phase, u_amp, u_stress, u_breath;
uniform mediump int u_enemyFx;

void main() {
  vec4 color = SAMPLE(u_tex, v_uv);
  float rim = 1. - smoothstep(.22, .94, color.a);
  if (u_stress > 0.) {
    float pulse = .5 + .5 * sin(u_time * 2.25 + u_phase + v_uv.y * 4.);
    vec3 tint = mix(vec3(.08, .025, .045), vec3(.48, .12, .15), pulse);
    color.rgb = mix(color.rgb, tint * color.a, rim * u_stress * u_amp * (.10 + .16 * pulse));
  }

  if (u_enemyFx == 1) {
    float mist = .5 + .5 * sin(u_breath + u_phase - v_uv.y * 6.);
    color.rgb = mix(color.rgb, vec3(.79, .88, .97) * color.a, rim * (.045 + .09 * mist) * u_amp);
  } else if (u_enemyFx == 3) {
    vec2 shift = vec2(.0048 + .019 * u_lag.x, .0028 + .015 * u_lag.y) * u_amp;
    vec2 ghostUv = v_uv - shift;
    vec2 inside = step(vec2(0.), ghostUv) * step(ghostUv, vec2(1.));
    vec4 ghost = SAMPLE(u_tex, ghostUv) * (.24 * u_amp * inside.x * inside.y);
    ghost.rgb *= vec3(.70, .80, .99);
    color += ghost * (1. - color.a);
  } else if (u_enemyFx == 5 || u_enemyFx == 6) {
    float clock = mod(u_time + u_phase * .27, u_enemyFx == 6 ? 4.8 : 6.2);
    float scan = clock * 2.8 - .4;
    float diagonal = v_uv.x + v_uv.y * .55 - scan;
    float glint = 1. - smoothstep(.012, .093, abs(diagonal));
    color.rgb = mix(color.rgb, vec3(.68, .81, .94) * color.a, glint * (.025 + rim * .06) * u_amp);
  }

  if (color.a < .004) discard;
  float fade = u_featherBottom > .001
    ? 1. - smoothstep(max(0., 1. - u_featherBottom), 1., v_uv.y)
    : 1.;
  FRAG_COLOR = color * fade;
}`;

function spriteShaderSource(webgl2: boolean, vertex: boolean) {
  const version = webgl2 ? '#version 300 es\n' : '';
  if (vertex) {
    const attributes = webgl2 ? '#define ATTR in\n#define VARY_OUT out\n' : '#define ATTR attribute\n#define VARY_OUT varying\n';
    return version + SHADER_PRECISION + attributes + VERT_SRC;
  }
  const outputs = webgl2
    ? '#define VARY_IN in\n#define SAMPLE texture\n#define FRAG_COLOR outColor\nout vec4 outColor;\n'
    : '#define VARY_IN varying\n#define SAMPLE texture2D\n#define FRAG_COLOR gl_FragColor\n';
  return version + SHADER_PRECISION + outputs + FRAG_SRC;
}

function buildMesh() {
  const verts = new Float32Array((COLS + 1) * (ROWS + 1) * 2);
  let ptr = 0;
  for (let r = 0; r <= ROWS; r++) {
    const v = r / ROWS;
    for (let c = 0; c <= COLS; c++) {
      verts[ptr++] = c / COLS;
      verts[ptr++] = v;
    }
  }
  const indices = new Uint16Array(COLS * ROWS * 6);
  let idx = 0;
  const stride = COLS + 1;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const a = r * stride + c;
      const b = a + 1;
      const d = a + stride;
      const e = d + 1;
      indices[idx++] = a;
      indices[idx++] = d;
      indices[idx++] = b;
      indices[idx++] = b;
      indices[idx++] = d;
      indices[idx++] = e;
    }
  }
  return { verts, indices };
}

function compileShader(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export default function Live2DSprite({
  src,
  alt = '',
  className = '',
  mode = 'vn-front',
  active = true,
  paused = false,
  impulseKey,
  aiming = false,
  hitKey,
  erosion = 0,
  enemyFx = 'none',
  featherBottom = 0,
  alignX = 0.5,
  scale = 1,
  style,
  onReady,
  onError,
}: Live2DSpriteProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const syncRef = useRef<() => void>(undefined);
  const uploadRef = useRef<(image: HTMLImageElement) => void>(undefined);
  const imageRef = useRef<HTMLImageElement>(undefined);
  const perf = usePerfTier();
  const balanced = perf === 'balanced';
  const [webglFailed, setWebglFailed] = useState(false);
  const [retired, setRetired] = useState(false);
  const staticOnly = webglFailed || retired || perf === 'lite';
  const [painted, setPainted] = useState(false);
  const [displaySrc, setDisplaySrc] = useState<string>();

  const stateRef = useRef({
    active,
    featherBottom,
    alignX,
    scale,
    mode: mode === 'battle-back' ? 1 : 0,
    paused,
    balanced,
    lookX: 0,
    lookY: 0,
    aiming,
    stress: erosionStress(erosion),
    enemyFx: ENEMY_FX[enemyFx],
    physics: createLive2DPhysics(Math.random() * TAU),
    pendingAttack: 0,
    pendingHit: 0,
    imgW: 1024,
    imgH: 1024,
    phase: Math.random() * Math.PI * 2,
  });

  stateRef.current.active = active;
  stateRef.current.paused = paused;
  stateRef.current.balanced = balanced;
  stateRef.current.featherBottom = featherBottom;
  stateRef.current.alignX = alignX;
  stateRef.current.scale = scale;
  stateRef.current.mode = mode === 'battle-back' ? 1 : 0;
  stateRef.current.aiming = aiming;
  stateRef.current.stress = erosionStress(erosion);
  stateRef.current.enemyFx = ENEMY_FX[enemyFx];

  const readyCbRef = useRef(onReady);
  const errorCbRef = useRef(onError);
  readyCbRef.current = onReady;
  errorCbRef.current = onError;

  const lastImpulseKey = useRef<Live2DSpriteProps['impulseKey']>(undefined);
  const lastHitKey = useRef<Live2DSpriteProps['hitKey']>(undefined);

  useEffect(() => {
    const changed = !Object.is(lastImpulseKey.current, impulseKey);
    lastImpulseKey.current = impulseKey;
    if (!staticOnly && changed && impulseKey !== undefined) {
      stateRef.current.pendingAttack += mode === 'battle-back' ? 4.2 : 0.45;
    }
  }, [staticOnly, impulseKey, mode]);

  useEffect(() => {
    const changed = !Object.is(lastHitKey.current, hitKey);
    lastHitKey.current = hitKey;
    if (!staticOnly && changed && hitKey !== undefined) stateRef.current.pendingHit += 6.4;
  }, [staticOnly, hitKey]);

  useLayoutEffect(() => {
    if (staticOnly) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    setPainted(false);

    let context: ReturnType<typeof openSpriteContext>;
    try {
      context = openSpriteContext(canvas);
    } catch {
      context = null;
    }
    if (!context) {
      setWebglFailed(true);
      return;
    }

    const { gl, webgl2 } = context;
    const { verts, indices } = buildMesh();
    const look = trackSpriteLook();
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let renderer: ReturnType<typeof createRenderer> | undefined;
    let uploaded: HTMLImageElement | undefined;
    let lastPaintTs: number | undefined;
    let nextPaintTs = 0;
    let time = 0;
    let firstFrame = true;

    function createRenderer() {
      const prog = gl.createProgram();
      if (!prog) throw new Error('WebGL program allocation failed');
      let vs: WebGLShader | null = null;
      let fs: WebGLShader | null = null;
      let vbo: WebGLBuffer | null = null;
      let ibo: WebGLBuffer | null = null;
      let tex: WebGLTexture | null = null;
      const dispose = () => {
        gl.deleteTexture(tex);
        gl.deleteBuffer(vbo);
        gl.deleteBuffer(ibo);
        gl.deleteProgram(prog);
      };
      try {
        vs = compileShader(gl, gl.VERTEX_SHADER, spriteShaderSource(webgl2, true));
        fs = compileShader(gl, gl.FRAGMENT_SHADER, spriteShaderSource(webgl2, false));
        if (!vs || !fs) throw new Error('WebGL shader compilation failed');
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        gl.detachShader(prog, vs);
        gl.detachShader(prog, fs);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('WebGL program link failed');

        vbo = gl.createBuffer();
        ibo = gl.createBuffer();
        tex = gl.createTexture();
        if (!vbo || !ibo || !tex) throw new Error('WebGL mesh or texture allocation failed');

        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

        gl.useProgram(prog);
        const aUv = gl.getAttribLocation(prog, 'a_uv');
        gl.enableVertexAttribArray(aUv);
        gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 0, 0);

        const loc = {
          canvas: gl.getUniformLocation(prog, 'u_canvas'),
          image: gl.getUniformLocation(prog, 'u_image'),
          alignX: gl.getUniformLocation(prog, 'u_alignX'),
          scale: gl.getUniformLocation(prog, 'u_scale'),
          time: gl.getUniformLocation(prog, 'u_time'),
          phase: gl.getUniformLocation(prog, 'u_phase'),
          amp: gl.getUniformLocation(prog, 'u_amp'),
          look: gl.getUniformLocation(prog, 'u_look'),
          impulse: gl.getUniformLocation(prog, 'u_impulse'),
          breath: gl.getUniformLocation(prog, 'u_breath'),
          aim: gl.getUniformLocation(prog, 'u_aim'),
          recoil: gl.getUniformLocation(prog, 'u_recoil'),
          lag: gl.getUniformLocation(prog, 'u_lag'),
          stress: gl.getUniformLocation(prog, 'u_stress'),
          enemyFx: gl.getUniformLocation(prog, 'u_enemyFx'),
          mode: gl.getUniformLocation(prog, 'u_mode'),
          featherBottom: gl.getUniformLocation(prog, 'u_featherBottom'),
          tex: gl.getUniformLocation(prog, 'u_tex'),
        };
        gl.uniform1i(loc.tex, 0);
        gl.disable(gl.BLEND);
        if (gl.getError() !== gl.NO_ERROR) throw new Error('WebGL initialization failed');
        return { prog, tex, loc, dispose };
      } catch (error) {
        dispose();
        throw error;
      } finally {
        if (vs) gl.deleteShader(vs);
        if (fs) gl.deleteShader(fs);
      }
    }

    const fail = () => {
      if (gl.isContextLost()) return;
      lifecycle.dispose();
      setWebglFailed(true);
    };

    const upload = (image: HTMLImageElement, kick = true) => {
      if (!renderer) return;
      try {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, renderer.tex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        if (gl.getError() !== gl.NO_ERROR) throw new Error('WebGL texture upload failed');
      } catch {
        fail();
        return;
      }

      const s = stateRef.current;
      s.imgW = image.naturalWidth;
      s.imgH = image.naturalHeight;
      if (kick && s.mode === 1) s.pendingAttack += 1.2;
      uploaded = image;
      lifecycle.sync();
      readyCbRef.current?.();
    };

    const start = () => {
      try {
        renderer = createRenderer();
      } catch {
        fail();
        return;
      }
      if (imageRef.current) upload(imageRef.current, false);
    };

    const paint = (now: number, width: number, height: number) => {
      if (!renderer) return;
      const { prog, tex, loc } = renderer;
      const s = stateRef.current;
      const { balanced } = s;
      if (balanced && now + 0.25 < nextPaintTs) return;
      const elapsed = lastPaintTs === undefined ? (balanced ? BALANCED_FRAME_MS : 1000 / 60) : now - lastPaintTs;
      const dt = Math.min(0.05, Math.max(0.001, elapsed / 1000));
      if (balanced) {
        nextPaintTs = lastPaintTs === undefined || elapsed > 2 * BALANCED_FRAME_MS
          ? now + BALANCED_FRAME_MS
          : nextPaintTs + BALANCED_FRAME_MS;
      }
      lastPaintTs = now;
      time += dt;

      const target = look.sample(time, s.phase, now);
      const smooth = 1 - Math.exp(-3.0 * dt);
      const lookDelta = (target.x - s.lookX) * smooth;
      s.lookX += lookDelta;
      s.lookY += (target.y - s.lookY) * smooth;

      s.physics = stepLive2DPhysics(s.physics, {
        dt, aiming: s.aiming, breathRate: s.enemyFx.breathRate, stress: s.stress,
        lookVelocity: lookDelta / dt, attackKick: s.pendingAttack, hitKick: s.pendingHit,
      });
      s.pendingAttack = 0;
      s.pendingHit = 0;
      const physics = s.physics;
      const motionScale = motion.matches ? 0.22 : 1;

      const dpr = Math.min(window.devicePixelRatio || 1, balanced ? 1.25 : 2);
      const w = Math.max(2, Math.round(width * dpr));
      const h = Math.max(2, Math.round(height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(prog);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);

      gl.uniform2f(loc.canvas, canvas.width, canvas.height);
      gl.uniform2f(loc.image, s.imgW, s.imgH);
      gl.uniform1f(loc.alignX, s.alignX);
      gl.uniform1f(loc.scale, s.scale);
      gl.uniform1f(loc.time, time);
      gl.uniform1f(loc.phase, s.phase);
      gl.uniform1f(loc.amp, (s.active ? 1.0 : 0.42) * motionScale);
      gl.uniform2f(loc.look, s.lookX, s.lookY);
      gl.uniform1f(loc.impulse, physics.impulse * motionScale);
      gl.uniform1f(loc.breath, physics.breathPhase);
      gl.uniform1f(loc.aim, physics.aim);
      gl.uniform1f(loc.recoil, physics.recoil);
      gl.uniform2f(loc.lag, physics.hairLag, physics.clothLag);
      gl.uniform1f(loc.stress, s.stress);
      gl.uniform1i(loc.enemyFx, s.enemyFx.shaderId);
      gl.uniform1f(loc.mode, s.mode);
      gl.uniform1f(loc.featherBottom, s.featherBottom);

      gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
      if (firstFrame) {
        if (gl.getError() !== gl.NO_ERROR) {
          fail();
          return;
        }
        firstFrame = false;
        setPainted(true);
      }
    };

    const lifecycle = bindSpriteCanvas(canvas, {
      canPaint: () => Boolean(renderer && uploaded && !stateRef.current.paused),
      paint,
      resetTiming: () => {
        lastPaintTs = undefined;
        nextPaintTs = 0;
      },
      contextLost: () => {
        renderer = undefined;
        uploaded = undefined;
        firstFrame = true;
        setPainted(false);
      },
      contextRestored: start,
      dispose: () => {
        syncRef.current = undefined;
        uploadRef.current = undefined;
        look.dispose();
        releaseSpriteContext(canvas, gl, renderer?.dispose);
        renderer = undefined;
        uploaded = undefined;
      },
    });

    syncRef.current = lifecycle.sync;
    uploadRef.current = upload;
    const unsubscribe = subscribeSpriteChatChange(() => {
      lifecycle.dispose();
      setRetired(true);
    });
    start();
    return () => {
      unsubscribe?.();
      lifecycle.dispose();
    };
  }, [staticOnly]);

  useLayoutEffect(() => { syncRef.current?.(); }, [paused, balanced]);

  useLayoutEffect(() => {
    setRetired(false);
  }, [src]);

  useLayoutEffect(() => {
    let cancelled = false;
    const options = { cors: !staticOnly };
    const showImage = (image: HTMLImageElement) => {
      if (cancelled) return;
      if (staticOnly) {
        setDisplaySrc(image.currentSrc || image.src);
        readyCbRef.current?.();
      } else if (uploadRef.current) {
        setDisplaySrc(image.currentSrc || image.src);
        imageRef.current = image;
        uploadRef.current(image);
      }
    };

    const cached = getCachedSprite(src, options);
    if (cached) showImage(cached);
    else void loadSpriteImage(src, options).then(showImage, () => {
      if (!cancelled && (staticOnly || uploadRef.current)) errorCbRef.current?.();
    });

    return () => { cancelled = true; };
  }, [src, staticOnly]);

  return (
    <>
      {(staticOnly || (!painted && displaySrc)) && (
        <img
          src={displaySrc}
          alt={alt}
          className={('koi-l2d__fallback ' + className).trim()}
          style={style}
          draggable={false}
          data-ready={Boolean(displaySrc)}
        />
      )}
      {!staticOnly && (
        <canvas
          ref={canvasRef}
          role={painted && alt ? 'img' : undefined}
          aria-label={painted ? alt || undefined : undefined}
          aria-hidden={!painted || !alt || undefined}
          className={('koi-l2d__canvas ' + className).trim()}
          style={painted ? style : { ...style, visibility: 'hidden' }}
          data-ready={painted}
        />
      )}
    </>
  );
}
