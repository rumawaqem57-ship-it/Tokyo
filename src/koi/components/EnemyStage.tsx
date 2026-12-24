import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ENEMIES } from '../battle/combat-engine.generated.mjs';
import type { BattleState, TurnPreview } from '../battle/combat-engine.d.ts';
import { ENEMY_ASSETS, resolveEnemyVisual } from '../battle/enemyAssets';
import { identifyEnemy, splitCombatIntent } from '../battle/skillDeck';
import { getCachedSprite } from '../battle/spritePreloader';
import type { StatData } from '../game/mvuState';
import Live2DSprite, { type Live2DSpriteProps } from './Live2DSprite';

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
  aimedSwift?: boolean;
  liveActionCount?: number;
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

export default function EnemyStage({ enemy, statData, state, weakness, highThreat, ready, committed, preview, targeted, aimedSwift, liveActionCount, impulseKey }: Props) {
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
  const actionMax = state?.enemyActionMax ?? (enemyId ? ENEMIES[enemyId].actionMax : 4);
  const actionNow = liveActionCount ?? state?.enemyActionCount ?? actionMax;
  const previewBreaks = Boolean(preview?.willBreakShield);
  const nextCount = showsHover && !aimedSwift ? Math.max(0, actionNow - 1) : actionNow;
  const willTriggerEnemy = showsHover && !aimedSwift && !previewBreaks && actionNow <= 1;
  const clockHint = !showsHover
    ? (actionNow <= 1 ? '再出非迅速牌触发' : `还剩 ${actionNow} 步`)
    : aimedSwift
      ? '迅速·不推条'
      : previewBreaks
        ? '破防打断'
        : willTriggerEnemy
          ? '→ 0 触发反击!'
          : `→ ${nextCount}`;
  const statuses = useMemo(() => collectMonsterStatuses(state), [state]);
  const [trailHp, setTrailHp] = useState(liveHp);
  const [shieldHitKey, setShieldHitKey] = useState(0);
  const prevShieldRef = useRef(liveShield);

  useEffect(() => {
    if (liveHp >= trailHp) {
      setTrailHp(liveHp);
      return;
    }
    const timer = window.setTimeout(() => setTrailHp(liveHp), 280);
    return () => window.clearTimeout(timer);
  }, [liveHp, trailHp]);

  useEffect(() => {
    if (liveShield < prevShieldRef.current) setShieldHitKey(k => k + 1);
    prevShieldRef.current = liveShield;
  }, [liveShield]);

  return (
    <section className="koi-enemy-stage" data-tutorial-target="combat-enemy" aria-label={visual.name} data-enemy-drop data-targeted={targeted}
      data-phase={state?.phase ?? 1}>
      <div className="koi-enemy__art">
        <div className="koi-enemy__intent" title={[intentText, ...tags].join(' · ')}>
          {ready && state && (
            <span
              className="koi-enemy__clock"
              data-urgent={actionNow <= 1 || willTriggerEnemy || undefined}
              data-swift={showsHover && aimedSwift || undefined}
              data-break={showsHover && previewBreaks || undefined}
              title={`敌方行动计数 ${actionNow}/${actionMax}：每打出 1 张非迅速牌 -1，归零立即发动意图（迅速牌不扣减；破防可打断）`}
            >
              <b>{actionNow}</b>
              <small>{clockHint}</small>
            </span>
          )}
          <span className="koi-enemy__intent-text">{intentText}</span>
          {highThreat && <b data-threat>高危</b>}
          {lock && <b>规则锁</b>}
          {!lock && lockStatus === '已勘破' && <b>已破锁</b>}
        </div>
        <div className="koi-enemy__float" style={visual.id === 'platform' ? { animationName: 'none' } : undefined}>
          <div className="koi-enemy__recoil">
            <EnemyPortrait
              visual={visual}
              impulseKey={impulseKey}
              hitKey={impulseKey}
              aiming={targeted}
              enemyFx={visual.id ?? 'none'}
            />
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
              '--hp-base': `${Math.max(hp, trailHp) / maxHp * 100}%`, '--hp-trail': `${trailHp / maxHp * 100}%`,
              '--hp-live': `${liveHp / maxHp * 100}%`, '--hp-hover': `${hoverHp / maxHp * 100}%`,
            } as CSSProperties}><i /><i className="koi-enemy__hp-trail" /><i /><i /></div>
            <b>{liveHp}/{maxHp}{showsHover && hoverHp !== liveHp && <em> → {hoverHp}</em>}</b>
          </div>
          {maxShield > 0 && <div key={shieldHitKey} className="koi-enemy__shield" data-hit={shieldHitKey > 0 || undefined} aria-label={`护盾 ${liveShield} / ${maxShield}${showsHover ? `，预计 ${hoverShield}` : ''}`}>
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

function EnemyPortrait({ visual, impulseKey, aiming, hitKey, enemyFx }: {
  visual: ReturnType<typeof resolveEnemyVisual>;
  impulseKey?: number;
} & Pick<Live2DSpriteProps, 'aiming' | 'hitKey' | 'enemyFx'>) {
  const [attempt, setAttempt] = useState({ primary: visual.src, index: 0 });
  const [ready, setReady] = useState(() => Boolean(getCachedSprite(visual.src)));
  const index = attempt.primary === visual.src ? attempt.index : 0;
  const hasFallback = visual.src !== ENEMY_ASSETS.street;
  const src = index === 0 ? visual.src : index === 1 && hasFallback ? ENEMY_ASSETS.street : undefined;
  const mist = !visual.id || (index === 1 && hasFallback);

  useLayoutEffect(() => {
    setAttempt({ primary: visual.src, index: 0 });
  }, [visual.src]);

  return (
    <div className="koi-enemy__portrait" role="img" aria-label={visual.name}
      data-ready={Boolean(src && (ready || getCachedSprite(src)))} data-mist={mist}>
      <span className="koi-enemy__silhouette" aria-hidden />
      {src && (
        <Live2DSprite
          src={src}
          mode="vn-front"
          active
          impulseKey={`enemy:${visual.id ?? 'unknown'}:${impulseKey ?? 0}`}
          aiming={aiming}
          hitKey={hitKey}
          enemyFx={enemyFx}
          featherBottom={0}
          alignX={0.5}
          scale={1}
          onReady={() => setReady(true)}
          onError={() => {
            if (index > 0 || !hasFallback) setReady(false);
            setAttempt({ primary: visual.src, index: index + 1 });
          }}
        />
      )}
    </div>
  );
}
