import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getPreferredSpriteUrl, loadSpriteImage } from '../battle/spritePreloader';
import { usePerfTier } from '../liteMode';
import Live2DSprite, { createLive2DPhysics, erosionStress, stepLive2DPhysics, type Live2DSpriteProps } from './Live2DSprite';
import {
  blinkDisplayOpacity, createLayeredRigState, LAYERED_RIGS, mouthDisplayOpacity, rigPartUrl, stepLayeredRigState,
  type LayeredRigId, type RigPart,
} from './live2dRigs';
import { bindSpriteCanvas, openSpriteContext, releaseSpriteContext, subscribeSpriteChatChange, trackSpriteLook } from './live2dLifecycle';

export interface LayeredLive2DSpriteProps extends Omit<Live2DSpriteProps, 'src'> {
  rigId: LayeredRigId;
  fallbackSrc: string;
  speaking?: boolean;
}

const BALANCED_FRAME_MS = 1000 / 30;
const GROUP = { body: 0, hair: 1, accessory: 2, weapon: 3, blink: 4, mouth: 5 } as const;
type LoadedPart = { part: RigPart; image: HTMLImageElement };

const VERTEX = `
IN vec2 a_position;
OUT vec2 v_position, v_uv;
uniform vec2 u_fit, u_offset, u_look, u_pivot, u_bodyGrid, u_bodyPivot, u_weapon, u_bodyLag;
uniform vec4 u_bounds;
uniform vec3 u_hair;
uniform float u_time, u_phase, u_amp, u_mode, u_breath, u_impulse, u_aim, u_recoil, u_stress, u_pin;
uniform mediump int u_group;

vec2 rotate(vec2 p, float angle) {
  float c = cos(angle), s = sin(angle);
  return vec2(p.x * c - p.y * s, p.x * s + p.y * c);
}

vec2 bodyMotion(vec2 p) {
  float bw = sin(u_breath) * (1. - .32 * u_aim);
  vec2 chest = (p - vec2(.5, .44)) / vec2(.3, .17);
  float cm = exp(-dot(chest, chest)) * u_amp;
  vec2 breath = vec2((p.x - .5) * .0058, -.0028) * bw * cm;
  float hw = pow(max(0., 1. - p.y), 1.55);
  float hm = 1. - smoothstep(.14, .46, p.y);
  float sw = sin(u_time * .78 + u_phase) * mix(.0046, .0038, u_mode)
    + sin(u_time * 1.64 + u_phase * 1.7) * .0012;
  float lk = mix(.42, .24, u_mode);
  float facing = mix(-1., 1., u_mode);
  float angle = sw + u_impulse * .022 + u_look.x * .019 * lk
    + facing * (.019 * u_aim - .047 * u_recoil);
  vec2 feet = u_bodyPivot;
  vec2 sp = feet + rotate(p + breath - feet, angle * hw * u_amp);
  sp += (u_look * vec2(.014, .011) * lk + vec2(0., sin(u_breath - .7) * .0012)) * hm * u_amp;
  sp += vec2((p.x - .5) * .012 * u_aim - facing * .01 * u_recoil,
    .014 * u_aim + .006 * u_recoil) * hw * u_amp;
  float outer = smoothstep(.115, .36, abs(p.x - .5));
  float hair = outer * smoothstep(.12, .34, p.y) * (1. - smoothstep(.58, .85, p.y));
  float cloth = smoothstep(.09, .34, abs(p.x - .5)) * smoothstep(.41, .73, p.y)
    * (1. - smoothstep(.93, 1., p.y));
  sp += (vec2(.040, -.012 * sign(p.x - .5)) * u_bodyLag.x * hair
    + vec2(.038, -.016 * sign(p.x - .5)) * u_bodyLag.y * cloth) * u_amp;
  float tension = smoothstep(.58, 1., u_stress) * exp(-chest.y * chest.y);
  sp += vec2(.0017, .0008) * sin(u_time * 18. + u_phase + p.x * 3.)
    * tension * outer * u_amp;
  return sp;
}

// Attach finer meshes to the actual body triangles, including at each pivot.
vec2 bodySurface(vec2 p) {
  vec2 cell = min(floor(p * u_bodyGrid), u_bodyGrid - 1.);
  vec2 f = p * u_bodyGrid - cell;
  vec2 a = bodyMotion((cell + vec2(0., 1.)) / u_bodyGrid);
  vec2 b = bodyMotion((cell + vec2(1., 0.)) / u_bodyGrid);
  if (f.x + f.y <= 1.) {
    return a * f.y + b * f.x + bodyMotion(cell / u_bodyGrid) * (1. - f.x - f.y);
  }
  return a * (1. - f.x) + b * (1. - f.y)
    + bodyMotion((cell + 1.) / u_bodyGrid) * (f.x + f.y - 1.);
}

void main() {
  v_position = a_position;
  v_uv = (a_position - u_bounds.xy) / u_bounds.zw;
  vec2 sp = (u_group == 0 || u_group == 4 || u_group == 5) ? bodyMotion(a_position) : bodySurface(a_position);
  vec2 fromRoot = a_position - u_pivot;
  float distanceFromRoot = length(fromRoot);
  if (u_group == 1) {
    float t = min(distanceFromRoot / .82, 1.);
    float nearSwing = u_hair.x * pow(t, 1.15);
    float midSwing = u_hair.y * pow(t, 1.75) * cos(t * 4.5 - 1.1);
    float tipSwing = u_hair.z * pow(t, 2.45) * sin(t * 5.3 - .65);
    float wind = sin(t * 9. - u_time * 1.72 + u_phase) * t * t;
    sp += vec2((nearSwing + midSwing + tipSwing) * .072 + wind * .0048,
      (nearSwing - midSwing + tipSwing) * .031 + wind * .0019) * u_amp;
  } else if (u_group == 2) {
    sp += rotate(fromRoot, u_pin * .95 * u_amp) - fromRoot;
  } else if (u_group == 3) {
    float away = smoothstep(0., .2, distanceFromRoot);
    sp += (vec2(.57, -.82) * u_weapon.y * .055 + vec2(.006, -.032) * u_weapon.x) * away * u_amp;
  }
  vec2 screen = u_offset + sp * u_fit;
  gl_Position = vec4(screen.x * 2. - 1., 1. - screen.y * 2., 0., 1.);
}`;

