import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { ENEMIES } from '../battle/combat-engine.generated.mjs';
import type { BattleState, TurnPreview } from '../battle/combat-engine.d.ts';
import { ENEMY_ASSETS, resolveEnemyVisual } from '../battle/enemyAssets';
import { identifyEnemy, splitCombatIntent } from '../battle/skillDeck';
import type { StatData } from '../game/mvuState';
import Live2DSprite from './Live2DSprite';

interface Props {
  enemy: string;
  statData: StatData;
  state: BattleState | null;
  weakness: string | null;
  highThreat: boolean;
  ready: boolean;
  committed: TurnPreview | null;
  preview: TurnPreview | null;
  targeted: boolean;
  impulseKey?: number;
}

interface StatusBadge {
  text: string;
  tone: 'frost' | 'warn' | 'debuff' | 'boss' | 'neutral';
  title: string;
}

function collectMonsterStatuses(state: BattleState | null): StatusBadge[] {
  if (!state) return [];
  const badges: StatusBadge[] = [];
  if (state.phase === 2) {
    badges.push({ text: '二阶段·狂暴', tone: 'boss', title: '血量跌破半血进入二阶段：敌我攻势同步升级' });
  }
  if (state.shadowShell > 0) {
    badges.push({ text: `影壳 ×${state.shadowShell}`, tone: 'warn', title: '单段攻击最多只削 1 层影壳且伤害减半；多段/寒霜/丝缚可快速撕碎' });
  }
  if (state.deviceHp > 0) {
    const label = state.deviceMode === 'lock' ? '封妖铁索' : '引浊钉桩';
    badges.push({ text: `${label} ×${state.deviceHp}`, tone: 'warn', title: '器械在场会封牌或增蚀；用破械或削盾拆毁可令猎手失衡' });
  }
  if (state.flowerMist && state.ruleLockActive) {
    badges.push({ text: '花雾', tone: 'warn', title: '本轮仅出 0～1 张牌时，下轮灵力 -3' });
  }
  if (state.withered) {
    badges.push({ text: '凋萎·永易伤', tone: 'debuff', title: '规则锁已破：花灵永久易伤且无法再补盾' });
  }
  if (state.charged) {
    badges.push({ text: '蓄力倒计时', tone: 'boss', title: '削盾 ≥ 2 或触发温绫丝阵可打断蓄力并令其眩晕' });
  }
  if (state.stunnedUntil >= state.turn) {
    badges.push({ text: '已打断', tone: 'debuff', title: '本轮行动已被打断' });
  }
  if (state.mimicTag) {
    badges.push({
      text: state.mimicTag === 'shield' ? '拟态·回盾' : '拟态·侵蚀',
      tone: 'warn',
      title: '镜廊替身复制了上一张高费牌特性',
    });
  }
  if (state.frozenUntil >= state.turn || state.frozenBurst) {
    badges.push({ text: '冻结', tone: 'frost', title: '本轮敌伤减半，下一次碎冰引爆伤害大幅提升' });
  } else if (state.frost > 0) {
    badges.push({ text: `寒霜 ×${state.frost}`, tone: 'frost', title: '叠满 5 层触发冻结，破防或碎冰时每层造成固定伤害' });
  }
  if (state.exposedUntil >= state.turn) {
    badges.push({ text: '易伤 +50%', tone: 'debuff', title: '持续期间受到伤害提高 50%' });
  }
  if (state.threadUntil >= state.turn) {
    badges.push({ text: '悬丝', tone: 'debuff', title: '我方后续攻击额外削 1 层护盾' });
  }
  return badges;
}

export default function EnemyStage({ enemy, statData, state, weakness, highThreat, ready, committed, preview, targeted, impulseKey }: Props) {
  const visual = resolveEnemyVisual(enemy);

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
  const statuses = useMemo(() => collectMonsterStatuses(state), [state]);

  return (
    <section className="koi-enemy-stage" aria-label={visual.name} data-enemy-drop data-targeted={targeted}
      data-phase={state?.phase ?? 1}>
      <div className="koi-enemy__art">
        <div className="koi-enemy__intent" title={[intentText, ...tags].join(' · ')}>
          <span className="koi-enemy__intent-text">{intentText}</span>
          {highThreat && <b data-threat>高危</b>}
          {lock && <b>规则锁</b>}
          {!lock && lockStatus === '已勘破' && <b>已破锁</b>}
        </div>
        <div className="koi-enemy__float">
          <div className="koi-enemy__recoil">
            <EnemyPortrait key={visual.src + visual.id} visual={visual} impulseKey={impulseKey} />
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
          {statuses.length > 0 && (
            <div className="koi-enemy__statuses" aria-label="敌方机制与状态">
              {statuses.map(badge => (
                <span key={badge.text} className="koi-enemy__status" data-tone={badge.tone} title={badge.title}>
                  {badge.text}
                </span>
              ))}
            </div>
          )}
        </> : <small>生命待同步</small>}
      </div>
    </section>
  );
}

const ENEMY_CDN_MIRRORS = [
  'https://testingcf.jsdelivr.net/',
  'https://fastly.jsdelivr.net/',
  'https://cdn.jsdelivr.net/',
] as const;

function expandEnemyMirrors(urls: string[]): string[] {
  const out: string[] = [];
  for (const url of urls) {
    if (!url) continue;
    const matched = ENEMY_CDN_MIRRORS.find(origin => url.startsWith(origin));
    if (matched) {
      const rest = url.slice(matched.length);
      for (const mirror of ENEMY_CDN_MIRRORS) {
        const candidate = mirror + rest;
        if (!out.includes(candidate)) out.push(candidate);
      }
      continue;
    }
    if (!out.includes(url)) out.push(url);
  }
  return out;
}

function EnemyPortrait({ visual, impulseKey }: { visual: ReturnType<typeof resolveEnemyVisual>; impulseKey?: number }) {
  const sources = useMemo(
    () => expandEnemyMirrors(visual.id && visual.id !== 'street' ? [visual.src, ENEMY_ASSETS.street] : [visual.src]),
    [visual.id, visual.src],
  );
  const [source, setSource] = useState(0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setSource(0);
    setReady(false);
  }, [sources]);

  const src = sources[source];
  const mist = !visual.id || (Boolean(src?.endsWith('/street.webp')) && visual.id !== 'street');
  return (
    <div className="koi-enemy__portrait" role="img" aria-label={visual.name} data-ready={ready} data-mist={mist}>
      <span className="koi-enemy__silhouette" aria-hidden />
      {src && (
        <Live2DSprite
          key={src}
          src={src}
          mode="vn-front"
          active
          impulseKey={impulseKey ? `enemy:${impulseKey}` : visual.id ?? 'enemy'}
          featherBottom={0}
          alignX={0.5}
          scale={1}
          onReady={() => setReady(true)}
          onError={() => {
            setReady(false);
            setSource(current => (current === source ? current + 1 : current));
          }}
        />
      )}
    </div>
  );
}
