import type { ReactNode } from 'react';
import type { CardEmblem, CardPreview } from '../battle/combat-engine.d.ts';
import { CombatPortrait } from './BattleForeground';

export const COMBAT_IMPACT_MS = 510;

export interface CombatImpact {
  id: number;
  card: CardPreview | null;
  labels: readonly string[];
}

export function impactSeverity({ card, labels }: CombatImpact): 'light' | 'heavy' {
  return card?.willBreakShield || card?.effectiveStars === 2 || card?.kind === 'ritual' ||
    labels.includes('破防!') ? 'heavy' : 'light';
}

const ARCS: Record<CardEmblem, ReactNode> = {
  fortune: <>
    <path className="koi-vfx__trail" d="M207 355 Q459 140 801 226 Q501 208 207 355Z" />
    <path className="koi-vfx__edge" d="M237 343 Q526 123 801 226 M304 354 Q575 219 780 244" />
    <g className="koi-vfx__seal">
      <path d="M752 161h66l47 47v66l-47 47h-66l-47-47v-66Z M757 174h56l39 39v56l-39 39h-56l-39-39v-56Z" />
      <path d="M785 181l60 60-60 60-60-60Z M785 210l31 31-31 31-31-31Z" />
    </g>
  </>,
  frost: <>
    <path className="koi-vfx__trail" d="M227 326L698 216 791 239 705 262Z M682 131l157 156 26 53-47-30Z M698 329l126-165 52-40-28 58Z" />
    <path className="koi-vfx__edge" d="M244 324L791 239 M691 141L856 324 M705 323L867 135" />
    <path className="koi-vfx__shards" d="M744 203l-38-48 18 48Z M815 193l47-48-17 54Z M844 248l55-10-35 29Z M765 279l-32 55 1-39Z M816 282l23 49-25-21Z" />
  </>,
  silk: <>
    <path className="koi-vfx__trail" d="M224 357Q545 64 890 196 Q572 106 224 357Z M349 135 Q635 364 918 219 Q671 398 349 135Z" />
    <path className="koi-vfx__edge" d="M224 357Q560 53 901 194 M312 126Q649 399 930 195 M425 389L887 107 M511 132L935 336 M521 337L927 145" />
    <path className="koi-vfx__filaments" d="M454 250L911 260 M591 165L838 349 M664 111L749 370 M550 306L904 281" />
  </>,
  speed: <>
    <path className="koi-vfx__trail" d="M222 341Q502 193 882 143 Q658 203 222 341Z M270 391Q582 248 931 206 Q681 257 270 391Z M342 427Q644 301 948 268 Q752 301 342 427Z" />
    <path className="koi-vfx__edge" d="M222 341Q543 164 882 143 M270 391Q565 233 931 206 M342 427Q627 275 948 268" />
  </>,
  hannya: <>
    <path className="koi-vfx__flame" d="M180 370Q561 414 810 119L801 171 869 98 845 172 903 140Q828 341 570 399 Q349 458 180 370Z" />
    <path className="koi-vfx__trail" d="M154 390Q633 499 903 140 Q830 374 561 426 Q327 470 154 390Z" />
    <path className="koi-vfx__edge" d="M163 394Q615 509 903 140 M414 394Q738 344 865 174" />
  </>,
};

const SPARKS = [[-77, -62], [-38, -89], [19, -76], [55, -60], [91, -32], [84, 6],
  [72, 48], [39, 76], [-5, 61], [-50, 48], [-91, 22], [-69, -17]];

export default function CombatVfxLayer({ impact }: { impact: CombatImpact }) {
  const { card, labels } = impact;
  const cutIn = card && (card.effectiveStars === 2 || card.kind === 'ritual');
  const broke = card?.willBreakShield || labels.includes('破防!');
  const number = card ? card.enemyHpLoss > 0 ? '−' + card.enemyHpLoss : null :
    labels.find(label => label.startsWith('−'));
  const effects = labels.filter(label => label !== number && label !== '破防!');
  return <div className="koi-combat-vfx" data-school={card?.emblem} data-heavy={impactSeverity(impact) === 'heavy'}>
    <svg className="koi-vfx__slash" viewBox="0 0 1000 500" preserveAspectRatio="none" aria-hidden="true">
      {card && <g className="koi-vfx__school">{ARCS[card.emblem]}</g>}
      <g className="koi-vfx__sparks" transform="translate(785 241)">
        <circle r="54" />
        {SPARKS.map(([x, y]) => <path key={x} d={`M${x * .2} ${y * .2}L${x} ${y}`} />)}
      </g>
    </svg>
    {cutIn && <div className="koi-vfx__cutin" aria-hidden="true">
      <div className="koi-vfx__cutin-art"><CombatPortrait heroId={card.heroId} /></div>
      <strong>{card.name}</strong>
    </div>}
    <div className="koi-vfx__readout" role="status" data-weak={card?.isWeaknessHit} data-boosted={card?.damageDelta === 'boosted'}>
      {number && <strong className="koi-vfx__number">{number}</strong>}
      {broke && <b className="koi-vfx__break">破防! <span>BREAK!</span></b>}
      {effects.length > 0 && <small>{effects.join(' · ')}</small>}
    </div>
  </div>;
}
