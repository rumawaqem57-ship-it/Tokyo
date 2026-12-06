import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ScriptLine } from '../script/types';
import { CHARACTERS } from './characters';
import CharacterStage, { type CastMember } from './CharacterStage';
import DialogueBox from './DialogueBox';
import ChoiceBar from './ChoiceBar';
import SceneBackground from './SceneBackground';
import { AmbientParticles } from '../components/AmbientParticles';
import TopNav from '../components/TopNav';
import SettingsPanel from '../components/SettingsPanel';
import CharacterArchive from '../components/CharacterArchive';
import ChapterPanel from '../components/ChapterPanel';
import SavePanel, { type SavePanelMode } from '../components/SavePanel';
import OpeningSequence from '../components/OpeningSequence';
import { readChapterSaves, writeChapterSave, clearChapterSaves, type ChapterSave } from '../saves';
import type { GameEngine } from '../game/useGameEngine';
import { extractOptions } from '../script/parser';
import { writeRerollGuard, clearRerollGuard } from '../session';
import { AUTO_DELAY, SPEED_CPS, SPEED_LABEL, type KoiSettings, type TextSpeed } from '../settings';
import { ambienceForThemeLabel, moodForPhase, playSfx, setAmbience, setBgmMood, setGenerating, unlockAudio } from '../audio';
import { isLiteMode } from '../liteMode';
import { imagesFor, themeFor } from './locations';

const SPEED_ORDER: TextSpeed[] = ['instant', 'slow', 'normal', 'fast'];

function shouldSkipOpening(): boolean {
  try {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    return isLiteMode() || reduced;
  } catch {
    return false;
  }
}

interface Props {
  initialIndex: number;
  /** 点击「开始游戏」进入时播放 Galgame 序幕开场演出 */
  playOpening?: boolean;
  engine: GameEngine;
  settings: KoiSettings;
  playerName: string;
  onSettingsChange: (patch: Partial<KoiSettings>) => void;
  onExit: (index: number) => void;
  onProgress: (index: number) => void;
  onRestoreChapter: (save: ChapterSave) => void;
  /** 存读档：跳到指定楼层 + 行号 */
  onRestoreAt: (floorId: number | null, index: number) => void;
}

function computeCast(lines: ScriptLine[], index: number): CastMember[] {
  const current = lines[index];
  if (!current) return [];

  let start = index;
  while (start > 0 && lines[start - 1].location?.path === current.location?.path) {
    start -= 1;
  }

  const seen = new Map<string, { name: string; emotion: string }>();
  for (let i = start; i <= index; i += 1) {
    const line = lines[i];
    if (!line?.speaker || line.speaker === '<user>' || !CHARACTERS[line.speaker]) continue;
    seen.set(line.speaker, { name: line.speaker, emotion: line.emotion ?? '平静' });
  }

  const entries = [...seen.values()].slice(-3);
  const activeName =
    current.type !== 'narrator' && current.speaker && current.speaker !== '<user>' ? current.speaker : null;

  return entries.map((entry, i) => ({
    meta: CHARACTERS[entry.name],
    emotion: entry.emotion,
    active: entry.name === activeName,
    pos:
      entries.length === 1
        ? 'center'
        : i === 0
          ? 'left'
          : i === entries.length - 1
            ? 'right'
            : 'center',
  }));
}

