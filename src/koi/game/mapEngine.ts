import { HERO_IDS, type HeroId } from '../playback/characters.ts';
import { imagesFor } from '../playback/locations.ts';
import { resolveBoardCommissions, type CommissionItem } from './commissions.ts';
import type { StatData } from './mvuState.ts';

export type MapLayer = 'surface' | 'rift';
export const MAP_VIEWBOX = { width: 320, height: 340 } as const;

export interface MapBookmark {
  nodeId: string;
  layer: MapLayer;
  path: string;
  label: string;
  setAt: string;
}

export interface MapNodeDef {
  id: string;
  name: string;
  shortName: string;
  layer: MapLayer;
  parentKey: string;
  district: string;
  tag: string;
  desc: string;
  x: number;
  y: number;
  subLocations: readonly string[];
  linkedSurfaceId?: string;
  linkedRiftIds?: readonly string[];
}

export const SURFACE_NODES: readonly MapNodeDef[] = [
  {
    id: 'office', name: '暮川事务所', shortName: '事务所', layer: 'surface', parentKey: '暮川事务所',
    district: '老街核心', tag: '据点', desc: '一楼接委托，二楼是起居的地方。', x: 152, y: 166,
    subLocations: ['一楼事务所', '二楼客厅', '二楼厨房', '二楼林栖房间', '二楼主角房间'],
  },
  {
    id: 'cafe', name: '织语咖啡馆', shortName: '织语馆', layer: 'surface', parentKey: '温绫的咖啡馆',
    district: '老街核心', tag: '情报', desc: '温绫在吧台照看生意，也听得到街坊带来的消息。', x: 218, y: 138,
    subLocations: ['吧台', '靠窗座位', '后厨'], linkedRiftIds: ['rift-market'],
  },
  {
    id: 'street', name: '商店街与城西老街', shortName: '城西老街', layer: 'surface', parentKey: '商店街',
    district: '城西旧区', tag: '市井', desc: '街坊在这里买菜吃饭，旧花店就在老街尽头。', x: 78, y: 204,
    subLocations: ['街道', '城西旧花店', '超市', '小餐馆', '药店', '雨夜旧巷'], linkedRiftIds: ['rift-flower'],
  },
  {
    id: 'park', name: '北郊公园', shortName: '北郊公园', layer: 'surface', parentKey: '公园',
    district: '北郊绿带', tag: '巡查', desc: '沿步道可走到湖边，长椅适合歇脚。', x: 118, y: 90,
    subLocations: ['步道', '湖边', '长椅'],
  },
  {
    id: 'shrine', name: '北郊旧神社', shortName: '旧神社', layer: 'surface', parentKey: '旧神社',
    district: '北郊高地', tag: '镇眼', desc: '旧神社拜殿后连着焚录镇眼与深处鸟居。', x: 226, y: 74,
    subLocations: ['旧神社', '深处鸟居'], linkedRiftIds: ['rift-snow'],
  },
  {
    id: 'apartment', name: '江晚照的公寓', shortName: '旧公寓', layer: 'surface', parentKey: '江晚照的公寓',
    district: '东岸旧宅', tag: '修书', desc: '江晚照常在这里修书，楼旁的暗巷通往镜廊裂痕。', x: 248, y: 214,
    subLocations: ['客厅', '卧室', '公寓暗巷'], linkedRiftIds: ['rift-mirror'],
  },
  {
    id: 'sanatorium', name: '废弃疗养院', shortName: '疗养院', layer: 'surface', parentKey: '废弃疗养院',
    district: '西郊荒地', tag: '高危', desc: '荒废大厅连着旧病房，外围另有暗道。', x: 52, y: 116,
    subLocations: ['荒废大厅', '旧病房走廊', '地下配电室', '外围暗道'], linkedRiftIds: ['rift-deep'],
  },
  {
    id: 'station', name: '南区电车站', shortName: '南区车站', layer: 'surface', parentKey: '车站',
    district: '南区轨交', tag: '轨交', desc: '候车区通向站台，末班电车从这里发车。', x: 164, y: 276,
    subLocations: ['候车区', '站台', '末班车厢'], linkedRiftIds: ['rift-platform'],
  },
];

