export interface CharacterMeta {
  name: string;
  slug: 'linqi' | 'xieshuangxu' | 'wenling' | 'jiangmian' | 'jiangwanzhao';
  role: string;
  style: string;
  identity: string;
  weakness: string;
  color: string;
  initial: string;
  avatar: string;
  archiveCg: string;
  portrait: string;
  truePortrait: string;
  backPortrait: string;
  attackPortrait: string;
}

export type ExpressionKey =
  | 'default'
  | 'happy'
  | 'angry'
  | 'surprised'
  | 'jealous'
  | 'shy'
  | 'sad'
  | 'scared'
  | 'disgust';

const PORTRAIT_ROOT = 'https://cdn.jsdelivr.net/gh/rumawaqem57-ship-it/Tokyo@main/assets/portraits/';
const BACK_PORTRAIT_ROOT = 'https://cdn.jsdelivr.net/gh/rumawaqem57-ship-it/Tokyo@d6927ed/assets/portraits/';
const ATTACK_PORTRAIT_ROOT = 'https://cdn.jsdelivr.net/gh/rumawaqem57-ship-it/Tokyo@37ccc54/assets/portraits/';
const AVATAR_ROOT = 'https://cdn.jsdelivr.net/gh/rumawaqem57-ship-it/Tokyo@main/assets/avatars/';
const ARCHIVE_CG_ROOT = 'https://cdn.jsdelivr.net/gh/rumawaqem57-ship-it/Tokyo@main/assets/cg/';

const EMOTION_MAP: Record<string, ExpressionKey> = {
  默认: 'default',
  平静: 'default',
  冷静: 'default',
  开心: 'happy',
  高兴: 'happy',
  微笑: 'happy',
  温柔: 'happy',
  生气: 'angry',
  愤怒: 'angry',
  惊讶: 'surprised',
  震惊: 'surprised',
  吃醋: 'jealous',
  害羞: 'shy',
  脸红: 'shy',
  犹豫: 'shy',
  伤心: 'sad',
  难过: 'sad',
  担忧: 'sad',
  低落: 'sad',
  害怕: 'scared',
  紧张: 'scared',
  慌张: 'scared',
  嫌弃: 'disgust',
  无语: 'disgust',
};

export function resolveExpressionKey(emotion?: string): ExpressionKey {
  if (!emotion) return 'default';
  const clean = emotion.trim();
  if (Object.hasOwn(EMOTION_MAP, clean)) return EMOTION_MAP[clean];
  for (const [token, key] of Object.entries(EMOTION_MAP)) {
    if (clean.includes(token)) return key;
  }
  return 'default';
}

export function portraitFor(
  meta: CharacterMeta,
  emotion?: string,
  options?: { trueForm?: boolean; backView?: boolean; attackPose?: boolean },
): string {
  if (options?.attackPose) return meta.attackPortrait;
  if (options?.backView) return meta.backPortrait;
  if (options?.trueForm) return meta.truePortrait;
  const key = resolveExpressionKey(emotion);
  return `${PORTRAIT_ROOT}${meta.slug}/${key}.webp`;
}

