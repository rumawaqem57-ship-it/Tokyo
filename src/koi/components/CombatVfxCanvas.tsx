import { useEffect, useRef } from 'react';
import type { CardEmblem } from '../battle/combat-engine.d.ts';

export interface VfxBurst {
  id: number;
  emblem: CardEmblem;
  heavy: boolean;
  multiHitCount?: number;
  brokeShield?: boolean;
  frostBurst?: boolean;
}

const DURATION_MS = 540;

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

  useEffect(() => {
    try {
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    } catch {
      // ignore
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let disposed = false;
    let rafId = 0;
    const start = performance.now();

    const sync = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(2, Math.round(rect.width * dpr));
      const h = Math.max(2, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w: rect.width, h: rect.height };
    };

    const draw = (now: number) => {
      if (disposed) return;
      const elapsed = now - start;
      const rawT = clamp01(elapsed / DURATION_MS);
      // Quantize subtle cel-frame feel on high-speed strokes while keeping particles 60fps smooth
      const celT = Math.min(1, Math.floor(rawT * 18) / 18);
      const { w, h } = sync();
      ctx.clearRect(0, 0, w, h);

      // Coordinates: hero launches from lower-left (~26%, 68%) to enemy center (~77%, 45%)
      const sx = w * 0.25;
      const sy = h * 0.68;
      const ex = w * 0.77;
      const ey = h * 0.45;
      const scale = Math.min(w, h) / 480;
      const heavyBoost = burst.heavy ? 1.24 : 1;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      if (burst.emblem === 'fortune') {
        drawFortune(ctx, sx, sy, ex, ey, rawT, celT, scale * heavyBoost, burst.id);
      } else if (burst.emblem === 'frost') {
        drawFrost(ctx, sx, sy, ex, ey, rawT, celT, scale * heavyBoost, burst.id, Boolean(burst.frostBurst));
      } else if (burst.emblem === 'silk') {
        drawSilk(ctx, sx, sy, ex, ey, rawT, celT, scale * heavyBoost, burst.id);
      } else if (burst.emblem === 'speed') {
        drawSpeed(ctx, sx, sy, ex, ey, rawT, celT, scale * heavyBoost, burst.id, burst.multiHitCount ?? 4);
      } else {
        drawHannya(ctx, sx, sy, ex, ey, rawT, celT, scale * heavyBoost, burst.id);
      }

      // Universal crisp impact flash + shield shatter shockwave
      if (rawT >= 0.16 && rawT <= 0.72) {
        const pt = (rawT - 0.16) / 0.56;
        const alpha = (1 - pt) * (burst.heavy ? 0.92 : 0.7);
        const rad = (24 + easeOutExpo(pt) * (burst.brokeShield ? 165 : 112)) * scale;
        ctx.save();
        ctx.translate(ex, ey);
        ctx.strokeStyle = burst.brokeShield
          ? `rgba(255, 224, 148, ${alpha})`
          : `rgba(255, 246, 226, ${alpha * 0.75})`;
        ctx.lineWidth = (burst.brokeShield ? 4.5 : 2.5) * (1 - pt * 0.75) * scale;
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.stroke();

        // Crisp radial sparks
        const count = burst.heavy ? 14 : 9;
        for (let i = 0; i < count; i++) {
          const ang = (i / count) * Math.PI * 2 + seeded(burst.id, i) * 0.35;
          const r0 = (16 + easeOutCubic(pt) * 48) * scale;
          const r1 = (38 + easeOutExpo(pt) * (100 + seeded(burst.id, i + 40) * 55)) * scale;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
          ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.restore();

      if (rawT < 1) {
        rafId = window.requestAnimationFrame(draw);
      } else {
        ctx.clearRect(0, 0, w, h);
      }
    };

    rafId = window.requestAnimationFrame(draw);
    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [burst]);

  return <canvas ref={canvasRef} className="koi-vfx__canvas" aria-hidden="true" />;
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
  t: number, celT: number, s: number, seed: number, frostBurst: boolean,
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
    const shards = frostBurst ? 16 : 10;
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
  t: number, celT: number, s: number, seed: number,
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
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + seeded(seed, i + 80);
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
  t: number, celT: number, s: number, seed: number,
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
  for (let i = 0; i < 18; i++) {
    const st = clamp01((t - 0.12) / 0.85);
    const a = startAng - seeded(seed, i) * Math.PI * 1.1;
    const dist = (rad + (seeded(seed, i + 25) - 0.3) * 65 * st) * s;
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
