import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { getCachedSprite, loadSpriteImage } from '../battle/spritePreloader';
import { usePerfTier } from '../liteMode';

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

const VERT_SRC = `attribute vec2 a_uv;
uniform vec2 u_canvas,u_image,u_look;
uniform float u_alignX,u_scale,u_time,u_phase,u_amp,u_impulse,u_mode;
varying vec2 v_uv;
void main(){
v_uv=a_uv;float u=a_uv.x,v=a_uv.y;
float ia=max(.01,u_image.x/max(1.,u_image.y)),ca=max(.01,u_canvas.x/max(1.,u_canvas.y));
vec2 box=(ia>ca?vec2(1.,ca/ia):vec2(ia/ca,1.))*u_scale;
float bw=sin(u_time*1.55+u_phase);
float cm=exp(-pow((v-.44)/.17,2.))*exp(-pow((u-.5)/.3,2.))*u_amp;
float dx=(u-.5)*.016*bw*cm,dy=-.0075*bw*cm;
float hw=pow(clamp(1.-v,0.,1.),1.55),hm=smoothstep(.46,.14,v);
float sw=(sin(u_time*.78+u_phase)*.0115+sin(u_time*1.64+u_phase*1.7)*.0038)*u_amp;
float ag=sw+u_impulse*.024+u_look.x*.019*u_amp;
vec2 pv=vec2(.5,1.04),rl=vec2(u+dx,v+dy)-pv;
float c=cos(ag*hw),s=sin(ag*hw);
vec2 sp=vec2(rl.x*c-rl.y*s,rl.x*s+rl.y*c)+pv;
sp.x+=u_look.x*.014*hm*u_amp;
sp.y+=(u_look.y*.011*hm+sin(u_time*1.55+u_phase-.7)*.0035*hm)*u_amp;
float ew=smoothstep(.15,.44,abs(u-.5))*smoothstep(.06,.26,v)*smoothstep(.99,.68,v);
float hf=mix(6.8,7.6,u_mode),hs=mix(2.15,2.55,u_mode);
float wa=(.0068*u_amp+abs(u_impulse)*.014)*mix(1.,1.25,u_mode);
sp.x+=sin(v*hf-u_time*hs+u*3.2+u_phase)*wa*ew+sin(u_time*1.12+u_phase*2.1+u*2.)*.0032*smoothstep(.32,.04,v)*u_amp;
sp.y+=cos(v*hf-u_time*hs+u_phase)*wa*.35*ew;
vec2 sc=vec2((1.-box.x)*u_alignX+sp.x*box.x,(1.-box.y)+sp.y*box.y);
gl_Position=vec4(sc.x*2.-1.,1.-sc.y*2.,0.,1.);
}`;

const FRAG_SRC = `precision mediump float;
uniform sampler2D u_tex;
uniform float u_featherBottom;
varying vec2 v_uv;
void main(){
vec4 color=texture2D(u_tex,v_uv);
if(color.a<.004)discard;
float fade=u_featherBottom>.001?smoothstep(1.,max(0.,1.-u_featherBottom),v_uv.y):1.;
gl_FragColor=vec4(color.rgb,color.a*fade);
}`;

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
  const perf = usePerfTier();
  const balanced = perf === 'balanced';
  const cssBreathe = balanced && mode === 'vn-front';
  const [webglFailed, setWebglFailed] = useState(false);
  const fallback = webglFailed || perf === 'lite' || cssBreathe;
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
      setWebglFailed(true);
      return;
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    const prog = vs && fs ? gl.createProgram() : null;
    if (!vs || !fs || !prog) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      setWebglFailed(true);
      return;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      setWebglFailed(true);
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
      setWebglFailed(true);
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
    const startTs = performance.now();
    let lastPaintTs = startTs - 33;

    const syncSize = () => {
      if (disposed) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, balanced ? 1.25 : 2);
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
      if (!disposed) setWebglFailed(true);
    };
    canvas.addEventListener('webglcontextlost', onContextLost);

    const paint = (now: number) => {
      if (disposed || document.hidden || !stateRef.current.hasTexture) return;
      const elapsed = now - lastPaintTs;
      if (balanced && elapsed < 33) return;
      const dt = Math.min(0.05, Math.max(0.001, elapsed / 1000));
      lastPaintTs = now;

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
      rafId = 0;
      if (disposed || document.hidden) return;
      paint(now);
      rafId = window.requestAnimationFrame(draw);
    };
    const onVisibility = () => {
      if (document.hidden) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!disposed && !rafId) {
        rafId = window.requestAnimationFrame(draw);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    onVisibility();

    const teardown = () => {
      if (disposed) return;
      disposed = true;
      glRef.current = null;
      texRef.current = null;
      paintRef.current = null;
      stateRef.current.hasTexture = false;
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibility);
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
  }, [balanced, fallback]);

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
            setWebglFailed(true);
            return;
          }
        } catch {
          setWebglFailed(true);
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
  }, [src, balanced, fallback]);

  if (fallback) {
    return (
      <img
        src={fallbackSrc ?? imageSrcRef.current}
        alt={alt}
        className={`koi-l2d__fallback${cssBreathe ? ' koi-l2d__css-breathe' : ''} ${className}`.trim()}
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
