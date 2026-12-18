import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { HEROINES, type HeroId } from '../playback/characters.ts';
import type { StatData } from '../game/mvuState.ts';
import {
  MAP_VIEWBOX,
  buildMapSnapshot,
  buildTravelPrompt,
  clampMapOffset,
  computeCenterOffset,
  previewImageFor,
  subLocationPath,
  type MapBookmark,
  type MapLayer,
  type ResolvedMapNode,
} from '../game/mapEngine.ts';
import { DRAG_THRESHOLD_PX, formatNowTime, isDragMoved } from '../game/phoneStore.ts';

type MapFilter = 'all' | 'commission' | 'heroine';

export interface PhoneMapAppProps {
  statData: StatData;
  scenePath?: string;
  bookmark: MapBookmark | null;
  connected?: boolean;
  generating?: boolean;
  playerName?: string;
  onBack: () => void;
  onBookmarkChange: (next: MapBookmark | null) => void;
  onTravel: (prompt: string) => void;
  onOpenCommission: (commissionId: string) => void;
  onOpenContact: (heroId: HeroId) => void;
  onMinimize?: () => void;
  onNotice?: (text: string) => void;
}

const SurfaceBasemap = memo(function SurfaceBasemap() {
  return (
    <svg className="koi-mp-svg" viewBox="0 0 320 340" aria-hidden>
      {/* 绿地与山坡 */}
      <path className="koi-mp-park" d="M74 52 C104 38, 152 44, 170 76 C178 96, 162 122, 126 124 C86 126, 62 96, 74 52 Z" />
      <ellipse className="koi-mp-water" cx="126" cy="86" rx="22" ry="11" />
      <path className="koi-mp-hill" d="M188 38 C232 28, 282 48, 286 92 C272 114, 214 114, 192 92 Z" />
      <path className="koi-mp-hill" d="M16 84 C44 72, 74 88, 78 134 C62 152, 24 148, 14 124 Z" />
      {/* 暮川灵脉界河 */}
      <path className="koi-mp-river" d="M182 0 C176 48, 198 92, 224 134 C244 166, 224 224, 242 276 C250 302, 266 322, 284 340" />
      {/* 街区底块 */}
      <rect className="koi-mp-block" x="72" y="156" width="56" height="58" rx="8" />
      <rect className="koi-mp-block" x="136" y="148" width="46" height="52" rx="8" />
      <rect className="koi-mp-block" x="190" y="142" width="40" height="40" rx="8" />
      <rect className="koi-mp-block" x="238" y="178" width="52" height="52" rx="8" />
      <rect className="koi-mp-block" x="122" y="246" width="84" height="52" rx="10" />
      {/* 主干道与路网 */}
      <path className="koi-mp-road-minor" d="M36 184 H296 M96 124 V246 M158 118 V276 M212 104 V252 M52 116 L118 90 L226 74" />
      <path className="koi-mp-road-major" d="M24 176 Q140 166, 298 188 M160 112 Q162 200, 164 316" />
      {/* 南区电车轨交 */}
      <path className="koi-mp-rail" d="M14 282 Q164 274, 306 266" />
      {/* 桥面标注 */}
      <line className="koi-mp-bridge" x1="226" y1="172" x2="246" y2="178" />
      <text className="koi-mp-label" x="26" y="42">NORTH · 北郊</text>
      <text className="koi-mp-label" x="22" y="232">WEST · 城西老街</text>
      <text className="koi-mp-label" x="218" y="306">SOUTH RAIL</text>
    </svg>
  );
});

const RiftBasemap = memo(function RiftBasemap() {
  return (
    <svg className="koi-mp-svg" viewBox="0 0 320 340" aria-hidden>
      {/* 雷达同心环与扫描网格 */}
      <g className="koi-mp-rift-grid">
        <path d="M0 85 H320 M0 170 H320 M0 255 H320 M80 0 V340 M160 0 V340 M240 0 V340" />
        <circle cx="160" cy="170" r="56" />
        <circle cx="160" cy="170" r="108" />
        <circle cx="160" cy="170" r="154" />
      </g>
      {/* 裂隙灵脉连线 */}
      <path className="koi-mp-rift-link" d="M56 118 L94 184 L164 274 L254 202 L204 152 L224 78 L94 184" />
      <circle className="koi-mp-rift-aura" cx="94" cy="184" r="26" />
      <circle className="koi-mp-rift-aura" cx="164" cy="274" r="24" />
      <circle className="koi-mp-rift-aura" cx="254" cy="202" r="22" />
      <circle className="koi-mp-rift-aura" cx="224" cy="78" r="22" />
      <circle className="koi-mp-rift-aura" cx="204" cy="152" r="20" />
      <circle className="koi-mp-rift-aura" cx="56" cy="118" r="24" />
      <text className="koi-mp-label is-rift" x="20" y="34">RIFT RADAR // 界境夹缝</text>
      <text className="koi-mp-label is-rift" x="196" y="324">ANOMALY LAYER</text>
    </svg>
  );
});

