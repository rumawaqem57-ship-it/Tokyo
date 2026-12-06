import { useMemo, useState, type CSSProperties } from 'react';
import { ARCHIVE_MEMBERS, bondRank } from '../archiveData';

interface Props {
  onClose: () => void;
}

/** 角色档案：现代构成主义两栏/三栏工作台布局，去除多余英文装饰。 */
export default function CharacterArchive({ onClose }: Props) {
  const [selectedId, setSelectedId] = useState(ARCHIVE_MEMBERS[0].id);
  const member = useMemo(
    () => ARCHIVE_MEMBERS.find(item => item.id === selectedId) ?? ARCHIVE_MEMBERS[0],
    [selectedId],
  );
  const bond = bondRank(member.favor);
  const rankCn = bond.rank.split(' · ')[0];
  const accentStyle = { '--arc-accent': member.color } as CSSProperties;

  return (
    <div className="koi-modal koi-arc" onClick={onClose}>
      <section className="koi-panel koi-arc__panel" onClick={event => event.stopPropagation()} style={accentStyle}>
        <header className="koi-panel__head">
          <div className="koi-panel__title">
            <span className="koi-panel__idx">04</span>
            <h2>人物档案</h2>
          </div>
          <button type="button" className="koi-panel__close" aria-label="关闭角色档案" onClick={onClose}>
            ×
          </button>
        </header>

        <div className="koi-arc__body">
          <aside className="koi-arc__roster">
            <div className="koi-arc__list" role="listbox" aria-label="人物名册">
              {ARCHIVE_MEMBERS.map(item => {
                const active = item.id === member.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    className={`koi-arc__item ${active ? 'is-active' : ''}`}
                    onClick={() => setSelectedId(item.id)}
                  >
                    <span className="koi-arc__avatar" style={{ background: item.color }}>
                      {item.initial}
                    </span>
                    <span className="koi-arc__item-meta">
                      <b>{item.name}</b>
                      <i>{item.title.split(' · ')[0]} · 好感 {item.favor}</i>
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>

          <div className="koi-arc__art">
            <div className="koi-arc__sigil" aria-hidden>
              {member.initial}
            </div>
            <p className="koi-arc__art-note">立绘待接入</p>
          </div>

          <article className="koi-arc__info">
            <div className="koi-arc__name-row">
              <h3>{member.name}</h3>
              <span className="koi-arc__title">{member.title}</span>
            </div>

            <div className="koi-arc__bond">
              <div className="koi-arc__bond-top">
                <span>羁绊等级 · {rankCn}</span>
                <b>{member.favor}%</b>
              </div>
              <div className="koi-arc__favor-bar" aria-label={`好感 ${member.favor}%`}>
                <i style={{ width: `${member.favor}%` }} />
              </div>
            </div>

            <div className="koi-arc__meta">
              <div>
                <span>性别</span>
                <b>{member.gender}</b>
              </div>
              <div>
                <span>年龄</span>
                <b>{member.age}</b>
              </div>
              <div>
                <span>生日</span>
                <b>{member.birthday}</b>
              </div>
              <div>
                <span>偏好</span>
                <b>{member.hobby}</b>
              </div>
            </div>

            <p className="koi-arc__bio">{member.desc}</p>

            <div className="koi-arc__tags">
              {member.tags.map(tag => (
                <span key={tag}>#{tag}</span>
              ))}
            </div>
          </article>
        </div>

        <footer className="koi-panel__foot">
          <span className="koi-arc__foot-note">共 {ARCHIVE_MEMBERS.length} 名角色</span>
          <button type="button" className="koi-btn koi-btn--primary" onClick={onClose}>
            返回游戏
          </button>
        </footer>
      </section>
    </div>
  );
}