export const HEROINES = {
  林栖: {
    name: '林栖', slug: 'linqi', role: '义妹 · 福运庇护', style: '福运庇护', identity: '文学院走读生',
    weakness: '福运', color: '#d9785f', initial: '栖',
    avatar: AVATAR_ROOT + 'linqi.webp',
    archiveCg: ARCHIVE_CG_ROOT + 'archive-linqi.webp',
    portrait: PORTRAIT_ROOT + 'linqi/default.webp',
    truePortrait: PORTRAIT_ROOT + 'linqi/true.webp',
    backPortrait: BACK_PORTRAIT_ROOT + 'linqi/back.webp',
    attackPortrait: ATTACK_PORTRAIT_ROOT + 'linqi/attack.webp',
  },
  谢霜序: {
    name: '谢霜序', slug: 'xieshuangxu', role: '鉴古 · 叠霜引爆', style: '叠霜引爆', identity: '古物鉴定师兼悬赏猎手',
    weakness: '极寒', color: '#6c9db5', initial: '霜',
    avatar: AVATAR_ROOT + 'xieshuangxu.webp',
    archiveCg: ARCHIVE_CG_ROOT + 'archive-xieshuangxu.webp',
    portrait: PORTRAIT_ROOT + 'xieshuangxu/default.webp',
    truePortrait: PORTRAIT_ROOT + 'xieshuangxu/true.webp',
    backPortrait: BACK_PORTRAIT_ROOT + 'xieshuangxu/back.webp',
    attackPortrait: ATTACK_PORTRAIT_ROOT + 'xieshuangxu/attack.webp',
  },
  温绫: {
    name: '温绫', slug: 'wenling', role: '店长 · 盖伏反制', style: '盖伏反制', identity: '织语咖啡馆老板娘',
    weakness: '丝缚', color: '#9c6b4e', initial: '绫',
    avatar: AVATAR_ROOT + 'wenling.webp',
    archiveCg: ARCHIVE_CG_ROOT + 'archive-wenling.webp',
    portrait: PORTRAIT_ROOT + 'wenling/default.webp',
    truePortrait: PORTRAIT_ROOT + 'wenling/true.webp',
    backPortrait: BACK_PORTRAIT_ROOT + 'wenling/back.webp',
    attackPortrait: ATTACK_PORTRAIT_ROOT + 'wenling/attack.webp',
  },
  姜眠: {
    name: '姜眠', slug: 'jiangmian', role: '贝斯 · 尾击拆械', style: '尾击拆械', identity: '夜巡线贝斯手',
    weakness: '极速', color: '#c99b52', initial: '眠',
    avatar: AVATAR_ROOT + 'jiangmian.webp',
    archiveCg: ARCHIVE_CG_ROOT + 'archive-jiangmian.webp',
    portrait: PORTRAIT_ROOT + 'jiangmian/default.webp',
    truePortrait: PORTRAIT_ROOT + 'jiangmian/true.webp',
    backPortrait: BACK_PORTRAIT_ROOT + 'jiangmian/back.webp',
    attackPortrait: ATTACK_PORTRAIT_ROOT + 'jiangmian/attack.webp',
  },
  江晚照: {
    name: '江晚照', slug: 'jiangwanzhao', role: '修书 · 破魔卖蚀', style: '破魔卖蚀', identity: '古籍书画修补师',
    weakness: '破魔', color: '#866e94', initial: '照',
    avatar: AVATAR_ROOT + 'jiangwanzhao.webp',
    archiveCg: ARCHIVE_CG_ROOT + 'archive-jiangwanzhao.webp',
    portrait: PORTRAIT_ROOT + 'jiangwanzhao/default.webp',
    truePortrait: PORTRAIT_ROOT + 'jiangwanzhao/true.webp',
    backPortrait: BACK_PORTRAIT_ROOT + 'jiangwanzhao/back.webp',
    attackPortrait: ATTACK_PORTRAIT_ROOT + 'jiangwanzhao/attack.webp',
  },
} as const satisfies Record<string, CharacterMeta>;

export type HeroId = keyof typeof HEROINES;
export const HERO_IDS = Object.keys(HEROINES) as HeroId[];
export const CHARACTER_ALIASES: Record<string, HeroId> = {
  阿栖: '林栖', 林栖妹妹: '林栖', 霜序: '谢霜序', 谢小姐: '谢霜序',
  温绫姐: '温绫', 温老板: '温绫', 温店长: '温绫',
  阿眠: '姜眠', 晚照: '江晚照', 晚照姐: '江晚照', 江姐: '江晚照',
};

export function canonicalHero(name: string): HeroId | undefined {
  if (Object.hasOwn(HEROINES, name)) return name as HeroId;
  return Object.hasOwn(CHARACTER_ALIASES, name) ? CHARACTER_ALIASES[name] : undefined;
}

export const CHARACTERS: Record<string, CharacterMeta | undefined> = {
  ...HEROINES,
  ...Object.fromEntries(Object.entries(CHARACTER_ALIASES).map(([alias, name]) => [alias, HEROINES[name]])),
};
