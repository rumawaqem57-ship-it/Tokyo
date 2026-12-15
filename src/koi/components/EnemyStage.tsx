import { useState } from 'react';
import type { TurnPreview } from '../battle/combat-engine.d.ts';
import { ENEMY_ASSETS, resolveEnemyVisual } from '../battle/enemyAssets';

export const ENEMY_IMPACT_MS = 480;

export interface EnemyImpact {
  id: number;
  labels: string[];
}

interface Props {
  enemy: string;
  preview: TurnPreview | null;
  impact: EnemyImpact | null;
  demo: boolean;
}

export default function EnemyStage({ enemy, preview, impact, demo }: Props) {
  const visual = resolveEnemyVisual(enemy);
  const chips = preview?.valid ? [
    preview.totalDamage > 0 && '预计 −' + preview.totalDamage + ' 伤',
    preview.totalShieldBreak > 0 && '削 ' + preview.totalShieldBreak + ' 盾',
    preview.willBreakShield && '预计破防',
    preview.willDefeatEnemy && '预计讨伐',
  ].filter(Boolean) : [];

  return (
    <section className="koi-enemy-stage" aria-label={visual.name + '立绘'} data-enemy-drop>
      <div className="koi-enemy__art">
        <div className="koi-enemy__float">
          <div className="koi-enemy__recoil" data-hit={Boolean(impact)}>
            <EnemyPortrait key={visual.src + visual.id} visual={visual} />
          </div>
        </div>
      </div>
      <div className="koi-enemy__readout">
        <p className="koi-enemy__trait">{visual.traitSummary}</p>
        {chips.length > 0 && <div className="koi-enemy__chips" role="status">
          {chips.map(chip => <span key={String(chip)}>{chip}</span>)}
        </div>}
      </div>
      {impact && <div key={impact.id} className="koi-enemy__impact" role="status">
        {impact.labels.map(label => <span key={label}>{label}</span>)}
      </div>}
    </section>
  );
}

function EnemyPortrait({ visual }: { visual: ReturnType<typeof resolveEnemyVisual> }) {
  const sources = visual.id && visual.id !== 'street'
    ? [visual.src, ENEMY_ASSETS.street]
    : [visual.src];
  const [source, setSource] = useState(0);
  const [ready, setReady] = useState(false);
  const src = sources[source];
  const mist = !visual.id || (src === ENEMY_ASSETS.street && visual.id !== 'street');
  return (
    <div className="koi-enemy__portrait" role="img" aria-label={visual.name} data-ready={ready} data-mist={mist}>
      <span className="koi-enemy__silhouette" aria-hidden />
      {src && <img key={source} alt="" src={src} decoding="async" draggable={false}
        ref={node => {
          if (node && node.complete && node.naturalWidth > 0 && !ready) setReady(true);
        }}
        onLoad={() => setReady(true)}
        onError={() => { setReady(false); setSource(source + 1); }} />}
    </div>
  );
}
