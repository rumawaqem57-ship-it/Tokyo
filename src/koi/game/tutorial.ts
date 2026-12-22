import type { ExamKey, RegisterProgressStore, ResolutionBranchId } from './registerCases.ts';

export const KOI_TUTORIAL_STORAGE_KEY = 'koi_tutorial_state_v1';
export const KOI_TUTORIAL_CHAT_KEY = 'koiExperience';

export interface TutorialState {
  choice?: 'veteran' | 'newcomer';
  completed?: boolean;
  updatedAt?: number;
}

type TutorialWindow = Window & {
  getVariables?: (scope: { type: 'chat' }) => Record<string, unknown> | undefined;
  insertOrAssignVariables?: (data: Record<string, unknown>, scope: { type: 'chat' }) => unknown;
};

function parseState(value: unknown): TutorialState | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return;
  const { choice, completed, updatedAt } = value as TutorialState;
  const state: TutorialState = {};
  if (choice === 'veteran' || choice === 'newcomer') state.choice = choice;
  if (typeof completed === 'boolean') state.completed = completed;
  if (typeof updatedAt === 'number' && Number.isFinite(updatedAt)) state.updatedAt = updatedAt;
  if (state.choice !== undefined || state.completed !== undefined || state.updatedAt !== undefined) return state;
}

export function readTutorialState(): TutorialState {
  try {
    const host = window as TutorialWindow;
    const state = parseState(host.getVariables?.({ type: 'chat' })?.[KOI_TUTORIAL_CHAT_KEY]);
    if (state) return state;
  } catch { /* The helper may be unavailable even inside the iframe. */ }
  try {
    const raw = window.localStorage.getItem(KOI_TUTORIAL_STORAGE_KEY);
    return (raw ? parseState(JSON.parse(raw)) : undefined) ?? {};
  } catch {
    return {};
  }
}

export function writeTutorialState(state: TutorialState): void {
  try {
    window.localStorage.setItem(KOI_TUTORIAL_STORAGE_KEY, JSON.stringify(state));
  } catch { /* Storage can be disabled in a restricted iframe. */ }
  try {
    const host = window as TutorialWindow;
    const written = host.insertOrAssignVariables?.({ [KOI_TUTORIAL_CHAT_KEY]: state }, { type: 'chat' });
    void Promise.resolve(written).catch(() => {});
  } catch { /* Leave storage unavailable without interrupting play. */ }
}

export function shouldShowExperienceGate(): boolean {
  const state = readTutorialState();
  return state.choice !== 'veteran' && state.completed !== true;
}

export function claimVeteran(): void {
  writeTutorialState({ choice: 'veteran', completed: true, updatedAt: Date.now() });
}

export function completeTutorial(): void {
  writeTutorialState({ choice: 'newcomer', completed: true, updatedAt: Date.now() });
}

export type TutorialMode = 'full' | 'register' | 'combat';

export interface TutorialRegisterPreview {
  progress: RegisterProgressStore;
  tab?: 'exam' | 'chant';
  preselectName?: string;
  preselectBranch?: ResolutionBranchId;
}

export interface TutorialStep {
  id: string;
  act: 'intro' | 'register' | 'combat';
  actLabel: string;
  title: string;
  body: string;
  targetSelector: string | readonly string[];
  preferSide?: 'auto' | 'top' | 'bottom' | 'left' | 'right';
  interactive?: boolean;
  registerPreview?: TutorialRegisterPreview;
  enterCombat?: boolean;
}

function flowerProgress(...inspected: ExamKey[]): RegisterProgressStore {
  return { flower: { discovered: true, inspected: Object.fromEntries(inspected.map(key => [key, true])), wrongNames: [] } };
}

const chantPreview: TutorialRegisterPreview = {
  tab: 'chant', progress: flowerProgress('vessel', 'lore', 'taboo'), preselectName: '待归草', preselectBranch: 'absolve',
};