export const RIFT_NODES: readonly MapNodeDef[] = [
  {
    id: 'rift-flower', name: '白桔梗花境', shortName: '白桔梗', layer: 'rift', parentKey: '界境裂痕',
    district: '城西错页', tag: '怪谈', desc: '藏在旧花店后的脱墨错页会扰乱来客的时间感。', x: 94, y: 184,
    subLocations: ['白桔梗花境'], linkedSurfaceId: 'street',
  },
  {
    id: 'rift-platform', name: '第四站台', shortName: '第四站台', layer: 'rift', parentKey: '界境裂痕',
    district: '轨交夹缝', tag: '怪谈', desc: '末班车尾厢有时会驶入这座站台，广播会点名。', x: 164, y: 274,
    subLocations: ['第四站台'], linkedSurfaceId: 'station',
  },
  {
    id: 'rift-mirror', name: '镜廊回廊', shortName: '镜廊回廊', layer: 'rift', parentKey: '界境裂痕',
    district: '东岸暗巷', tag: '怪谈', desc: '白雾中的回廊排满穿衣镜，镜中倒影会慢半拍。', x: 254, y: 202,
    subLocations: ['镜廊回廊'], linkedSurfaceId: 'apartment',
  },
  {
    id: 'rift-snow', name: '古神雪原', shortName: '古神雪原', layer: 'rift', parentKey: '界境裂痕',
    district: '北郊高地', tag: '神域', desc: '旧神社裂痕另一侧的雪原。', x: 224, y: 78,
    subLocations: ['古神雪原'], linkedSurfaceId: 'shrine',
  },
  {
    id: 'rift-market', name: '夜航黑市', shortName: '夜航黑市', layer: 'rift', parentKey: '界境裂痕',
    district: '老街暗门', tag: '书肆', desc: '从老街暗门进去，可到温绫主理的夜航书肆与典名市。', x: 204, y: 152,
    subLocations: ['夜航黑市'], linkedSurfaceId: 'cafe',
  },
  {
    id: 'rift-deep', name: '深层裂隙', shortName: '深层裂隙', layer: 'rift', parentKey: '界境裂痕',
    district: '西郊浊源', tag: '高危', desc: '废弃疗养院一带通往裂痕的深处。', x: 56, y: 118,
    subLocations: ['深层裂隙'], linkedSurfaceId: 'sanatorium',
  },
];

export const ALL_MAP_NODES = [...SURFACE_NODES, ...RIFT_NODES];
export const MAP_NODE_BY_ID: Readonly<Record<string, MapNodeDef | undefined>> =
  Object.fromEntries(ALL_MAP_NODES.map(node => [node.id, node]));

export interface ResolvedMapLocation {
  layer: MapLayer;
  nodeId: string;
  subLocation: string;
  path: string;
  isDynamic: boolean;
  dynamicLabel?: string;
}

export interface HeroineMapPin {
  heroId: HeroId;
  nodeId: string;
  layer: MapLayer;
  isPresent: boolean;
}

export interface MapCommissionBadge extends CommissionItem {
  nodeId: string;
  layer: MapLayer;
  surfaceLinkNodeId?: string;
  isLive: boolean;
}

export interface ResolvedMapNode extends MapNodeDef {
  heroines: HeroineMapPin[];
  commissions: MapCommissionBadge[];
  hasLiveCommission: boolean;
  isCurrent: boolean;
  isBookmarked: boolean;
  previewImage?: string;
}

export function subLocationPath(node: MapNodeDef, sub: string): string {
  return [node.parentKey, sub].filter(Boolean).join('/');
}

export function previewImageFor(node: MapNodeDef, sub: string, isNight: boolean): string | undefined {
  const path = node.id === 'shrine' && sub === '旧神社' ? '公园/旧神社' : subLocationPath(node, sub);
  const { day, night } = imagesFor({ path, displayName: sub });
  return isNight ? night ?? day : day ?? night;
}

export function isNightFromStat(statData: StatData, fallbackNight = false): boolean {
  const time = statData.世界.当前时间;
  if (/夜|晚|午夜|凌晨|深夜/.test(time)) return true;
  if (/昼|早|上午|午后|下午|白天/.test(time)) return false;
  return fallbackNight;
}

const DYNAMIC_NODE_ID = 'dynamic-current';
const RIFT_PARENT = '界境裂痕';
const PATH_SEPARATOR = /[/／]/;

function pathSegments(path: string): string[] {
  return path.split(PATH_SEPARATOR).map(segment => segment.trim()).filter(Boolean);
}

const FLOWER_SHOP = '城西旧花店';

const SURFACE_ALIASES: Readonly<Record<string, readonly string[]>> = {
  office: ['万事屋'],
  cafe: ['咖啡馆', '织语'],
  street: ['老街', '旧花店', '花店'],
  shrine: ['神社', '鸟居'],
  apartment: ['公寓'],
  station: ['电车站'],
};

const SURFACE_NAMES = SURFACE_NODES.flatMap(node =>
  [node.name, node.shortName, node.parentKey, ...(SURFACE_ALIASES[node.id] ?? [])]
    .map(name => ({ name, node })),
).sort((a, b) => b.name.length - a.name.length);