const FRAGMENT = `
IN vec2 v_position, v_uv;
uniform sampler2D u_texture;
uniform float u_opacity, u_feather, u_time, u_phase, u_amp, u_stress, u_aim;
uniform float u_mouthOpen, u_blinkProgress;
uniform vec2 u_weapon, u_partPivotUv;
uniform mediump int u_group;

void main() {
  if (any(lessThan(v_uv, vec2(0.))) || any(greaterThan(v_uv, vec2(1.)))) discard;
  vec2 sampleUv = v_uv;
  if (u_group == 4 || u_group == 5) {
    vec2 c = u_partPivotUv;
    vec2 distanceFromCenter = (v_uv - c) / vec2(.32, .30);
    vec2 edge = min(v_uv, 1. - v_uv);
    // Keep the crop seam fixed even when the authored pivot is near an edge.
    float w = exp(-dot(distanceFromCenter, distanceFromCenter)) * smoothstep(0., .14, min(edge.x, edge.y));
    if (u_group == 5) {
      float scaleY = mix(1.42, .97, clamp(u_mouthOpen, 0., 1.));
      sampleUv.y = c.y + (v_uv.y - c.y) * mix(1., scaleY, w);
    } else {
      float pressure = 1. - clamp(u_blinkProgress, 0., 1.);
      sampleUv.y += clamp((v_uv.y - c.y) * .18, -.04, .04) * w * pressure;
    }
  }
  vec4 color = SAMPLE(u_texture, sampleUv);
  if (color.a < .004) discard;
  float pulse = .5 + .5 * sin(u_time * 2.25 + u_phase + v_position.y * 4.);
  vec3 stressTint = mix(vec3(.08, .025, .045), vec3(.48, .12, .15), pulse);
  float rim = 1. - smoothstep(.22, .94, color.a);
  color.rgb = mix(color.rgb, stressTint * color.a, rim * u_stress * u_amp * (.10 + .16 * pulse));
  if (u_group == 2) {
    float scan = mod(u_time * .71 + u_phase, 4.7) - .25;
    float glint = 1. - smoothstep(.015, .085, abs(v_uv.x + .44 * v_uv.y - scan));
    color.rgb = mix(color.rgb, vec3(.90, .98, 1.) * color.a, glint * .18 * u_amp);
  } else if (u_group == 3) {
    float charge = clamp(u_aim * .42 + max(0., u_weapon.y) * 1.8, 0., 1.);
    color.rgb = mix(color.rgb, vec3(.74, .91, 1.) * color.a, charge * .18 * u_amp);
  }
  float fade = u_feather > .001 ? 1. - smoothstep(1. - u_feather, 1., v_position.y) : 1.;
  COLOR = color * (fade * u_opacity);
}`;