export default function Playback({
  initialIndex,
  playOpening = false,
  engine,
  settings,
  playerName,
  onSettingsChange,
  onExit,
  onProgress,
  onRestoreChapter,
  onRestoreAt,
}: Props) {
  const lines = engine.lines;
  const [index, setIndex] = useState(() => Math.min(Math.max(0, initialIndex), Math.max(0, lines.length - 1)));
  const [opening, setOpening] = useState(() => Boolean(playOpening) && !shouldSkipOpening());
  const [typing, setTyping] = useState(false);
  const [boxHidden, setBoxHidden] = useState(false);
  const [auto, setAuto] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [chaptersOpen, setChaptersOpen] = useState(false);
  const [saveMode, setSaveMode] = useState<SavePanelMode | null>(null);
  const [chapterSaves, setChapterSaves] = useState<ChapterSave[]>([]);
  const [inputOpen, setInputOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const typingRef = useRef(false);
  const skipRef = useRef(false);
  const toastTimer = useRef(0);
  const firstStoryKey = useRef(engine.storyKey);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const finishOpening = useCallback(() => {
    setOpening(false);
  }, []);

  const current = lines[index];
  const last = lines.length - 1;
  const cps = SPEED_CPS[settings.speed];
  const overlayOpen =
    opening || historyOpen || settingsOpen || archiveOpen || inputOpen || chaptersOpen || saveMode !== null;

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 1800);
  }, []);

  useEffect(() => {
    if (!engine.error) return;
    clearRerollGuard();
    showToast(engine.error);
  }, [engine.error, showToast]);

  useEffect(() => {
    if (firstStoryKey.current === engine.storyKey) return;
    firstStoryKey.current = engine.storyKey;
    skipRef.current = false;
    setIndex(0);
  }, [engine.storyKey]);

  const onTypingChange = useCallback((value: boolean) => {
    typingRef.current = value;
    setTyping(value);
  }, []);

  const advance = useCallback(() => {
    skipRef.current = false;
    if (index < last) playSfx('advance');
    setIndex(i => Math.min(last, i + 1));
  }, [index, last]);

  const back = useCallback(() => {
    skipRef.current = false;
    if (index > 0) playSfx('back');
    setIndex(i => Math.max(0, i - 1));
  }, [index]);

  const handleClick = useCallback(() => {
    unlockAudio();
    if (engine.isGenerating || overlayOpen) return;
    if (boxHidden) {
      setBoxHidden(false);
      return;
    }
    if (typingRef.current) {
      skipRef.current = true;
      return;
    }
    advance();
  }, [advance, boxHidden, engine.isGenerating, overlayOpen]);

  useEffect(() => {
    if (!auto || typing || boxHidden || overlayOpen || engine.isGenerating) return;
    if (index >= last) {
      setAuto(false);
      return;
    }
    const timer = window.setTimeout(() => {
      skipRef.current = false;
      setIndex(i => Math.min(last, i + 1));
    }, AUTO_DELAY[settings.autoWait]);
    return () => window.clearTimeout(timer);
  }, [auto, typing, index, last, boxHidden, overlayOpen, engine.isGenerating, settings.autoWait]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (opening) {
        if (event.key === 'Escape' || event.key === ' ' || event.key === 'Enter') {
          event.preventDefault();
          setOpening(false);
        }
        return;
      }
      if (event.key === 'Escape') {
        if (settingsOpen) setSettingsOpen(false);
        else if (archiveOpen) setArchiveOpen(false);
        else if (chaptersOpen) setChaptersOpen(false);
        else if (saveMode !== null) setSaveMode(null);
        else if (historyOpen) setHistoryOpen(false);
        else if (inputOpen) setInputOpen(false);
        else if (boxHidden) setBoxHidden(false);
        else onExit(index);
        return;
      }
      if (overlayOpen) return;
      if (event.key === ' ' || event.key === 'Enter' || event.key === 'ArrowRight') {
        event.preventDefault();
        handleClick();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        back();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [opening, handleClick, back, boxHidden, onExit, historyOpen, index, settingsOpen, archiveOpen, chaptersOpen, inputOpen, saveMode, overlayOpen]);

  useEffect(() => {
    if (inputOpen) textareaRef.current?.focus();
  }, [inputOpen]);

  const cast = useMemo(() => computeCast(lines, index), [lines, index]);

  useEffect(() => {
    const nextLocation = lines[index + 1]?.location;
    if (!nextLocation) return;
    const next = imagesFor(nextLocation, playerName);
    for (const url of [next.day, next.night]) {
      if (!url) continue;
      const img = new Image();
      img.src = url;
    }
  }, [index, lines, playerName]);

  const options = useMemo(() => extractOptions(engine.raw ?? ''), [engine.raw]);
  const showChoices =
    options.length > 0 && index >= last && !typing && !engine.isGenerating && !overlayOpen && !boxHidden;

  const pickOption = useCallback(
    (text: string) => {
      if (engine.isGenerating) return;
      if (!engine.available) {
        showToast('未连接酒馆：当前为本地演示');
        return;
      }
      playSfx('click');
      void engine.send(text);
    },
    [engine, showToast],
  );

  const locationPath = current?.location?.path;
  const locationPhase = current?.location?.phase;
  const locationLabel = current?.location ? themeFor(current.location, playerName).label : null;
  const openingSceneImages = imagesFor(current?.location, playerName);
  const openingBgUrl = locationPhase === '夜'
    ? (openingSceneImages.night ?? openingSceneImages.day)
    : (openingSceneImages.day ?? openingSceneImages.night);

  useEffect(() => {
    if (!locationPath) return;
    const label = themeFor(current?.location, playerName).label;
    setAmbience(ambienceForThemeLabel(label, locationPhase));
    setBgmMood(moodForPhase(locationPhase));
  }, [locationPath, locationPhase, playerName]);

  useEffect(() => {
    setGenerating(engine.isGenerating);
    return () => setGenerating(false);
  }, [engine.isGenerating]);

  useEffect(() => {
    onProgress(index);
  }, [index, onProgress]);

  useEffect(() => {
    if (!engine.raw || !current) return;
    const timer = window.setTimeout(() => {
      writeChapterSave({
        floorId: engine.floorId,
        index,
        preview: lines[0]?.text ?? current.text,
      });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [engine.floorId, engine.storyKey, engine.raw, index, current?.text, lines]);

  const openChapters = useCallback(() => {
    setChapterSaves(readChapterSaves());
    setChaptersOpen(true);
  }, []);

  const cycleSpeed = () => {
    const next = SPEED_ORDER[(SPEED_ORDER.indexOf(settings.speed) + 1) % SPEED_ORDER.length];
    onSettingsChange({ speed: next });
  };

  const toggleFullscreen = () => {
    try {
      if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.();
      else void document.exitFullscreen?.();
    } catch {
      showToast('当前环境不支持全屏');
    }
  };

  const submit = () => {
    const content = draft.trim();
    if (!content) return;
    if (!engine.available) {
      showToast('未连接酒馆：当前为本地演示');
      return;
    }
    void engine.send(content);
    setDraft('');
    setInputOpen(false);
  };

  if (!current) {
    return (
      <main className="koi-play">
        <div className="koi-loading">等待楼层内容…</div>
      </main>
    );
  }

  return (
    <main className={`koi-play ${opening ? 'is-opening' : ''}`} onClick={handleClick} role="presentation">
      <SceneBackground location={current.location} playerName={playerName} />
      <div className="koi-play__shade" aria-hidden />
      {settings.particles && <AmbientParticles density={18} tone={locationPhase === '夜' ? 'cool' : 'warm'} />}

      {locationLabel && (
        <div className="koi-play__loc" onClick={event => event.stopPropagation()}>
          <span className="koi-play__loc-name">{locationLabel}</span>
          {locationPhase && <span className="koi-play__loc-phase">{locationPhase}</span>}
        </div>
      )}

      <TopNav
        onArchive={() => setArchiveOpen(true)}
        onChapters={openChapters}
        onRegenerate={() => {
          if (!engine.available) {
            showToast('未连接酒馆：当前为本地演示');
            return;
          }
          if (engine.viewingFloorId != null) {
            showToast('只能重生成最新楼层');
            return;
          }
          if (engine.isGenerating) return;
          writeRerollGuard(index);
          showToast('正在重生成…');
          void engine.reroll();
        }}
        onFullscreen={toggleFullscreen}
        onSettings={() => setSettingsOpen(true)}
      />

      <CharacterStage cast={cast} />

      {showChoices && <ChoiceBar options={options} onPick={pickOption} />}

      {engine.isGenerating && <div className="koi-generating">正在生成新楼层…</div>}

      <div className={`koi-bottom ${boxHidden ? 'is-hidden' : ''}`}>
        <div className="koi-bottom__shell">
          {!opening && (
            <DialogueBox
              line={current}
              index={index}
              total={lines.length}
              cps={cps}
              skipRef={skipRef}
              onTypingChange={onTypingChange}
            />
          )}

          <div className="koi-bottom__bar" onClick={event => event.stopPropagation()}>
            <div className="koi-bottom__group">
              <button
                type="button"
                className="koi-bar-btn"
                title="自由输入"
                onClick={() => {
                  if (!engine.available) {
                    showToast('未连接酒馆：当前为本地演示');
                    return;
                  }
                  setInputOpen(true);
                }}
              >
                ✎ 输入
              </button>
              <button type="button" className="koi-bar-btn" title="保存当前进度（9 个存档位）" onClick={() => setSaveMode('save')}>
                存档
              </button>
              <button type="button" className="koi-bar-btn" title="读取已保存的进度（9 个存档位）" onClick={() => setSaveMode('load')}>
                读档
              </button>
              <button type="button" className="koi-bar-btn" onClick={() => setHistoryOpen(true)}>
                历史
              </button>
              <button type="button" className="koi-bar-btn" onClick={back} disabled={index === 0}>
                上一句
              </button>
              <button
                type="button"
                className={`koi-bar-btn ${auto ? 'is-active' : ''}`}
                onClick={() => setAuto(value => !value)}
              >
                自动
              </button>
              <button type="button" className="koi-bar-btn" onClick={cycleSpeed} title="切换打字速度">
                语速：{SPEED_LABEL[settings.speed]}
              </button>
            </div>

            <div className="koi-bottom__group">
              {engine.viewingFloorId != null && (
                <button type="button" className="koi-bar-btn is-live" onClick={engine.followLatest}>
                  回到最新
                </button>
              )}
              <button
                type="button"
                className="koi-bar-btn"
                title="上一楼层"
                onClick={engine.prevFloor}
                disabled={!engine.available || engine.floors.length === 0}
              >
                上层
              </button>
              <button
                type="button"
                className="koi-bar-btn"
                title="下一楼层"
                onClick={engine.nextFloor}
                disabled={!engine.available || engine.floors.length === 0}
              >
                下层
              </button>
              <button
                type="button"
                className="koi-bar-btn"
                aria-label="隐藏对话框"
                onClick={() => setBoxHidden(true)}
              >
                隐藏框
              </button>
            </div>
          </div>
        </div>
      </div>

      {boxHidden && (
        <button
          type="button"
          className="koi-play__show"
          aria-label="显示对话框"
          onClick={event => {
            event.stopPropagation();
            setBoxHidden(false);
          }}
        >
          显示对话框
        </button>
      )}

      {historyOpen && (
        <div className="koi-modal koi-history" onClick={() => setHistoryOpen(false)}>
          <section className="koi-panel koi-history__panel" onClick={event => event.stopPropagation()}>
            <header className="koi-panel__head">
              <div className="koi-panel__title">
                <span className="koi-panel__idx">05</span>
                <h2>对话历史</h2>
              </div>
              <button type="button" className="koi-panel__close" aria-label="关闭对话历史" onClick={() => setHistoryOpen(false)}>
                ×
              </button>
            </header>
            <div className="koi-history__list">
              {lines.slice(0, index + 1).map((line, i) => (
                <button
                  key={`${i}-${line.text.slice(0, 8)}`}
                  type="button"
                  className={`koi-history__item is-${line.type} ${i === index ? 'is-current' : ''}`}
                  title="跳回这一句"
                  onClick={() => {
                    skipRef.current = false;
                    setIndex(i);
                    setHistoryOpen(false);
                  }}
                >
                  <span className="koi-history__who">
                    {line.speaker === '<user>' ? '你' : line.speaker ?? '旁白'}
                  </span>
                  <span className="koi-history__text">{line.text}</span>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {inputOpen && (
        <div className="koi-modal koi-input" onClick={() => setInputOpen(false)}>
          <section className="koi-panel koi-input__panel" onClick={event => event.stopPropagation()}>
            <header className="koi-panel__head">
              <div className="koi-panel__title">
                <span className="koi-panel__idx">✎</span>
                <h2>自由输入</h2>
              </div>
              <button type="button" className="koi-panel__close" aria-label="关闭输入" onClick={() => setInputOpen(false)}>
                ×
              </button>
            </header>
            <div className="koi-input__body">
              <textarea
                ref={textareaRef}
                className="koi-input__area"
                value={draft}
                placeholder="输入你想说的话…（Enter 发送，Shift+Enter 换行）"
                onChange={event => setDraft(event.target.value)}
                onKeyDown={event => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault();
                    submit();
                  }
                }}
              />
            </div>
            <footer className="koi-panel__foot">
              <span className="koi-input__hint">
                {engine.isGenerating ? '生成中，请稍候…' : '发送后锁定画面，等待新楼层'}
              </span>
              <div className="koi-input__actions">
                <button type="button" className="koi-btn koi-btn--ghost" onClick={() => setInputOpen(false)}>
                  取消
                </button>
                <button
                  type="button"
                  className="koi-btn koi-btn--primary"
                  onClick={submit}
                  disabled={!draft.trim() || engine.isGenerating}
                >
                  发送
                </button>
              </div>
            </footer>
          </section>
        </div>
      )}

      {settingsOpen && (
        <SettingsPanel
          settings={settings}
          onChange={onSettingsChange}
          onClose={() => setSettingsOpen(false)}
          onHome={() => {
            setSettingsOpen(false);
            onExit(index);
          }}
        />
      )}

      {archiveOpen && <CharacterArchive onClose={() => setArchiveOpen(false)} />}

      {chaptersOpen && (
        <ChapterPanel
          saves={chapterSaves}
          currentFloorId={engine.floorId}
          onRestore={save => {
            setChaptersOpen(false);
            onRestoreChapter(save);
          }}
          onClear={() => {
            clearChapterSaves();
            setChapterSaves([]);
          }}
          onClose={() => setChaptersOpen(false)}
        />
      )}

      {saveMode !== null && (
        <SavePanel
          initialMode={saveMode}
          current={{
            floorId: engine.floorId,
            index,
            preview: current.text,
            speaker: current.speaker === '<user>' ? playerName : current.speaker,
            location: themeFor(current.location, playerName).label,
            phase: current.location?.phase,
          }}
          onLoad={slot => {
            setSaveMode(null);
            onRestoreAt(slot.floorId, slot.index);
          }}
          onClose={() => setSaveMode(null)}
          onToast={showToast}
        />
      )}

      {opening && (
        <OpeningSequence
          sceneBg={openingBgUrl}
          locationLabel={locationLabel}
          locationPhase={locationPhase}
          onDone={finishOpening}
        />
      )}

      {toast && <div className="koi-toast">{toast}</div>}
    </main>
  );
}
