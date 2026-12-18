import type { CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import type { CardEmblem, CardPreview } from '../battle/combat-engine.d.ts';
import { CombatPortrait } from './BattleForeground';
import CombatVfxCanvas from './CombatVfxCanvas';

const SCHOOL_FLASH = {
  fortune: '镇', frost: '冰', silk: '缚', speed: '闪', hannya: '斩',
} satisfies Record<CardEmblem, string>;

export const COMBAT_IMPACT_MS = 720;

export interface CombatImpact {
  id: number;
  card: CardPreview | null;
  labels: readonly string[];
}

export interface PlayerHit {
  id: number;
  damage: number;
  label: string;
  source: 'enemy' | 'self';
}

export function impactSeverity({ card, labels }: CombatImpact): 'light' | 'heavy' {
  return card?.willBreakShield || card?.effectiveStars === 2 || card?.kind === 'ritual' ||
    card?.isFusion || card?.isCorrupted || Boolean(card?.willTriggerResonance) ||
    (card && card.cardCost >= 9) || labels.includes('破防!') ||
    labels.some(l => l.includes('明镜觉醒')) ? 'heavy' : 'light';
}

function splitDamagePops(total: number, hits: number): number[] {
  const count = Math.max(1, Math.min(5, hits));
  if (count === 1 || total <= 1) return [total];
  const base = Math.floor(total / count);
  const rem = total - base * count;
  return Array.from({ length: count }, (_, i) => base + (i === count - 1 ? rem : 0)).filter(n => n > 0);
}

export default function CombatVfxLayer({ impact, backdrop }: { impact: CombatImpact; backdrop: HTMLDivElement | null }) {
  const { card, labels } = impact;
  const heavy = impactSeverity(impact) === 'heavy';
  const cutIn = Boolean(card && (card.kind === 'ritual' || card.isFusion || card.isCorrupted ||
    card.willTriggerResonance?.mode === 'triple' || labels.some(l => l.includes('明镜觉醒'))));
  const broke = Boolean(card?.willBreakShield || labels.includes('破防!'));
  const blockOnly = Boolean(card && card.enemyHpLoss === 0 && card.projectedShieldBreak === 0 && card.block > 0);
  const numberText = card ? (card.enemyHpLoss > 0 ? '−' + card.enemyHpLoss : null) :
    labels.find(label => label.startsWith('−'));
  const damagePops = card && card.enemyHpLoss > 0
    ? splitDamagePops(card.enemyHpLoss, card.multiHitCount)
    : numberText ? [Number(numberText.replace(/[^\d]/g, '')) || 0].filter(Boolean) : [];
  const effects = labels.filter(label => label !== numberText && label !== '破防!');
  const flashKanji = card?.willTriggerResonance?.mode === 'triple' ? '合'
    : card?.willTriggerResonance?.mode === 'trinity' ? '契'
    : card?.isCorrupted || labels.some(l => l.includes('明镜觉醒')) ? '悟'
    : card?.isFusion ? '星'
    : broke ? '破'
    : card?.emblem ? SCHOOL_FLASH[card.emblem] : '';

  return <div className="koi-combat-vfx" data-school={card?.emblem}>
    {backdrop && createPortal(<div className="koi-vfx__blackout" data-heavy={heavy} aria-hidden="true" />, backdrop)}
    {(heavy || broke) && flashKanji && <span className="koi-vfx__kanji-flash" aria-hidden="true">
      {flashKanji}
    </span>}
    <div className="koi-vfx__impact" data-heavy={heavy}>
      {card?.emblem && (
        <CombatVfxCanvas
          burst={{
            id: impact.id,
            emblem: card.emblem,
            heavy,
            multiHitCount: card.multiHitCount,
            brokeShield: broke,
            frostBurst: card.frostDetonateDamage > 0,
            blockOnly,
            shieldHit: card.projectedShieldBreak > 0 && !broke,
          }}
        />
      )}
      {cutIn && card?.heroId && <div className="koi-vfx__cutin" aria-hidden="true">
        <div className="koi-vfx__cutin-art"><CombatPortrait heroId={card.heroId} /></div>
        <strong>{card.name}</strong>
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
