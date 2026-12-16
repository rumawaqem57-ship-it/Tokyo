import { createPortal } from 'react-dom';
import type { CardEmblem, CardPreview } from '../battle/combat-engine.d.ts';
import { CombatPortrait } from './BattleForeground';
import CombatVfxCanvas from './CombatVfxCanvas';

const SCHOOL_FLASH = {
  fortune: '镇', frost: '冰', silk: '缚', speed: '闪', hannya: '斩',
} satisfies Record<CardEmblem, string>;

export const COMBAT_IMPACT_MS = 540;

export interface CombatImpact {
  id: number;
  card: CardPreview | null;
  labels: readonly string[];
}

export function impactSeverity({ card, labels }: CombatImpact): 'light' | 'heavy' {
  return card?.willBreakShield || card?.effectiveStars === 2 || card?.kind === 'ritual' ||
    (card && card.cardCost >= 9) || labels.includes('破防!') ? 'heavy' : 'light';
}

export default function CombatVfxLayer({ impact, backdrop }: { impact: CombatImpact; backdrop: HTMLDivElement | null }) {
  const { card, labels } = impact;
  const heavy = impactSeverity(impact) === 'heavy';
  const cutIn = Boolean(card && (card.effectiveStars === 2 || card.kind === 'ritual' || card.cardCost >= 9));
  const broke = Boolean(card?.willBreakShield || labels.includes('破防!'));
  const number = card ? (card.enemyHpLoss > 0 ? '−' + card.enemyHpLoss : null) :
    labels.find(label => label.startsWith('−'));
  const effects = labels.filter(label => label !== number && label !== '破防!');

  return <div className="koi-combat-vfx" data-school={card?.emblem}>
    {backdrop && createPortal(<div className="koi-vfx__blackout" data-heavy={heavy} aria-hidden="true" />, backdrop)}
    {(heavy || broke) && <span className="koi-vfx__kanji-flash" aria-hidden="true">
      {broke ? '破' : card && SCHOOL_FLASH[card.emblem]}
    </span>}
    <div className="koi-vfx__impact" data-heavy={heavy}>
      {card && (
        <CombatVfxCanvas
          burst={{
            id: impact.id,
            emblem: card.emblem,
            heavy,
            multiHitCount: card.multiHitCount,
            brokeShield: broke,
            frostBurst: card.frostDetonateDamage > 0,
          }}
        />
      )}
      {cutIn && card && <div className="koi-vfx__cutin" aria-hidden="true">
        <div className="koi-vfx__cutin-art"><CombatPortrait heroId={card.heroId} /></div>
        <strong>{card.name}</strong>
      </div>}
      <div className="koi-vfx__readout" role="status" data-weak={card?.isWeaknessHit} data-boosted={card?.damageDelta === 'boosted'}>
        {number && <strong className="koi-vfx__number">{number}</strong>}
        {broke && <b className="koi-vfx__break">破防! <span>BREAK!</span></b>}
        {effects.length > 0 && <small>{effects.join(' · ')}</small>}
      </div>
    </div>
  </div>;
}
