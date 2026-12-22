import { useState, type CSSProperties } from 'react';
import { playSfx } from '../audio';
import type { TutorialMode } from '../game/tutorial';
import {
  AUTO_LABEL,
  PERF_LABEL,
  SPEED_LABEL,
  type AutoWait,
  type DisplayMode,
  type KoiSettings,
  type PerfPreference,
  type TextSpeed,
  type ThemeMode,
} from '../settings';

type Tab = 'display' | 'audio' | 'text';

interface Props {
  settings: KoiSettings;
  onChange: (patch: Partial<KoiSettings>) => void;
  onClose: () => void;
  onHome: () => void;
  onStartTutorial?: (mode: TutorialMode) => void;
}

interface SegmentedProps<T extends string> {
  value: T;
  options: Array<[T, string]>;
  onChange: (value: T) => void;
}

function Segmented<T extends string>({ value, options, onChange }: SegmentedProps<T>) {
  return (
    <div className="koi-seg" role="radiogroup">
      {options.map(([optionValue, label]) => (
        <button
          key={optionValue}
          type="button"
          role="radio"
          aria-checked={optionValue === value}
          className={optionValue === value ? 'is-active' : ''}
          onClick={() => {
            playSfx('click');
            onChange(optionValue);
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** 设置面板：画面（含浅色方案B / 深色方案C切换）/ 音频 / 文字 */
export default function SettingsPanel({ settings, onChange, onClose, onHome, onStartTutorial }: Props) {
  const [tab, setTab] = useState<Tab>('display');

  return (
    <div className="koi-modal koi-settings" onClick={onClose}>
      <section className="koi-panel koi-settings__card" onClick={event => event.stopPropagation()}>
        <header className="koi-panel__head">
          <div className="koi-panel__title">
            <span className="koi-panel__idx">01</span>
            <h2>环境设定</h2>
          </div>
          <button type="button" className="koi-panel__close" aria-label="关闭设置" onClick={onClose}>
            ×
          </button>
        </header>

        <nav className="koi-settings__tabs" aria-label="设置分类">
          {([
            ['display', '画面与配色'],
            ['audio', '音频'],
            ['text', '文字'],
          ] as Array<[Tab, string]>).map(([value, label]) => (
            <button
              key={value}
              type="button"
              className={tab === value ? 'is-active' : ''}
              aria-pressed={tab === value}
              onClick={() => {
                playSfx('click');
                setTab(value);
              }}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="koi-settings__body">
          {tab === 'display' && (
            <>
              <div className="koi-settings__group">
                <p className="koi-settings__group-title">主题配色</p>
                <Segmented<ThemeMode>
                  value={settings.theme}
                  options={[
                    ['light', '浅色 · 铅白画廊'],
                    ['dark', '深色 · 先锋终端'],
                  ]}
                  onChange={value => onChange({ theme: value })}
                />
                <p className="koi-settings__desc">
                  浅色为铅白画廊与构成黄（方案 B）；深色为全暗炭黑终端与冰白细线（方案 C），切换后立即生效。
                </p>
              </div>

              <div className="koi-settings__group">
                <p className="koi-settings__group-title">显示模式</p>
                <Segmented<DisplayMode>
                  value={settings.display}
                  options={[
                    ['auto', '自动'],
                    ['desktop', '桌面'],
                    ['mobile', '手机'],
                  ]}
                  onChange={value => onChange({ display: value })}
                />
                <p className="koi-settings__desc">手机模式会把画面收进竖屏框；桌面铺满宽屏；自动按屏幕比例切换。</p>
              </div>

              <div className="koi-settings__group">
                <p className="koi-settings__group-title">渲染性能档位</p>
                <Segmented<PerfPreference>
                  value={settings.perf}
                  options={[
                    ['auto', PERF_LABEL.auto],
                    ['full', PERF_LABEL.full],
                    ['balanced', PERF_LABEL.balanced],
                    ['lite', PERF_LABEL.lite],
                  ]}
                  onChange={value => onChange({ perf: value })}
                />
                <p className="koi-settings__desc">自动按设备选档，均衡减少动效，精简使用静态立绘并关闭粒子。</p>
              </div>

              <div className="koi-settings__group koi-settings__group--row">
                <div>
                  <p className="koi-settings__group-title">天气粒子特效</p>
                  <p className="koi-settings__desc">仅作用于演出场景氛围粒子；关闭后不再绘制，更省性能。</p>
                </div>
                <button
                  type="button"
                  className={`koi-toggle ${settings.particles ? 'is-on' : ''}`}
                  aria-label="切换天气粒子特效"
                  aria-pressed={settings.particles}
                  onClick={() => onChange({ particles: !settings.particles })}
                >
                  <span />
                </button>
              </div>
              {onStartTutorial && (
                <section className="koi-settings__group" aria-labelledby="koi-tut-settings-title">
                  <p className="koi-settings__group-title" id="koi-tut-settings-title">新手教程</p>
                  <div className="koi-tut-settings">
                    {([
                      ['full', '完整重温 (9步)'],
                      ['register', '残卷篇'],
                      ['combat', '战斗篇'],
                    ] as const).map(([mode, label]) => (
                      <button key={mode} type="button" className="koi-btn koi-btn--ghost" onClick={() => {
                        playSfx('click');
                        onStartTutorial(mode);
                        onClose();
                      }}>{label}</button>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}

          {tab === 'audio' && (
            <>
              <div className="koi-settings__group koi-settings__group--row">
                <div>
                  <p className="koi-settings__group-title">音频总开关</p>
                  <p className="koi-settings__desc">关闭后全部静音，音量数值与各分项开关保持不变。</p>
                </div>
                <button
                  type="button"
                  className={`koi-toggle ${settings.audioEnabled ? 'is-on' : ''}`}
                  aria-label="切换音频总开关"
                  aria-pressed={settings.audioEnabled}
                  onClick={() => onChange({ audioEnabled: !settings.audioEnabled })}
                >
                  <span />
                </button>
              </div>

              <div className="koi-settings__group koi-settings__group--audio">
                <div className="koi-settings__row">
                  <span className="koi-settings__label">
                    <svg className="koi-settings__audio-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M9 18V5l12-2v13" />
                      <circle cx="6" cy="18" r="3" />
                      <circle cx="18" cy="16" r="3" />
                    </svg>
                    背景音乐
                  </span>
                  <span className="koi-settings__value">{settings.bgm}%</span>
                </div>
                <input
                  type="range"
                  aria-label="背景音乐音量"
                  min={0}
                  max={100}
                  value={settings.bgm}
                  disabled={!settings.audioEnabled}
                  style={{ '--koi-fill': `${settings.bgm}%` } as CSSProperties}
                  onChange={event => onChange({ bgm: Number(event.target.value) })}
                />
              </div>

              <div className="koi-settings__group koi-settings__group--audio">
                <div className="koi-settings__row">
                  <span className="koi-settings__label">
                    <svg className="koi-settings__audio-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M9.6 4.6A2 2 0 1 1 11 8H3" />
                      <path d="M12.6 19.4A2 2 0 1 0 14 16H3" />
                      <path d="M17.7 7.7A2.5 2.5 0 1 1 19.5 12H3" />
                    </svg>
                    环境音效
                  </span>
                  <span className="koi-settings__value">{settings.se}%</span>
                </div>
                <input
                  type="range"
                  aria-label="环境音效音量"
                  min={0}
                  max={100}
                  value={settings.se}
                  disabled={!settings.audioEnabled}
                  style={{ '--koi-fill': `${settings.se}%` } as CSSProperties}
                  onChange={event => onChange({ se: Number(event.target.value) })}
                />
                <p className="koi-settings__desc">同时作用于环境氛围与按钮、翻页等交互音效。</p>
              </div>

              <div className="koi-settings__group koi-settings__group--row">
                <div>
                  <p className="koi-settings__group-title">地点环境音</p>
                  <p className="koi-settings__desc">按地点与昼夜柔和切换：室内暖风、夜雨轻叩、林间微风、远街与铜风铃等。</p>
                </div>
                <button
                  type="button"
                  className={`koi-toggle ${settings.ambience ? 'is-on' : ''}`}
                  aria-label="切换地点环境音"
                  aria-pressed={settings.ambience}
                  onClick={() => onChange({ ambience: !settings.ambience })}
                >
                  <span />
                </button>
              </div>

              <div className="koi-settings__group koi-settings__group--row">
                <div>
                  <p className="koi-settings__group-title">打字音</p>
                  <p className="koi-settings__desc">逐字落下的轻响；快速档会自动降频。</p>
                </div>
                <button
                  type="button"
                  className={`koi-toggle ${settings.typingSfx ? 'is-on' : ''}`}
                  aria-label="切换打字音"
                  aria-pressed={settings.typingSfx}
                  onClick={() => onChange({ typingSfx: !settings.typingSfx })}
                >
                  <span />
                </button>
              </div>

              <p className="koi-settings__note">
                全部音频由浏览器实时合成，不加载外链音频文件；首次点击「开始游戏」后解锁发声。
              </p>
            </>
          )}

          {tab === 'text' && (
            <>
              <div className="koi-settings__group">
                <p className="koi-settings__group-title">文字速度</p>
                <Segmented<TextSpeed>
                  value={settings.speed}
                  options={[
                    ['instant', SPEED_LABEL.instant],
                    ['slow', SPEED_LABEL.slow],
                    ['normal', SPEED_LABEL.normal],
                    ['fast', SPEED_LABEL.fast],
                  ]}
                  onChange={value => onChange({ speed: value })}
                />
                <p className="koi-settings__desc">「瞬间」不做逐字动画，整段直接落下；其余档位控制打字节奏。</p>
              </div>

              <div className="koi-settings__group">
                <p className="koi-settings__group-title">自动推进等待时间</p>
                <Segmented<AutoWait>
                  value={settings.autoWait}
                  options={[
                    ['short', AUTO_LABEL.short],
                    ['normal', AUTO_LABEL.normal],
                    ['long', AUTO_LABEL.long],
                  ]}
                  onChange={value => onChange({ autoWait: value })}
                />
                <p className="koi-settings__desc">一段台词播完后停留多久，再自动推进到下一句。</p>
              </div>
            </>
          )}
        </div>

        <footer className="koi-panel__foot">
          <div className="koi-settings__foot-left">
            <span className="koi-settings__saved">更改即时生效</span>
            <button type="button" className="koi-btn koi-btn--ghost" onClick={onHome}>
              返回主页
            </button>
          </div>
          <button type="button" className="koi-btn koi-btn--primary" onClick={onClose}>
            完成并返回
          </button>
        </footer>
      </section>
    </div>
  );
}
