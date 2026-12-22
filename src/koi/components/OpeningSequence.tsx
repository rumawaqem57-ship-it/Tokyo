import { useEffect, type CSSProperties } from 'react';
import { ARCHIVE_MEMBERS } from '../archiveData';
import { getPerfTier } from '../liteMode';
import { LOCATION_IMAGES } from '../playback/locationImages';
import { TITLE_BG } from '../titleAssets';

interface Props {
  /** 第一幕实际场景背景图（由 Playback 按首句地点动态传入） */
  sceneBg?: string;
  /** 第一幕地点显示名（如「公寓」「教室」） */
  locationLabel?: string | null;
  /** 第一幕时段（如「夜」「昼」） */
  locationPhase?: string | null;
  /** 开场播完或被玩家跳过时触发 */
  onDone: () => void;
}

export const GAL_OPENING_DURATION_MS = 3450;

/**
 * 现代 Galgame × 鹰角映画风「开始游戏」序幕开场演出（约 3.45s）：
 * - 第一幕（0.00s–0.98s）：2.35:1 银幕黑边定帧 + 日系光束斜照 + 宽银幕城镇回忆胶片横移（借鉴《众生行记》《月行水上》）；
 * - 第二幕（0.86s–1.95s）：五位女主专属角色色丝带交错扫过 + 四片真实场景棱镜碎镜展开（借鉴《无忧梦呓》回忆碎镜，去掉军事雷达感）；
 * - 第三幕（1.88s–2.88s）：晨雾/星辉斜向光幕过渡 → 真实首幕场景柔焦浮现 + 衬线体「序幕 · 地点 / 时段」映画章卡；
 * - 第四幕（2.80s–3.45s）：银幕黑边拉开，丝滑交棒正文首句打字演出；任意点击或按键可立即跳过。
 */
