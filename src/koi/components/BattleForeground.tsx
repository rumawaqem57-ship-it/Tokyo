import { useState, type CSSProperties } from 'react';
import { COMBAT_RULES as RULES } from '../battle/combat-engine.generated.mjs';
import type { BattleState } from '../battle/combat-engine.d.ts';
import type { StatData } from '../game/mvuState';
import { HEROINES, portraitFor, type HeroId } from '../playback/characters';

const MIRRORS = ['cdn', 'fastly', 'testingcf'];

export function CombatPortrait({ heroId, backView = false }: { heroId: HeroId; backView?: boolean }) {
  const hero = HEROINES[heroId];
  const primary = portraitFor(hero, undefined, { trueForm: true, backView });
  const fallbacks = backView ? [hero.truePortrait] : [hero.portrait];
  const sources = [primary, ...fallbacks].flatMap(url => MIRRORS.map(mirror =>
    url.replace('://cdn.jsdelivr.net/', `://${mirror}.jsdelivr.net/`)));
  const [index, setIndex] = useState(0);
  const [loadedSrc, setLoadedSrc] = useState<string>();
  const src = sources[index];
  return src ? <img key={src} src={src} alt="" decoding="async" draggable={false}
    data-ready={src === loadedSrc} onLoad={() => setLoadedSrc(src)}
    onError={() => setIndex(current => current === index ? current + 1 : current)} /> :
    <span className="koi-battle-portrait__initial" aria-hidden>{hero.initial}</span>;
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
  onSelect: (heroId: HeroId) => void;
}

export default function BattleForeground({ party, active, state, statData, onSelect }: Props) {
  const hp = state?.hp ?? statData.守境者.体力;
  return <>
    <div className="koi-party-strip" aria-label="在场搭档">
      <div className="koi-party-strip__hp">
        <b>体 {hp}/{RULES.maxHp}</b>
        <progress aria-label="队伍体力" max={RULES.maxHp} value={hp} />
      </div>
      <div className="koi-party-strip__roster">
        {party.map(heroId => {
          const hero = HEROINES[heroId];
          const erosion = state?.erosionByHero[heroId] ?? statData.女主[heroId].侵蚀度;
          const passion = state?.passionByHero[heroId] ?? statData.女主[heroId].激情;
          return <div className="koi-party-strip__member" key={heroId} style={{ '--hero-accent': hero.color } as CSSProperties}>
            <button type="button" aria-label={heroId} aria-pressed={active === heroId}
              title={`${heroId} · 侵蚀 ${erosion}% · 激情 ${passion}/${RULES.maxPassion}`}
              className="koi-party-strip__avatar" onClick={() => onSelect(heroId)}>
              <CombatPortrait heroId={heroId} />
            </button>
            <progress className="koi-party-strip__erosion" aria-label={heroId + '侵蚀度'}
              data-critical={erosion >= RULES.erosionWarning} max={RULES.criticalErosion} value={erosion} />
            <PassionPips value={passion} />
          </div>;
        })}
      </div>
    </div>
    {active && <div className="koi-battle-hero" data-hero={active} role="img" aria-label={active + ' · 前锋'}>
      <div className="koi-battle-hero__lunge">
        <div key={active} className="koi-battle-hero__slide">
          <CombatPortrait heroId={active} backView />
        </div>
      </div>
    </div>}
  </>;
}