function shaderSource(webgl2: boolean, vertex: boolean) {
  const version = webgl2 ? '#version 300 es\n' : '';
  const precision = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n';
  if (vertex) {
    return version + precision + (webgl2 ? '#define IN in\n#define OUT out\n' : '#define IN attribute\n#define OUT varying\n') + VERTEX;
  }
  const outputs = webgl2
    ? '#define IN in\n#define SAMPLE texture\n#define COLOR outColor\nout vec4 outColor;\n'
    : '#define IN varying\n#define SAMPLE texture2D\n#define COLOR gl_FragColor\n';
  return version + precision + outputs + FRAGMENT;
}

function buildMesh(part: RigPart, body: RigPart, bounds: readonly [number, number, number, number]) {
  const [left, top, width, height] = bounds;
  const axis = (start: number, size: number, count: number, bodyCount: number, pivot: number) => {
    if (part.group === 'body' || part.group === 'blink' || part.group === 'mouth') {
      // Eyes and mouth reuse the exact body vertices and diagonals around their crop.
      const first = Math.floor(start * bodyCount);
      const last = Math.ceil((start + size) * bodyCount);
      return Array.from({ length: last - first + 1 }, (_, index) => (first + index) / bodyCount);
    }
    const points = Array.from({ length: count + 1 }, (_, index) => start + size * index / count);
    if (pivot > start && pivot < start + size && points.every(point => Math.abs(point - pivot) > 1e-6)) {
      points.push(pivot);
      points.sort((a, b) => a - b);
    }
    return points;
  };
  const xs = axis(left, width, part.meshCols, body.meshCols, part.pivot[0]);
  const ys = axis(top, height, part.meshRows, body.meshRows, part.pivot[1]);
  const vertices = new Float32Array(2 * xs.length * ys.length);
  const indices = new Uint16Array(6 * (xs.length - 1) * (ys.length - 1));
  let vertex = 0;
  let index = 0;
  for (let row = 0; row < ys.length; row++) {
    for (let col = 0; col < xs.length; col++) {
      vertices[vertex++] = xs[col];
      vertices[vertex++] = ys[row];
      if (row === ys.length - 1 || col === xs.length - 1) continue;
      const a = row * xs.length + col;
      const b = a + 1;
      const c = a + xs.length;
      indices.set([a, c, b, b, c, c + 1], index);
      index += 6;
    }
  }
  return { vertices, indices };
}

interface DrawFrame {
  balanced: boolean;
  mode: NonNullable<Live2DSpriteProps['mode']>;
  scale: number;
  alignX: number;
  featherBottom: number;
  lookX: number;
  lookY: number;
  phase: number;
  amplitude: number;
  stress: number;
  physics: ReturnType<typeof createLive2DPhysics>;
  layers: ReturnType<typeof createLayeredRigState>;
}

