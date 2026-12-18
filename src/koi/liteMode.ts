import { useSyncExternalStore } from 'react';
import type { PerfPreference } from './settings';

export type PerfTier = 'full' | 'balanced' | 'lite';

export function resolvePerfTier(input: {
  preference?: PerfPreference;
  forcedLite?: '1' | '0' | null;
  urlLite?: boolean;
  reducedMotion: boolean;
  cores: number;
  memory: number;
  width: number;
  coarsePointer: boolean;
}): PerfTier {
  const { preference, forcedLite, urlLite, reducedMotion, cores, memory, width, coarsePointer } = input;
  if (forcedLite === '1' || urlLite) return 'lite';
  if (forcedLite === '0') return 'full';
  if (preference && preference !== 'auto') return preference;
  if (reducedMotion || cores <= 4 || memory <= 4) return 'lite';
  return coarsePointer || width <= 1024 ? 'balanced' : 'full';
}

export function getPerfTier(preference?: PerfPreference): PerfTier {
  const root = document.documentElement;
  const tier = root.dataset.perf;
  if (preference === undefined && (tier === 'full' || tier === 'balanced' || tier === 'lite')) return tier;
  let forcedLite: string | null = null;
  try {
    forcedLite = localStorage.getItem('koi-force-lite');
  } catch {
    // Storage is optional inside a restricted iframe.
  }
  return resolvePerfTier({
    preference,
    forcedLite: forcedLite === '0' || forcedLite === '1' ? forcedLite : null,
    urlLite: new URLSearchParams(window.location.search).get('lite') === '1',
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    cores: navigator.hardwareConcurrency || 8,
    memory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory || 8,
    width: window.innerWidth,
    coarsePointer: window.matchMedia('(pointer: coarse)').matches,
  });
}

export function applyPerfTier(preference?: PerfPreference): PerfTier {
  const tier = getPerfTier(preference);
  const root = document.documentElement;
  const changed = root.dataset.perf !== tier;
  root.dataset.perf = tier;
  root.dataset.lite = String(tier === 'lite');
  if (changed) document.dispatchEvent(new Event('koi-perf-change'));
  return tier;
}

function subscribePerf(listener: () => void): () => void {
  document.addEventListener('koi-perf-change', listener);
  return () => document.removeEventListener('koi-perf-change', listener);
}

export function usePerfTier(): PerfTier {
  return useSyncExternalStore(subscribePerf, getPerfTier);
}

export function isLiteMode(): boolean {
  if (typeof document === 'undefined') return false;
  const { lite, perf } = document.documentElement.dataset;
  if (!perf && lite !== undefined) return lite === 'true';
  return getPerfTier() === 'lite';
}

export function applyLiteMode(): void {
  if (typeof document !== 'undefined') applyPerfTier();
}