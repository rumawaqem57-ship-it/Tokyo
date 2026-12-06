import { useState } from 'react';
import { readPlayerName } from '../playerName';

interface Props {
  onConfirm: (name: string) => void;
  onBack: () => void;
}

/** 开局名字弹窗：填写酒馆里的玩家名，用于匹配场景与变量。 */
export default function PlayerNameModal({ onConfirm, onBack }: Props) {
  const [value, setValue] = useState(() => readPlayerName());
  const name = value.trim();
  const valid = name.length > 0 && name.length <= 24;

  const submit = () => {
    if (!valid) return;
    onConfirm(name);
  };

  return (
    <main className="koi-name" onClick={event => event.stopPropagation()}>
      <section className="koi-panel koi-name__panel">
        <header className="koi-panel__head">
          <div className="koi-panel__title">
            <span className="koi-panel__idx">00</span>
            <h2>设置你的名字</h2>
          </div>
        </header>

        <div className="koi-name__body">
          <p className="koi-name__desc">
            AI 会用你的名字描写专属场景（例如「二楼○○卧室」）。输入你在酒馆中设置的名字，前端才能准确匹配对应场景与变量。
          </p>

          <input
            className="koi-name__input"
            value={value}
            maxLength={24}
            autoFocus
            placeholder="输入你在酒馆里设置的名字…"
            onChange={event => setValue(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Enter') submit();
            }}
          />
          {!name && <span className="koi-name__hint">名字不能为空</span>}
        </div>

        <footer className="koi-panel__foot">
          <button type="button" className="koi-btn koi-btn--ghost" onClick={onBack}>
            返回标题
          </button>
          <button type="button" className="koi-btn koi-btn--primary" disabled={!valid} onClick={submit}>
            确认并启程
          </button>
        </footer>
      </section>
    </main>
  );
}
