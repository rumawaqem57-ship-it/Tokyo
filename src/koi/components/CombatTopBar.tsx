import { ENEMIES } from '../battle/combat-engine.generated.mjs';
import type { BattleState } from '../battle/combat-engine.d.ts';
import { identifyEnemy, splitCombatIntent } from '../battle/skillDeck';
import type { StatData } from '../game/mvuState';

interface Props {
  statData: StatData;
  state: BattleState | null;
  enemyName: string;
  weakness: string | null;
  highThreat: boolean;
  ready: boolean;
}

export default function CombatTopBar({ statData, state, enemyName, weakness, highThreat, ready }: Props) {
  const battle = statData.战局;
  const quest = statData.世界.当前委托;
  const enemyId = identifyEnemy(enemyName);
  const shields = battle.敌方护盾;
  const shieldMax = state?.enemyMaxShield ?? Math.max(shields, enemyId ? ENEMIES[enemyId].shield : 0);
  const lock = state?.ruleLockActive ?? Boolean(enemyId && ENEMIES[enemyId].ruleLock &&
    quest.规则锁状态 !== '已勘破' && quest.规则锁状态 !== '无需破锁');
  const lockBadge = lock ? '锁' : shields === 0 && shieldMax > 0 ? '已破防' :
    quest.规则锁状态 === '已勘破' ? '已破锁' : null;
  const { intent, tags } = splitCombatIntent(battle.下回合意图);
  const maxHp = battle.敌方最大生命;
  const hp = battle.敌方生命;

  return (
    <section className="koi-combat-top" aria-label="战况" onClick={event => event.stopPropagation()}>
      <div className="koi-combat-top__enemy">
        <span className="koi-combat-top__flag" data-threat={highThreat}>{highThreat ? '高危' : '战斗'}</span>
        <strong>{enemyName}</strong>
        {state && <span className="koi-combat-top__round">第 {state.turn} 轮</span>}
      </div>
      <div className="koi-combat-top__meters">
        {ready && maxHp > 0 ? (
          <div className="koi-combat-top__hp">
            <progress max={maxHp} value={hp} aria-label={enemyName + '生命'} />
            <b>{hp} / {maxHp}</b>
          </div>
        ) : <span className="koi-combat-top__muted">生命待同步</span>}
        {ready && shieldMax > 0 && (
          <div className="koi-combat-top__shield">
            <span className="koi-combat-top__pips" aria-label={'护盾 ' + shields + ' / ' + shieldMax}>
              {Array.from({ length: Math.min(6, shieldMax) }, (_, index) => (
                <i key={index} data-full={index < shields} aria-hidden />
              ))}
              {shieldMax > 6 && <b>{shields}/{shieldMax}</b>}
            </span>
            {lockBadge && <span className="koi-combat-tag" data-lock={lock}>{lockBadge}</span>}
          </div>
        )}
      </div>
      <div className="koi-combat-top__details">
        <span className="koi-combat-top__weak">{weakness ? '弱点 ' + weakness : '弱点未明'}</span>
        <span className="koi-combat-top__intent">
          <span>下回合意图</span> {ready && intent && intent !== '非战斗状态' ? intent : '待同步'}
        </span>
        {tags.length > 0 && <div className="koi-combat-top__tags">{tags.map(tag => <span className="koi-combat-tag" key={tag}>{tag}</span>)}</div>}
      </div>
    </section>
  );
}