export const TUTORIAL_STEPS: readonly TutorialStep[] = [
  {
    id: 'intro-loop', act: 'intro', actLabel: '初识暮川',
    title: '欢迎来到暮川事务所',
    body: '作为新任执笔人，日常循环很简单：右下角小手机接委托、对白里收集线索，再去顶栏《逢魔残卷》唱名破锁，最后用卡牌退祟。',
    targetSelector: ['[data-tutorial-target="topnav-register"]', '[data-tutorial-target="phone-orb"]'],
  },
  {
    id: 'reg-unlock', act: 'register', actLabel: '残卷篇',
    title: '卷册按委托启封，防剧透',
    body: '点开顶栏「残卷」就能翻阅《逢魔残卷》。只有接取对应委托后卷册才会启封，未接案件会保持密封，不提前剧透。',
    targetSelector: '[data-tutorial-target="reg-tabs"]',
    registerPreview: { tab: 'exam', progress: flowerProgress() },
  },
  {
    id: 'reg-clues', act: 'register', actLabel: '残卷篇',
    title: '左页：收集「器 · 典 · 讳」三考线索',
    body: '每个怪异都有器、典、讳三条线索。平时推进剧情或点击「实地勘验」会让墨迹显字，线索越齐，猜真名越稳妥。',
    targetSelector: '[data-tutorial-target="reg-clues"]', preferSide: 'right',
    registerPreview: { tab: 'exam', progress: flowerProgress('vessel') },
  },
  {
    id: 'reg-plaques', act: 'register', actLabel: '残卷篇',
    title: '右页：选定名讳与处置路线',
    body: '线索凑齐后看右页：先点选你认定的真实名讳木牌，再在下方选好处置路线（如解执超度、削箓破核），决定怪异的去向。',
    targetSelector: '[data-tutorial-target="reg-plaques"]', preferSide: 'left', registerPreview: chantPreview,
  },
  {
    id: 'reg-chant', act: 'register', actLabel: '残卷篇',
    title: '执刀唱名破锁，战中零灵力',
    body: '选好后点朱砂印章「执刀唱名」：战斗中对带规则锁的怪异破锁不耗灵力！不过若没查清就乱猜，会吃到脱墨侵蚀反噬。',
    targetSelector: '[data-tutorial-target="reg-chant"]', preferSide: 'left', registerPreview: chantPreview,
  },
  {
    id: 'combat-enemy', act: 'combat', actLabel: '战斗篇',
    title: '先看敌方弱点、护盾与「敌动倒计时」',
    body: '上方显示怪异的血量、护盾、弱点与规则锁。最关键的是「敌动倒计时」：每打出非迅速牌或回合结束都会减 1，归零时怪异就会出手反击。',
    targetSelector: '[data-tutorial-target="combat-enemy"]', preferSide: 'left', enterCombat: true,
  },
  {
    id: 'combat-hand', act: 'combat', actLabel: '战斗篇',
    title: '直接出牌、6 格行动槽与迅速牌',
    body: '点牌或向上拖牌就能直接排进 6 格行动槽出击。带「迅速」的牌不扣敌动倒计时；每轮有 1 次免费换牌，且每位搭档自带 1 张不占手牌的常驻秘技。',
    targetSelector: ['[data-tutorial-target="combat-hand"]', '[data-tutorial-target="combat-slots"]'],
    preferSide: 'top', enterCombat: true,
  },
  {
    id: 'combat-resources', act: 'combat', actLabel: '战斗篇',
    title: '灵力、守境律调与脱墨侵蚀',
    body: '每轮可花 4 灵施展一次「守境律调」（渡灵激昂 / 净浊定心）。搭档侵蚀达 80% 会崩溃并塞入妄执牌，打完可解封并令满 5 激情的真名仪式半价！',
    targetSelector: '[data-tutorial-target="combat-resources"]', preferSide: 'top', enterCombat: true,
  },
  {
    id: 'combat-practice', act: 'combat', actLabel: '战斗篇',
    title: '亲手试打一招，或直接正式开始',
    body: '现在是零消耗演练沙盒：你可以直接点下面任意手牌试打一招感受手感，也可以随时点「完成教程」立刻清场回到主剧情。',
    targetSelector: '[data-tutorial-target="combat-hand"]', enterCombat: true, interactive: true, preferSide: 'top',
  },
];

export function getTutorialSteps(mode: TutorialMode): TutorialStep[] {
  return TUTORIAL_STEPS.filter(step => mode === 'full' || step.act === mode);
}
