import { useEffect, useLayoutEffect, useMemo, useState, type CSSProperties } from 'react';
import { COMBAT_RULES as RULES } from '../battle/combat-engine.generated.mjs';
import type { BattleState } from '../battle/combat-engine.d.ts';
import { getCachedSprite, loadSpriteImage } from '../battle/spritePreloader';
import type { StatData } from '../game/mvuState';
import { HEROINES, portraitFor, type HeroId } from '../playback/characters';
import type { PlayerHit } from './CombatVfxLayer';
import Live2DSprite, { type Live2DSpriteProps } from './Live2DSprite';
import LayeredLive2DSprite from './LayeredLive2DSprite';
import { layeredRigFor } from './live2dRigs';

export function CombatPortrait({
  heroId,
  backView = false,
  attackPose = false,
  impulseKey,
  aiming,
  paused,
  hitKey,
  erosion,
}: {
  heroId: HeroId;
  backView?: boolean;
  attackPose?: boolean;
  impulseKey?: number | string;
} & Pick<Live2DSpriteProps, 'aiming' | 'hitKey' | 'erosion' | 'paused'>) {
  const hero = HEROINES[heroId];
  const sources = useMemo(() => {
    const primary = portraitFor(hero, undefined, { trueForm: true, backView, attackPose });
    const fallbacks = attackPose
      ? [hero.backPortrait, hero.truePortrait]
      : backView
        ? [hero.truePortrait]
        : [hero.portrait];
    return [primary, ...fallbacks];
  }, [hero, backView, attackPose]);
  const [attempt, setAttempt] = useState({ sources, index: 0 });
  const [loadedImage, setLoadedImage] = useState<{ source: string; img: HTMLImageElement }>();
  const index = attempt.sources === sources ? attempt.index : 0;
  const src = sources[index];
  const advance = () => setAttempt({ sources, index: index + 1 });

  useLayoutEffect(() => {
    setAttempt({ sources, index: 0 });
  }, [sources]);

  useLayoutEffect(() => {
    if (!src || (backView && !attackPose) || getCachedSprite(src)) return;
    let cancelled = false;
    void loadSpriteImage(src).then(img => {
      if (!cancelled) setLoadedImage({ source: src, img });
    }, () => {
      if (!cancelled) setAttempt({ sources, index: index + 1 });
    });
    return () => { cancelled = true; };
  }, [src, backView, attackPose, sources, index]);

  if (!src) {
    return <span className="koi-battle-portrait__initial" aria-hidden>{hero.initial}</span>;
  }

  if (backView && !attackPose) {
    const props = {
      mode: 'battle-back',
      active: true,
      impulseKey: impulseKey ?? heroId,
      aiming,
      paused,
      hitKey,
      erosion,
      featherBottom: 0.14,
      alignX: 0.32,
      scale: 1.03,
      onError: advance,
    } satisfies Omit<Live2DSpriteProps, 'src'>;
    const backRigId = layeredRigFor(hero.slug, 'back');
    return backRigId
      ? <LayeredLive2DSprite rigId={backRigId} fallbackSrc={src} {...props} />
      : <Live2DSprite src={src} {...props} />;
  }

  const imageSrc = (getCachedSprite(src) ?? (loadedImage?.source === src ? loadedImage.img : null))?.src;
  const ready = Boolean(imageSrc);
  if (attackPose) {
    return (
      <div className="koi-battle-hero__action-frame" data-ready={ready}>
        <img className="koi-battle-hero__ghost koi-battle-hero__ghost--2" src={imageSrc} alt="" aria-hidden crossOrigin="anonymous" draggable={false} />
        <img className="koi-battle-hero__ghost koi-battle-hero__ghost--1" src={imageSrc} alt="" aria-hidden crossOrigin="anonymous" draggable={false} />
        <img className="koi-battle-hero__strike-img" src={imageSrc} alt="" crossOrigin="anonymous" draggable={false} data-ready={ready} />
      </div>
    );
  }

  return <img src={imageSrc} alt="" crossOrigin="anonymous" draggable={false} data-ready={ready} />;
}

export function PassionPips({ value }: { value: number }) {
  return <span className="koi-passion-pips" role="img" aria-label={`激情 ${value} / ${RULES.maxPassion}`}>
    {Array.from({ length: RULES.maxPassion }, (_, index) => <i key={index} data-full={index < value} />)}
  </span>;
}

interface Props {
  party: readonly HeroId[];
  active: HeroId | undefined;
  state: BattleState | null;
  statData: StatData;
  impulseKey?: number;
  attacking?: boolean;
  aiming?: boolean;
  playerHit?: PlayerHit | null;
  onSelect: (heroId: HeroId) => void;
}

