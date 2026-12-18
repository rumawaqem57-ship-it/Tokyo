import type { ChapterSave } from '../saves';
import { resolvePlayerMacro } from '../playerName';

interface Props {
  saves: ChapterSave[];
  currentFloorId: number | null;
  playerName?: string;
  onRestore: (save: ChapterSave) => void;
  onClear: () => void;
  onClose: () => void;
}

function formatTime(value: number): string {
  try {
    return new Date(value).toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

/** 章节回看：自动存档列表，点一条回到对应楼层与句子。 */
export default function ChapterPanel({ saves, currentFloorId, playerName, onRestore, onClear, onClose }: Props) {
  return (
    <div className="koi-modal koi-chapters" onClick={onClose}>
      <section className="koi-panel koi-chapters__panel" onClick={event => event.stopPropagation()}>
        <header className="koi-panel__head">
          <div className="koi-panel__title">
            <span className="koi-panel__idx">03</span>
            <h2>章节回看</h2>
            <span className="koi-panel__sub">自动记录每层最新进度</span>
          </div>
          <button type="button" className="koi-panel__close" aria-label="关闭章节回看" onClick={onClose}>
            ×
          </button>
        </header>

        <div className="koi-chapters__list">
          {saves.length === 0 ? (
            <p className="koi-chapters__empty">还没有自动存档。播放一段剧情后，这里会自动记录每一层。</p>
          ) : (
            saves.map(save => {
              const active = save.floorId != null && save.floorId === currentFloorId;
              return (
                <button
                  key={save.id}
                  type="button"
                  className={`koi-chapters__item ${active ? 'is-active' : ''}`}
                  onClick={() => onRestore(save)}
                >
                  <span className="koi-chapters__num">
                    {save.floorId != null ? `#${save.floorId}` : '—'}
                  </span>
                  <span className="koi-chapters__meta">
                    <b>{save.preview ? resolvePlayerMacro(save.preview, playerName) : '（无预览）'}</b>
                    <i>
                      {formatTime(save.at)} · 第 {save.index + 1} 句
                      {active ? ' · 当前' : ''}
                    </i>
                  </span>
                  <span className="koi-chapters__go">回到这里</span>
                </button>
              );
            })
          )}
        </div>

        <footer className="koi-panel__foot">
          <button type="button" className="koi-btn koi-btn--ghost" onClick={onClear}>
            清空记录
          </button>
          <button type="button" className="koi-btn koi-btn--primary" onClick={onClose}>
            返回游戏
          </button>
        </footer>
      </section>
    </div>
  );
}