function createRenderer(
  canvas: HTMLCanvasElement, gl: WebGLRenderingContext, webgl2: boolean,
  rig: typeof LAYERED_RIGS[LayeredRigId], images: LoadedPart[],
) {
  const hasHairLayer = rig.parts.some(part => part.group === 'hair');
  const buffers: WebGLBuffer[] = [];
  const textures: WebGLTexture[] = [];
  const program = gl.createProgram();
  if (!program) throw new Error('WebGL program allocation failed');
  const dispose = () => {
    textures.forEach(texture => gl.deleteTexture(texture));
    buffers.forEach(buffer => gl.deleteBuffer(buffer));
    gl.deleteProgram(program);
  };
  const attachShader = (type: number, vertex: boolean) => {
    const shader = gl.createShader(type);
    if (!shader) throw new Error('WebGL shader allocation failed');
    try {
      gl.shaderSource(shader, shaderSource(webgl2, vertex));
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'Shader compilation failed');
      gl.attachShader(program, shader);
    } finally {
      gl.deleteShader(shader);
    }
  };
  const buffer = (target: number, data: Float32Array<ArrayBuffer> | Uint16Array<ArrayBuffer>) => {
    const handle = gl.createBuffer();
    if (!handle) throw new Error('WebGL buffer allocation failed');
    buffers.push(handle);
    gl.bindBuffer(target, handle);
    gl.bufferData(target, data, gl.STATIC_DRAW);
    return handle;
  };

  try {
    attachShader(gl.VERTEX_SHADER, true);
    attachShader(gl.FRAGMENT_SHADER, false);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'Program link failed');
    gl.useProgram(program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1);

    const body = images.find(({ part }) => part.group === 'body')!.part;
    const [imageWidth, imageHeight] = rig.canvas;
    const mesh = images.map(({ part, image }) => {
      const [x, y, width, height] = part.bounds;
      const bounds = [x / imageWidth, y / imageHeight, width / imageWidth, height / imageHeight] as const;
      const { vertices, indices } = buildMesh(part, body, bounds);
      const texture = gl.createTexture();
      if (!texture) throw new Error('WebGL texture allocation failed');
      textures.push(texture);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      const vertexBuffer = buffer(gl.ARRAY_BUFFER, vertices);
      const indexBuffer = buffer(gl.ELEMENT_ARRAY_BUFFER, indices);
      const localPivot = (pivot: number, start: number, size: number) =>
        Math.min(0.85, Math.max(0.15, (pivot - start) / size));
      const pivotUv = [
        localPivot(part.pivot[0], bounds[0], bounds[2]),
        localPivot(part.pivot[1], bounds[1], bounds[3]),
      ] as const;
      return { part, bounds, pivotUv, texture, vertexBuffer, indexBuffer, count: indices.length };
    });

    const uniforms = ['fit', 'offset', 'look', 'pivot', 'bodyGrid', 'bodyPivot', 'weapon', 'bounds', 'hair', 'time', 'phase',
      'amp', 'mode', 'breath', 'impulse', 'aim', 'recoil', 'stress', 'pin', 'group', 'opacity', 'feather', 'texture',
      'bodyLag', 'mouthOpen', 'blinkProgress', 'partPivotUv'] as const;
    const loc = Object.fromEntries(uniforms.map(name => [name, gl.getUniformLocation(program, 'u_' + name)])) as Record<
      (typeof uniforms)[number], WebGLUniformLocation | null>;
    const aPosition = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(aPosition);
    gl.uniform1i(loc.texture, 0);
    gl.uniform2f(loc.bodyGrid, body.meshCols, body.meshRows);
    gl.uniform2f(loc.bodyPivot, ...body.pivot);
    if (gl.getError() !== gl.NO_ERROR) throw new Error('WebGL layer upload failed');

    let painted = false;
    return {
      dispose,
      paint(frame: DrawFrame, width: number, height: number) {
        const dpr = Math.min(window.devicePixelRatio || 1, frame.balanced ? 1.25 : 2);
        const w = Math.max(2, Math.round(width * dpr));
        const h = Math.max(2, Math.round(height * dpr));
        const resized = canvas.width !== w || canvas.height !== h;
        if (resized) {
          canvas.width = w;
          canvas.height = h;
        }
        gl.viewport(0, 0, w, h);
        gl.clear(gl.COLOR_BUFFER_BIT);

        const ia = imageWidth / imageHeight;
        const ca = w / h;
        const fitX = Math.min(1, ia / ca) * frame.scale;
        const fitY = Math.min(1, ca / ia) * frame.scale;
        const { physics, layers } = frame;
        gl.uniform2f(loc.fit, fitX, fitY);
        gl.uniform2f(loc.offset, (1 - fitX) * frame.alignX, 1 - fitY);
        gl.uniform2f(loc.look, frame.lookX, frame.lookY);
        gl.uniform1f(loc.mode, Number(frame.mode === 'battle-back'));
        gl.uniform1f(loc.feather, frame.featherBottom);
        gl.uniform1f(loc.phase, frame.phase);
        gl.uniform1f(loc.time, layers.time);
        gl.uniform1f(loc.amp, frame.amplitude);
        gl.uniform1f(loc.stress, frame.stress);
        gl.uniform1f(loc.breath, physics.breathPhase);
        gl.uniform1f(loc.impulse, physics.impulse);
        gl.uniform1f(loc.aim, physics.aim);
        gl.uniform1f(loc.recoil, physics.recoil);
        gl.uniform2f(loc.bodyLag, hasHairLayer ? 0 : physics.hairLag * 0.72,
          physics.clothLag * (hasHairLayer ? 0.55 : 0.85));
        gl.uniform1f(loc.mouthOpen, layers.mouthAlpha);
        gl.uniform1f(loc.blinkProgress, layers.blinkAlpha);
        gl.uniform3f(loc.hair, layers.hairSwing1, layers.hairSwing2, layers.hairSwing3);
        gl.uniform1f(loc.pin, layers.pinBounce);
        gl.uniform2f(loc.weapon, layers.weaponFloat, layers.weaponThrust);

        for (const layer of mesh) {
          const { part } = layer;
          const alpha = part.group === 'blink' ? blinkDisplayOpacity(layers.blinkAlpha)
            : part.group === 'mouth' ? mouthDisplayOpacity(layers.mouthAlpha) : 1;
          if (alpha < 0.01) continue;
          gl.uniform1f(loc.opacity, alpha);
          gl.uniform1i(loc.group, GROUP[part.group]);
          gl.uniform4f(loc.bounds, ...layer.bounds);
          gl.uniform2f(loc.pivot, ...part.pivot);
          gl.uniform2f(loc.partPivotUv, ...layer.pivotUv);
          gl.bindTexture(gl.TEXTURE_2D, layer.texture);
          gl.bindBuffer(gl.ARRAY_BUFFER, layer.vertexBuffer);
          gl.vertexAttribPointer(aPosition, 2, gl.FLOAT, false, 0, 0);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, layer.indexBuffer);
          gl.drawElements(gl.TRIANGLES, layer.count, gl.UNSIGNED_SHORT, 0);
        }
        if ((!painted || resized) && gl.getError() !== gl.NO_ERROR) throw new Error('WebGL layer draw failed');
        painted = true;
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}

