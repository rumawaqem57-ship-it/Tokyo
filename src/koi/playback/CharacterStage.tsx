import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { HEROINES, portraitFor, type CharacterMeta, type HeroId } from './characters';
import { SPRITE_MIRRORS } from '../battle/spritePreloader';
import type { HeroineState } from '../game/mvuState';
import { COMBAT_RULES as RULES } from '../battle/combat-engine.generated.mjs';
import Live2DSprite from '../components/Live2DSprite';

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

function buildPortraitCandidates(primary: string, fallback: string, live2d: boolean): string[] {
  if (live2d) return primary === fallback ? [primary] : [primary, fallback];
  const out: string[] = [];
  const pushWithMirrors = (url: string) => {
    if (!url) return;
    const matched = SPRITE_MIRRORS.find(origin => url.startsWith(origin));
    if (matched) {
      const rest = url.slice(matched.length);
      for (const mirror of SPRITE_MIRRORS) {
        const candidate = mirror + rest;
        if (!out.includes(candidate)) out.push(candidate);
      }
      return;
    }
    if (!out.includes(url)) out.push(url);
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
  active = true,
  live2d = false,
}: {
  meta: CharacterMeta;
  emotion?: string;
  trueForm?: boolean;
  active?: boolean;
  live2d?: boolean;
}) {
  const targetSrc = portraitFor(meta, emotion, { trueForm });
  const candidates = useMemo(
    () => buildPortraitCandidates(targetSrc, meta.portrait, live2d),
    [targetSrc, meta.portrait, live2d],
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
    if (!live2d && node && node.complete && node.naturalWidth > 0 && node.src === candidates[0]) {
      setState('ready');
    } else if (changedHero) {
      setState('loading');
    } else {
      setState(prev => (prev === 'failed' ? 'loading' : prev));
    }
  }, [candidates, meta.name, live2d]);

  useEffect(() => {
    if (live2d) return;
    const node = imgRef.current;
    if (node && node.complete && node.naturalWidth > 0) {
      setState('ready');
    }
  }, [src, live2d]);

  const handleError = () => {
    if (candidateIdx + 1 < candidates.length) {
      setCandidateIdx(candidateIdx + 1);
    } else {
      setState('failed');
    }
  };

  return (
    <div className="koi-portrait" data-state={state} style={{ '--portrait-accent': meta.color } as CSSProperties}>
      {state !== 'ready' && <span className="koi-portrait__initial" aria-hidden>{meta.initial}</span>}
      {state !== 'failed' && (
        live2d ? (
          <Live2DSprite
            src={src}
            alt={meta.name}
            mode="vn-front"
            active={active}
            impulseKey={`${meta.name}:${emotion ?? 'default'}:${active ? 1 : 0}`}
            featherBottom={0}
            alignX={0.5}
            scale={1}
            onReady={() => setState('ready')}
            onError={handleError}
          />
        ) : (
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
            draggable={false}
            onLoad={() => setState('ready')}
            onError={handleError}
          />
        )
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
              <Portrait meta={member.meta} emotion={member.emotion} trueForm={Boolean(partner)} active={member.active} live2d={false} />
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