export default function OpeningSequence({ sceneBg, locationLabel, locationPhase, onDone }: Props) {
  const lightOpening = getPerfTier() === 'lite';

  useEffect(() => {
    const timer = window.setTimeout(onDone, lightOpening ? 1950 : GAL_OPENING_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [lightOpening, onDone]);

  const reelArt = TITLE_BG;
  const officeArt = LOCATION_IMAGES['暮川事务所/一楼事务所']?.day ?? TITLE_BG;
  const cafeArt = LOCATION_IMAGES['温绫的咖啡馆/吧台']?.day ?? TITLE_BG;
  const shrineArt = LOCATION_IMAGES['公园/旧神社']?.night ?? TITLE_BG;
  const flowerArt = LOCATION_IMAGES['界境裂痕/白桔梗花境']?.night ?? TITLE_BG;
  const stageArt = sceneBg ?? officeArt;

  const chapterTitle = locationLabel || '初章';

  return (
    <div
      className={`koi-galop${lightOpening ? ' is-light-perf' : ''}`}
      role="presentation"
      onClick={event => {
        event.stopPropagation();
        onDone();
      }}
    >
      {/* 1. 幕底纸感/夜幕基底（1.95s 起渐退，无缝衔接底层真实首幕舞台） */}
      <div className="koi-galop__backdrop" aria-hidden>
        {!lightOpening && <div className="koi-galop__sunbeams" />}
        {!lightOpening && (
          <div className="koi-galop__bokeh">
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
        )}
      </div>

      {/* 2. 第一幕：日系映画宽银幕胶片窗（呈现城镇光影记忆，0.04s–1.12s） */}
      {!lightOpening && (
        <div className="koi-galop__reel-wrap" aria-hidden>
          <span className="koi-galop__hairline koi-galop__hairline--top" />
          <div className="koi-galop__reel">
            <div className="koi-galop__reel-img" style={{ backgroundImage: `url(${reelArt})` }} />
            <div className="koi-galop__reel-sheen" />
          </div>
          <span className="koi-galop__hairline koi-galop__hairline--bot" />
        </div>
      )}

      {/* 3. 第二幕：五位女主角色印象色丝带（0.84s–1.62s） */}
      {!lightOpening && (
        <div className="koi-galop__ribbons" aria-hidden>
          {ARCHIVE_MEMBERS.map((member, idx) => (
            <span
              key={member.id}
              className="koi-galop__ribbon"
              style={{
                background: member.color,
                animationDelay: `${840 + idx * 65}ms`,
              }}
            />
          ))}
        </div>
      )}

      {/* 4. 第二幕：四片真实场景棱镜回忆碎窗（借鉴《无忧梦呓》碎镜，配精细珍珠/暖金矢量边） */}
      {!lightOpening && (
        <div className="koi-galop__shards" aria-hidden>
          <div className="koi-galop__shard koi-galop__shard--main">
            <div className="koi-galop__shard-art" style={{ backgroundImage: `url(${officeArt})` }} />
            <svg className="koi-galop__shard-rim" viewBox="0 0 100 100" preserveAspectRatio="none">
              <polygon
                points="50,15 76,50 50,85 24,50"
                fill="none"
                stroke="var(--galop-gold)"
                strokeWidth="1.6"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </div>

          <div className="koi-galop__shard koi-galop__shard--tr">
            <div className="koi-galop__shard-art" style={{ backgroundImage: `url(${flowerArt})` }} />
            <svg className="koi-galop__shard-rim" viewBox="0 0 100 100" preserveAspectRatio="none">
              <polygon
                points="57,10 91,8 84,46 61,39"
                fill="none"
                stroke="var(--galop-rim)"
                strokeWidth="1.2"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </div>

          <div className="koi-galop__shard koi-galop__shard--bl">
            <div className="koi-galop__shard-art" style={{ backgroundImage: `url(${cafeArt})` }} />
            <svg className="koi-galop__shard-rim" viewBox="0 0 100 100" preserveAspectRatio="none">
              <polygon
                points="9,54 39,59 44,91 14,89"
                fill="none"
                stroke="var(--galop-rim)"
                strokeWidth="1.2"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </div>

          <div className="koi-galop__shard koi-galop__shard--tl">
            <div className="koi-galop__shard-art" style={{ backgroundImage: `url(${shrineArt})` }} />
            <svg className="koi-galop__shard-rim" viewBox="0 0 100 100" preserveAspectRatio="none">
              <polygon
                points="13,15 41,20 35,41 16,35"
                fill="none"
                stroke="var(--galop-gold)"
                strokeOpacity="0.88"
                strokeWidth="1.3"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </div>
        </div>
      )}

      {/* 5. 光幕斜向过渡面（柔亮光带，替代硬核工程警戒带，1.78s–2.36s） */}
      {!lightOpening && <div className="koi-galop__veil-sweep" aria-hidden />}

      {/* 6. 第三幕：剧场级 Galgame 序幕章卡（浮于首幕实景柔暗幕之上，1.94s–2.98s） */}
      <div className="koi-galop__card-scrim" style={{ '--galop-scene': 'url(' + stageArt + ')' } as CSSProperties} aria-hidden />
      <div className="koi-galop__card" aria-hidden>
        <span className="koi-galop__eyebrow">序幕</span>
        <div className="koi-galop__divider">
          <i className="koi-galop__rule koi-galop__rule--l" />
          <svg className="koi-galop__star" viewBox="0 0 24 24" fill="none">
            <path
              d="M12 1.5 L14.4 9.6 L22.5 12 L14.4 14.4 L12 22.5 L9.6 14.4 L1.5 12 L9.6 9.6 Z"
              fill="var(--galop-gold)"
            />
          </svg>
          <i className="koi-galop__rule koi-galop__rule--r" />
        </div>
        <h2 className="koi-galop__place">
          <span>{chapterTitle}</span>
          {locationPhase ? <em className="koi-galop__phase">{locationPhase}</em> : null}
        </h2>
        <span className="koi-galop__diamond-dot" />
      </div>

      {/* 7. 2.35:1 剧场电影上下黑边（2.78s 起丝滑拉开，交棒正文舞台） */}
      <div className="koi-galop__bar koi-galop__bar--top" aria-hidden />
      <div className="koi-galop__bar koi-galop__bar--bottom" aria-hidden>
        <span className="koi-galop__skip">点击任意处跳过</span>
      </div>
    </div>
  );
}
