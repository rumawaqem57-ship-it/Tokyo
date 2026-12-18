import { useEffect, useState } from 'react';
import { CG_ITEMS, type CgItem } from '../cgAssets';

interface Props {
  onClose: () => void;
}

/** CG 回忆：角色 CG 收藏册。 */
export default function GalleryPanel({ onClose }: Props) {
  const [preview, setPreview] = useState<CgItem | null>(null);
  const entries = CG_ITEMS;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (preview) setPreview(null);
      else onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [preview, onClose]);

  return (
    <div className="koi-modal koi-gallery" onClick={onClose}>
      <section className="koi-panel koi-gallery__card" onClick={event => event.stopPropagation()}>
        <header className="koi-panel__head">
          <div className="koi-panel__title">
            <span className="koi-panel__idx">04</span>
            <h2>CG 回忆</h2>
            <span className="koi-panel__sub">
              {entries.length > 0 ? `共 ${entries.length} 张 · 点击放大` : '尚未导入角色 CG'}
            </span>
          </div>
          <button type="button" className="koi-panel__close" aria-label="关闭 CG 回忆" onClick={onClose}>
            ×
          </button>
        </header>

        {entries.length === 0 ? (
          <div className="koi-gallery__empty">
            <span className="koi-gallery__empty-mark" aria-hidden>
              ◇
            </span>
            <b>这里还空着</b>
            <p>导入角色 CG 后，它们会按网格陈列在这里。</p>
          </div>
        ) : (
          <div className="koi-gallery__grid">
            {entries.map(entry => (
              <button
                key={entry.id}
                type="button"
                className="koi-gallery__cell"
                onClick={() => setPreview(entry)}
              >
                <img className="koi-gallery__thumb" src={entry.url} alt={entry.title} loading="lazy" />
                <span className="koi-gallery__meta">
                  <b>{entry.title}</b>
                  {entry.caption ? <i>{entry.caption}</i> : null}
                </span>
              </button>
            ))}
          </div>
        )}

        <footer className="koi-panel__foot">
          <span className="koi-gallery__hint">{entries.length > 0 ? '点击缩略图查看大图' : '待导入'}</span>
          <button type="button" className="koi-btn koi-btn--primary" onClick={onClose}>
            返回
          </button>
        </footer>
      </section>

      {preview && (
        <div className="koi-gallery__lightbox" onClick={() => setPreview(null)}>
          <button
            type="button"
            className="koi-gallery__lb-close"
            aria-label="关闭大图预览"
            onClick={event => {
              event.stopPropagation();
              setPreview(null);
            }}
          >
            ×
          </button>
          <img src={preview.url} alt={preview.title} />
          <span className="koi-gallery__caption">
            {preview.title}
            {preview.caption ? ` · ${preview.caption}` : ''} · 点击任意处返回
          </span>
        </div>
      )}
    </div>
  );
}
