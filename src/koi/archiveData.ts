import { HEROINES, HERO_IDS, type HeroId } from './playback/characters';

const surface = {
  林栖: { age: 19, desc: '身体不大好，平日走读，没课的时候替哥哥看家。事务所来客时，她通常先把茶端上来。' },
  谢霜序: { age: 21, desc: '在旧物行接鉴定活，也跑异常悬赏。接到难断年代的旧物，她习惯先问它经过哪些人的手。' },
  温绫: { age: 27, desc: '在事务所隔壁经营织语咖啡馆。街坊常来她的吧台喝杯咖啡，顺口聊起老街近来发生的事。' },
  姜眠: { age: 20, desc: '在夜巡线乐队弹贝斯。下午补觉，晚上排练，散场后常背着琴沿老街走回去。' },
  江晚照: { age: 23, desc: '接古籍和书画修补的活。北窗光线好，她常坐在那里清理书页上的污痕。' },
} satisfies Record<HeroId, { age: number; desc: string }>;

export const ARCHIVE_MEMBERS = HERO_IDS.map(id => ({ id, ...HEROINES[id], ...surface[id] }));
