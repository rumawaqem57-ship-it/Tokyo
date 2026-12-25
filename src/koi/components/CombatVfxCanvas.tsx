import { useEffect, useRef } from 'react';
import { usePerfTier } from '../liteMode';
import type { CardEmblem } from '../battle/combat-engine.d.ts';
import type { ImpactSeverity } from './CombatVfxLayer';

export interface VfxBurst {
  id: number;
  emblem?: CardEmblem | null;
  severity: ImpactSeverity;
  multiHitCount?: number;
  frostBurst?: boolean;
  blockOnly?: boolean;
  shieldHit?: boolean;
  formActivated?: boolean;
  synergyBurst?: boolean;
}

const DURATION_MS = 600;
const HITSTOP_START_MS = 105;
const HITSTOP_MS = { light: 28, heavy: 85, break: 115 } satisfies Record<ImpactSeverity, number>;
const SCHOOL_RGB = {
  fortune: '255, 191, 74',
  frost: '99, 220, 255',
  silk: '255, 85, 123',
  speed: '102, 245, 240',
  hannya: '253, 63, 83',
} satisfies Record<CardEmblem, string>;

function clamp01(v: number) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOutCubic(t: number) {
  const k = 1 - clamp01(t);
  return 1 - k * k * k;
}

function easeOutExpo(t: number) {
  const x = clamp01(t);
  return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);
}