interface PinButtonProps {
  node: ResolvedMapNode;
  selected: boolean;
  dimmed: boolean;
  onSelect: (node: ResolvedMapNode) => void;
}

const MapPin = memo(function MapPin({ node, selected, dimmed, onSelect }: PinButtonProps) {
  const showHero = node.heroines.slice(0, 2);
  return (
    <button
      type="button"
      className={
        'koi-mp-pin'
        + (node.layer === 'rift' ? ' is-rift' : '')
        + (node.isCurrent ? ' is-current' : '')
        + (node.hasLiveCommission ? ' is-alert' : '')
        + (node.isBookmarked ? ' is-marked' : '')
        + (selected ? ' is-selected' : '')
        + (dimmed ? ' is-dim' : '')
      }
      style={{ left: `${node.x}px`, top: `${node.y}px` }}
      data-testid={`map-pin-${node.id}`}
      aria-label={`${node.name}${node.isCurrent ? '（当前位置）' : ''}`}
      onClick={e => {
        e.stopPropagation();
        onSelect(node);
      }}
    >
      <span className="koi-mp-pin__dot" aria-hidden>
        {(node.isCurrent || node.hasLiveCommission) && <i className="koi-mp-pin__pulse" />}
      </span>
      <span className="koi-mp-pin__tag">
        {node.isBookmarked && <em className="koi-mp-pin__flag">⚑</em>}
        {node.shortName}
        {node.hasLiveCommission && <b className="koi-mp-pin__bang">!</b>}
        {!node.hasLiveCommission && node.commissions.length > 0 && <i className="koi-mp-pin__subdot" />}
      </span>
      {showHero.length > 0 && (
        <span className="koi-mp-pin__heroes" aria-hidden>
          {showHero.map(h => (
            <img key={h.heroId} src={HEROINES[h.heroId].avatar} alt="" loading="lazy" />
          ))}
          {node.heroines.length > 2 && <i>+{node.heroines.length - 2}</i>}
        </span>
      )}
    </button>
  );
});

