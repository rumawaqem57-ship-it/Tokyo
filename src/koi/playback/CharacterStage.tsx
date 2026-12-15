import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { HEROINES, portraitFor, type CharacterMeta, type HeroId } from './characters';
import type { HeroineState } from '../game/mvuState';
import { COMBAT_RULES as RULES } from '../battle/combat-engine.generated.mjs';

export interface CastMember {
  meta: CharacterMeta;
  emotion: string;
  active: boolean;
  pos: 'left' | 'center' | 'right';
}

interface Props {
  cast: CastMember[];
  battleParty?: Readonly<Partial<Record<HeroId, HeroineState>>>;
}

const CDN_MIRRORS = [
  'https://cdn.jsdelivr.net/',
  'https://fastly.jsdelivr.net/',
  'https://testingcf.jsdelivr.net/',
] as const;

function buildPortraitCandidates(primary: string, fallback: string): string[] {
  const out: string[] = [];
  const pushWithMirrors = (url: string) => {
    if (!url) return;
    if (!out.includes(url)) out.push(url);
    const matched = CDN_MIRRORS.find(origin => url.startsWith(origin));
    if (matched) {
      const rest = url.slice(matched.length);
      for (const mirror of CDN_MIRRORS) {
        const candidate = mirror + rest;
        if (!out.includes(candidate)) out.push(candidate);
      }
    }
  };
  pushWithMirrors(primary);
  if (fallback !== primary) pushWithMirrors(fallback);
  return out;
}

let preloaded = false;
function preloadPortraits() {
  if (preloaded || typeof Image === 'undefined') return;
  preloaded = true;
  for (const hero of Object.values(HEROINES)) {
    for (const url of [hero.portrait, hero.truePortrait]) {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
    }
  }
}

export function Portrait({
  meta,
  emotion,
  trueForm = false,
}: {
  meta: CharacterMeta;
  emotion?: string;
  trueForm?: boolean;
}) {
  const targetSrc = portraitFor(meta, emotion, { trueForm });
  const candidates = useMemo(
    () => buildPortraitCandidates(targetSrc, meta.portrait),
    [targetSrc, meta.portrait],
  );
  const [candidateIdx, setCandidateIdx] = useState(0);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const prevNameRef = useRef(meta.name);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const src = candidates[candidateIdx] ?? targetSrc;

  useEffect(() => {
    preloadPortraits();
    setCandidateIdx(0);
    const changedHero = prevNameRef.current !== meta.name;
    prevNameRef.current = meta.name;
    const node = imgRef.current;
    if (node && node.complete && node.naturalWidth > 0 && node.src === candidates[0]) {
      setState('ready');
    } else if (changedHero) {
      setState('loading');
    } else {
      setState(prev => (prev === 'failed' ? 'loading' : prev));
    }
  }, [candidates, meta.name]);

  useEffect(() => {
    const node = imgRef.current;
    if (node && node.complete && node.naturalWidth > 0) {
      setState('ready');
    }
  }, [src]);

  return (
    <div className="koi-portrait" data-state={state} style={{ '--portrait-accent': meta.color } as CSSProperties}>
      {state !== 'ready' && <span className="koi-portrait__initial" aria-hidden>{meta.initial}</span>}
      {state !== 'failed' && (
        <img
          ref={node => {
            imgRef.current = node;
            if (node && node.complete && node.naturalWidth > 0) {
              setState(prev => (prev === 'ready' ? prev : 'ready'));
            }
          }}
          src={src}
          alt={meta.name}
          decoding="async"
          onLoad={() => setState('ready')}
          onError={() => {
            if (candidateIdx + 1 < candidates.length) {
              setCandidateIdx(candidateIdx + 1);
            } else {
              setState('failed');
            }
          }}
        />
      )}
    </div>
  );
}

function PartnerStatus({ name, state }: { name: string; state: HeroineState }) {
  const erosion = state.侵蚀度;
  const passion = state.激情;
  const critical = erosion >= RULES.erosionWarning;
  const hannya = name === '江晚照' && erosion >= 50 && erosion < 100;
  const ready = passion >= RULES.maxPassion;
  return (
    <div className="koi-partner" data-critical={critical} data-ready={ready}>
      <div className="koi-partner__numbers">
        <span>侵蚀 {erosion}</span>
        <span aria-label={'激情 ' + passion + ' / ' + RULES.maxPassion} className="koi-partner__pips">
          {Array.from({ length: RULES.maxPassion }, (_, index) => <i aria-hidden key={index} data-full={index < passion} />)}
        </span>
      </div>
      <progress max={RULES.criticalErosion} value={erosion} aria-label={name + '侵蚀度'} />
      {(critical || hannya || ready) && (
        <div className="koi-partner__tags">
          {hannya && <span>高蚀+{erosion < 75 ? 1 : 2}</span>}
          {critical && <span className="koi-partner__warning">逼近临界</span>}
          {ready && <span className="koi-partner__ready">仪式就绪</span>}
        </div>
      )}
    </div>
  );
}

export default function CharacterStage({ cast, battleParty }: Props) {
  return (
    <div className="koi-stage" data-combat={Boolean(battleParty)} aria-hidden={cast.length === 0}>
      {cast.map(member => {
        const partner = battleParty?.[member.meta.name as HeroId];
        return (
          <div
            key={member.meta.name}
            className={'koi-char koi-char--' + member.pos + (member.active ? ' is-active' : ' is-idle')}
            style={{ '--partner-accent': member.meta.color } as CSSProperties}
          >
            <div className="koi-char__body">
              <Portrait meta={member.meta} emotion={member.emotion} trueForm={Boolean(partner)} />
            </div>
            {partner && (
              <div className="koi-char__hud">
                <div className="koi-char__plate">
                  <span className="koi-char__name">{member.meta.name}</span>
                  <span className="koi-char__role">{member.meta.style}</span>
                </div>
                <PartnerStatus name={member.meta.name} state={partner} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
