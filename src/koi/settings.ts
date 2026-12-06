/** 玩家偏好：localStorage（跨会话），与 sessionStorage 的会话进度分开。 */
export type TextSpeed = 'instant' | 'slow' | 'normal' | 'fast';
export type AutoWait = 'short' | 'normal' | 'long';
export type DisplayMode = 'auto' | 'desktop' | 'mobile';
/** 配色主题：light = 方案 B（浅色铅白画廊 × 构成黄），dark = 方案 C（深色先锋终端 × 构成黄） */
export type ThemeMode = 'light' | 'dark';

export interface KoiSettings {
  /** 音频总开关 */
  audioEnabled: boolean;
  /** 环境音（地点氛围层） */
  ambience: boolean;
  /** 打字音 */
  typingSfx: boolean;
  bgm: number;
  se: number;
  speed: TextSpeed;
  autoWait: AutoWait;
  display: DisplayMode;
  theme: ThemeMode;
  particles: boolean;
}

export const DEFAULT_SETTINGS: KoiSettings = {
  audioEnabled: true,
  ambience: true,
  typingSfx: true,
  bgm: 40,
  se: 60,
  speed: 'normal',
  autoWait: 'normal',
  display: 'auto',
  theme: 'light',
  particles: true,
};

const KEY = 'koi-settings';

export const SPEED_CPS: Record<TextSpeed, number> = {
  instant: 0,
  slow: 26,
  normal: 42,
  fast: 64,
};

export const SPEED_LABEL: Record<TextSpeed, string> = {
  instant: '瞬间',
  slow: '慢速',
  normal: '普通',
  fast: '快速',
};

export const AUTO_DELAY: Record<AutoWait, number> = {
  short: 900,
  normal: 1600,
  long: 2600,
};

export const AUTO_LABEL: Record<AutoWait, string> = {
  short: '短',
  normal: '普通',
  long: '长',
};

export function loadSettings(): KoiSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    const parsed = raw && typeof raw === 'object' ? raw : {};
    const merged: KoiSettings = { ...DEFAULT_SETTINGS, ...parsed };
    if (merged.theme !== 'light' && merged.theme !== 'dark') {
      merged.theme = 'light';
    }
    return merged;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: KoiSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // 隐私模式/配额满：静默降级
  }
}