export default function PhoneMapApp({
  statData,
  scenePath,
  bookmark,
  connected = false,
  generating = false,
  playerName,
  onBack,
  onBookmarkChange,
  onTravel,
  onOpenCommission,
  onOpenContact,
  onMinimize,
  onNotice,
}: PhoneMapAppProps) {
  const snapshot = useMemo(
    () => buildMapSnapshot(statData, { scenePath, bookmark }),
    [bookmark, scenePath, statData],
  );

  const [layer, setLayer] = useState<MapLayer>(() => snapshot.playerLoc.layer);
  const [filter, setFilter] = useState<MapFilter>('all');
  const [scale, setScale] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [rippleKey, setRippleKey] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sheetNode, setSheetNode] = useState<ResolvedMapNode | null>(null);
  const [selectedSub, setSelectedSub] = useState<string>('');

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const offsetRef = useRef(offset);
  const scaleRef = useRef(scale);
  const rafRef = useRef<number | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    baseX: number;
    baseY: number;
    moved: boolean;
  } | null>(null);

  offsetRef.current = offset;
  scaleRef.current = scale;

  const getViewportSize = useCallback(() => {
    const el = viewportRef.current;
    return el ? { width: el.clientWidth || 304, height: el.clientHeight || 420 } : { width: 304, height: 420 };
  }, []);

  const focusPoint = useCallback((point: { x: number; y: number }, targetScale = scaleRef.current) => {
    const vp = getViewportSize();
    const next = computeCenterOffset(point, targetScale, vp);
    setScale(targetScale);
    setOffset(next);
  }, [getViewportSize]);

  // 初次挂载时自动居中到当前位置
  useEffect(() => {
    const cur = snapshot.byId[snapshot.playerLoc.nodeId];
    if (cur) {
      const vp = getViewportSize();
      setOffset(computeCenterOffset({ x: cur.x, y: cur.y }, 1, vp));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 同步当前选中节点快照
  useEffect(() => {
    if (!selectedId) return;
    const latest = snapshot.byId[selectedId];
    if (latest) setSheetNode(latest);
  }, [selectedId, snapshot.byId]);

  useEffect(() => () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
  }, []);

  const surfaceNodes = useMemo(
    () => snapshot.nodes.filter(n => n.layer === 'surface'),
    [snapshot.nodes],
  );
  const riftNodes = useMemo(
    () => snapshot.nodes.filter(n => n.layer === 'rift'),
    [snapshot.nodes],
  );

  const isDimmed = useCallback((node: ResolvedMapNode) => {
    if (filter === 'commission') return node.commissions.length === 0;
    if (filter === 'heroine') return node.heroines.length === 0;
    return false;
  }, [filter]);

  const selectNode = useCallback((node: ResolvedMapNode) => {
    setSelectedId(node.id);
    setSheetNode(node);
    setSelectedSub(node.isCurrent ? snapshot.playerLoc.subLocation : (node.subLocations[0] ?? ''));
    const vp = getViewportSize();
    // 底部抽屉占约 180px，居中偏上让选中地标留在抽屉上方视野中央
    const adjustedVp = { width: vp.width, height: Math.max(180, vp.height - 170) };
    setOffset(computeCenterOffset({ x: node.x, y: node.y }, scaleRef.current, adjustedVp));
  }, [getViewportSize, snapshot.playerLoc.subLocation]);

  const switchLayer = useCallback((nextLayer: MapLayer, focusNodeId?: string) => {
    if (nextLayer !== layer) {
      setLayer(nextLayer);
      setRippleKey(k => k + 1);
    }
    if (focusNodeId && snapshot.byId[focusNodeId]) {
      selectNode(snapshot.byId[focusNodeId]);
    } else if (selectedId && snapshot.byId[selectedId]?.layer !== nextLayer) {
      setSelectedId(null);
    }
  }, [layer, selectNode, selectedId, snapshot.byId]);

  const locatePlayer = useCallback(() => {
    const cur = snapshot.byId[snapshot.playerLoc.nodeId];
    if (!cur) return;
    if (cur.layer !== layer) {
      setLayer(cur.layer);
      setRippleKey(k => k + 1);
    }
    setSelectedId(null);
    focusPoint({ x: cur.x, y: cur.y }, 1);
  }, [focusPoint, layer, snapshot.byId, snapshot.playerLoc.nodeId]);

  const toggleZoom = useCallback(() => {
    const nextScale = scaleRef.current > 1.2 ? 1 : 1.45;
    const anchor = (selectedId && snapshot.byId[selectedId]) || snapshot.byId[snapshot.playerLoc.nodeId] || { x: MAP_VIEWBOX.width / 2, y: MAP_VIEWBOX.height / 2 };
    focusPoint({ x: anchor.x, y: anchor.y }, nextScale);
  }, [focusPoint, selectedId, snapshot.byId, snapshot.playerLoc.nodeId]);

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      baseX: offsetRef.current.x,
      baseY: offsetRef.current.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.moved && isDragMoved(dx, dy, DRAG_THRESHOLD_PX)) {
      d.moved = true;
      setDragging(true);
    }
    if (!d.moved) return;
    const vp = getViewportSize();
    const clamped = clampMapOffset({ x: d.baseX + dx, y: d.baseY + dy }, scaleRef.current, vp);
    offsetRef.current = clamped;
    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        if (stageRef.current) {
          stageRef.current.style.transform = `translate3d(${offsetRef.current.x}px, ${offsetRef.current.y}px, 0) scale(${scaleRef.current})`;
        }
      });
    }
  };

  const handlePointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (d.moved) {
      setDragging(false);
      setOffset(offsetRef.current);
    } else if (selectedId) {
      setSelectedId(null);
    }
  };

  const activeNode = selectedId ? (snapshot.byId[selectedId] ?? sheetNode) : sheetNode;
  const activeSub = activeNode
    ? (activeNode.subLocations.includes(selectedSub) ? selectedSub : (activeNode.subLocations[0] ?? ''))
    : '';
  const activePath = activeNode ? subLocationPath(activeNode, activeSub) : '';
  const activePreview = activeNode ? previewImageFor(activeNode, activeSub, snapshot.isNight) : undefined;
  const isAtTarget = Boolean(
    activeNode?.isCurrent && (!activeSub || activeSub === snapshot.playerLoc.subLocation),
  );
  const isBookmarkedTarget = Boolean(
    activeNode && bookmark && bookmark.nodeId === activeNode.id && bookmark.layer === activeNode.layer
    && (!activePath || bookmark.path === activePath),
  );

  const handleToggleBookmark = () => {
    if (!activeNode) return;
    if (isBookmarkedTarget) {
      onBookmarkChange(null);
      onNotice?.('已取消下一站标记');
      return;
    }
    onBookmarkChange({
      nodeId: activeNode.id,
      layer: activeNode.layer,
      path: activePath || activeNode.name,
      label: activeSub && activeSub !== activeNode.name ? `${activeNode.shortName}·${activeSub}` : activeNode.name,
      setAt: formatNowTime(),
    });
    onNotice?.('已设为下一站，主线可感知');
  };

  const handleTravel = () => {
    if (!activeNode) return;
    const label = activeSub && activeSub !== activeNode.name ? `${activeNode.name}（${activeSub}）` : activeNode.name;
    const prompt = buildTravelPrompt(
      { path: activePath || activeNode.name, label, layer: activeNode.layer },
      { currentPath: snapshot.playerLoc.path, party: statData.战局.在场搭档, playerName },
    );
    onTravel(prompt);
    if (connected) {
      onMinimize?.();
    } else {
      onNotice?.(`演示模式：已生成前往「${label}」行动指令`);
    }
  };

  const linkedPortalNode = activeNode
    ? (activeNode.layer === 'surface' && activeNode.linkedRiftIds?.[0]
      ? snapshot.byId[activeNode.linkedRiftIds[0]]
      : activeNode.linkedSurfaceId
        ? snapshot.byId[activeNode.linkedSurfaceId]
        : undefined)
    : undefined;

  return (
    <div
      className={`koi-ph-app koi-mp${layer === 'rift' ? ' is-rift' : ''}${snapshot.isNight ? ' is-night' : ''}`}
      data-testid="phone-map-app"
      data-layer={layer}
    >
      <header className="koi-ph-nav">
        <button type="button" className="koi-ph-nav__back" data-testid="phone-map-back-desktop" onClick={onBack}>
          ‹ 桌面
        </button>
        <div className="koi-ph-nav__center">
          <strong>暮川地图</strong>
          <span>{snapshot.playerLoc.subLocation || snapshot.playerLoc.path} · {snapshot.isNight ? '夜' : '昼'}</span>
        </div>
        <button
          type="button"
          className="koi-ph-nav__pill"
          data-testid="phone-map-locate"
          onClick={locatePlayer}
        >
          定位
        </button>
      </header>

      <div className="koi-mp-bar">
        <div className="koi-mp-seg" role="tablist" aria-label="地图图层">
          <span className={`koi-mp-seg__thumb${layer === 'rift' ? ' is-right' : ''}`} aria-hidden />
          <button
            type="button"
            role="tab"
            aria-selected={layer === 'surface'}
            className={layer === 'surface' ? 'is-active' : ''}
            data-testid="map-layer-surface"
            onClick={() => switchLayer('surface')}
          >
            暮川现世
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={layer === 'rift'}
            className={layer === 'rift' ? 'is-active' : ''}
            data-testid="map-layer-rift"
            onClick={() => switchLayer('rift')}
          >
            界境裂痕
          </button>
        </div>

        <div className="koi-mp-filters" role="group" aria-label="地图筛选">
          {([
            ['all', '全部'],
            ['commission', '委托'],
            ['heroine', '搭档'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={filter === key ? 'is-active' : ''}
              data-testid={`map-filter-${key}`}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div
        ref={viewportRef}
        className={`koi-mp-viewport${dragging ? ' is-dragging' : ''}`}
        data-testid="phone-map-viewport"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
      >
        {rippleKey > 0 && <span key={rippleKey} className="koi-mp-ripple" aria-hidden />}

        <div
          ref={stageRef}
          className={`koi-mp-stage${dragging ? ' is-dragging' : ''}`}
          style={{ transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})` }}
        >
          <div className={`koi-mp-layer is-surface${layer === 'surface' ? ' is-visible' : ''}`}>
            <SurfaceBasemap />
            {surfaceNodes.map(node => (
              <MapPin
                key={node.id}
                node={node}
                selected={selectedId === node.id}
                dimmed={isDimmed(node)}
                onSelect={selectNode}
              />
            ))}
          </div>

          <div className={`koi-mp-layer is-rift${layer === 'rift' ? ' is-visible' : ''}`}>
            <RiftBasemap />
            {riftNodes.map(node => (
              <MapPin
                key={node.id}
                node={node}
                selected={selectedId === node.id}
                dimmed={isDimmed(node)}
                onSelect={selectNode}
              />
            ))}
          </div>
        </div>

        {bookmark && !selectedId && (
          <button
            type="button"
            className="koi-mp-bookmark-pill"
            data-testid="map-bookmark-pill"
            onClick={() => switchLayer(bookmark.layer, bookmark.nodeId)}
          >
            <span>⚑ 下一站</span>
            <strong>{bookmark.label}</strong>
          </button>
        )}

        <div className="koi-mp-ctrls">
          <button type="button" aria-label="缩放地图" data-testid="map-zoom-btn" onClick={toggleZoom}>
            {scale > 1.2 ? '1×' : '1.5×'}
          </button>
          <button type="button" aria-label="回到我的位置" onClick={locatePlayer}>
            ◎
          </button>
        </div>

        <aside
          className={`koi-mp-sheet${selectedId ? ' is-open' : ''}`}
          data-testid="phone-map-sheet"
          aria-hidden={!selectedId}
        >
          {activeNode && (
            <>
              <div className="koi-mp-sheet__head">
                {activePreview && (
                  <img className="koi-mp-sheet__thumb" src={activePreview} alt={activeNode.name} loading="lazy" />
                )}
                <div className="koi-mp-sheet__title">
                  <div className="koi-mp-sheet__meta">
                    <span className="koi-ph-tier">{activeNode.district}</span>
                    <span className="koi-ph-tier">{activeNode.tag}</span>
                    {activeNode.isCurrent && <em className="koi-ph-here-pill">当前</em>}
                    {activeNode.isBookmarked && <em className="koi-mp-mark-pill">下一站</em>}
                  </div>
                  <h3>{activeNode.name}</h3>
                  <p>{activeNode.desc}</p>
                </div>
                <button
                  type="button"
                  className="koi-mp-sheet__close"
                  aria-label="收起地点详情"
                  onClick={() => setSelectedId(null)}
                >
                  ×
                </button>
              </div>

              {activeNode.subLocations.length > 1 && (
                <div className="koi-mp-subs" role="group" aria-label="子地点">
                  {activeNode.subLocations.map(sub => (
                    <button
                      key={sub}
                      type="button"
                      className={activeSub === sub ? 'is-active' : ''}
                      data-testid={`map-sub-${sub}`}
                      onClick={() => setSelectedSub(sub)}
                    >
                      {sub}
                    </button>
                  ))}
                </div>
              )}

              {(activeNode.heroines.length > 0 || activeNode.commissions.length > 0 || linkedPortalNode) && (
                <div className="koi-mp-links">
                  {activeNode.heroines.map(pin => (
                    <button
                      key={pin.heroId}
                      type="button"
                      className="koi-mp-chip is-hero"
                      data-testid={`map-hero-link-${pin.heroId}`}
                      onClick={() => onOpenContact(pin.heroId)}
                    >
                      <img src={HEROINES[pin.heroId].avatar} alt="" />
                      <span>{pin.heroId}{pin.isPresent ? '·在场' : ''}</span>
                    </button>
                  ))}
                  {activeNode.commissions.slice(0, 1).map(c => (
                    <button
                      key={c.id}
                      type="button"
                      className={`koi-mp-chip is-quest${c.isLive ? ' is-live' : ''}`}
                      data-testid={`map-quest-link-${c.id}`}
                      onClick={() => onOpenCommission(c.id)}
                    >
                      <span>{c.isLive ? '受托中' : c.code} · {c.title}</span>
                      <b>案卷 ›</b>
                    </button>
                  ))}
                  {linkedPortalNode && (
                    <button
                      type="button"
                      className="koi-mp-chip is-portal"
                      data-testid="map-portal-link"
                      onClick={() => switchLayer(linkedPortalNode.layer, linkedPortalNode.id)}
                    >
                      <span>{linkedPortalNode.layer === 'rift' ? '裂痕入口' : '现世入口'} · {linkedPortalNode.shortName}</span>
                      <b>切换 ›</b>
                    </button>
                  )}
                </div>
              )}

              <div className="koi-mp-sheet__foot">
                <button
                  type="button"
                  className="koi-ph-bd-cta is-pri"
                  disabled={generating}
                  data-testid="map-travel-btn"
                  onClick={handleTravel}
                >
                  {isAtTarget ? '巡查此处' : activeNode.layer === 'rift' ? '踏入裂痕' : '前往此处'}
                </button>
                <button
                  type="button"
                  className={`koi-ph-bd-cta is-sec${isBookmarkedTarget ? ' is-marked' : ''}`}
                  data-testid="map-bookmark-btn"
                  onClick={handleToggleBookmark}
                >
                  {isBookmarkedTarget ? '取消下一站' : '设为下一站'}
                </button>
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
