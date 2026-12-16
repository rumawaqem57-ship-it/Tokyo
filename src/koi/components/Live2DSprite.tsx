import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { getCachedSprite, loadSpriteImage } from '../battle/spritePreloader';
import { isLiteMode } from '../liteMode';

export interface Live2DSpriteProps {
  src: string;
  alt?: string;
  className?: string;
  mode?: 'battle-back' | 'vn-front';
  active?: boolean;
  impulseKey?: number | string;
  featherBottom?: number;
  alignX?: number;
  scale?: number;
  style?: CSSProperties;
  onReady?: () => void;
  onError?: () => void;
}

const COLS = 20;
const ROWS = 28;

const VERT_SRC = `
attribute vec2 a_uv;
uniform vec2 u_canvas;
uniform vec2 u_image;
uniform float u_alignX;
uniform float u_scale;
uniform float u_time;
uniform float u_phase;
uniform float u_amp;
uniform vec2 u_look;
uniform float u_impulse;
uniform float u_mode;
varying vec2 v_uv;

void main() {
  v_uv = a_uv;
  float u = a_uv.x;
  float v = a_uv.y;

  // Contain + bottom-aligned sprite box inside canvas
  float imgAspect = max(0.01, u_image.x / max(1.0, u_image.y));
  float cvsAspect = max(0.01, u_canvas.x / max(1.0, u_canvas.y));
  vec2 box = imgAspect > cvsAspect
    ? vec2(1.0, cvsAspect / imgAspect)
    : vec2(imgAspect / cvsAspect, 1.0);
  box *= u_scale;

  // 1) Localized chest/torso breathing (waist/hips stay anchored)
  float breathWave = sin(u_time * 1.55 + u_phase);
  float chestV = exp(-pow((v - 0.44) / 0.17, 2.0));
  float chestU = exp(-pow((u - 0.50) / 0.30, 2.0));
  float chestMask = chestV * chestU * u_amp;
  float dx = (u - 0.50) * 0.016 * breathWave * chestMask;
  float dy = -0.0075 * breathWave * chestMask;

  // 2) Unified Body -> Neck -> Head smooth forward-kinematics sway
  float heightW = pow(clamp(1.0 - v, 0.0, 1.0), 1.55);
  float headMask = smoothstep(0.46, 0.14, v);
  float idleSway = (sin(u_time * 0.78 + u_phase) * 0.0115
    + sin(u_time * 1.64 + u_phase * 1.7) * 0.0038) * u_amp;
  float angle = idleSway + u_impulse * 0.024 + u_look.x * 0.019 * u_amp;

  // Pivot around lower-center waist so upper torso & head tilt organically together
  vec2 pivot = vec2(0.50, 1.04);
  vec2 rel = vec2(u + dx, v + dy) - pivot;
  float c = cos(angle * heightW);
  float s = sin(angle * heightW);
  vec2 spun = vec2(rel.x * c - rel.y * s, rel.x * s + rel.y * c) + pivot;

  // Subtle 2.5D head/upper-body pointer parallax + gentle nod
  spun.x += u_look.x * 0.014 * headMask * u_amp;
  spun.y += (u_look.y * 0.011 * headMask + sin(u_time * 1.55 + u_phase - 0.7) * 0.0035 * headMask) * u_amp;

  // 3) Coupled hair, furisode sleeve & ribbon Physics3 S-wave ripple
  float outerDist = abs(u - 0.50);
  float edgeW = smoothstep(0.15, 0.44, outerDist) * smoothstep(0.06, 0.26, v) * smoothstep(0.99, 0.68, v);
  float hairFreq = mix(6.8, 7.6, u_mode);
  float hairSpeed = mix(2.15, 2.55, u_mode);
  float waveAmp = (0.0068 * u_amp + abs(u_impulse) * 0.014) * mix(1.0, 1.25, u_mode);
  float strandWave = sin(v * hairFreq - u_time * hairSpeed + u * 3.2 + u_phase);
  spun.x += strandWave * waveAmp * edgeW;
  spun.y += cos(v * hairFreq - u_time * hairSpeed + u_phase) * waveAmp * 0.35 * edgeW;

  // Secondary micro-breeze on upper crown / halo / ribbons
  float crownW = smoothstep(0.32, 0.04, v) * u_amp;
  spun.x += sin(u_time * 1.12 + u_phase * 2.1 + u * 2.0) * 0.0032 * crownW;

  // Map deformed [0..1] sprite coords to clip space [-1..1]
  float left = (1.0 - box.x) * u_alignX;
  float top = 1.0 - box.y;
  vec2 screen = vec2(left + spun.x * box.x, top + spun.y * box.y);
  vec2 clip = vec2(screen.x * 2.0 - 1.0, 1.0 - screen.y * 2.0);
  gl_Position = vec4(clip, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision mediump float;
uniform sampler2D u_tex;
uniform float u_featherBottom;
varying vec2 v_uv;

void main() {
  vec4 color = texture2D(u_tex, v_uv);
  if (color.a < 0.004) discard;
  float fade = u_featherBottom > 0.001
    ? smoothstep(1.0, max(0.0, 1.0 - u_featherBottom), v_uv.y)
    : 1.0;
  gl_FragColor = vec4(color.rgb, color.a * fade);
}
`;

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

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  } catch {
    return false;
  }
}