const SURFACE_SUBS = SURFACE_NODES.flatMap(node => {
  const names = node.subLocations.map(name => ({ name, node, sub: name }));
  if (node.id === 'street') {
    names.push({ name: '旧花店', node, sub: FLOWER_SHOP }, { name: '花店', node, sub: FLOWER_SHOP });
  }
  return names;
}).sort((a, b) => b.name.length - a.name.length);

function matchSurfaceSub(node: MapNodeDef, text: string): string | undefined {
  if (node.id === 'office' && /^二楼.+房间$/.test(text) && text !== '二楼林栖房间') {
    return '二楼主角房间';
  }
  return SURFACE_SUBS.find(entry => entry.node === node && text === entry.name)?.sub
    ?? SURFACE_SUBS.find(entry => entry.node === node && text.includes(entry.name))?.sub;
}

export function resolveMapLocation(locationText: string, scenePath?: string): ResolvedMapLocation {
  const raw = locationText.trim() || scenePath?.trim() || '';
  const segments = pathSegments(raw);
  const first = segments[0] ?? '';
  const last = segments.at(-1) ?? '';

  let node = RIFT_NODES.find(candidate => segments.some(segment => segment === candidate.name || segment === candidate.shortName))
    ?? RIFT_NODES.find(candidate => raw.includes(candidate.name));
  let subLocation = node?.name;

  if (!node && raw === RIFT_PARENT) {
    // 没写裂痕子地点时，沿用场景背景的深层裂隙兜底。
    node = MAP_NODE_BY_ID['rift-deep'];
  } else if (!node && first !== RIFT_PARENT) {
    // 场景背景把神社图片放在公园目录，地图上两处各有一个节点。
    const isShrinePath = first === '公园' && /旧神社|深处鸟居/.test(last);
    node = isShrinePath ? MAP_NODE_BY_ID.shrine : SURFACE_NAMES.find(entry => entry.name === first)?.node;
    if (node) {
      subLocation = matchSurfaceSub(node, last) ?? (segments.length > 1 ? last : undefined);
    } else {
      const parent = SURFACE_NAMES.find(entry => first.includes(entry.name));
      const sub = SURFACE_SUBS.find(entry => last === entry.name)
        ?? SURFACE_SUBS.find(entry => raw.includes(entry.name));
      node = parent?.node ?? sub?.node;
      if (node) {
        subLocation = sub?.node === node ? sub.sub : matchSurfaceSub(node, last);
        if (!subLocation && segments.length > 1) subLocation = last;
      }
    }
  }

  if (!node) {
    return { layer: 'surface', nodeId: DYNAMIC_NODE_ID, subLocation: last, path: raw, isDynamic: true, dynamicLabel: raw };
  }
  subLocation ??= node.subLocations[0];
  return {
    layer: node.layer, nodeId: node.id, subLocation,
    path: subLocationPath(node, subLocation), isDynamic: false,
  };
}

const HERO_HOME: Record<HeroId, string> = {
  林栖: 'office', 谢霜序: 'street', 温绫: 'cafe', 姜眠: 'street', 江晚照: 'apartment',
};

const HERO_LOCATION_HINTS: readonly [nodeId: string, hint: RegExp][] = [
  ['rift-market', /夜航|黑市|书肆|典名/],
  ['cafe', /咖啡馆|织语|吧台/],
  ['apartment', /公寓|北窗|书案|修补旧书/],
  ['street', /花店|老街|商店街/],
  ['shrine', /神社|鸟居/],
  ['park', /公园|湖边/],
  ['station', /车站|站台|电车/],
  ['sanatorium', /疗养院|病房/],
  ['office', /事务所|一楼|二楼|看家/],
];

export function resolveHeroineMapPins(statData: StatData, playerLoc: ResolvedMapLocation): HeroineMapPin[] {
  return HERO_IDS.map(heroId => {
    if (statData.战局.在场搭档.includes(heroId)) {
      return { heroId, nodeId: playerLoc.nodeId, layer: playerLoc.layer, isPresent: true };
    }
    const status = statData.女主[heroId].当前状态;
    const nodeId = HERO_LOCATION_HINTS.find(([, hint]) => hint.test(status))?.[0] ?? HERO_HOME[heroId];
    return { heroId, nodeId, layer: nodeId === 'rift-market' ? 'rift' : 'surface', isPresent: false };
  });
}

export function resolveMapCommissions(statData: StatData): {
  activeCommissionId: string | null;
  badges: MapCommissionBadge[];
} {
  const { items, activeId } = resolveBoardCommissions(statData);
  return {
    activeCommissionId: activeId,
    badges: items.map(item => {
      const primary = resolveMapLocation(item.locationPath, item.locationLabel);
      const label = primary.isDynamic ? resolveMapLocation(item.locationLabel) : primary;
      const { nodeId, layer } = label.isDynamic ? primary : label;
      const surfaceLinkNodeId = MAP_NODE_BY_ID[nodeId]?.linkedSurfaceId;
      return { ...item, nodeId, layer, surfaceLinkNodeId, isLive: item.id === activeId };
    }),
  };
}