export default function BattleForeground({ party, active, state, statData, impulseKey, attacking = false, aiming, playerHit, onSelect }: Props) {
  const hp = state?.hp ?? statData.守境者.体力;
  const hpCap = state?.hpCap ?? RULES.maxHp;
  const hpLocked = hpCap < RULES.maxHp;
  const [hpTrail, setHpTrail] = useState(hp);
  useEffect(() => {
    if (hp >= hpTrail) {
      setHpTrail(hp);
      return;
    }
    const timer = window.setTimeout(() => setHpTrail(hp), 280);
    return () => window.clearTimeout(timer);
  }, [hp, hpTrail]);
  const hpPct = Math.max(0, Math.min(100, (hp / RULES.maxHp) * 100));
  const trailPct = Math.max(hpPct, Math.min(100, (hpTrail / RULES.maxHp) * 100));
  const lockPct = Math.max(0, Math.min(100, ((RULES.maxHp - hpCap) / RULES.maxHp) * 100));
  const activeHeroMeta = active ? HEROINES[active] : null;
  const activeErosion = active ? state?.erosionByHero[active] ?? statData.女主[active].侵蚀度 : undefined;

  return <>
    <div className="koi-party-strip" aria-label="在场搭档" data-hit={playerHit ? playerHit.source : undefined}>
      <div className="koi-party-strip__hp" data-locked={hpLocked || undefined}>
        <b>体 {hp}/{hpCap}{hpLocked && <em className="koi-party-strip__cap-lock">锁−{RULES.maxHp - hpCap}</em>}</b>
        <div className="koi-party-strip__hp-track" role="progressbar" aria-label="队伍体力" aria-valuemin={0} aria-valuemax={hpCap} aria-valuenow={hp}>
          <span className="koi-party-strip__hp-trail" style={{ width: `${trailPct}%` }} />
          <span className="koi-party-strip__hp-fill" style={{ width: `${hpPct}%` }} data-low={hp <= 35 || undefined} />
          {hpLocked && <span className="koi-party-strip__hp-lock" style={{ width: `${lockPct}%` }} aria-hidden />}
        </div>
        {playerHit && <em key={playerHit.id} className="koi-party-strip__hp-pop">−{playerHit.damage}</em>}
      </div>
      <div className="koi-party-strip__roster">
        {party.map(heroId => {
          const hero = HEROINES[heroId];
          const erosion = state?.erosionByHero[heroId] ?? statData.女主[heroId].侵蚀度;
          const passion = state?.passionByHero[heroId] ?? statData.女主[heroId].激情;
          const breakdown = state?.breakdownByHero?.[heroId];
          const ritualDiscount = state?.ritualDiscountByHero?.[heroId] ?? 0;
          const isCurrent = active === heroId;
          return <div className="koi-party-strip__member" key={heroId} data-active={isCurrent}
            data-breakdown={Boolean(breakdown) || undefined}
            style={{ '--hero-accent': hero.color } as CSSProperties}>
            <button type="button" aria-label={`切换至 ${heroId}`} aria-pressed={isCurrent}
              title={`${heroId} · 侵蚀 ${erosion}% · 激情 ${passion}/${RULES.maxPassion}${breakdown ? ` · 崩溃中（还需 ${breakdown.remaining} 张妄执解封）` : ''}${ritualDiscount > 0 ? ` · 真名仪式减 ${ritualDiscount} 灵` : ''}`}
              className="koi-party-strip__avatar" onClick={() => onSelect(heroId)}>
              <CombatPortrait heroId={heroId} />
              {breakdown && <span className="koi-party-strip__status-tag" data-tone="breakdown">崩·剩{breakdown.remaining}</span>}
              {!breakdown && ritualDiscount > 0 && <span className="koi-party-strip__status-tag" data-tone="ritual">仪−{ritualDiscount}灵</span>}
              <span className="koi-party-strip__name" aria-hidden>{heroId}</span>
            </button>
            <progress className="koi-party-strip__erosion" aria-label={heroId + '侵蚀度'}
              data-critical={erosion >= RULES.erosionWarning} max={RULES.criticalErosion} value={erosion} />
            <PassionPips value={passion} />
          </div>;
        })}
      </div>
    </div>
    {active && activeHeroMeta && (
      <div className="koi-battle-hero" data-hero={active} data-attacking={attacking || undefined}
        role="img" aria-label={active + ' · 前锋'}
        style={{ '--hero-accent': activeHeroMeta.color } as CSSProperties}>
        <div className="koi-battle-hero__shadow" aria-hidden />
        <div className="koi-battle-hero__aura" aria-hidden />
        <div className="koi-battle-hero__lunge">
          <div className="koi-battle-hero__slide">
            <div className="koi-battle-hero__idle-layer" aria-hidden={attacking || undefined}>
              <CombatPortrait
                heroId={active}
                backView
                paused={attacking}
                impulseKey={impulseKey ? `${active}:${impulseKey}` : active}
                aiming={aiming}
                hitKey={playerHit?.id}
                erosion={activeErosion}
              />
            </div>
            {attacking && (
              <div className="koi-battle-hero__attack-layer">
                <CombatPortrait heroId={active} attackPose />
              </div>
            )}
          </div>
        </div>
      </div>
    )}
  </>;
}
