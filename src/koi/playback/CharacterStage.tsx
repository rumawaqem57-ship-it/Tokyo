import type { CharacterMeta } from './characters';

export interface CastMember {
  meta: CharacterMeta;
  emotion: string;
  active: boolean;
  pos: 'left' | 'center' | 'right';
}

interface Props {
  cast: CastMember[];
}

/** 立绘舞台：最多 3 人同屏；发言者亮，在场未发言者压暗。 */
export default function CharacterStage({ cast }: Props) {
  return (
    <div className="koi-stage" aria-hidden={cast.length === 0}>
      {cast.map(member => (
        <div
          key={member.meta.name}
          className={`koi-char koi-char--${member.pos} ${member.active ? 'is-active' : 'is-idle'}`}
        >
          {/* 名牌放在立绘上方，避免被底部对话框压住 */}
          <div className="koi-char__plate">
            <span className="koi-char__name">{member.meta.name}</span>
            <span className="koi-char__role">
              {member.meta.role} · {member.emotion}
            </span>
          </div>
          <div
            className="koi-char__body"
            style={{
              background: `linear-gradient(180deg, ${member.meta.color}33 0%, ${member.meta.color}b3 55%, ${member.meta.color}dd 100%)`,
            }}
          >
            <span className="koi-char__initial">{member.meta.initial}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
