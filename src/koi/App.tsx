import { useCallback, useEffect, useRef, useState } from 'react';
import { useIframeHeight } from './useIframeHeight';
import TitleScreen from './TitleScreen';
import Playback from './playback/Playback';
import { readSession, writeSession, readRerollGuard, clearRerollGuard } from './session';
import { loadSettings, saveSettings, type KoiSettings } from './settings';
import { useGameEngine } from './game/useGameEngine';
import { getTavernFn } from './game/api';
import type { ChapterSave } from './saves';
import PlayerNameModal from './components/PlayerNameModal';
import { readPlayerName, readTavernUserName, writePlayerName } from './playerName';
import { configureAudio, resumeAll, setAudioVolume, setBgmMood, suspendAll, unlockAudio } from './audio';
import { useDisplayMode } from './display';
import { applyPerfTier } from './liteMode';

function detectInitialFloorId(): number | null {
  try {
    const getCur = getTavernFn<() => number | Promise<number>>('getCurrentMessageId');
    if (getCur) {
      const value = getCur();
      if (typeof value === 'number' && Number.isFinite(value)) return value;
    }
  } catch {
    // ignore
  }
  return null;
}

export default function App() {
  const [boot] = useState(() => {
    const guard = readRerollGuard();
    if (guard) {
      clearRerollGuard();
      return { v: 1 as const, page: 'play' as const, index: guard.index };
    }
    const curFloor = detectInitialFloorId();
    if (curFloor != null && curFloor > 0) {
      return { v: 1 as const, page: 'play' as const, index: 0 };
    }
    return readSession();
  });
  const [view, setView] = useState<'title' | 'play'>(() => (boot?.page === 'play' ? 'play' : 'title'));
  const [index, setIndex] = useState(() => Math.max(0, boot?.index ?? 0));
  const [settings, setSettings] = useState<KoiSettings>(() => loadSettings());
  const [playKey, setPlayKey] = useState(0);
  const [playOpening, setPlayOpening] = useState(false);
  const [playerName, setPlayerName] = useState(() => {
    const resolved = readPlayerName();
    if (resolved) return resolved;
    const curFloor = detectInitialFloorId();
    return curFloor != null && curFloor > 0 ? '守境者' : '';
  });
  const [pendingStart, setPendingStart] = useState<{ from: number; opening: boolean } | null>(null);
  const manualTitleRef = useRef(false);
  const engine = useGameEngine();
  useIframeHeight();
  useDisplayMode(settings.display);

  // 酒馆非开场楼层（#1 及以上）自动进入播放/战斗页，避免每生成新一楼都弹回标题页。
  useEffect(() => {
    if (!engine.available) return;
    if (!playerName) {
      const tavernName = readTavernUserName();
      if (tavernName) setPlayerName(tavernName);
    }
    if (engine.floorId != null && engine.floorId > 0 && view === 'title' && !manualTitleRef.current) {
      if (!playerName && !readTavernUserName()) {
        setPlayerName('守境者');
      }
      setPlayOpening(false);
      setIndex(0);
      setView('play');
    }
  }, [engine.available, engine.floorId, playerName, view]);

  useEffect(() => {
    const apply = () => { applyPerfTier(settings.perf); };
    apply();
    if (settings.perf !== 'auto') return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const pointer = window.matchMedia('(pointer: coarse)');
    window.addEventListener('resize', apply);
    motion.addEventListener('change', apply);
    pointer.addEventListener('change', apply);
    return () => {
      window.removeEventListener('resize', apply);
      motion.removeEventListener('change', apply);
      pointer.removeEventListener('change', apply);
    };
  }, [settings.perf]);

  useEffect(() => {
    window.__koiBooted = true;
    document.documentElement.dataset.koiBooted = '1';
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme === 'dark' ? 'dark' : 'light';
  }, [settings.theme]);

  // 音频：开关 → 增益 → 页面。全部旁挂，失败静默。
  useEffect(() => {
    configureAudio({
      enabled: settings.audioEnabled,
      ambience: settings.ambience,
      typing: settings.typingSfx,
    });
  }, [settings.audioEnabled, settings.ambience, settings.typingSfx]);

  useEffect(() => {
    setAudioVolume(settings.bgm, settings.se);
  }, [settings.bgm, settings.se]);

  useEffect(() => {
    if (view === 'title') setBgmMood('title');
  }, [view]);

  useEffect(() => {
    const onFirstGesture = () => {
      unlockAudio();
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
    };
    window.addEventListener('pointerdown', onFirstGesture, { passive: true });
    window.addEventListener('keydown', onFirstGesture);

    const onVisible = () => {
      if (document.hidden) suspendAll();
      else resumeAll();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const updateSettings = useCallback((patch: Partial<KoiSettings>) => {
    setSettings(prev => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const exitToTitle = useCallback((nextIndex: number) => {
    manualTitleRef.current = true;
    clearRerollGuard();
    setPlayOpening(false);
    setIndex(nextIndex);
    writeSession({ v: 1, page: 'title', index: nextIndex });
    setView('title');
  }, []);

  const begin = useCallback((from: number, opening = false) => {
    manualTitleRef.current = false;
    unlockAudio(); // 必须在这里：这是真实用户手势（开始/继续按钮）
    setPlayOpening(opening);
    setIndex(from);
    writeSession({ v: 1, page: 'play', index: from });
    setPlayKey(value => value + 1);
    setView('play');
  }, []);

  const start = useCallback(
    (from: number, opening = false) => {
      if (!playerName) {
        setPendingStart({ from, opening });
        return;
      }
      begin(from, opening);
    },
    [begin, playerName],
  );

  const confirmName = useCallback(
    (name: string) => {
      writePlayerName(name);
      setPlayerName(name);
      const from = pendingStart?.from ?? index;
      const opening = pendingStart?.opening ?? false;
      setPendingStart(null);
      begin(from, opening);
    },
    [begin, index, pendingStart],
  );

  const backFromName = useCallback(() => {
    setPendingStart(null);
    if (view === 'play') exitToTitle(index);
  }, [exitToTitle, index, view]);

  const progress = useCallback((nextIndex: number) => {
    writeSession({ v: 1, page: 'play', index: nextIndex });
  }, []);

  const restoreAt = useCallback(
    async (floorId: number | null, nextIndex: number) => {
      if (floorId != null) await engine.gotoFloor(floorId);
      setPlayOpening(false);
      setIndex(nextIndex);
      writeSession({ v: 1, page: 'play', index: nextIndex });
      setPlayKey(value => value + 1);
      setView('play');
    },
    [engine],
  );

  const restoreChapter = useCallback(
    async (save: ChapterSave) => {
      await restoreAt(save.floorId, save.index);
    },
    [restoreAt],
  );

  if (pendingStart !== null || (view === 'play' && !playerName)) {
    return <PlayerNameModal onConfirm={confirmName} onBack={backFromName} />;
  }

  if (view === 'play') {
    return (
      <Playback
        key={playKey}
        initialIndex={index}
        playOpening={playOpening}
        engine={engine}
        settings={settings}
        playerName={playerName}
        onSettingsChange={updateSettings}
        onExit={exitToTitle}
        onProgress={progress}
        onRestoreChapter={restoreChapter}
        onRestoreAt={restoreAt}
      />
    );
  }

  return (
    <TitleScreen
      hasProgress={index > 0}
      progressLabel={index + 1}
      onStartNew={() => start(0, true)}
      onContinue={() => start(index, false)}
      settings={settings}
      onSettingsChange={updateSettings}
    />
  );
}
