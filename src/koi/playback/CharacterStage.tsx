import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { canonicalHero, portraitFor, resolveExpressionKey, type CharacterMeta, type HeroId } from './characters';
import { getCachedSprite, loadSpriteImage, warmInitialAssets } from '../battle/spritePreloader';
import type { HeroineState } from '../game/mvuState';
import { COMBAT_RULES as RULES } from '../battle/combat-engine.generated.mjs';
import Live2DSprite, { type Live2DSpriteProps } from '../components/Live2DSprite';
import LayeredLive2DSprite from '../components/LayeredLive2DSprite';
import { layeredRigFor } from '../components/live2dRigs';

export interface CastMember {
  meta: CharacterMeta;
  emotion: string;
  active: boolean;
  pos: 'left' | 'center' | 'right';
}

interface Props {
  cast: CastMember[];
  speakingName?: string;
  battleParty?: Readonly<Partial<Record<HeroId, HeroineState>>>;
}

export function Portrait({
  meta,
  emotion,
  trueForm = false,
  active = true,
  live2d = false,
  speaking = false,
}: {
  meta: CharacterMeta;
  emotion?: string;
  trueForm?: boolean;
  active?: boolean;
  live2d?: boolean;
  speaking?: boolean;
}) {
  const targetSrc = portraitFor(meta, emotion, { trueForm });
  const [resolvedSrc, setResolvedSrc] = useState<string | null>(() => {
    if (live2d) return targetSrc;
    const cached = getCachedSprite(targetSrc, { cors: false });
    return cached ? (cached.currentSrc || cached.src) : null;
  });
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>(() => {
    if (live2d) return 'loading';
    return getCachedSprite(targetSrc, { cors: false }) ? 'ready' : 'loading';
  });
  const [showSpinner, setShowSpinner] = useState(false);
  const [retrySeq, setRetrySeq] = useState(0);
  const prevHeroRef = useRef(meta.name);
  const [focus, setFocus] = useState({ active, enters: 0 });
  if (active !== focus.active) {
    setFocus({ active, enters: focus.enters + Number(active) });
  }

  useEffect(() => {
    warmInitialAssets();
  }, []);

  useEffect(() => {
    if (live2d) {
      setResolvedSrc(targetSrc);
      setState(prev => prev === 'failed' ? 'loading' : prev);
      return;
    }

    const changedHero = prevHeroRef.current !== meta.name;
    prevHeroRef.current = meta.name;

    const cached = getCachedSprite(targetSrc, { cors: false });
    if (cached) {
      setResolvedSrc(cached.currentSrc || cached.src);
      setState('ready');
      setShowSpinner(false);
      return;
    }

    // 切换不同角色时清空旧立绘进入加载态；同角色换表情保留上一张防止闪烁
    if (changedHero) {
      setResolvedSrc(null);
      setState('loading');
    } else if (state === 'failed') {
      setState('loading');
    }

    let cancelled = false;
    const hintTimer = window.setTimeout(() => {
      if (!cancelled) setShowSpinner(true);
    }, 280);

    const loadWithFallback = async () => {
      try {
        return await loadSpriteImage(targetSrc, { cors: false });
      } catch {
        if (targetSrc !== meta.portrait) {
          return await loadSpriteImage(meta.portrait, { cors: false });
        }
        throw new Error('portrait failed');
      }
    };

    void loadWithFallback().then(
      img => {
        if (cancelled) return;
        window.clearTimeout(hintTimer);
        setResolvedSrc(img.currentSrc || img.src);
        setState('ready');
        setShowSpinner(false);
      },
      () => {
        if (cancelled) return;
        window.clearTimeout(hintTimer);
        setShowSpinner(false);
        setState(prev => (prev === 'ready' ? prev : 'failed'));
      },
    );

    return () => {
      cancelled = true;
      window.clearTimeout(hintTimer);
    };
  }, [targetSrc, meta.name, meta.portrait, live2d, retrySeq]);

  const spriteSrc = resolvedSrc ?? targetSrc;
  const frontRigId = !trueForm && resolveExpressionKey(emotion) === 'default'
    ? layeredRigFor(meta.slug, 'front')
    : undefined;
  const spriteProps = {
    alt: meta.name,
    mode: 'vn-front',
    active,
    impulseKey: `${meta.name}:${emotion ?? 'default'}:${focus.enters}`,
    featherBottom: 0,
    alignX: 0.5,
    scale: 1,
    onReady: () => setState('ready'),
    onError: () => setState('failed'),
  } satisfies Omit<Live2DSpriteProps, 'src'>;

  return (
    <div className="koi-portrait" data-state={state} style={{ '--portrait-accent': meta.color } as CSSProperties}>
      {state === 'loading' && showSpinner && (
        <div className="koi-portrait__loading" role="status" aria-live="polite">
          <span className="koi-portrait__dot" aria-hidden />
          <span>{meta.name} · 立绘载入中…</span>
        </div>
      )}
      {state === 'failed' && (
        <button
          type="button"
          className="koi-portrait__retry"
          onClick={event => {
            event.stopPropagation();
            setState('loading');
            setShowSpinner(true);
            setRetrySeq(v => v + 1);
          }}
        >
          {meta.name} 立绘加载超时 · 点此重试
        </button>
      )}
      {state !== 'failed' && (
        live2d ? (
          frontRigId
            ? <LayeredLive2DSprite rigId={frontRigId} fallbackSrc={spriteSrc} speaking={speaking} {...spriteProps} />
            : <Live2DSprite src={spriteSrc} {...spriteProps} />
        ) : (
          resolvedSrc && (
            <img
              src={resolvedSrc}
              alt={meta.name}
              decoding="async"
              draggable={false}
            />
          )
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

export default function CharacterStage({ cast, battleParty, speakingName }: Props) {
  const speakingHero = speakingName ? canonicalHero(speakingName) : undefined;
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
              <Portrait
                meta={member.meta}
                emotion={member.emotion}
                trueForm={Boolean(partner)}
                active={member.active}
                live2d={!partner}
                speaking={speakingHero === member.meta.name}
              />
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