// Deterministic pseudo-random per burst id so frames never jitter randomly
function seeded(seed: number, i: number) {
  const x = Math.sin(seed * 127.1 + i * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export default function CombatVfxCanvas({ burst }: { burst: VfxBurst }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef({ w: 0, h: 0 });
  const perf = usePerfTier();

  useEffect(() => {
    if (perf === 'lite') return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reducedMotion.matches) return;
    const balanced = perf === 'balanced';
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let disposed = false;
    let rafId = 0;
    const start = performance.now();
    const hitstopMs = HITSTOP_MS[burst.severity];
    const heavy = burst.severity !== 'light';
    const broken = burst.severity === 'break';
    const rgb = SCHOOL_RGB[burst.emblem ?? 'fortune'];

    const sync = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, balanced ? 1.25 : 2);
      const w = Math.max(2, Math.round(rect.width * dpr));
      const h = Math.max(2, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sizeRef.current = { w: rect.width, h: rect.height };
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(canvas);

    const draw = (now: number) => {
      if (disposed) return;
      const elapsed = now - start;
      const totalMs = DURATION_MS + hitstopMs;
      const inHitstop = hitstopMs > 0 && elapsed >= HITSTOP_START_MS && elapsed < HITSTOP_START_MS + hitstopMs;
      const simElapsed = elapsed < HITSTOP_START_MS
        ? elapsed
        : elapsed < HITSTOP_START_MS + hitstopMs
          ? HITSTOP_START_MS
          : elapsed - hitstopMs;
      const rawT = clamp01(simElapsed / DURATION_MS);
      const celT = Math.min(1, Math.floor(rawT * 18) / 18);
      const { w, h } = sizeRef.current;
      ctx.clearRect(0, 0, w, h);

      const sx = w * 0.25;
      const sy = h * 0.68;
      const ex = w * 0.77;
      const ey = h * 0.45;
      const scale = Math.min(w, h) / 480;
      const heavyBoost = broken ? 1.4 : heavy ? 1.26 : 1;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      if (burst.formActivated) drawFormAura(ctx, sx, sy, rawT, scale, rgb, burst.id, balanced);
      if (burst.synergyBurst) drawSynergyRibbon(ctx, sx, sy, ex, ey, rawT, scale);

      if (burst.blockOnly) {
        drawGuardWard(ctx, sx + w * 0.04, sy - h * 0.09, rawT, scale * heavyBoost);
      } else {
        if (burst.emblem === 'fortune') {
          drawFortune(ctx, sx, sy, ex, ey, rawT, celT, scale * heavyBoost, burst.id);
        } else if (burst.emblem === 'frost') {
          drawFrost(ctx, sx, sy, ex, ey, rawT, celT, scale * heavyBoost, burst.id, Boolean(burst.frostBurst), balanced);
        } else if (burst.emblem === 'silk') {
          drawSilk(ctx, sx, sy, ex, ey, rawT, celT, scale * heavyBoost, burst.id, balanced);
        } else if (burst.emblem === 'speed') {
          drawSpeed(ctx, sx, sy, ex, ey, rawT, celT, scale * heavyBoost, burst.id, burst.multiHitCount ?? 4);
        } else if (burst.emblem === 'hannya') {
          drawHannya(ctx, sx, sy, ex, ey, rawT, celT, scale * heavyBoost, burst.id, balanced);
        }

        // Layer A: Hitstop white-hot impact cross-flare + razor slash scar
        if (inHitstop || (rawT >= 0.16 && rawT <= 0.42)) {
          const flashAlpha = inHitstop ? (broken ? 0.94 : 0.8) : clamp01(1 - (rawT - 0.16) / 0.26) * (heavy ? 0.82 : 0.56);
          const glow = ctx.createRadialGradient(ex, ey, 0, ex, ey, (heavy ? 106 : 72) * scale);
          glow.addColorStop(0, `rgba(255, 250, 236, ${flashAlpha * 0.82})`);
          glow.addColorStop(0.22, `rgba(${rgb}, ${flashAlpha * 0.72})`);
          glow.addColorStop(1, `rgba(${rgb}, 0)`);
          ctx.fillStyle = glow;
          ctx.fillRect(ex - 106 * scale, ey - 106 * scale, 212 * scale, 212 * scale);
          drawHitstopFlash(ctx, ex, ey, scale * heavyBoost, flashAlpha, heavy, burst.id);
        }

        // Layer B: Post-hitstop shockwave + gravity-driven debris sparks
        if (rawT >= 0.17 && rawT <= 0.88) {
          const pt = (rawT - 0.17) / 0.71;
          const alpha = (1 - pt) * (heavy ? 0.94 : 0.74);
          const rad = (22 + easeOutExpo(pt) * (broken ? 178 : 118)) * scale;
          ctx.save();
          ctx.translate(ex, ey);
          ctx.strokeStyle = broken
            ? `rgba(255, 224, 148, ${alpha})`
            : burst.shieldHit
              ? `rgba(148, 224, 255, ${alpha * 0.88})`
              : `rgba(${rgb}, ${alpha * 0.86})`;
          ctx.lineWidth = (broken ? 5 : 2.6) * (1 - pt * 0.75) * scale;
          ctx.beginPath();
          ctx.arc(0, 0, rad, 0, Math.PI * 2);
          ctx.stroke();

          // Gravity-arcing sparks (StS2-style flying embers / steel chips)
          const sparkCount = heavy ? (balanced ? 10 : 22) : (balanced ? 6 : 13);
          const dt = pt * 0.62;
          const gravity = 460 * scale;
          for (let i = 0; i < sparkCount; i++) {
            const ang = -Math.PI * 0.85 + seeded(burst.id, i + 7) * Math.PI * 1.45;
            const speed = (180 + seeded(burst.id, i + 31) * (heavy ? 340 : 220)) * scale;
            const vx = Math.cos(ang) * speed;
            const vy = Math.sin(ang) * speed - 70 * scale;
            const px = vx * dt;
            const py = vy * dt + 0.5 * gravity * dt * dt;
            const prevDt = Math.max(0, dt - 0.042);
            const lx = vx * prevDt;
            const ly = vy * prevDt + 0.5 * gravity * prevDt * prevDt;
            ctx.strokeStyle = i % 3 === 0
              ? `rgba(255, 250, 232, ${alpha})`
              : broken
                ? `rgba(255, 206, 112, ${alpha * 0.92})`
                : `rgba(${rgb}, ${alpha * 0.92})`;
            ctx.lineWidth = (heavy ? 2.8 : 1.9) * (1 - pt * 0.6) * scale;
            ctx.beginPath();
            ctx.moveTo(lx, ly);
            ctx.lineTo(px, py);
            ctx.stroke();
            if (i % 3 === 0) {
              ctx.fillStyle = ctx.strokeStyle;
              ctx.fillRect(px, py, 3 * scale * (1 - pt), 3 * scale * (1 - pt));
            }
          }

          // Crystalline rotating shield shatter shards on BREAK!
          if (broken) {
            const shardCount = balanced ? 7 : 14;
            for (let i = 0; i < shardCount; i++) {
              const ang = (i / shardCount) * Math.PI * 2 + seeded(burst.id, i + 90) * 0.4;
              const spd = (170 + seeded(burst.id, i + 120) * 260) * scale;
              const sx2 = Math.cos(ang) * spd * dt;
              const sy2 = (Math.sin(ang) * spd - 95 * scale) * dt + 0.5 * (gravity * 1.1) * dt * dt;
              const rot = ang + pt * (seeded(burst.id, i + 140) > 0.5 ? 7 : -7);
              const sz = (7 + seeded(burst.id, i + 160) * 7) * (1 - pt * 0.45) * scale;
              ctx.save();
              ctx.translate(sx2, sy2);
              ctx.rotate(rot);
              ctx.fillStyle = i % 2 === 0
                ? `rgba(176, 236, 255, ${alpha * 0.95})`
                : `rgba(255, 234, 168, ${alpha * 0.92})`;
              ctx.beginPath();
              ctx.moveTo(0, -sz);
              ctx.lineTo(sz * 0.72, 0);
              ctx.lineTo(0, sz * 0.85);
              ctx.lineTo(-sz * 0.62, sz * 0.12);
              ctx.closePath();
              ctx.fill();
              ctx.restore();
            }
          }
          ctx.restore();
        }
      }

      ctx.restore();

      if (elapsed < totalMs) {
        rafId = window.requestAnimationFrame(draw);
      } else {
        ctx.clearRect(0, 0, w, h);
      }
    };

    const stopForReducedMotion = () => {
      if (!reducedMotion.matches) return;
      window.cancelAnimationFrame(rafId);
      ctx.clearRect(0, 0, sizeRef.current.w, sizeRef.current.h);
    };
    reducedMotion.addEventListener('change', stopForReducedMotion);
    rafId = window.requestAnimationFrame(draw);
    return () => {
      reducedMotion.removeEventListener('change', stopForReducedMotion);
      disposed = true;
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [burst, perf]);

  if (perf === 'lite') return null;
  return <canvas ref={canvasRef} className="koi-vfx__canvas" aria-hidden="true" />;
}

function drawFormAura(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, t: number, s: number, rgb: string, seed: number, balanced: boolean,
) {
  const rise = easeOutCubic(t * 2);
  const alpha = Math.sin(Math.PI * t) * 0.95;
  const radius = (65 + 48 * rise) * s;
  const height = (95 + 155 * rise) * s;

  ctx.save();
  ctx.translate(x, y);
  const beam = ctx.createLinearGradient(0, 0, 0, -height);
  beam.addColorStop(0, `rgba(${rgb}, ${alpha * 0.85})`);
  beam.addColorStop(0.5, `rgba(${rgb}, ${alpha * 0.38})`);
  beam.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(-radius * 0.53, 0);
  ctx.lineTo(-radius * 0.28, -height);
  ctx.lineTo(radius * 0.28, -height);
  ctx.lineTo(radius * 0.53, 0);
  ctx.fill();

  ctx.save();
  ctx.scale(1, 0.36);
  ctx.lineWidth = 3 * s;
  ctx.strokeStyle = `rgba(${rgb}, ${alpha})`;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();
  for (let ring = 0; ring < 2; ring++) {
    ctx.save();
    ctx.rotate(t * (ring === 0 ? 2.5 : -2.9));
    ctx.setLineDash([radius * 0.22, radius * 0.13]);
    ctx.strokeStyle = ring === 0 ? `rgba(255, 248, 224, ${alpha})` : `rgba(${rgb}, ${alpha})`;
    ctx.beginPath();
    ctx.arc(0, 0, radius * (ring === 0 ? 0.84 : 0.66), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  const runeCount = balanced ? 6 : 14;
  ctx.fillStyle = `rgba(255, 249, 223, ${alpha})`;
  ctx.font = `bold ${14 * s}px serif`;
  ctx.textAlign = 'center';
  for (let i = 0; i < runeCount; i++) {
    const offset = seeded(seed, i + 170);
    const angle = offset * Math.PI * 2 + t * 2;
    const lift = (rise * (42 + seeded(seed, i + 190) * 130) + i * 2) * s;
    ctx.fillText(['◇', '✦', '⟡'][i % 3], Math.cos(angle) * radius * 0.82,
      Math.sin(angle) * radius * 0.28 - lift);
  }
  ctx.restore();
}

function drawSynergyRibbon(
  ctx: CanvasRenderingContext2D,
  sx: number, sy: number, ex: number, ey: number, t: number, s: number,
) {
  const progress = easeOutCubic(t / 0.47);
  const alpha = 1 - clamp01((t - 0.44) / 0.56);
  ctx.save();
  ctx.lineCap = 'round';
  for (let strand = 0; strand < 2; strand++) {
    ctx.beginPath();
    for (let step = 0; step <= 24; step++) {
      const u = progress * step / 24;
      const arc = Math.sin(u * Math.PI);
      const weave = Math.sin(u * Math.PI * 3) * (strand === 0 ? 1 : -1);
      const x = sx - 42 * s + (ex - sx + 42 * s) * u;
      const y = sy + 38 * s + (ey - sy - 38 * s) * u - (arc * 96 + weave * arc * 29) * s;
      if (step === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    const rgb = strand === 0 ? '255, 202, 106' : '93, 243, 224';
    ctx.strokeStyle = `rgba(${rgb}, ${alpha * 0.34})`;
    ctx.lineWidth = 13 * s;
    ctx.stroke();
    ctx.strokeStyle = `rgba(${rgb}, ${alpha})`;
    ctx.lineWidth = 3.5 * s;
    ctx.stroke();
  }
  ctx.restore();
}

function drawHitstopFlash(
  ctx: CanvasRenderingContext2D,
  ex: number, ey: number, s: number, alpha: number, heavy: boolean, seed: number,
) {
  ctx.save();
  ctx.translate(ex, ey);
  const slashAngle = -0.58 + (seeded(seed, 3) - 0.5) * 0.35;
  ctx.rotate(slashAngle);
  const len = (heavy ? 158 : 108) * s;
  const thick = (heavy ? 12 : 7) * s;
  const grad = ctx.createLinearGradient(-len, 0, len, 0);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.5, `rgba(255, 252, 240, ${alpha})`);
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-len, 0);
  ctx.quadraticCurveTo(0, -thick, len, 0);
  ctx.quadraticCurveTo(0, thick, -len, 0);
  ctx.fill();

  // Sharp cross-flare star at contact point
  ctx.rotate(-slashAngle);
  const starR = (heavy ? 54 : 34) * s;
  ctx.fillStyle = `rgba(255, 250, 236, ${alpha * 0.92})`;
  for (let arm = 0; arm < 2; arm++) {
    ctx.rotate(arm * Math.PI * 0.5);
    ctx.beginPath();
    ctx.moveTo(-starR, 0);
    ctx.quadraticCurveTo(0, -5 * s, starR, 0);
    ctx.quadraticCurveTo(0, 5 * s, -starR, 0);
    ctx.fill();
  }
  ctx.restore();
}

function drawGuardWard(
  ctx: CanvasRenderingContext2D,
  hx: number, hy: number, t: number, s: number,
) {
  const ease = easeOutExpo(clamp01(t / 0.55));
  const alpha = (1 - clamp01((t - 0.25) / 0.75)) * 0.85;
  const r = (46 + ease * 84) * s;
  ctx.save();
  ctx.translate(hx, hy);
  ctx.strokeStyle = `rgba(148, 224, 255, ${alpha})`;
  ctx.lineWidth = 3.2 * (1 - t * 0.5) * s;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = `rgba(255, 222, 142, ${alpha * 0.7})`;
  ctx.lineWidth = 1.6 * s;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawFortune(
  ctx: CanvasRenderingContext2D,
  sx: number, sy: number, ex: number, ey: number,
  t: number, celT: number, s: number, seed: number,
) {
  // 1) Golden talisman light ribbon rushing to enemy
  const rush = easeOutCubic(clamp01(celT / 0.38));
  const fade = 1 - clamp01((t - 0.36) / 0.64);
  ctx.save();
  ctx.strokeStyle = `rgba(255, 210, 118, ${fade * 0.9})`;
  ctx.lineWidth = 7 * s * fade;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  const mx = (sx + ex) * 0.5;
  const my = Math.min(sy, ey) - 70 * s;
  const cx = sx + (ex - sx) * rush;
  const cy = sy + (ey - sy) * rush - Math.sin(rush * Math.PI) * 55 * s;
  ctx.quadraticCurveTo(mx, my, cx, cy);
  ctx.stroke();

  // 2) Rotating sacred octagonal seal stamp blooming at enemy
  if (t > 0.14) {
    const st = clamp01((t - 0.14) / 0.72);
    const rad = (28 + easeOutExpo(st) * 98) * s;
    const alpha = Math.sin(clamp01(st * 1.15) * Math.PI) * 0.95;
    ctx.translate(ex, ey);
    ctx.rotate(st * 0.85);
    ctx.strokeStyle = `rgba(255, 226, 146, ${alpha})`;
    ctx.lineWidth = 2.6 * s;
    for (let ring = 0; ring < 2; ring++) {
      const r = ring === 0 ? rad : rad * 0.72;
      ctx.beginPath();
      for (let i = 0; i <= 8; i++) {
        const a = (i / 8) * Math.PI * 2 + ring * (Math.PI / 8);
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    // Floating golden fortune slips / sparks
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + st * 1.4;
      const dist = (20 + st * (75 + seeded(seed, i) * 50)) * s;
      const px = Math.cos(a) * dist;
      const py = Math.sin(a) * dist - st * 18 * s;
      ctx.fillStyle = `rgba(255, 236, 174, ${(1 - st) * 0.9})`;
      ctx.fillRect(px - 3 * s, py - 6 * s, 6 * s, 12 * s);
    }
  }
  ctx.restore();
}

function drawFrost(
  ctx: CanvasRenderingContext2D,
  sx: number, sy: number, ex: number, ey: number,
  t: number, celT: number, s: number, seed: number, frostBurst: boolean, balanced: boolean,
) {
  // 1) Razor glacial lance piercing diagonally into enemy
  const pierce = easeOutExpo(clamp01(celT / 0.32));
  const fade = 1 - clamp01((t - 0.34) / 0.66);
  ctx.save();
  const px = sx + (ex - sx) * pierce;
  const py = sy + (ey - sy) * pierce;
  const grad = ctx.createLinearGradient(sx, sy, px, py);
  grad.addColorStop(0, 'rgba(92, 206, 255, 0)');
  grad.addColorStop(0.6, `rgba(116, 224, 255, ${fade * 0.85})`);
  grad.addColorStop(1, `rgba(235, 253, 255, ${fade})`);
  ctx.strokeStyle = grad;
  ctx.lineWidth = (frostBurst ? 13 : 9) * s * fade;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(sx + (ex - sx) * Math.max(0, pierce - 0.55), sy + (ey - sy) * Math.max(0, pierce - 0.55));
  ctx.lineTo(px, py);
  ctx.stroke();

  // 2) Explosive polygonal crystal shatter shards
  if (t > 0.16) {
    const st = clamp01((t - 0.16) / 0.82);
    const alpha = 1 - st;
    ctx.translate(ex, ey);
    const shards = frostBurst ? (balanced ? 9 : 16) : (balanced ? 6 : 10);
    for (let i = 0; i < shards; i++) {
      const ang = (i / shards) * Math.PI * 2 + seeded(seed, i) * 0.3;
      const dist = (14 + easeOutExpo(st) * (frostBurst ? 145 : 95) * (0.65 + seeded(seed, i + 10) * 0.6)) * s;
      const len = (18 + seeded(seed, i + 20) * 20) * s * (1 - st * 0.45);
      const wid = len * 0.28;
      ctx.save();
      ctx.rotate(ang);
      ctx.translate(dist, 0);
      ctx.fillStyle = i % 2 === 0
        ? `rgba(166, 244, 255, ${alpha * 0.92})`
        : `rgba(238, 252, 255, ${alpha})`;
      ctx.beginPath();
      ctx.moveTo(len, 0);
      ctx.lineTo(0, wid);
      ctx.lineTo(-len * 0.45, 0);
      ctx.lineTo(0, -wid);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawSilk(
  ctx: CanvasRenderingContext2D,
  _sx: number, _sy: number, ex: number, ey: number,
  t: number, celT: number, s: number, seed: number, balanced: boolean,
) {
  ctx.save();
  ctx.translate(ex, ey);
  const slashCount = 7;
  for (let i = 0; i < slashCount; i++) {
    const delay = i * 0.045;
    const lt = clamp01((celT - delay) / 0.42);
    if (lt <= 0) continue;
    const alpha = (1 - clamp01((t - delay - 0.22) / 0.52));
    if (alpha <= 0) continue;
    const ang = -0.9 + (i / slashCount) * 2.4 + seeded(seed, i) * 0.25;
    const offset = (seeded(seed, i + 30) - 0.5) * 46 * s;
    const span = (120 + seeded(seed, i + 60) * 55) * s * easeOutExpo(lt);
    ctx.save();
    ctx.rotate(ang);
    ctx.strokeStyle = i % 2 === 0
      ? `rgba(255, 92, 138, ${alpha})`
      : `rgba(255, 224, 174, ${alpha * 0.95})`;
    ctx.lineWidth = (i % 2 === 0 ? 2.8 : 1.7) * s;
    ctx.beginPath();
    ctx.moveTo(-span, offset);
    ctx.lineTo(span, offset);
    ctx.stroke();
    ctx.restore();
  }
  // Crimson blossom petals bursting outward
  if (t > 0.2) {
    const st = clamp01((t - 0.2) / 0.78);
    const petals = balanced ? 5 : 10;
    for (let i = 0; i < petals; i++) {
      const ang = (i / petals) * Math.PI * 2 + seeded(seed, i + 80);
      const dist = easeOutCubic(st) * (90 + seeded(seed, i + 90) * 55) * s;
      ctx.fillStyle = `rgba(255, 114, 148, ${(1 - st) * 0.9})`;
      ctx.beginPath();
      ctx.ellipse(Math.cos(ang) * dist, Math.sin(ang) * dist, 7 * s, 2.6 * s, ang + st * 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawSpeed(
  ctx: CanvasRenderingContext2D,
  _sx: number, _sy: number, ex: number, ey: number,
  t: number, celT: number, s: number, seed: number, hits: number,
) {
  ctx.save();
  ctx.translate(ex, ey);
  const count = Math.max(3, Math.min(7, hits));
  for (let i = 0; i < count; i++) {
    const startT = i * 0.075;
    const lt = clamp01((celT - startT) / 0.28);
    if (lt <= 0) continue;
    const alpha = 1 - clamp01((t - startT - 0.16) / 0.36);
    if (alpha <= 0) continue;
    const ang = (i % 2 === 0 ? -0.58 : 0.62) + (seeded(seed, i) - 0.5) * 0.45;
    const ox = (seeded(seed, i + 12) - 0.5) * 54 * s;
    const oy = (seeded(seed, i + 24) - 0.5) * 58 * s;
    const r = (74 + easeOutExpo(lt) * 58) * s;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(ang);
    // Triple twin-tail claw arc
    for (let claw = -1; claw <= 1; claw++) {
      const yOff = claw * 13 * s;
      ctx.strokeStyle = claw === 0
        ? `rgba(255, 245, 174, ${alpha})`
        : `rgba(92, 245, 224, ${alpha * 0.92})`;
      ctx.lineWidth = (claw === 0 ? 5.2 : 3.2) * s * (1 - lt * 0.4);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r, yOff + 18 * s);
      ctx.quadraticCurveTo(0, yOff - 22 * s, r, yOff + 8 * s);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawHannya(
  ctx: CanvasRenderingContext2D,
  sx: number, sy: number, ex: number, ey: number,
  t: number, celT: number, s: number, seed: number, balanced: boolean,
) {
  // Huge sweeping crimson-black crescent blade arc + ember burst
  const sweep = easeOutExpo(clamp01(celT / 0.36));
  const fade = 1 - clamp01((t - 0.32) / 0.68);
  ctx.save();
  ctx.translate(ex - 25 * s, ey + 15 * s);
  const startAng = Math.PI * 0.92;
  const endAng = startAng - sweep * Math.PI * 1.15;
  const rad = 128 * s;

  // Dark outer flame glow
  ctx.strokeStyle = `rgba(255, 58, 76, ${fade * 0.92})`;
  ctx.lineWidth = 24 * s * fade;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, rad, startAng, endAng, true);
  ctx.stroke();

  // Razor white-gold inner core
  ctx.strokeStyle = `rgba(255, 228, 178, ${fade})`;
  ctx.lineWidth = 7 * s * fade;
  ctx.beginPath();
  ctx.arc(0, 0, rad + 4 * s, startAng, endAng, true);
  ctx.stroke();

  // Rising hellfire embers
  const embers = balanced ? 9 : 18;
  for (let i = 0; i < embers; i++) {
    const st = clamp01((t - 0.12) / 0.85);
    const a = startAng - seeded(seed, i) * Math.PI * 1.1;
    const dist = rad + (seeded(seed, i + 25) - 0.3) * 65 * st * s;
    const px = Math.cos(a) * dist;
    const py = Math.sin(a) * dist - st * 42 * s;
    const r = (2.5 + seeded(seed, i + 50) * 4.5) * s * (1 - st);
    ctx.fillStyle = i % 3 === 0
      ? `rgba(255, 220, 140, ${(1 - st) * 0.95})`
      : `rgba(255, 76, 68, ${(1 - st) * 0.9})`;
    ctx.beginPath();
    ctx.arc(px, py, Math.max(0.5, r), 0, Math.PI * 2);
    ctx.fill();
  }
  // Faint sweep trail from hero origin
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = `rgba(255, 90, 82, ${fade * 0.45})`;
  ctx.lineWidth = 3 * s;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.quadraticCurveTo((sx + ex) * 0.5, sy + 20 * s, ex, ey);
  ctx.stroke();
  ctx.restore();
}
