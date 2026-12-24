import type { RegisterIntelPercent, ResolutionBranchId } from './registerCases.ts';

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
  intelPercent: RegisterIntelPercent;
  tab: 'exam' | 'chant';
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

const chantPreview: TutorialRegisterPreview = {
  intelPercent: 100, tab: 'chant', preselectBranch: 'absolve',
};

export const TUTORIAL_STEPS: readonly TutorialStep[] = [
  {
    id: 'intro-loop', act: 'intro', actLabel: '初识暮川',
    title: '欢迎来到暮川事务所',
    body: '作为新任执笔人，日常循环很清晰：右下角小手机接委托、剧情里自由查案，待顶栏《逢魔残卷》显出真名后执刀破锁，再以卡牌退祟。',
    targetSelector: ['[data-tutorial-target="topnav-register"]', '[data-tutorial-target="phone-orb"]'],
  },
  {
    id: 'reg-unlock', act: 'register', actLabel: '残卷篇',
    title: '卷册按委托启封，防剧透',
    body: '点开顶栏「残卷」即可翻阅《逢魔残卷》。未接取的委托会保持封印，只有接下委托或遭遇异象后，对应卷册才会启封显页。',
    targetSelector: '[data-tutorial-target="reg-tabs"]',
    registerPreview: { intelPercent: 0, tab: 'exam' },
  },
  {
    id: 'reg-clues', act: 'register', actLabel: '残卷篇',
    title: '左页：异闻显形进度槽',
    body: '平时和搭档在对话里查案，查明度（案情调查进度）会自动从 0% 涨到 50%、100%，左页随之自动显字记录真相，无需手动做题。',
    targetSelector: '[data-tutorial-target="reg-clues"]', preferSide: 'right',
    registerPreview: { intelPercent: 50, tab: 'exam' },
  },
  {
    id: 'reg-plaques', act: 'register', actLabel: '残卷篇',
    title: '右页：满百显名与处置抉择',
    body: '查明度未满时真名签会显示「？？？」。涨满 100% 后残卷自动浮现真名，你只需在下方选定「解执超度」（了却执念）或「强行破核」（直接斩断）。',
    targetSelector: '[data-tutorial-target="reg-plaques"]', preferSide: 'left', registerPreview: chantPreview,
  },
  {
    id: 'reg-chant', act: 'register', actLabel: '残卷篇',
    title: '零耗灵力，一键唱名破锁',
    body: '点下朱砂印章即可唱名破锁，解除怪异的规则锁（没破锁前，怪的最后 1 层护盾与 1 点血会锁死打不掉），且全程不消耗灵力（出牌费用）。',
    targetSelector: '[data-tutorial-target="reg-chant"]', preferSide: 'left', registerPreview: chantPreview,
  },
  {
    id: 'combat-enemy', act: 'combat', actLabel: '战斗篇',
    title: '观察敌方状态与「敌动倒计时」',
    body: '上方显示怪异的血量、护盾、弱点与规则锁。最关键的是「敌动倒计时」（怪还有几步出手）：每打非迅速牌或结束回合都会减 1，归零时敌方立刻行动。',
    targetSelector: '[data-tutorial-target="combat-enemy"]', preferSide: 'left', enterCombat: true,
  },
  {
    id: 'combat-hand', act: 'combat', actLabel: '战斗篇',
    title: '拖牌出击、6 格行动槽与迅速牌',
    body: '单点卡牌可切换查看与预览，向上拖出卡牌即可排进 6 格行动槽出击。带「迅速」标签的牌不扣敌动倒计时；每轮有 1 次免费换牌，搭档的常驻秘技（每回合固定可用的保底技能）也随时待命。',
    targetSelector: ['[data-tutorial-target="combat-hand"]', '[data-tutorial-target="combat-slots"]'],
    preferSide: 'top', enterCombat: true,
  },
  {
    id: 'combat-resources', act: 'combat', actLabel: '战斗篇',
    title: '灵力、守境律调与脱墨侵蚀',
    body: '每轮可花 4 灵（出牌蓝量）施展一次「守境律调」（加增益或降侵蚀的辅助技）。搭档脱墨侵蚀（掉理智值）达 80% 会崩溃塞入妄执牌，打完解封后，满 5 激情的「真名仪式」（角色大招）直接半价！',
    targetSelector: '[data-tutorial-target="combat-resources"]', preferSide: 'top', enterCombat: true,
  },
  {
    id: 'combat-practice', act: 'combat', actLabel: '战斗篇',
    title: '亲手试打一招，或直接正式开始',
    body: '现在是零消耗演练沙盒，不扣体力也不影响存档。你可以直接点下方任意手牌试打一招感受手感，也可以随时点「完成教程」立刻回到主剧情。',
    targetSelector: '[data-tutorial-target="combat-hand"]', enterCombat: true, interactive: true, preferSide: 'top',
  },
];

export function getTutorialSteps(mode: TutorialMode): TutorialStep[] {
  return TUTORIAL_STEPS.filter(step => mode === 'full' || step.act === mode);
}
