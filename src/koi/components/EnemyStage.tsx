import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { ENEMIES } from '../battle/combat-engine.generated.mjs';
import type { BattleState, TurnPreview } from '../battle/combat-engine.d.ts';
import { ENEMY_ASSETS, resolveEnemyVisual } from '../battle/enemyAssets';
import { identifyEnemy, splitCombatIntent } from '../battle/skillDeck';
import type { StatData } from '../game/mvuState';

export const ENEMY_IMPACT_MS = 480;

export interface EnemyImpact {
  id: number;
  labels: string[];
}

interface Props {
  enemy: string;
  statData: StatData;
  state: BattleState | null;
  weakness: string | null;
  highThreat: boolean;
  ready: boolean;
  committed: TurnPreview | null;
  preview: TurnPreview | null;
  impact: EnemyImpact | null;
  targeted: boolean;
}

export default function EnemyStage({ enemy, statData, state, weakness, highThreat, ready, committed, preview, impact, targeted }: Props) {
  const visual = resolveEnemyVisual(enemy);
  const recoil = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!impact || !recoil.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const hit = recoil.current.animate([
      { transform: 'none', filter: 'none', offset: 0 },
      { transform: 'translateX(11px) rotate(1deg)', filter: 'sepia(.75) saturate(3.5) hue-rotate(321deg) brightness(1.45)', offset: .12 },
      { transform: 'translateX(-7px)', filter: 'sepia(.5) saturate(2) hue-rotate(321deg)', offset: .24 },
      { transform: 'translateX(4px)', offset: .42 },
      { transform: 'none', filter: 'none', offset: .6 },
    ], { duration: ENEMY_IMPACT_MS, easing: 'ease-out' });
    return () => hit.cancel();
  }, [impact]);

  const battle = statData.战局;
  const lockStatus = statData.世界.当前委托.规则锁状态;
  const enemyId = identifyEnemy(enemy);
  const lock = state?.ruleLockActive ?? Boolean(enemyId && ENEMIES[enemyId].ruleLock && lockStatus !== '已勘破' && lockStatus !== '无需破锁');
  const { intent, tags } = splitCombatIntent(battle.下回合意图);
  const intentText = ready && intent && intent !== '非战斗状态' ? intent.replace(/^第\s*[\d一二三四五六七八九十两零]+\s*(?:回合|轮)[ ·：:\s]*/, '') : '意图待同步';
  const hp = state?.enemyHp ?? battle.敌方生命;
  const maxHp = state?.enemyMaxHp ?? battle.敌方最大生命;
  const shields = state?.enemyShield ?? battle.敌方护盾;
  const maxShield = state?.enemyMaxShield ?? Math.max(shields, enemyId ? ENEMIES[enemyId].shield : 0);
  const liveHp = Math.min(hp, committed?.projectedEnemyHp ?? hp);
  const hoverHp = Math.min(hp, preview?.projectedEnemyHp ?? liveHp);
  const liveShield = Math.max(0, shields - (committed?.totalShieldBreak ?? 0));
  const hoverShield = Math.max(0, shields - (preview?.totalShieldBreak ?? (shields - liveShield)));
  const showsHover = preview !== null;

  return (
    <section className="koi-enemy-stage" aria-label={visual.name} data-enemy-drop data-targeted={targeted}>
      <div className="koi-enemy__art">
        <div className="koi-enemy__intent" title={[intentText, ...tags].join(' · ')}>
          <span className="koi-enemy__intent-text">{intentText}</span>
          {highThreat && <b data-threat>高危</b>}
          {lock && <b>规则锁</b>}
          {!lock && lockStatus === '已勘破' && <b>已破锁</b>}
        </div>
        <div className="koi-enemy__float">
          <div className="koi-enemy__recoil" ref={recoil}>
            <EnemyPortrait key={visual.src + visual.id} visual={visual} />
          </div>
        </div>
      </div>
      <div className="koi-enemy__readout">
        <div className="koi-enemy__identity">
          <strong title={visual.traitSummary}>{visual.name}</strong>
          <span>{weakness ? '弱点 ' + weakness : '弱点未明'}</span>
        </div>
        {ready && maxHp > 0 ? <>
          <div className="koi-enemy__hp" role="meter" aria-label="敌方生命" aria-valuemin={0} aria-valuemax={maxHp}
            aria-valuenow={liveHp} aria-valuetext={`${liveHp} / ${maxHp}${showsHover ? `，预计 ${hoverHp}` : ''}`}>
            <div className="koi-enemy__hp-track" style={{
              '--hp-base': `${hp / maxHp * 100}%`, '--hp-live': `${liveHp / maxHp * 100}%`,
              '--hp-hover': `${hoverHp / maxHp * 100}%`,
            } as CSSProperties}><i /><i /><i /></div>
            <b>{liveHp}/{maxHp}{showsHover && hoverHp !== liveHp && <em> → {hoverHp}</em>}</b>
          </div>
          {maxShield > 0 && <div className="koi-enemy__shield" aria-label={`护盾 ${liveShield} / ${maxShield}${showsHover ? `，预计 ${hoverShield}` : ''}`}>
            <span>{liveShield === 0 ? '破防' : '护盾'}</span>
            {Array.from({ length: Math.min(6, maxShield) }, (_, index) => (
              <i key={index} aria-hidden data-pip={index >= shields ? 'empty' : index >= liveShield ? 'struck' : index >= hoverShield ? 'preview' : 'full'} />
            ))}
            {maxShield > 6 && <b>{liveShield}/{maxShield}{showsHover && hoverShield !== liveShield ? ' → ' + hoverShield : ''}</b>}
          </div>}
        </> : <small>生命待同步</small>}
      </div>
      {impact && <div key={impact.id} className="koi-enemy__impact" role="status">
        {impact.labels.map(label => <span key={label}>{label}</span>)}
      </div>}
    </section>
  );
}

const ENEMY_CDN_MIRRORS = [
  'https://cdn.jsdelivr.net/',
  'https://fastly.jsdelivr.net/',
  'https://testingcf.jsdelivr.net/',
] as const;

function expandEnemyMirrors(urls: string[]): string[] {
  const out: string[] = [];
  for (const url of urls) {
    if (!url) continue;
    if (!out.includes(url)) out.push(url);
    const matched = ENEMY_CDN_MIRRORS.find(origin => url.startsWith(origin));
    if (matched) {
      const rest = url.slice(matched.length);
      for (const mirror of ENEMY_CDN_MIRRORS) {
        const candidate = mirror + rest;
        if (!out.includes(candidate)) out.push(candidate);
      }
    }
  }
  return out;
}

function EnemyPortrait({ visual }: { visual: ReturnType<typeof resolveEnemyVisual> }) {
  const sources = expandEnemyMirrors(
    visual.id && visual.id !== 'street'
      ? [visual.src, ENEMY_ASSETS.street]
      : [visual.src],
  );
  const [source, setSource] = useState(0);
  const [ready, setReady] = useState(false);
  const src = sources[source];
  const mist = !visual.id || (Boolean(src?.endsWith('/street.webp')) && visual.id !== 'street');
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
