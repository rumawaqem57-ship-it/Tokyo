export interface ArchiveMember {
  id: string;
  name: string;
  romaji: string;
  title: string;
  favor: number;
  gender: string;
  age: string;
  birthday: string;
  hobby: string;
  desc: string;
  tags: string[];
  color: string;
  initial: string;
}

/** 角色档案数据：结构参考用户提供的 MEMBERS ARCHIVE，内容换成恋喰者五人。 */
export const ARCHIVE_MEMBERS: ArchiveMember[] = [
  {
    id: 'kokoro',
    name: '藤枝心春',
    romaji: 'FUJIE KOHARU',
    title: '义妹 · 家里的情报员',
    favor: 78,
    gender: '女',
    age: '17',
    birthday: '不详',
    hobby: '整理资料 · 味噌汤',
    desc: '哥哥的义妹。表面上只是关心你，实际上已经在偷偷整理失踪案的时间线；她不说，是怕你担心。',
    tags: ['义妹', '味噌汤', '失踪案', '直觉敏锐'],
    color: '#dd7a5f',
    initial: '心',
  },
  {
    id: 'kaede',
    name: '早瀬枫',
    romaji: 'HAYASE KAEDE',
    title: '邻居 · 失落的七年',
    favor: 62,
    gender: '女',
    age: '20',
    birthday: '不详',
    hobby: '旧书 · 雨天散步',
    desc: '住在隔壁的邻居。七年前的事故留下了一段空白，她自己也说不清那一年到底发生了什么。',
    tags: ['邻居', '失忆', '旧伤', '温柔'],
    color: '#e0a95f',
    initial: '枫',
  },
  {
    id: 'akari',
    name: '白瀬灯',
    romaji: 'SHIRASE AKARI',
    title: '青梅 · 克制的理性',
    favor: 92,
    gender: '女',
    age: '20',
    birthday: '不详',
    hobby: '黑咖啡 · 草莓蛋糕',
    desc: '从小一起长大的青梅竹马。最近总说很忙，却会在你常走的路上远远看着你；她在躲的不是你。',
    tags: ['青梅', '黑咖啡', '草莓蛋糕', '克制'],
    color: '#4f8a90',
    initial: '灯',
  },
  {
    id: 'sumiko',
    name: '七海澄子',
    romaji: 'NANAMI SUMIKO',
    title: '讲师 · 都市传说研究会',
    favor: 48,
    gender: '女',
    age: '29',
    birthday: '不详',
    hobby: '失踪案剪报 · 观察学生',
    desc: '大学讲师，都市传说研究会的指导老师。她收集失踪案，不只是为了研究；她看人的方式像在确认什么。',
    tags: ['讲师', '研究会', '失踪案', '观察者'],
    color: '#6f7fae',
    initial: '澄',
  },
  {
    id: 'ren',
    name: '黒川涟',
    romaji: 'KUROKAWA REN',
    title: '夜班店员 · 临界理性',
    favor: 70,
    gender: '女',
    age: '23',
    birthday: '不详',
    hobby: '夜班 · 薄荷糖',
    desc: '便利店夜班店员。手腕上的绷带换得很勤，对“恋爱”两个字反应很大；她害怕靠近任何人。',
    tags: ['夜班', '绷带', '薄荷糖', '危险'],
    color: '#95749f',
    initial: '涟',
  },
];

export interface BondRank {
  rank: string;
  hearts: number;
}

export function bondRank(favor: number): BondRank {
  if (favor >= 90) return { rank: '宿命之绊 · BOND EX', hearts: 5 };
  if (favor >= 75) return { rank: '深厚信赖 · BOND IV', hearts: 4 };
  if (favor >= 55) return { rank: '交心之友 · BOND III', hearts: 3 };
  if (favor >= 35) return { rank: '熟识之契 · BOND II', hearts: 2 };
  return { rank: '初见之识 · BOND I', hearts: 1 };
}
