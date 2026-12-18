import { useEffect, useRef, useState } from 'react';
import {
  SLOT_COUNT,
  exportSaveFile,
  firstEmptySlot,
  importSaveFile,
  readSaveSlots,
  removeSaveSlot,
  writeSaveSlot,
  type SaveSlotData,
} from '../saves';
import { resolvePlayerMacro } from '../playerName';

export type SavePanelMode = 'save' | 'load';

interface Props {
  initialMode?: SavePanelMode;
  playerName?: string;
  current: {
    floorId: number | null;
    index: number;
    preview: string;
    speaker?: string;
    location?: string;
    phase?: string;
  };
  onLoad: (slot: SaveSlotData) => void;
  onClose: () => void;
  onToast: (message: string) => void;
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

/** 手动存读档：支持「存档 / 读档」独立模式切换、9 个槽位与导入导出。 */
export default function SavePanel({
  initialMode = 'save',
  playerName,
  current,
  onLoad,
  onClose,
  onToast,
}: Props) {
  const [mode, setMode] = useState<SavePanelMode>(initialMode);
  const [slots, setSlots] = useState<Array<SaveSlotData | null>>(() => readSaveSlots());
  const [pendingDelete, setPendingDelete] = useState<number | null>(null);
  const [pendingOverwrite, setPendingOverwrite] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMode(initialMode);
    setPendingDelete(null);
    setPendingOverwrite(null);
  }, [initialMode]);

  useEffect(() => {
    setSlots(readSaveSlots());
  }, []);

  const switchMode = (next: SavePanelMode) => {
    setMode(next);
    setPendingDelete(null);
    setPendingOverwrite(null);
  };

  const save = (slot: number) => {
    const next = writeSaveSlot(slot, {
      floorId: current.floorId,
      index: current.index,
      preview: current.preview,
      speaker: current.speaker,
      location: current.location,
      phase: current.phase,
    });
    setSlots(next);
    setPendingDelete(null);
    setPendingOverwrite(null);
    onToast(`已保存到存档位 ${String(slot).padStart(2, '0')}`);
  };

  const remove = (slot: number) => {
    setSlots(removeSaveSlot(slot));
    setPendingDelete(null);
    setPendingOverwrite(null);
    onToast(`已删除存档位 ${String(slot).padStart(2, '0')}`);
  };

  const quickSave = () => {
    const slot = firstEmptySlot();
    save(slot);
  };

  const doExport = () => {
    try {
      const data = exportSaveFile();
      const filled = data.slots.filter(Boolean).length;
      if (filled === 0) {
        onToast('还没有可导出的存档');
        return;
      }
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const stamp = new Date().toISOString().slice(0, 10);
      const link = document.createElement('a');
      link.href = url;
      link.download = `koi-saves-${stamp}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
      onToast(`已导出 ${filled} 个存档位`);
    } catch {
      onToast('导出失败：当前环境不允许下载');
    }
  };

  const doImport = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = importSaveFile(String(reader.result ?? ''));
      if (!result.ok) {
        onToast(`导入失败：${result.message}`);
        return;
      }
      setSlots(readSaveSlots());
      onToast(`已导入 ${result.count} 个存档位`);
    };
    reader.onerror = () => onToast('读取文件失败');
    reader.readAsText(file);
  };

  const handleSlotActivate = (slot: number, data: SaveSlotData | null) => {
    if (mode === 'load') {
      if (!data) return;
      onLoad(data);
      return;
    }

    if (!data) {
      save(slot);
      return;
    }

    if (pendingOverwrite === slot) {
      save(slot);
    } else {
      setPendingOverwrite(slot);
      setPendingDelete(null);
      onToast(`再点一次确认覆盖存档位 ${String(slot).padStart(2, '0')}`);
    }
  };

  return (
    <div className="koi-modal koi-savepanel" onClick={onClose}>
      <section className="koi-panel koi-savepanel__card" onClick={event => event.stopPropagation()}>
        <header className="koi-panel__head">
          <div className="koi-panel__title">
            <span className="koi-panel__idx">{mode === 'save' ? 'SV' : 'LD'}</span>
            <h2>{mode === 'save' ? '保存进度' : '读取存档'}</h2>
            <span className="koi-panel__sub">
              {current.floorId != null ? `第 ${current.floorId} 层` : '本地演示'} · 第 {current.index + 1} 句 ·{' '}
              {current.location || '未知地点'}
            </span>
          </div>
          <button type="button" className="koi-panel__close" aria-label="关闭存读档" onClick={onClose}>
            ×
          </button>
        </header>

        <div className="koi-savepanel__modebar">
          <div className="koi-savepanel__tabs" role="tablist" aria-label="存读档模式">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'save'}
              className={mode === 'save' ? 'is-active' : ''}
              onClick={() => switchMode('save')}
            >
              存档
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'load'}
              className={mode === 'load' ? 'is-active' : ''}
              onClick={() => switchMode('load')}
            >
              读档
            </button>
          </div>
          <span className="koi-savepanel__tip">
            {mode === 'save'
              ? '点空档位立即保存；点已有档位需再点一次确认覆盖'
              : '点击已有档位即可读取进度'}
          </span>
        </div>

        <div className="koi-savepanel__grid">
          {Array.from({ length: SLOT_COUNT }, (_, i) => {
            const slot = i + 1;
            const data = slots[i];
            const isCurrent = !!data && data.floorId === current.floorId && data.index === current.index;
            const disabled = mode === 'load' && !data;

            return (
              <div
                key={slot}
                role="button"
                tabIndex={disabled ? -1 : 0}
                aria-disabled={disabled}
                className={`koi-slot ${data ? 'is-filled' : 'is-empty'} ${isCurrent ? 'is-current' : ''} ${disabled ? 'is-disabled' : ''} ${pendingOverwrite === slot ? 'is-confirm' : ''}`}
                onClick={() => handleSlotActivate(slot, data)}
                onKeyDown={event => {
                  if (disabled) return;
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    handleSlotActivate(slot, data);
                  }
                }}
              >
                <div className="koi-slot__top">
                  <span className="koi-slot__no">
                    {String(slot).padStart(2, '0')}
                    {isCurrent ? ' · 当前' : ''}
                  </span>
                  {data && <i className="koi-slot__time">{formatTime(data.at)}</i>}
                </div>

                {data ? (
                  <>
                    <div className="koi-slot__loc">{data.location ? resolvePlayerMacro(data.location, playerName) : '未知地点'}</div>
                    <p className="koi-slot__preview">{data.preview ? resolvePlayerMacro(data.preview, playerName) : '（无预览）'}</p>
                    <div className="koi-slot__foot">
                      <span>
                        {data.floorId != null ? `第 ${data.floorId} 层` : '本地'} · 第 {data.index + 1} 句
                      </span>
                      <span className="koi-slot__acts">
                        {mode === 'save' ? (
                          <button
                            type="button"
                            className={pendingOverwrite === slot ? 'is-accent' : ''}
                            title="用当前进度覆盖"
                            onClick={event => {
                              event.stopPropagation();
                              save(slot);
                            }}
                          >
                            {pendingOverwrite === slot ? '确认覆盖' : '覆盖'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="is-accent"
                            title="读取此存档位"
                            onClick={event => {
                              event.stopPropagation();
                              onLoad(data);
                            }}
                          >
                            读取
                          </button>
                        )}
                        <button
                          type="button"
                          title={pendingDelete === slot ? '再点一次确认删除' : '删除这个存档位'}
                          className={pendingDelete === slot ? 'is-danger' : ''}
                          onClick={event => {
                            event.stopPropagation();
                            if (pendingDelete === slot) remove(slot);
                            else {
                              setPendingDelete(slot);
                              setPendingOverwrite(null);
                              onToast('再点一次删除按钮确认移除');
                            }
                          }}
                        >
                          删除
                        </button>
                      </span>
                    </div>
                  </>
                ) : (
                  <span className="koi-slot__hint">
                    {mode === 'save' ? '空档位 · 点击保存' : '空档位 · 暂无记录'}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        <footer className="koi-panel__foot">
          <div className="koi-savepanel__tools">
            {mode === 'save' && (
              <button type="button" className="koi-btn koi-btn--ghost" onClick={quickSave}>
                存到空位
              </button>
            )}
            <button type="button" className="koi-btn koi-btn--ghost" onClick={doExport}>
              导出
            </button>
            <button type="button" className="koi-btn koi-btn--ghost" onClick={() => fileRef.current?.click()}>
              导入
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={event => {
                const file = event.target.files?.[0];
                if (file) doImport(file);
                event.target.value = '';
              }}
            />
          </div>
          <button type="button" className="koi-btn koi-btn--primary" onClick={onClose}>
            返回游戏
          </button>
        </footer>
      </section>
    </div>
  );
}
