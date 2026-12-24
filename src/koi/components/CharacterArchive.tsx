import { useState, type CSSProperties } from 'react';
import { ARCHIVE_MEMBERS } from '../archiveData';
import type { StatData } from '../game/mvuState';
import { Portrait } from '../playback/CharacterStage';
import type { CharacterMeta } from '../playback/characters';
import { COMBAT_RULES } from '../battle/combat-engine.generated.mjs';

interface Props {
  onClose: () => void;
  statData: StatData;
}

function resolveArchiveCgUrl(member: CharacterMeta): string {
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return `/assets/cg/archive-${member.slug}.webp`;
    }
  }
  return member.archiveCg;
}

export default function CharacterArchive({ onClose, statData }: Props) {
  const [selectedId, setSelectedId] = useState(ARCHIVE_MEMBERS[0].id);
  const [trueForm, setTrueForm] = useState(false);
  const [smTab, setSmTab] = useState<'info' | 'art'>('info');
  const [failedAvatars, setFailedAvatars] = useState<Partial<Record<string, boolean>>>({});
  const [failedCgs, setFailedCgs] = useState<Partial<Record<string, boolean>>>({});
  const member = ARCHIVE_MEMBERS.find(item => item.id === selectedId) ?? ARCHIVE_MEMBERS[0];
  const hero = statData.女主[member.id];
  const cgSrc = resolveArchiveCgUrl(member);
  const showCg = !trueForm && !failedCgs[member.id];
  const mirrorReady = hero.好感度 >= COMBAT_RULES.mirrorFavor;
  const atRomanceGate = !hero.恋情确认 && hero.好感度 >= COMBAT_RULES.romanceLockFavor;
  const favorPct = Math.min(100, Math.max(0, (hero.好感度 / COMBAT_RULES.maxFavor) * 100));
  const mirrorPct = (COMBAT_RULES.mirrorFavor / COMBAT_RULES.maxFavor) * 100;
  const lockPct = (COMBAT_RULES.romanceLockFavor / COMBAT_RULES.maxFavor) * 100;
  const accentStyle = { '--arc-accent': member.color } as CSSProperties;

  return (
    <div className="koi-modal koi-arc" onClick={event => { event.stopPropagation(); onClose(); }}>
      <section className="koi-panel koi-arc__panel" role="dialog" aria-modal="true" aria-labelledby="koi-archive-title"
        onClick={event => event.stopPropagation()} style={accentStyle}>
        <header className="koi-panel__head">
          <div className="koi-panel__title"><h2 id="koi-archive-title">人物档案</h2></div>
          <button type="button" className="koi-panel__close" aria-label="关闭角色档案" onClick={onClose}>×</button>
        </header>
        <div className="koi-arc__sm-tabs" role="tablist" aria-label="档案视图">
          <button type="button" role="tab" aria-selected={smTab === 'info'} className={smTab === 'info' ? 'is-active' : ''} onClick={() => setSmTab('info')}>档案详情</button>
          <button type="button" role="tab" aria-selected={smTab === 'art'} className={smTab === 'art' ? 'is-active' : ''} onClick={() => setSmTab('art')}>立绘赏析</button>
        </div>
        <div className="koi-arc__body" data-sm-tab={smTab}>
          <aside className="koi-arc__roster">
            <div className="koi-arc__list" role="group" aria-label="人物名册">
              {ARCHIVE_MEMBERS.map(item => (
                <button key={item.id} type="button" aria-pressed={item.id === member.id}
                  className={'koi-arc__item' + (item.id === member.id ? ' is-active' : '')}
                  onClick={() => setSelectedId(item.id)}>
                  <span className="koi-arc__avatar" style={{ background: item.color }}>
                    {!failedAvatars[item.id] ? (
                      <img src={item.avatar} alt={item.name} decoding="async"
                        onError={() => setFailedAvatars(prev => (prev[item.id] ? prev : { ...prev, [item.id]: true }))} />
                    ) : item.initial}
                  </span>
                  <span className="koi-arc__item-meta">
                    <b>{item.name}</b><i>{statData.女主[item.id].关系阶段} · {statData.女主[item.id].好感度}</i>
                  </span>
                </button>
              ))}
            </div>
          </aside>
          <div className={'koi-arc__art' + (showCg ? ' is-cg' : '')}>
            {showCg ? (
              <img
                key={member.id}
                className="koi-arc__cg-img"
                src={cgSrc}
                alt={member.name + ' 角色特写'}
                decoding="async"
                onError={() => setFailedCgs(prev => (prev[member.id] ? prev : { ...prev, [member.id]: true }))}
              />
            ) : (
              <Portrait key={member.id} meta={member} trueForm={trueForm} />
            )}
            <div className="koi-arc__form-toggle" role="group" aria-label="立绘形态">
              <button type="button" className={!trueForm ? 'is-active' : ''} onClick={() => setTrueForm(false)}>日常</button>
              <button type="button" className={trueForm ? 'is-active' : ''} onClick={() => setTrueForm(true)}>真身</button>
            </div>
          </div>
          <article className="koi-arc__info">
            <div className="koi-arc__name-row">
              <h3>{member.name}</h3><span className="koi-arc__title">{member.identity} · {member.age} 岁</span>
            </div>
            <p className="koi-arc__bio">{member.desc}</p>
            <div className="koi-arc__bond">
              <div className="koi-arc__bond-top">
                <span className="koi-arc__bond-stage">
                  {hero.关系阶段}
                  {atRomanceGate ? <em>待确认恋情</em> : null}
                </span>
                <div className="koi-arc__bond-right">
                  <span className={'koi-arc__bond-tag' + (mirrorReady ? ' is-ready' : '')}>
                    {mirrorReady ? '真名明镜 · 已启' : `${COMBAT_RULES.mirrorFavor} 启明镜`}
                  </span>
                  <b>好感 {hero.好感度} / {COMBAT_RULES.maxFavor}</b>
                </div>
              </div>
              <div
                className={'koi-arc__favor-bar' + (hero.恋情确认 ? ' is-unlocked' : ' is-locked')}
                role="meter"
                aria-label="好感度"
                aria-valuenow={hero.好感度}
                aria-valuemin={0}
                aria-valuemax={COMBAT_RULES.maxFavor}
              >
                <i style={{ width: `${favorPct}%` }} />
                <span className="koi-arc__favor-tick" style={{ left: `${mirrorPct}%` }} title="120 解锁真名明镜" />
                <span className="koi-arc__favor-tick is-gate" style={{ left: `${lockPct}%` }} title="200 恋情确认上限" />
              </div>
              <div className="koi-arc__favor-scale" aria-hidden="true">
                <span>0</span>
                <span className="is-mid" style={{ left: `${mirrorPct}%` }}>120 明镜</span>
                <span className="is-mid" style={{ left: `${lockPct}%` }}>{hero.恋情确认 ? '200 恋人' : '200 恋情锁'}</span>
                <span>300</span>
              </div>
            </div>
            <div className="koi-arc__meta">
              <div><span>流派</span><b>{member.style}</b></div>
              <div><span>弱点属性</span><b>{member.weakness}</b></div>
              <div><span>侵蚀度</span><b>{hero.侵蚀度} / {COMBAT_RULES.criticalErosion}</b></div>
              <div><span>激情</span><b>{hero.激情} / {COMBAT_RULES.maxPassion}</b></div>
            </div>
            <dl className="koi-arc__runtime">
              <div><dt>当前状态</dt><dd>{hero.当前状态}</dd></div>
              <div><dt>共鸣战技</dt><dd>{hero.共鸣战技}</dd></div>
            </dl>
          </article>
        </div>
        <footer className="koi-panel__foot">
          <span className="koi-arc__foot-note">共 {ARCHIVE_MEMBERS.length} 名角色</span>
          <button type="button" className="koi-btn koi-btn--ghost" onClick={onClose}>返回游戏</button>
        </footer>
      </section>
    </div>
  );
}
