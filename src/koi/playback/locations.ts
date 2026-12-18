import type { SceneLocation } from '../script/types.ts';
import { LOCATION_IMAGES } from './locationImages.ts';

export interface LocationTheme {
  label: string;
  /** 昼间渐变（背景图未提供时的兜底） */
  day: string;
  /** 夜间渐变 */
  night: string;
  /** 真实背景图（用户提供后填这里，优先于渐变） */
  imageDay?: string;
  imageNight?: string;
}

const DEFAULT_THEME: LocationTheme = {
  label: '街景',
  day: 'linear-gradient(160deg, #f4ece0 0%, #e6d8c6 100%)',
  night: 'linear-gradient(160deg, #242a33 0%, #141821 100%)',
};

/**
 * 地点主题表。key 用 `[scene:父地点/…]` 的第一段；也接受末级地点名兜底。
 * 兼容《逢魔町》8 大父地点（含里世界「界境裂痕」）与原 koi 地点。
 */
const THEMES: Record<string, LocationTheme> = {
  暮川事务所: {
    label: '暮川事务所',
    day: 'linear-gradient(160deg, #f5ede0 0%, #e2cfb6 100%)',
    night: 'linear-gradient(160deg, #27242c 0%, #141219 100%)',
  },
  万事屋: {
    label: '暮川事务所',
    day: 'linear-gradient(160deg, #f5ede0 0%, #e2cfb6 100%)',
    night: 'linear-gradient(160deg, #27242c 0%, #141219 100%)',
  },
  温绫的咖啡馆: {
    label: '温绫的咖啡馆',
    day: 'linear-gradient(160deg, #f1e5d3 0%, #d8c0a0 100%)',
    night: 'linear-gradient(160deg, #2b2018 0%, #16100b 100%)',
  },
  商店街: {
    label: '商店街',
    day: 'linear-gradient(160deg, #f3eee4 0%, #dfd5c3 100%)',
    night: 'linear-gradient(160deg, #232732 0%, #12141b 100%)',
  },
  公园: {
    label: '公园',
    day: 'linear-gradient(160deg, #eaf0e6 0%, #cfd9ca 100%)',
    night: 'linear-gradient(160deg, #1b2429 0%, #0e1418 100%)',
  },
  旧神社: {
    label: '旧神社',
    day: 'linear-gradient(160deg, #efe7d5 0%, #d6c8aa 100%)',
    night: 'linear-gradient(160deg, #1c1f28 0%, #0d0f16 100%)',
  },
  车站: {
    label: '车站',
    day: 'linear-gradient(160deg, #eceff2 0%, #d4dbe2 100%)',
    night: 'linear-gradient(160deg, #1d242e 0%, #0e1218 100%)',
  },
  江晚照的公寓: {
    label: '江晚照的公寓',
    day: 'linear-gradient(160deg, #eeeae6 0%, #d9d1cb 100%)',
    night: 'linear-gradient(160deg, #241f2a 0%, #131018 100%)',
  },
  废弃疗养院: {
    label: '废弃疗养院',
    day: 'linear-gradient(160deg, #dde3e0 0%, #bcc6c1 100%)',
    night: 'linear-gradient(160deg, #1a2022 0%, #0d1013 100%)',
  },
  界境裂痕: {
    label: '界境裂痕',
    day: 'linear-gradient(160deg, #32243f 0%, #1b1426 100%)',
    night: 'linear-gradient(160deg, #211022 0%, #0b0610 100%)',
  },
  住宅: {
    label: '公寓',
    day: 'linear-gradient(160deg, #f6efe3 0%, #e8d9c4 100%)',
    night: 'linear-gradient(160deg, #2a2d36 0%, #15171d 100%)',
  },
  学校: {
    label: '大学',
    day: 'linear-gradient(160deg, #eef0ea 0%, #d8ddd4 100%)',
    night: 'linear-gradient(160deg, #202832 0%, #10151b 100%)',
  },
  店: {
    label: '便利店',
    day: 'linear-gradient(160deg, #f2efe8 0%, #e2dccd 100%)',
    night: 'linear-gradient(160deg, #1d242c 0%, #0e1216 100%)',
  },
  喫茶店: {
    label: '咖啡馆',
    day: 'linear-gradient(160deg, #f1e7d6 0%, #ddc9ab 100%)',
    night: 'linear-gradient(160deg, #2b2119 0%, #17110c 100%)',
  },
  餐厅: {
    label: '家庭餐厅',
    day: 'linear-gradient(160deg, #f7e9d9 0%, #ecd0b4 100%)',
    night: 'linear-gradient(160deg, #2c1f1a 0%, #15100d 100%)',
  },
  研究室: {
    label: '研究室',
    day: 'linear-gradient(160deg, #eef0f4 0%, #d8dde6 100%)',
    night: 'linear-gradient(160deg, #1e2530 0%, #101520 100%)',
  },
  社团: {
    label: '活动室',
    day: 'linear-gradient(160deg, #f2efe8 0%, #e1dbcd 100%)',
    night: 'linear-gradient(160deg, #22232a 0%, #121316 100%)',
  },
  网吧: {
    label: '网吧',
    day: 'linear-gradient(160deg, #e9e7e2 0%, #cfc9c0 100%)',
    night: 'linear-gradient(160deg, #18151f 0%, #0b0a10 100%)',
  },
  神社: {
    label: '神社',
    day: 'linear-gradient(160deg, #f1ead8 0%, #ddd2b4 100%)',
    night: 'linear-gradient(160deg, #1c2026 0%, #0e1116 100%)',
  },
};

