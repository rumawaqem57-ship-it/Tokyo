import { useMemo, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { EPIPHANY_BY_CARD } from '../battle/combat-engine.generated.mjs';
import type { CardEmblem, CardPreview, HeroId, RegularCardId } from '../battle/combat-engine.d.ts';
import { resolveCutinUrl } from '../battle/cutinAssets';
import { CombatPortrait } from './BattleForeground';
import CombatVfxCanvas, { type VfxBurst } from './CombatVfxCanvas';

const SCHOOL_FLASH = {
  fortune: '镇', frost: '冰', silk: '缚', speed: '闪', hannya: '斩',
} satisfies Record<CardEmblem, string>;

export const COMBAT_IMPACT_MS = 720;

export interface CombatImpact {
  id: number;
  card: CardPreview | null;
  labels: readonly string[];
  formActivated?: boolean;
  awakening?: { heroId: HeroId; name: string; school: CardEmblem | null };
}

export interface PlayerHit {
  id: number;
  damage: number;
  label: string;
  source: 'enemy' | 'self';
}

export type ImpactSeverity = 'light' | 'heavy' | 'break';

export function isFormCardPreview(card: CardPreview | null): boolean {
  return Boolean(card?.kind === 'normal' && card.branchId &&
    EPIPHANY_BY_CARD[card.cardId as RegularCardId]?.[card.branchId]?.form);
}

function isMirrorAwakening({ card, labels, awakening }: CombatImpact): boolean {
  return Boolean(awakening || card?.isAwakened || card?.badges.includes('明镜灵光') ||
    labels.some(label => label.includes('明镜觉醒')));
}

export function impactSeverity(impact: CombatImpact): ImpactSeverity {
  const { card, labels, formActivated } = impact;
  if (card?.willBreakShield || labels.includes('破防!') ||
    labels.some(label => label.includes('拆毁') || label.includes('击破'))) return 'break';
  if (card?.effectiveStars === 2 || card?.kind === 'ritual' || card?.isFusion || card?.isCorrupted ||
    card?.willTriggerResonance || (card && card.cardCost >= 9) || card?.triggersSynergy ||
    (formActivated ?? isFormCardPreview(card)) || isMirrorAwakening(impact)) return 'heavy';
  return 'light';
}

function cutinSubtitle(impact: CombatImpact): string | undefined {
  const { card, formActivated } = impact;
  if (formActivated ?? isFormCardPreview(card)) return '✦ 形态展开';
  if (card?.kind === 'ritual') return '真名仪式';
  if (card?.isCorrupted) return '破釜妄执';
  if (isMirrorAwakening(impact)) return '明镜觉醒';
  if (card && card.cardCost >= 9) return '终结斩';
  if (card?.isFusion) return '星印融合';
  if (card?.willTriggerResonance?.mode === 'triple') return '星印共鸣';
}

function CutinPortrait({ heroId }: { heroId: HeroId }) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  return <div className="koi-vfx__cutin-art">
    {status !== 'ready' && <CombatPortrait heroId={heroId} />}
    {status !== 'failed' && <img src={resolveCutinUrl(heroId)} alt="" draggable={false}
      data-ready={status === 'ready'} onLoad={() => setStatus('ready')} onError={() => setStatus('failed')} />}
  </div>;
}

function splitDamagePops(total: number, hits: number): number[] {
  const count = Math.max(1, Math.min(5, hits));
  if (count === 1 || total <= 1) return [total];
  const base = Math.floor(total / count);
  const rem = total - base * count;
  return Array.from({ length: count }, (_, i) => base + (i === count - 1 ? rem : 0)).filter(n => n > 0);
}