export function buildMapSnapshot(
  statData: StatData,
  options?: { scenePath?: string; bookmark?: MapBookmark | null; fallbackNight?: boolean },
): {
  isNight: boolean;
  playerLoc: ResolvedMapLocation;
  activeCommissionId: string | null;
  nodes: ResolvedMapNode[];
  byId: Record<string, ResolvedMapNode>;
  heroPins: HeroineMapPin[];
} {
  const isNight = isNightFromStat(statData, options?.fallbackNight);
  const playerLoc = resolveMapLocation(statData.世界.当前地点, options?.scenePath);
  const heroPins = resolveHeroineMapPins(statData, playerLoc);
  const { activeCommissionId, badges } = resolveMapCommissions(statData);
  const nodeDefs = [...ALL_MAP_NODES];

  if (playerLoc.isDynamic) {
    const name = playerLoc.dynamicLabel || '未知地点';
    const parentKey = pathSegments(playerLoc.path).slice(0, -1).join('/');
    nodeDefs.push({
      id: DYNAMIC_NODE_ID, layer: 'surface', name, shortName: playerLoc.subLocation || name,
      parentKey, district: '新地点', tag: '当前', desc: '主线剧情中出现的地点。', x: 156, y: 226,
      subLocations: playerLoc.subLocation ? [playerLoc.subLocation] : [],
    });
  }

  const bookmark = options?.bookmark;
  const nodes = nodeDefs.map((node): ResolvedMapNode => {
    const isCurrent = node.id === playerLoc.nodeId;
    const isBookmarked = bookmark?.nodeId === node.id && bookmark.layer === node.layer
      && (node.id !== DYNAMIC_NODE_ID || bookmark.path === playerLoc.path);
    const commissions = badges.filter(badge => badge.nodeId === node.id || badge.surfaceLinkNodeId === node.id);
    const sub = isCurrent ? playerLoc.subLocation : node.subLocations[0];
    return {
      ...node,
      heroines: heroPins.filter(pin => pin.nodeId === node.id),
      commissions,
      hasLiveCommission: commissions.some(badge => badge.isLive),
      isCurrent,
      isBookmarked,
      previewImage: node.id === DYNAMIC_NODE_ID ? undefined : previewImageFor(node, sub, isNight),
    };
  });

  return {
    isNight, playerLoc, activeCommissionId, nodes,
    byId: Object.fromEntries(nodes.map(node => [node.id, node])),
    heroPins,
  };
}

export function buildTravelPrompt(
  target: { path: string; label: string; layer: MapLayer },
  options?: { currentPath?: string; party?: readonly HeroId[]; playerName?: string },
): string {
  const path = target.path.trim();
  const label = target.label.trim() || path;
  const currentPath = options?.currentPath?.trim();
  const party = options?.party?.filter(hero => hero !== options.playerName).join('、');
  const subject = party ? `我和${party}` : '我';
  let prompt: string;
  if (currentPath && resolveMapLocation(currentPath).path === resolveMapLocation(path || label).path) {
    prompt = `${subject}在${label}环视巡查，留意周围的动静。`;
  } else if (target.layer === 'rift') {
    prompt = `${subject}循着裂痕入口踏入${label}，先查看入口附近的情况。`;
  } else {
    prompt = `${subject}动身前往${label}，到地方后先看看周围的情况。`;
  }
  return prompt.replaceAll('{{', '｛｛');
}

type MapPoint = { x: number; y: number };
type MapViewport = { width: number; height: number };

function clampMapAxis(offset: number, mapSize: number, viewportSize: number): number {
  // 留出至少一段可见地图，同时允许边缘节点移到视口中心。
  const visible = Math.min(48, mapSize / 2, viewportSize / 2);
  return Math.min(viewportSize - visible, Math.max(visible - mapSize, offset));
}

export function clampMapOffset(offset: MapPoint, scale: number, viewport: MapViewport): MapPoint {
  return {
    x: clampMapAxis(offset.x, MAP_VIEWBOX.width * scale, viewport.width),
    y: clampMapAxis(offset.y, MAP_VIEWBOX.height * scale, viewport.height),
  };
}

export function computeCenterOffset(point: MapPoint, scale: number, viewport: MapViewport): MapPoint {
  return clampMapOffset({
    x: viewport.width / 2 - point.x * scale,
    y: viewport.height / 2 - point.y * scale,
  }, scale, viewport);
}
