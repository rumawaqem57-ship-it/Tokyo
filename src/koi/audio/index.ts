/**
 * 音频统一出口。
 * 外部只 import 这个文件；内部实现（context/sfx/ambience/bgm）不对外暴露。
 */
import type { ScenePhase } from '../script/types';
import {
  getBus,
  getOptions,
  isBuilt,
  setAudioOptions,
  setGain,
  suspendAll,
  resumeAll,
  debugState,
  type AudioOptions,
} from './context';
import { playSfx, setGenerating, type SfxName } from './sfx';
import { setAmbience, refreshAmbience, currentAmbience, type AmbienceKey } from './ambience';
import { setBgmMood, refreshBgm, currentMood, type BgmMood } from './bgm';

export type { AmbienceKey, BgmMood, SfxName };

export { playSfx, setGenerating, setAmbience, setBgmMood, suspendAll, resumeAll };

/** 地点主题 label → 环境音（昼 / 夜）。覆盖原 koi 与《守境夜行录》全部主题地点。 */
const LABEL_AMBIENCE: Record<string, [AmbienceKey, AmbienceKey]> = {
  公寓: ['apartment-day', 'apartment-night'],
  江晚照的公寓: ['apartment-day', 'apartment-night'],
  暮川事务所: ['cafe-day', 'apartment-night'],
  大学: ['school-day', 'classroom-night'],
  废弃疗养院: ['classroom-night', 'classroom-night'],
  便利店: ['store-day', 'store-night'],
  商店街: ['street-day', 'store-night'],
  咖啡馆: ['cafe-day', 'cafe-night'],
  温绫的咖啡馆: ['cafe-day', 'cafe-night'],
  家庭餐厅: ['restaurant-day', 'restaurant-night'],
  研究室: ['lab', 'lab'],
  活动室: ['club', 'club'],
  网吧: ['netcafe', 'netcafe'],
  神社: ['shrine-day', 'shrine-night'],
  旧神社: ['shrine-day', 'shrine-night'],
  公园: ['shrine-day', 'shrine-night'],
  界境裂痕: ['shrine-night', 'shrine-night'],
  车站: ['street-day', 'street-night'],
  街景: ['street-day', 'street-night'],
};

export function ambienceForThemeLabel(label: string, phase?: ScenePhase): AmbienceKey {
  const pair = LABEL_AMBIENCE[label] ?? LABEL_AMBIENCE['街景'];
  return phase === '夜' ? pair[1] : pair[0];
}

export function moodForPhase(phase?: ScenePhase, inCombat = false): BgmMood {
  if (inCombat) return 'tension';
  return phase === '夜' ? 'daily-night' : 'daily-day';
}

/** 手势内调用：解锁上下文并把之前记下的场景音补建出来。 */
export function unlockAudio(): void {
  const bus = getBus();
  if (!bus) return;

  const kick = () => {
    if (!getOptions().enabled) return;
    refreshBgm();
    refreshAmbience();
  };

  if (bus.ctx.state === 'running') return; // 已解锁，不用重复补建
  if (bus.ctx.state === 'suspended') {
    void bus.ctx
      .resume()
      .then(kick)
      .catch(() => {});
  }
}

/** 开关变化：总开关 / 环境音 / 打字音。 */
export function configureAudio(next: Partial<AudioOptions>): void {
  setAudioOptions(next);
  // 总开关关着且上下文还没建过 —— 保持静默，别提前创建
  if (!getOptions().enabled && !isBuilt()) return;
  refreshBgm();
  refreshAmbience();
}

/** 滑杆变化：0–100。 */
export function setAudioVolume(bgmPct: number, sePct: number): void {
  setGain(bgmPct, sePct);
}

/** CDP 断言用的只读快照。 */
export function audioSnapshot() {
  return {
    ...debugState(),
    ambience: currentAmbience(),
    mood: currentMood(),
  };
}

/** 只在浏览器里挂调试钩子，不参与逻辑。 */
if (typeof window !== 'undefined') {
  (window as unknown as { __koiAudio?: unknown }).__koiAudio = {
    get snapshot() {
      return audioSnapshot();
    },
    unlock: unlockAudio,
    play: playSfx,
  };
}