export function themeFor(location?: SceneLocation, playerName?: string): LocationTheme {
  if (!location) return DEFAULT_THEME;
  const first = resolvePlayerName(location.path.split('/')[0]?.trim() ?? '', playerName);
  const display = resolvePlayerName(location.displayName, playerName);
  return THEMES[display] ?? THEMES[first] ?? DEFAULT_THEME;
}

/** 把 {{user}} / [玩家名] / <user> 换成玩家填写的名字。 */
function resolvePlayerName(text: string, playerName?: string): string {
  if (!playerName) return text;
  return text
    .replace(/\{\{\s*user\s*\}\}/gi, playerName)
    .replace(/\{\{\s*name\s*\}\}/gi, playerName)
    .replace(/\[玩家名\]/g, playerName)
    .replace(/<\s*user\s*>/gi, playerName)
    .trim();
}

/** 地点没写末级名或子地点缺图时的兜底：父地点 → 默认子地点图键。 */
const SEGMENT_ALIAS: Record<string, string> = {
  暮川事务所: '暮川事务所/一楼事务所',
  万事屋: '暮川事务所/一楼事务所',
  温绫的咖啡馆: '温绫的咖啡馆/吧台',
  商店街: '商店街/街道',
  公园: '公园/步道',
  旧神社: '公园/旧神社',
  车站: '车站/站台',
  江晚照的公寓: '江晚照的公寓/客厅',
  废弃疗养院: '废弃疗养院/荒废大厅',
  界境裂痕: '界境裂痕/深层裂隙',
  住宅: '公寓一室',
  店: '便利店',
  学校: '教室',
  神社: '参道',
  其他: '网吧包厢',
};

/** 归一化父地点简写（如「万事屋」→「暮川事务所」）。 */
function normalizeParent(parent: string): string {
  if (parent === '万事屋') return '暮川事务所';
  return parent;
}

/** 归一化主角卧室写法（二楼<user>房间 / 二楼{{user}}房间 / 二楼某人房间 → 二楼主角房间）。 */
function normalizeChild(parent: string, child: string, playerName?: string): string {
  let c = child
    .replace(/\{\{\s*user\s*\}\}/gi, '主角')
    .replace(/\{\{\s*name\s*\}\}/gi, '主角')
    .replace(/\[玩家名\]/g, '主角')
    .replace(/<\s*user\s*>/gi, '主角')
    .trim();
  if (playerName && c.includes(playerName)) {
    c = c.split(playerName).join('主角');
  }
  if (parent === '暮川事务所' && /^二楼.+房间$/.test(c) && c !== '二楼林栖房间') {
    return '二楼主角房间';
  }
  return c;
}

/** 取该地点的图床直链：先按「父地点/子地点」精确匹配，再按末级名匹配，最后按父地点兜底。 */
export function imagesFor(
  location?: SceneLocation,
  playerName?: string,
): { day?: string; night?: string } {
  if (!location) return {};
  const rawSegments = location.path.split('/').map((s) => s.trim()).filter(Boolean);
  const rawParent = rawSegments[0] ?? '';
  const rawChild = rawSegments.length > 1 ? rawSegments[rawSegments.length - 1] : location.displayName.trim();

  const parent = normalizeParent(resolvePlayerName(rawParent, playerName));
  const normChild = normalizeChild(parent, rawChild, playerName);
  const display = resolvePlayerName(location.displayName, playerName);
  const stripped = playerName ? display.split(playerName).join('').trim() : display;

  const exactCandidates = [
    parent && normChild ? `${parent}/${normChild}` : '',
    parent && rawChild ? `${parent}/${rawChild}` : '',
    location.path.trim(),
    display,
    stripped,
  ].filter(Boolean);

  for (const key of new Set(exactCandidates)) {
    const hit = LOCATION_IMAGES[key];
    if (hit) return hit;
  }

  // 子地点短名兜底（避免跨父地点误撞，仅当全局唯一匹配时命中）
  if (normChild) {
    const suffixHits = Object.keys(LOCATION_IMAGES).filter((k) => k.endsWith(`/${normChild}`));
    if (suffixHits.length === 1) return LOCATION_IMAGES[suffixHits[0]];
  }

  return (
    LOCATION_IMAGES[SEGMENT_ALIAS[parent] ?? ''] ??
    LOCATION_IMAGES[SEGMENT_ALIAS[display] ?? ''] ??
    (stripped ? LOCATION_IMAGES[SEGMENT_ALIAS[stripped] ?? ''] : undefined) ??
    {}
  );
}