export default function CombatVfxLayer({ impact, backdrop }: { impact: CombatImpact; backdrop: HTMLDivElement | null }) {
  const { id, card, labels, awakening, formActivated: formActivation } = impact;
  const severity = impactSeverity(impact);
  const heavy = severity !== 'light';
  const subtitle = cutinSubtitle(impact);
  const heroId = awakening?.heroId ?? card?.heroId;
  const school = awakening?.school ?? card?.emblem;
  const broke = Boolean(card?.willBreakShield || labels.includes('破防!'));
  const blockOnly = Boolean(card && card.enemyHpLoss === 0 && card.projectedShieldBreak === 0 && card.block > 0);
  const formActivated = formActivation ?? isFormCardPreview(card);
  const burst = useMemo<VfxBurst>(() => ({
    id,
    emblem: school,
    severity,
    multiHitCount: card?.multiHitCount,
    frostBurst: Boolean(card && card.frostDetonateDamage > 0),
    blockOnly,
    shieldHit: Boolean(card && card.projectedShieldBreak > 0 && !broke),
    formActivated,
    synergyBurst: card?.triggersSynergy,
  }), [id, school, severity, card, blockOnly, broke, formActivated]);
  const numberText = card ? (card.enemyHpLoss > 0 ? '−' + card.enemyHpLoss : null) :
    labels.find(label => label.startsWith('−'));
  const damagePops = card && card.enemyHpLoss > 0
    ? splitDamagePops(card.enemyHpLoss, card.multiHitCount)
    : numberText ? [Number(numberText.replace(/[^\d]/g, '')) || 0].filter(Boolean) : [];
  const effects = labels.filter(label => label !== numberText && label !== '破防!');
  const flashKanji = card?.willTriggerResonance?.mode === 'triple' ? '合'
    : card?.willTriggerResonance?.mode === 'trinity' ? '契'
    : card?.isCorrupted || isMirrorAwakening(impact) ? '悟'
    : card?.isFusion ? '星'
    : severity === 'break' ? '破'
    : school ? SCHOOL_FLASH[school] : '';

  return <div className="koi-combat-vfx" data-school={school} data-severity={severity}>
    {backdrop && createPortal(<div className="koi-vfx__blackout" data-heavy={heavy} aria-hidden="true" />, backdrop)}
    {(heavy || broke) && flashKanji && <span className="koi-vfx__kanji-flash" aria-hidden="true">
      {flashKanji}
    </span>}
    <div className="koi-vfx__impact" data-heavy={heavy}>
      {(school || severity === 'break') && <CombatVfxCanvas burst={burst} />}
      {subtitle && heroId && <div className="koi-vfx__cutin" aria-hidden="true">
        <CutinPortrait heroId={heroId} />
        <div className="koi-vfx__cutin-caption">
          <small>{subtitle}</small>
          <strong>{awakening?.name ?? card?.name}</strong>
        </div>
      </div>}
      <div className="koi-vfx__readout" role="status" data-weak={card?.isWeaknessHit} data-boosted={card?.damageDelta === 'boosted'}>
        {damagePops.length > 0 && (
          <div className="koi-vfx__pops" data-multi={damagePops.length > 1 || undefined}>
            {damagePops.map((val, idx) => {
              const spread = damagePops.length === 1 ? 0 : idx - (damagePops.length - 1) / 2;
              const style = {
                '--pop-delay': `${(heavy ? 90 : 40) + idx * 68}ms`,
                '--pop-dx': `${Math.round(spread * 32 + (idx % 2 === 0 ? 14 : -14))}px`,
                '--pop-peak': `${-36 - (idx % 3) * 14}px`,
                '--pop-rot': `${Math.round(spread * 7)}deg`,
              } as CSSProperties;
              return <strong key={idx} className="koi-vfx__number koi-vfx__number--pop" data-crit={heavy || card?.isWeaknessHit || undefined} style={style}>−{val}</strong>;
            })}
          </div>
        )}
        {broke && <b className="koi-vfx__break">破防! <span>BREAK!</span></b>}
        {effects.length > 0 && <small>{effects.join(' · ')}</small>}
      </div>
    </div>
  </div>;
}

export function PlayerHitOverlay({ hit, backdrop }: { hit: PlayerHit; backdrop: HTMLDivElement | null }) {
  const vignette = <div className="koi-vfx__player-vignette" data-source={hit.source} aria-hidden="true" />;
  return (
    <div className="koi-vfx__player-hit" data-source={hit.source} role="status" aria-label={`${hit.label} −${hit.damage}`}>
      {backdrop ? createPortal(vignette, backdrop) : vignette}
      <div className="koi-vfx__player-pop">
        <span className="koi-vfx__player-tag">{hit.label}</span>
        <strong>−{hit.damage}</strong>
      </div>
    </div>
  );
}