function RigSprite({
  rigId, fallbackSrc, speaking = false, mode = LAYERED_RIGS[rigId].mode,
  alt = '', active = true, paused = false, scale = 1, alignX = 0.5, featherBottom = 0, erosion = 0,
  aiming = false, impulseKey, hitKey, className = '', style, onReady, onError, enemyFx,
}: LayeredLive2DSpriteProps) {
  const perf = usePerfTier();
  const lite = perf === 'lite';
  const rig = LAYERED_RIGS[rigId];
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [images, setImages] = useState<LoadedPart[]>();
  const [failed, setFailed] = useState<false | 'asset' | 'webgl'>(false);
  const [retired, setRetired] = useState(false);
  const lifecycleRef = useRef<ReturnType<typeof bindSpriteCanvas>>(undefined);
  const [painted, setPainted] = useState(false);
  const [fallbackError, setFallbackError] = useState<string>();
  const staticOnly = lite || retired || failed === 'webgl';
  const canRender = !staticOnly && !failed && Boolean(images);
  const layeredReady = canRender && painted;
  const latest = useRef({ active, scale, alignX, featherBottom, erosion, aiming, speaking, mode, perf, impulseKey, hitKey, paused });
  latest.current = { active, scale, alignX, featherBottom, erosion, aiming, speaking, mode, perf, impulseKey, hitKey, paused };
  const callbacks = useRef({ onReady, onError });
  callbacks.current = { onReady, onError };

  useEffect(() => {
    if (staticOnly || failed || images) return;
    let cancelled = false;
    const parts = [...rig.parts].sort((a, b) => a.zIndex - b.zIndex);
    void Promise.all(parts.map(async part => {
      const image = await loadSpriteImage(rigPartUrl(rigId, part), { cors: true });
      if (image.naturalWidth !== part.bounds[2] || image.naturalHeight !== part.bounds[3]) {
        throw new Error('Unexpected layer dimensions: ' + part.file);
      }
      return { part, image };
    })).then(
      loaded => { if (!cancelled) setImages(loaded); },
      () => { if (!cancelled) setFailed('asset'); },
    );
    return () => { cancelled = true; };
  }, [staticOnly, failed, images, rig, rigId]);

  useLayoutEffect(() => subscribeSpriteChatChange(() => {
    lifecycleRef.current?.dispose();
    setRetired(true);
  }), []);

  useEffect(() => {
    if (staticOnly && fallbackError === fallbackSrc) callbacks.current.onError?.();
  }, [staticOnly, fallbackError, fallbackSrc]);

  useLayoutEffect(() => {
    setPainted(false);
    const canvas = canvasRef.current;
    if (!canRender || !canvas || !images) return;
    const loaded = images;
    let context: ReturnType<typeof openSpriteContext>;
    try {
      context = openSpriteContext(canvas);
    } catch {
      context = null;
    }
    if (!context) {
      setFailed('webgl');
      return;
    }

    const { gl, webgl2 } = context;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const pointer = trackSpriteLook();
    const phase = Math.random() * Math.PI * 2;
    let physics = createLive2DPhysics(phase);
    let layers = createLayeredRigState(Math.floor(Math.random() * 0x1_0000_0000));
    let renderer: ReturnType<typeof createRenderer> | undefined;
    let lastPaint: number | undefined;
    let nextPaint = 0;
    let firstFrame = true;
    let previousImpulse = latest.current.mode === 'battle-back' ? latest.current.impulseKey : undefined;
    let previousHit = latest.current.hitKey;
    let lookX = 0;
    let lookY = 0;

    const fail = () => {
      if (gl.isContextLost()) return;
      lifecycle.dispose();
      setFailed('webgl');
    };

    const draw = (now: number, width: number, height: number) => {
      if (!renderer) return;
      const s = latest.current;
      const balanced = s.perf === 'balanced';
      if (!balanced || now + 0.25 >= nextPaint) {
        const elapsed = lastPaint === undefined ? 1000 / 60 : now - lastPaint;
        const dt = Math.min(0.05, Math.max(0.001, elapsed / 1000));
        nextPaint = balanced
          ? lastPaint === undefined || elapsed > 2 * BALANCED_FRAME_MS || !nextPaint
            ? now + BALANCED_FRAME_MS
            : nextPaint + BALANCED_FRAME_MS
          : 0;
        lastPaint = now;

        const target = pointer.sample(layers.time, phase, now);
        const smooth = 1 - Math.exp(-3.0 * dt);
        const lookDelta = (target.x - lookX) * smooth;
        lookX += lookDelta;
        lookY += (target.y - lookY) * smooth;
        const lookVelocity = lookDelta / dt;
        const attackKick = s.impulseKey !== undefined && !Object.is(s.impulseKey, previousImpulse)
          ? s.mode === 'battle-back' ? 4.2 : 0.45
          : 0;
        const hitKick = s.hitKey !== undefined && !Object.is(s.hitKey, previousHit) ? 6.4 : 0;
        previousImpulse = s.impulseKey;
        previousHit = s.hitKey;
        const stress = erosionStress(s.erosion);
        const breathRate = 1.18;
        physics = stepLive2DPhysics(physics, { dt, aiming: s.aiming, breathRate, stress, lookVelocity, attackKick, hitKick });
        const breathVelocity = Math.cos(physics.breathPhase) * (breathRate + stress) * (1 - 0.19 * physics.aim) * (1 - 0.3 * physics.aim);
        layers = stepLayeredRigState(layers, {
          dt, speaking: s.speaking, breathVelocity, lookVelocity, impulse: physics.impulse, recoil: physics.recoil, aim: physics.aim,
        });
        const amplitude = (motion.matches ? 0.22 : 1) * (s.active ? 1 : 0.42);
        try {
          renderer.paint({ ...s, balanced, lookX, lookY, phase, amplitude, stress, physics, layers }, width, height);
        } catch {
          fail();
          return;
        }
        if (firstFrame) {
          firstFrame = false;
          setPainted(true);
          callbacks.current.onReady?.();
        }
      }
    };

    const start = () => {
      try {
        renderer = createRenderer(canvas, gl, webgl2, rig, loaded);
      } catch {
        fail();
      }
    };
    const lifecycle = bindSpriteCanvas(canvas, {
      canPaint: () => Boolean(renderer && !latest.current.paused),
      paint: draw,
      resetTiming: () => {
        lastPaint = undefined;
        nextPaint = 0;
      },
      contextLost: () => {
        renderer = undefined;
        firstFrame = true;
        setPainted(false);
      },
      contextRestored: start,
      dispose: () => {
        pointer.dispose();
        releaseSpriteContext(canvas, gl, renderer?.dispose);
        renderer = undefined;
      },
    });
    lifecycleRef.current = lifecycle;
    start();
    lifecycle.sync();
    return () => {
      lifecycleRef.current = undefined;
      lifecycle.dispose();
    };
  }, [canRender, images, rig]);

  useLayoutEffect(() => { lifecycleRef.current?.sync(); }, [paused]);

  if (!staticOnly && failed === 'asset') {
    return <Live2DSprite
      src={fallbackSrc} alt={alt} className={className} style={style} mode={mode} active={active} paused={paused}
      scale={scale} alignX={alignX} featherBottom={featherBottom} erosion={erosion} aiming={aiming}
      impulseKey={impulseKey} hitKey={hitKey} enemyFx={enemyFx}
      onReady={() => callbacks.current.onReady?.()}
      onError={() => callbacks.current.onError?.()}
    />;
  }

  return (
    <>
      {!layeredReady && (
        <img
          src={getPreferredSpriteUrl(fallbackSrc)}
          alt={alt}
          className={('koi-l2d__fallback ' + className).trim()}
          style={style}
          draggable={false}
          onLoad={() => {
            setFallbackError(undefined);
            callbacks.current.onReady?.();
          }}
          onError={() => setFallbackError(fallbackSrc)}
        />
      )}
      {canRender && (
        <canvas
          ref={canvasRef}
          role={layeredReady && alt ? 'img' : undefined}
          aria-label={layeredReady ? alt || undefined : undefined}
          aria-hidden={!layeredReady || !alt || undefined}
          className={('koi-l2d__canvas ' + className).trim()}
          style={{
            position: 'absolute', inset: 0, width: '100%', height: '100%', ...style,
            visibility: layeredReady ? style?.visibility : 'hidden',
            transition: 'none',
          }}
          data-ready={layeredReady}
        />
      )}
    </>
  );
}

export default function LayeredLive2DSprite(props: LayeredLive2DSpriteProps) {
  return <RigSprite key={props.rigId} {...props} />;
}
