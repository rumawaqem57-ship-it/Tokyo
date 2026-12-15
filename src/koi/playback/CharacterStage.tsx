import { useEffect, useState, type CSSProperties } from 'react';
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
  const [src, setSrc] = useState(targetSrc);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');

  useEffect(() => {
    preloadPortraits();
    setSrc(targetSrc);
    // 同一角色切表情时保留平滑显示，不回退到单字方块闪烁
    setState(prev => (prev === 'failed' ? 'loading' : prev));
  }, [targetSrc]);

  useEffect(() => {
    setState('loading');
  }, [meta.name]);

  return (
    <div className="koi-portrait" data-state={state} style={{ '--portrait-accent': meta.color } as CSSProperties}>
      {state !== 'ready' && <span className="koi-portrait__initial" aria-hidden>{meta.initial}</span>}
      {state !== 'failed' && (
        <img
          src={src}
          alt={meta.name}
          decoding="async"
          ref={node => {
            if (node && node.complete && node.naturalWidth > 0 && state !== 'ready') setState('ready');
          }}
          onLoad={() => setState('ready')}
          onError={() => {
            if (src !== meta.portrait) {
              setSrc(meta.portrait);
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