export default function Live2DSprite({
  src,
  alt = '',
  className = '',
  mode = 'vn-front',
  active = true,
  impulseKey,
  featherBottom = 0,
  alignX = 0.5,
  scale = 1,
  style,
  onReady,
  onError,
}: Live2DSpriteProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const glRef = useRef<WebGLRenderingContext | null>(null);
  const texRef = useRef<WebGLTexture | null>(null);
  const paintRef = useRef<((now: number) => void) | null>(null);
  const imageSrcRef = useRef<string | undefined>(undefined);
  const [fallback, setFallback] = useState(() => isLiteMode() || prefersReducedMotion());
  const [ready, setReady] = useState(false);
  const [fallbackSrc, setFallbackSrc] = useState<string>();

  const stateRef = useRef({
    active,
    featherBottom,
    alignX,
    scale,
    mode: mode === 'battle-back' ? 1 : 0,
    targetLookX: 0,
    targetLookY: 0,
    lookX: 0,
    lookY: 0,
    impulse: 0,
    impulseVel: 0,
    imgW: 1024,
    imgH: 1024,
    hasTexture: false,
    phase: Math.random() * Math.PI * 2,
  });

  stateRef.current.active = active;
  stateRef.current.featherBottom = featherBottom;
  stateRef.current.alignX = alignX;
  stateRef.current.scale = scale;
  stateRef.current.mode = mode === 'battle-back' ? 1 : 0;

  const readyCbRef = useRef(onReady);
  const errorCbRef = useRef(onError);
  readyCbRef.current = onReady;
  errorCbRef.current = onError;

  // Trigger lively damped spring impulse on hero swap / card strike / speaker change
  useEffect(() => {
    if (impulseKey === undefined) return;
    stateRef.current.impulseVel += mode === 'battle-back' ? 4.2 : 2.1;
  }, [impulseKey, mode]);

  // Passive pointer tracking for subtle 2.5D Live2D look-at parallax
  useEffect(() => {
    if (fallback) return;
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const nx = (event.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = (event.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      stateRef.current.targetLookX = Math.max(-1, Math.min(1, nx));
      stateRef.current.targetLookY = Math.max(-1, Math.min(1, ny));
    };
    const onLeave = () => {
      stateRef.current.targetLookX = 0;
      stateRef.current.targetLookY = 0;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerleave', onLeave, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerleave', onLeave);
    };
  }, [fallback]);

  // Keep the canvas and its WebGL resources alive across source changes.
  useLayoutEffect(() => {
    if (fallback) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = (canvas.getContext('webgl2', {
      alpha: true, antialias: true, premultipliedAlpha: false, powerPreference: 'low-power',
    }) ?? canvas.getContext('webgl', {
      alpha: true, antialias: true, premultipliedAlpha: false,
    })) as WebGLRenderingContext | null;

    if (!gl) {
      setFallback(true);
      return;
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    const prog = vs && fs ? gl.createProgram() : null;
    if (!vs || !fs || !prog) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      setFallback(true);
      return;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      setFallback(true);
      return;
    }

    const { verts, indices } = buildMesh();
    const vbo = gl.createBuffer();
    const ibo = gl.createBuffer();
    const tex = gl.createTexture();
    if (!vbo || !ibo || !tex) {
      gl.deleteTexture(tex);
      gl.deleteBuffer(vbo);
      gl.deleteBuffer(ibo);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      setFallback(true);
      return;
    }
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
      mode: gl.getUniformLocation(prog, 'u_mode'),
      featherBottom: gl.getUniformLocation(prog, 'u_featherBottom'),
      tex: gl.getUniformLocation(prog, 'u_tex'),
    };
    gl.uniform1i(loc.tex, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    let disposed = false;
    let rafId = 0;
    let lastTs = performance.now();
    const startTs = lastTs;

    const syncSize = () => {
      if (disposed) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(2, Math.round(rect.width * dpr));
      const h = Math.max(2, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncSize) : null;
    ro?.observe(canvas);
    syncSize();

    const onContextLost = (event: Event) => {
      event.preventDefault();
      if (!disposed) setFallback(true);
    };
    canvas.addEventListener('webglcontextlost', onContextLost);

    const paint = (now: number) => {
      if (disposed || document.hidden || !stateRef.current.hasTexture) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const s = stateRef.current;
      // Exponential look smoothing (jitter-free)
      const smooth = 1 - Math.exp(-5.5 * dt);
      s.lookX += (s.targetLookX - s.lookX) * smooth;
      s.lookY += (s.targetLookY - s.lookY) * smooth;

      // Damped harmonic spring for swap/attack impulse
      const stiffness = 36;
      const damping = 7.2;
      const acc = -stiffness * s.impulse - damping * s.impulseVel;
      s.impulseVel += acc * dt;
      s.impulse += s.impulseVel * dt;

      syncSize();
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(prog);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);

      gl.uniform2f(loc.canvas, canvas.width, canvas.height);
      gl.uniform2f(loc.image, s.imgW, s.imgH);
      gl.uniform1f(loc.alignX, s.alignX);
      gl.uniform1f(loc.scale, s.scale);
      gl.uniform1f(loc.time, (now - startTs) / 1000);
      gl.uniform1f(loc.phase, s.phase);
      gl.uniform1f(loc.amp, s.active ? 1.0 : 0.42);
      gl.uniform2f(loc.look, s.lookX, s.lookY);
      gl.uniform1f(loc.impulse, s.impulse);
      gl.uniform1f(loc.mode, s.mode);
      gl.uniform1f(loc.featherBottom, s.featherBottom);

      gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
    };

    glRef.current = gl;
    texRef.current = tex;
    paintRef.current = paint;
    const draw = (now: number) => {
      paint(now);
      if (!disposed) rafId = window.requestAnimationFrame(draw);
    };
    rafId = window.requestAnimationFrame(draw);

    const teardown = () => {
      if (disposed) return;
      disposed = true;
      glRef.current = null;
      texRef.current = null;
      paintRef.current = null;
      stateRef.current.hasTexture = false;
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      canvas.removeEventListener('webglcontextlost', onContextLost);
      try {
        gl.deleteTexture(tex);
        gl.deleteBuffer(vbo);
        gl.deleteBuffer(ibo);
        gl.deleteProgram(prog);
        gl.deleteShader(vs);
        gl.deleteShader(fs);
      } catch {
        // Ignore already-lost context cleanup errors
      }
    };

    const onPageHide = (event: PageTransitionEvent) => {
      if (!event.persisted) teardown();
    };
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      teardown();
    };
  }, [fallback]);

  useLayoutEffect(() => {
    const gl = glRef.current;
    const tex = texRef.current;
    if (!fallback && (!gl || !tex)) return;

    let cancelled = false;
    const showImage = (img: HTMLImageElement) => {
      if (cancelled) return;
      if (fallback) {
        setFallbackSrc(img.src);
      } else if (gl && tex && glRef.current === gl) {
        try {
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
          if (gl.getError() !== gl.NO_ERROR) {
            setFallback(true);
            return;
          }
        } catch {
          setFallback(true);
          return;
        }
        const state = stateRef.current;
        state.imgW = img.naturalWidth;
        state.imgH = img.naturalHeight;
        state.hasTexture = true;
        state.impulseVel += 1.4;
        paintRef.current?.(performance.now());
      } else {
        return;
      }

      imageSrcRef.current = img.src;
      setReady(true);
      readyCbRef.current?.();
    };

    const cached = getCachedSprite(src);
    if (cached) showImage(cached);
    else void loadSpriteImage(src).then(showImage, () => {
      if (!cancelled && (fallback || glRef.current === gl)) errorCbRef.current?.();
    });

    return () => { cancelled = true; };
  }, [src, fallback]);

  if (fallback) {
    return (
      <img
        src={fallbackSrc ?? imageSrcRef.current}
        alt={alt}
        className={`koi-l2d__fallback ${className}`.trim()}
        style={style}
        crossOrigin="anonymous"
        draggable={false}
        data-ready={ready}
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
      aria-hidden={!alt || undefined}
      className={`koi-l2d__canvas ${className}`.trim()}
      style={style}
      data-ready={ready}
    />
  );
}
