import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { SceneLocation, ScriptLine } from '../script/types';
import {
  COMMISSIONS, runCommissionDispatch,
  type CommissionDispatchOptions, type CommissionDispatchResult, type CommissionItem,
} from '../game/commissions';
import { HEROINES, canonicalHero, type HeroId } from './characters';
import { DEFAULT_STAT_DATA, readMvuFloor, resolveStatDataMacros, useMvuStatData, type MvuSnapshot } from '../game/mvuState';
import { CARD_META, COMBAT_RULES, ENEMIES, ENEMY_AFFIXES, ENEMY_PROFILES, VANGUARDS, chooseEpiphany, createBattleState, resolveTurn } from '../battle/combat-engine.generated.mjs';
import type { AffixId, BattleAction, BattleEvent, BattleState, EnemyId, EpiphanyBranchId, RegularCardId } from '../battle/combat-engine.d.ts';
import { battleStateFromStatData, demoStatData, DEMO_LOCATION, DEMO_PARTY, identifyEnemy, makeDemoBattle, readTurn, splitCombatIntent, tacticalPromptForDisplay } from '../battle/skillDeck';
import { loadSpriteImage, warmBattleSprites, warmInitialAssets } from '../battle/spritePreloader';
import CombatTopBar from '../components/CombatTopBar';
import EnemyStage from '../components/EnemyStage';
import BattleForeground from '../components/BattleForeground';
import CombatVfxLayer, { COMBAT_IMPACT_MS, impactSeverity, PlayerHitOverlay, type CombatImpact, type PlayerHit } from '../components/CombatVfxLayer';
import FloatingPhoneWidget from '../components/PhoneDesktop';
import FloatingPhoneOrb from '../components/FloatingPhoneOrb';
import { resolvePlayerMacro, sanitizePlayerName } from '../playerName';
import SkillCardBar, { type CombatAim, type TacticalResult } from '../components/SkillCardBar';
import CharacterStage, { type CastMember } from './CharacterStage';
import DialogueBox from './DialogueBox';
import ChoiceBar from './ChoiceBar';
import SceneBackground from './SceneBackground';
import { AmbientParticles } from '../components/AmbientParticles';
import TopNav from '../components/TopNav';
import SettingsPanel from '../components/SettingsPanel';
import CharacterArchive from '../components/CharacterArchive';
import RegisterScrollModal from '../components/RegisterScrollModal';
import { ExperienceGateModal, TutorialSpotlightOverlay } from '../components/TutorialOverlay';
import { claimVeteran, completeTutorial, getTutorialSteps, shouldShowExperienceGate, type TutorialMode, type TutorialStep } from '../game/tutorial';
import ChapterPanel from '../components/ChapterPanel';
import { getChatScopeId } from '../game/phoneBridge';
import {
  advanceLocalIntel, loadRegisterProgress, markCaseDiscovered, markCaseSolved,
  REGISTER_CASE_BY_ID, resolveActiveRegisterContext, saveRegisterProgress,
  type RegisterCaseId, type RegisterProgressStore, type ResolutionBranchId, type UnlockResult,
} from '../game/registerCases';
import SavePanel, { type SavePanelMode } from '../components/SavePanel';
import OpeningSequence from '../components/OpeningSequence';
import BattleTransition, { type BattleTransitionKind, type BattleTransitionRequest } from '../components/BattleTransition';
import { detectBattleState, type BattleSnapshot } from '../battle/state';
import { readChapterSaves, writeChapterSave, clearChapterSaves, type ChapterSave } from '../saves';
import type { GameEngine } from '../game/useGameEngine';
import { usePresetOptionsEnabled } from '../game/presetOptions';
import { extractOptions } from '../script/parser';
import { writeRerollGuard, clearRerollGuard } from '../session';
import { AUTO_DELAY, SPEED_CPS, SPEED_LABEL, type KoiSettings, type TextSpeed } from '../settings';
import { ambienceForThemeLabel, moodForPhase, playSfx, setAmbience, setBgmMood, setGenerating, unlockAudio } from '../audio';
import { isLiteMode } from '../liteMode';
import { useFullscreen } from '../fullscreen';
import { imagesFor, themeFor } from './locations';

interface TutorialSession {
  mode: TutorialMode;
  steps: TutorialStep[];
  index: number;
  practicePlays: number;
}

function createTutorialBattle(): BattleState {
  return createBattleState({ enemyId: 'flower', party: ['林栖', '谢霜序'] });
}

type WaveTransition = Extract<BattleEvent, { type: 'waveTransition' }>;

const WAVE_BANNER_MS = 1150;
const SPEED_ORDER: TextSpeed[] = ['instant', 'slow', 'normal', 'fast'];
function breakDemoRegisterLock(battle: BattleState, branchId?: ResolutionBranchId): BattleState {
  return {
    ...battle,
    ruleLockActive: false,
    bossRuleLock: false,
    ...(battle.enemyId === 'flower' && branchId === 'absolve' ? { flowerMist: false, withered: true } : {}),
  };
}

const EPIPHANY_PRESET_KEY = 'koi_epiphany_presets_v1';
type EpiphanyPresetMap = Partial<Record<HeroId, { cardId: RegularCardId; branchId: EpiphanyBranchId }>>;

function loadEpiphanyPresets(): EpiphanyPresetMap {
  try {
    const raw = window.localStorage.getItem(EPIPHANY_PRESET_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as EpiphanyPresetMap;
  } catch {
    return {};
  }
}

function saveEpiphanyPresets(presets: EpiphanyPresetMap): void {
  try {
    window.localStorage.setItem(EPIPHANY_PRESET_KEY, JSON.stringify(presets));
  } catch {
    // 隐私模式或存储受限时静默忽略
  }
}

function flattenEpiphanyPresets(presets: EpiphanyPresetMap): Partial<Record<RegularCardId, EpiphanyBranchId>> {
  const flat: Partial<Record<RegularCardId, EpiphanyBranchId>> = {};
  for (const entry of Object.values(presets)) {
    if (entry?.cardId && entry?.branchId) flat[entry.cardId] = entry.branchId;
  }
  return flat;
}

function makeRegisterDemoBattle(
  enemyId: EnemyId,
  party: readonly HeroId[] | undefined,
  scenePath: string,
  progress: RegisterProgressStore,
  previousAffix?: AffixId,
): BattleState {
  const affixes = Object.values(ENEMY_AFFIXES).map(affix => affix.id);
  const previousIndex = previousAffix ? affixes.indexOf(previousAffix) : -1;
  const index = previousIndex < 0 ? Math.floor(Math.random() * affixes.length) : (previousIndex + 1) % affixes.length;
  const options = { withVanguard: Object.hasOwn(VANGUARDS, enemyId), affixes: [affixes[index]] };
  const epiphanies = flattenEpiphanyPresets(loadEpiphanyPresets());
  const battle = makeDemoBattle(DEFAULT_STAT_DATA, undefined, enemyId, party, epiphanies, options);
  if (!battle.bossRuleLock || !Object.hasOwn(REGISTER_CASE_BY_ID, enemyId)) return battle;
  const context = resolveActiveRegisterContext(demoStatData(DEFAULT_STAT_DATA, battle), { scenePath, enemyId });
  const saved = progress[context.caseId];
  return saved?.solvedVariantId === context.variantId
    ? makeDemoBattle(DEFAULT_STAT_DATA, false, enemyId, party, epiphanies, options)
    : battle;
}

function demoEnemy(id: EnemyId) {
  return { enemyName: ENEMY_PROFILES[id].shortName, weakness: ENEMIES[id].weaknesses.join(' / '), highThreat: id === 'high' };
}

function demoImpact(state: BattleState): string[] {
  let damage = 0;
  let frost = 0;
  let shields = 0;
  let broke = false;
  const highlights: string[] = [];
  const breakLabels: string[] = [];
  for (const event of state.events) {
    if (event.type === 'card' || event.type === 'pursuit' || event.type === 'silkCounter') {
      if (typeof event.damage === 'number') damage += event.damage;
      if (typeof event.shieldDamage === 'number') shields += event.shieldDamage;
    }
    if (event.type === 'frostBurst' && typeof event.damage === 'number') frost += event.damage;
    if (event.type === 'break') broke = true;
    if (event.type === 'companionBroken') breakLabels.push('击破 ' + event.name);
    if (event.type === 'deviceBroken') breakLabels.push('器械拆毁');
    if (event.type === 'mirrorEpiphany') highlights.push(event.heroId + ' · 明镜觉醒');
    if (event.type === 'breakdownCleared') highlights.push(event.heroId + ' · 解封·仪式减6灵');
    if (event.type === 'epiphanyChosen') highlights.push(event.heroId + ' · 灵光进化');
  }
  return [
    ...(damage > 0 ? ['−' + damage] : []),
    ...(broke ? ['破防!'] : shields > 0 ? ['削 ' + shields + ' 盾'] : []),
    ...(frost > 0 ? ['寒霜引爆 −' + frost] : []),
    ...breakLabels,
    ...highlights.slice(0, 2),
  ];
}

function demoPlayerHit(state: BattleState): { damage: number; label: string } | null {
  let damage = 0;
  let label = '敌方反击';
  for (const event of state.events) {
    if (event.type === 'enemyResponse' && event.damage > 0) {
      damage += event.damage;
      label = event.intent || label;
    } else if (event.type === 'reflection' && event.damage > 0) {
      damage += event.damage;
      label = '镜廊折射';
    } else if (event.type === 'taboo' && event.damage > 0) {
      damage += event.damage;
      label = event.name || '禁忌反噬';
    } else if (event.type === 'rampage') {
      damage += COMBAT_RULES.rampageHp;
      label = '脱墨失控';
    }
  }
  return damage > 0 ? { damage, label } : null;
}
type LiveTurn = { enemy: string; floor: number; turn: number };

function demoSummary(state: BattleState): string {
  if (state.status === 'won') return '讨伐完成';
  if (state.status === 'retreated') return '已割页撤离';
  if (state.status === 'lost') return state.events.some(event => event.type === 'mentalCollapse')
    ? '全员侵蚀崩溃，演练结束' : '体力耗尽，演练结束';
  const changes = state.events.flatMap(event => {
    if (event.type === 'unlockLock') return ['规则锁已破'];
    if (event.type === 'break') return ['已破防'];
    if (event.type === 'frostBurst') return ['寒霜引爆 ' + event.damage + '伤'];
    if (event.type === 'synergy') return ['双人协力 +' + event.mp + '灵'];
    if (event.type === 'breakdown') return [event.heroId + '侵蚀崩溃'];
    if (event.type === 'breakdownCleared') return [event.heroId + '解封·真名仪式减6灵'];
    if (event.type === 'epiphanyOffered') return [event.heroId + '触发灵光一闪'];
    if (event.type === 'epiphanyChosen') return [event.heroId + '灵光进化'];
    if (event.type === 'mirrorEpiphany') return [event.heroId + '明镜觉醒·招牌2★'];
    return [];
  });
  return ['第 ' + (state.turn - 1) + ' 轮已结算', ...changes].join(' · ');
}
/** 重新进入酒馆前端时，从同一场战斗的历史楼层恢复轮次。 */
function recoverHostTurn(floors: readonly number[], floor: number, enemyName: string): number | undefined {
  const enemyId = identifyEnemy(enemyName);
  if (!enemyId) return undefined;
  const at = floors.indexOf(floor);
  if (at < 0) return undefined;
  for (let index = at - 1; index >= 0 && at - index <= 60; index -= 1) {
    const previous = readMvuFloor(floors[index]);
    if (previous.battleSignal === undefined) return undefined;
    if (!previous.battleSignal || identifyEnemy(previous.statData.战局.敌方名称) !== enemyId) return at - index;
    const round = readTurn(splitCombatIntent(previous.statData.战局.下回合意图).intent);
    if (round !== undefined) return round + at - index;
  }
  return at < 60 ? at + 1 : undefined;
}

type BattleMeta = Pick<BattleTransitionRequest, 'enemyName' | 'weakness' | 'highThreat'>;

declare global {
  interface Window {
    __koiBattle?: {
      readonly snapshot: Readonly<{ renderedCombat: boolean; transition: Readonly<BattleTransitionRequest> | null }>;
      trigger: (kind: BattleTransitionKind, meta?: BattleMeta) => void;
    };
  }
}

function shouldSkipOpening(): boolean {
  try {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    return isLiteMode() || reduced;
  } catch {
    return false;
  }
}

interface Props {
  initialIndex: number;
  /** 点击「开始游戏」进入时播放 Galgame 序幕开场演出 */
  playOpening?: boolean;
  engine: GameEngine;
  settings: KoiSettings;
  playerName: string;
  onSettingsChange: (patch: Partial<KoiSettings>) => void;
  onExit: (index: number) => void;
  onProgress: (index: number) => void;
  onRestoreChapter: (save: ChapterSave) => void;
  /** 存读档：跳到指定楼层 + 行号 */
  onRestoreAt: (floorId: number | null, index: number) => void;
}

function computeCast(lines: ScriptLine[], index: number): CastMember[] {
  const current = lines[index];
  let start = index;
  while (start > 0 && lines[start - 1].location?.path === current?.location?.path) start -= 1;

  const seen = new Map<HeroId, string>();
  for (let i = start; i <= index; i += 1) {
    const speaker = lines[i]?.speaker;
    const id = speaker && canonicalHero(speaker);
    if (id) seen.set(id, lines[i].emotion ?? '平静');
  }
  const entries = [...seen.keys()].slice(-3);
  const activeName = current?.speaker && canonicalHero(current.speaker);
  return entries.map((id, i) => ({
    meta: HEROINES[id],
    emotion: seen.get(id) ?? '平静',
    active: id === activeName,
    pos: entries.length === 1 ? 'center' : i === 0 ? 'left' : i === entries.length - 1 ? 'right' : 'center',
  }));
}

export default function Playback({
  initialIndex,
  playOpening = false,
  engine,
  settings,
  playerName,
  onSettingsChange,
  onExit,
  onProgress,
  onRestoreChapter,
  onRestoreAt,
}: Props) {
  const incomingStory = useMemo(() => ({
    storyKey: engine.storyKey, lines: engine.lines, raw: engine.raw, floorId: engine.floorId,
  }), [engine.storyKey, engine.lines, engine.raw, engine.floorId]);
  const fullscreen = useFullscreen();
  const [story, setStory] = useState(incomingStory);
  const { lines } = story;
  const [index, setIndex] = useState(() => Math.min(Math.max(0, initialIndex), Math.max(0, lines.length - 1)));
  const [opening, setOpening] = useState(() => Boolean(playOpening) && !shouldSkipOpening());
  // Keep tutorial state above the playback effects that lock story and combat input.
  const [gateOpen, setGateOpen] = useState(false);
  const [tutorialSession, setTutorialSession] = useState<TutorialSession | null>(null);
  const [tutorialBattle, setTutorialBattle] = useState<BattleState | null>(null);
  const [tutorialAim, setTutorialAim] = useState<CombatAim | null>(null);
  const [tutorialHero, setTutorialHero] = useState<HeroId>();
  const [tutorialImpact, setTutorialImpact] = useState<CombatImpact | null>(null);
  const tutorialImpactTimer = useRef(0);
  const gateDismissed = useRef(false);
  const tutorialStep = tutorialSession?.steps[tutorialSession.index];
  const tutorialPreview = tutorialStep?.registerPreview;
  const tutorialIntro = tutorialStep?.id === 'intro-loop';
  const tutorialActive = gateOpen || tutorialSession !== null;
  const inTutorialCombat = Boolean(tutorialSession && tutorialBattle);
  const [typing, setTyping] = useState(false);
  const [boxHidden, setBoxHidden] = useState(false);
  const [auto, setAuto] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [registerModal, setRegisterModal] = useState<{ caseId?: RegisterCaseId | null; tab?: 'exam' | 'chant' } | null>(null);
  const registerScope = engine.available ? getChatScopeId() : 'demo';
  const [registerProgress, setRegisterProgress] = useState<RegisterProgressStore>(() => loadRegisterProgress(registerScope));
  const registerScopeRef = useRef(registerScope);
  const [chaptersOpen, setChaptersOpen] = useState(false);
  const [saveMode, setSaveMode] = useState<SavePanelMode | null>(null);
  const [chapterSaves, setChapterSaves] = useState<ChapterSave[]>([]);
  const [inputOpen, setInputOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const typingRef = useRef(false);
  const skipRef = useRef(false);
  const toastTimer = useRef(0);
  const mvu = useMvuStatData(engine.floorId, engine.storyKey, engine.available);
  const [demoBattle, setDemoBattle] = useState<BattleState | null>(null);
  const [demoCommissionId, setDemoCommissionId] = useState('flower');
  const [demoCompletedIds, setDemoCompletedIds] = useState<string[]>([]);
  const [demoBattleLocation, setDemoBattleLocation] = useState<SceneLocation>(DEMO_LOCATION);
  const [demoParty, setDemoParty] = useState<readonly HeroId[]>(DEMO_PARTY);
  const demoEncounter = useRef<string | null>(null);
  const [demoRun, setDemoRun] = useState(0);
  const [result, setResult] = useState<TacticalResult | null>(null);
  const [combatAim, setCombatAim] = useState<CombatAim | null>(null);
  const [impact, setImpact] = useState<CombatImpact | null>(null);
  const [playerHit, setPlayerHit] = useState<PlayerHit | null>(null);
  const [waveBanner, setWaveBanner] = useState<WaveTransition | null>(null);
  const [selectedHero, setSelectedHero] = useState<HeroId>();
  const battleStage = useRef<HTMLDivElement>(null);
  const [demoFinishing, setDemoFinishing] = useState(false);
  const impactId = useRef(0);
  const impactTimer = useRef(0);
  const playerHitId = useRef(0);
  const playerHitTimer = useRef(0);
  const lastAnimationIds = useRef<{ impact?: number; playerHit?: number }>({});
  const prevLiveHp = useRef<number | null>(null);
  const demoExitTimer = useRef(0);
  const pendingHit = useRef<{ floor: number; enemyId: EnemyId; hp: number; shield: number } | null>(null);
  const hostTurn = useRef<LiveTurn | null>(null);
  const [renderedHost, setRenderedHost] = useState({ mvu, turn: undefined as number | undefined });
  const combatSignal = useMemo(() => {
    const fallback = detectBattleState(engine.raw);
    if (mvu.battleSignal === undefined) return fallback;
    const battle = mvu.statData.战局;
    const quest = mvu.statData.世界.当前委托;
    return {
      ...fallback, signal: mvu.battleSignal,
      enemyName: battle.敌方名称 === '无' ? fallback.enemyName : battle.敌方名称,
      weakness: /^(?:无|未勘破)$/.test(battle.敌方弱点) ? fallback.weakness : battle.敌方弱点,
      highThreat: fallback.highThreat || quest.怪异阶级 === '高位恶妖',
      exitOutcome: /撤退|撤离|败退|战败|体力耗尽/.test(quest.进度 + battle.下回合意图) ? 'disengage' as const : fallback.exitOutcome,
    };
  }, [mvu, engine.raw]);
  const [renderedBattle, setRenderedBattle] = useState(combatSignal);
  const [battleTransition, setBattleTransition] = useState<BattleTransitionRequest | null>(null);
  const [combatSettling, setCombatSettling] = useState(false);
  const targetBattle = useRef(combatSignal);
  const pendingTransition = useRef<BattleTransitionRequest | null>(null);
  const cutId = useRef(0);
  const nextTransitionId = useRef(0);
  const ready = !engine.available || engine.floorId !== null;
  const observed = useRef({ story: incomingStory, mvu, opening, ready });
  const targetHost = useRef(renderedHost);
  const visibleStoryKey = useRef(engine.storyKey);
  const restoring = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const finishOpening = useCallback(() => {
    setOpening(false);
  }, []);

  const renderedCombat = renderedBattle.signal === true && !opening;
  const sceneCombat = inTutorialCombat || (renderedCombat && !tutorialSession);
  const demoCommission = COMMISSIONS.find(item => item.id === demoCommissionId) ?? COMMISSIONS[0];
  const demoCompleted = demoCompletedIds.includes(demoCommissionId);
  const demoRegProgress = demoCommission.enemyId && Object.hasOwn(REGISTER_CASE_BY_ID, demoCommission.enemyId)
    ? registerProgress[demoCommission.enemyId as RegisterCaseId]
    : undefined;
  const demoIntelPercent = demoRegProgress?.intelPercent ?? 0;
  const demoLockStatus = !demoCommission.ruleLockNeeded
    ? '无需破锁' as const
    : (demoCompleted || Boolean(demoRegProgress?.solvedVariantId))
      ? '已勘破' as const
      : demoIntelPercent > 0
        ? '线索收集中' as const
        : '未勘破' as const;
  const quest = {
    名称: demoCommission.title,
    表层要求: demoCommission.summary,
    怪异阶级: demoCompleted ? '已讨伐' as const : demoCommission.tier,
    规则锁状态: demoLockStatus,
    核心规则与弱点: demoCommission.tabooTip + ' 弱点：' + demoCommission.weaknesses.join('、'),
    进度: demoCompleted ? '讨伐完成'
      : demoLockStatus === '已勘破' ? '真名已定，规则锁已勘破'
      : demoIntelPercent > 0 ? `本地演练 · 查明度 ${demoIntelPercent}%` : '已受托，待出发',
  };
  const baseStatData = engine.available ? renderedHost.mvu.statData :
    demoBattle ? demoStatData(DEFAULT_STAT_DATA, demoBattle) : DEFAULT_STAT_DATA;
  const rawStatData = engine.available ? baseStatData : {
    ...baseStatData,
    世界: {
      ...baseStatData.世界,
      当前地点: renderedCombat ? demoBattleLocation.path : baseStatData.世界.当前地点,
      当前委托: renderedCombat ? (demoEncounter.current ? { ...baseStatData.世界.当前委托, 名称: quest.名称, 表层要求: quest.表层要求 } :
        baseStatData.世界.当前委托) : quest,
    },
    战局: renderedCombat ? baseStatData.战局 : { ...baseStatData.战局, 在场搭档: demoParty },
  };
  const cleanPlayerName = sanitizePlayerName(playerName);
  const statData = useMemo(() => resolveStatDataMacros(rawStatData, cleanPlayerName), [rawStatData, cleanPlayerName]);
  const liveBattle = useMemo(() => renderedHost.mvu.canPlan ?
    battleStateFromStatData(renderedHost.mvu.statData, renderedHost.turn) : null, [renderedHost]);
  const activeBattle = engine.available ? liveBattle : demoBattle;
  const party = activeBattle?.party ?? statData.战局.在场搭档;
  const foregroundHero = selectedHero && party.includes(selectedHero) ? selectedHero : party[0];
  const activeEnemyId = activeBattle?.enemyId ?? identifyEnemy(renderedBattle.enemyName);
  const impactBackdrop = useRef<HTMLDivElement>(null);
  const stageBattle = inTutorialCombat ? tutorialBattle : activeBattle;
  const stageStats = tutorialBattle ? demoStatData(DEFAULT_STAT_DATA, tutorialBattle) : statData;
  const stageParty = tutorialBattle?.party ?? party;
  const stageHero = inTutorialCombat ? tutorialHero ?? stageParty[0] : foregroundHero;
  const stageAim = inTutorialCombat ? tutorialAim : combatAim;
  const stageImpact = inTutorialCombat ? tutorialImpact : impact;
  const stagePlayerHit = inTutorialCombat ? null : playerHit;

  useEffect(() => {
    if (sceneCombat) warmBattleSprites(stageParty, stageBattle?.enemyId ?? activeEnemyId);
  }, [sceneCombat, stageParty, stageBattle?.enemyId, activeEnemyId]);

  const inTransition = battleTransition !== null;
  const current = lines[index];
  const hasCurrent = Boolean(current);
  const last = lines.length - 1;
  const cps = SPEED_CPS[settings.speed];
  const registerOpen = registerModal !== null;
  const overlayOpen = tutorialActive || opening || inTransition || historyOpen || settingsOpen || archiveOpen
    || registerOpen || inputOpen || chaptersOpen || saveMode !== null;

  const clearTutorialCombat = useCallback(() => {
    window.clearTimeout(tutorialImpactTimer.current);
    setTutorialBattle(null);
    setTutorialAim(null);
    setTutorialHero(undefined);
    setTutorialImpact(null);
  }, []);

  useLayoutEffect(() => {
    if (registerScopeRef.current === registerScope) return;
    gateDismissed.current = false;
    setGateOpen(false);
    setTutorialSession(null);
    clearTutorialCombat();
  }, [registerScope, clearTutorialCombat]);

  useLayoutEffect(() => {
    if (renderedCombat || inTransition || opening) setGateOpen(false);
  }, [renderedCombat, inTransition, opening]);

  useEffect(() => {
    if (!ready || !hasCurrent || overlayOpen || renderedCombat || engine.isGenerating || gateDismissed.current) return;
    const timer = window.setTimeout(() => {
      if (shouldShowExperienceGate()) setGateOpen(true);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [ready, hasCurrent, overlayOpen, renderedCombat, engine.isGenerating, registerScope]);

  function startTutorial(mode: TutorialMode) {
    const steps = getTutorialSteps(mode);
    setGateOpen(false);
    setTutorialSession({ mode, steps, index: 0, practicePlays: 0 });
    if (steps[0]?.enterCombat) setTutorialBattle(createTutorialBattle());
  }

  function moveTutorial(offset: number) {
    if (!tutorialSession) return;
    const nextIndex = tutorialSession.index + offset;
    const next = tutorialSession.steps[nextIndex];
    if (!next) return;
    if (next.enterCombat) {
      if (!tutorialBattle) setTutorialBattle(createTutorialBattle());
    } else {
      clearTutorialCombat();
    }
    setTutorialSession({ ...tutorialSession, index: nextIndex });
  }

  function finishTutorial() {
    gateDismissed.current = true;
    completeTutorial();
    clearTutorialCombat();
    setTutorialSession(null);
  }

  const showTutorialImpact = useCallback((labels: string[], card: CombatImpact['card'] = null, formActivated?: boolean) => {
    window.clearTimeout(tutorialImpactTimer.current);
    if (card?.heroId) setTutorialHero(card.heroId);
    setTutorialImpact({ id: ++impactId.current, labels, card, formActivated });
    tutorialImpactTimer.current = window.setTimeout(() => setTutorialImpact(null), COMBAT_IMPACT_MS);
  }, []);

  useEffect(() => {
    if (registerScopeRef.current === registerScope) return;
    registerScopeRef.current = registerScope;
    setRegisterProgress(loadRegisterProgress(registerScope));
  }, [registerScope]);

  const registerContext = useMemo(() => resolveActiveRegisterContext(statData, {
    scenePath: current?.location?.path,
    enemyId: renderedCombat ? (activeEnemyId ?? null) : null,
  }), [statData, current?.location?.path, renderedCombat, activeEnemyId]);

  const registerAlert = registerContext.needsLockAlert
    && registerProgress[registerContext.caseId]?.solvedVariantId !== registerContext.variantId;

  useEffect(() => {
    if (tutorialActive || !registerContext.isMatchedLive) return;
    setRegisterProgress(prev => {
      const next = markCaseDiscovered(prev, registerContext.caseId);
      if (next !== prev) saveRegisterProgress(next, registerScope);
      return next;
    });
  }, [tutorialActive, registerContext.isMatchedLive, registerContext.caseId, registerScope]);

  const openRegister = useCallback((caseId?: RegisterCaseId | null, tab: 'exam' | 'chant' = 'exam') => {
    if (!tutorialActive) setRegisterModal({ caseId: caseId ?? null, tab });
  }, [tutorialActive]);

  const triggerPlayerHit = useCallback((damage: number, label: string, source: 'enemy' | 'self') => {
    if (damage <= 0) return;
    window.clearTimeout(playerHitTimer.current);
    setPlayerHit({ id: ++playerHitId.current, damage, label, source });
    playSfx('hit-player');
    playerHitTimer.current = window.setTimeout(() => setPlayerHit(null), 640);
  }, []);

  const showEnemyImpact = useCallback((
    labels: string[], card: CombatImpact['card'] = null, formActivated?: boolean, awakening?: CombatImpact['awakening'],
  ) => {
    window.clearTimeout(impactTimer.current);
    if (!labels.length && !card && !awakening) {
      setImpact(null);
      return;
    }
    if (card?.heroId) setSelectedHero(card.heroId);
    setImpact({ id: ++impactId.current, labels, card, formActivated, awakening });
    impactTimer.current = window.setTimeout(() => setImpact(null), COMBAT_IMPACT_MS);
    if (card?.isCorrupted) {
      triggerPlayerHit(COMBAT_RULES.breakdownCardHpCost, '浊念妄执', 'self');
    }
  }, [triggerPlayerHit]);

  useLayoutEffect(() => {
    const previous = lastAnimationIds.current;
    const next = { impact: stageImpact?.id, playerHit: stagePlayerHit?.id };
    lastAnimationIds.current = next;
    const newImpact = next.impact !== undefined && next.impact !== previous.impact;
    const newPlayerHit = next.playerHit !== undefined && next.playerHit !== previous.playerHit;
    if (!newImpact && !newPlayerHit) return;
    const stage = battleStage.current;
    const animated = stage?.querySelectorAll('.koi-battle-stage__scene, .koi-battle-hero__lunge, .koi-enemy__recoil, .koi-party-strip');
    // Reset CSS animations when two hits land before the first animation finishes.
    animated?.forEach(element => element.getAnimations?.().forEach(animation => {
      animation.currentTime = 0;
      animation.play();
    }));
  }, [stageImpact, stagePlayerHit]);

  useEffect(() => {
    if (!engine.available || !renderedCombat) {
      prevLiveHp.current = null;
      return;
    }
    const hp = renderedHost.mvu.statData.守境者.体力;
    if (prevLiveHp.current !== null && hp < prevLiveHp.current) {
      triggerPlayerHit(prevLiveHp.current - hp, '敌方反击', 'enemy');
    }
    prevLiveHp.current = hp;
  }, [engine.available, renderedCombat, renderedHost.mvu.statData.守境者.体力, triggerPlayerHit]);

  useEffect(() => {
    if (!waveBanner) return;
    const timer = window.setTimeout(() => setWaveBanner(null), WAVE_BANNER_MS);
    return () => window.clearTimeout(timer);
  }, [waveBanner]);

  useEffect(() => () => {
    window.clearTimeout(tutorialImpactTimer.current);
    window.clearTimeout(impactTimer.current);
    window.clearTimeout(playerHitTimer.current);
    window.clearTimeout(demoExitTimer.current);
  }, []);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 1800);
  }, []);

  useEffect(() => {
    if (!engine.error) return;
    clearRerollGuard();
    pendingHit.current = null;
    showToast(engine.error);
  }, [engine.error, showToast]);

  const commitStage = useCallback((nextStory: typeof incomingStory, battle: BattleSnapshot) => {
    if (visibleStoryKey.current !== nextStory.storyKey) {
      visibleStoryKey.current = nextStory.storyKey;
      skipRef.current = false;
      setIndex(0);
    }
    setStory(nextStory);
    setRenderedBattle(battle);
    setRenderedHost(targetHost.current);
  }, []);

  const startBattleTransition = useCallback((kind: BattleTransitionKind, battle: BattleSnapshot, demoPartyOverride = DEMO_PARTY) => {
    if (kind === 'enter') {
      const enteringParty = engine.available ? targetHost.current.mvu.statData.战局.在场搭档 : demoPartyOverride;
      warmBattleSprites(enteringParty, identifyEnemy(battle.enemyName));
    }
    const request: BattleTransitionRequest = {
      id: ++nextTransitionId.current, kind,
      enemyName: battle.enemyName, weakness: battle.weakness, highThreat: kind === 'enter' && battle.highThreat,
    };
    pendingTransition.current = request;
    setCombatSettling(false);
    setBattleTransition(request);
    playSfx(kind === 'enter' ? 'battle-enter' : 'battle-exit');
  }, [engine.available]);

  useLayoutEffect(() => {
    const previous = observed.current;
    if (!engine.available || !ready || !mvu.checked) return;
    observed.current = { story: incomingStory, mvu, opening, ready };
    if (previous.story === incomingStory && previous.mvu === mvu) return;

    const before = targetBattle.current;
    const next = combatSignal.signal === null ? before : combatSignal;
    targetBattle.current = next;
    const lastLive = hostTurn.current;
    const floor = incomingStory.floorId;
    const historic = floor !== engine.floors.at(-1);
    let turn: number | undefined;
    if (mvu.battleSignal === true && floor !== null) {
      const intent = splitCombatIntent(mvu.statData.战局.下回合意图).intent;
      const heading = incomingStory.lines.find(line => /^\s*[【\[]?第\s*[\d一二三四五六七八九十两]+\s*(?:轮|回合)/.test(line.text));
      turn = readTurn(intent) ?? (heading ? readTurn(heading.text) : undefined);
      if (!historic && turn === undefined && lastLive?.enemy === next.enemyName && floor >= lastLive.floor) {
        const elapsed = engine.floors.filter(id => id > lastLive.floor && id <= floor).length;
        turn = lastLive.turn + elapsed;
      }
      turn ??= recoverHostTurn(engine.floors, floor, next.enemyName);
      turn ??= battleStateFromStatData(mvu.statData)?.turn;
      if (!historic && turn !== undefined) hostTurn.current = { enemy: next.enemyName, floor, turn };
    } else if (mvu.battleSignal === false && !historic) hostTurn.current = null;
    targetHost.current = { mvu, turn };

    const hit = pendingHit.current;
    if (hit && !historic && floor !== null && floor > hit.floor && (mvu.canPlan || mvu.battleSignal === false)) {
      pendingHit.current = null;
      const battle = mvu.statData.战局;
      if (identifyEnemy(battle.敌方名称) === hit.enemyId && battle.敌方最大生命 > 0) {
        const damage = hit.hp - battle.敌方生命;
        const shields = hit.shield - battle.敌方护盾;
        showEnemyImpact([
          ...(damage > 0 ? ['−' + damage] : []),
          ...(shields > 0 ? [battle.敌方护盾 === 0 ? '破防!' : '削 ' + shields + ' 盾'] : []),
        ]);
      }
    }

    if (!previous.ready || opening || previous.opening || restoring.current) {
      pendingTransition.current = null;
      setBattleTransition(null);
      setCombatSettling(false);
      commitStage(incomingStory, next);
      return;
    }

    if ((before.signal === true) !== (next.signal === true)) {
      const kind = next.signal === true ? 'enter' : next.exitOutcome === 'victory' ? 'exit-victory' : 'exit-disengage';
      startBattleTransition(kind, kind === 'enter' ? next : { ...next, enemyName: before.enemyName, weakness: before.weakness });
    } else if (!pendingTransition.current || pendingTransition.current.id === cutId.current) {
      commitStage(incomingStory, next);
    }
  }, [incomingStory, mvu, engine.available, engine.floors, combatSignal, opening, ready, commitStage, startBattleTransition, showEnemyImpact]);

  const cutBattleStage = useCallback((id: number) => {
    if (pendingTransition.current?.id !== id || cutId.current === id) return;
    cutId.current = id;
    commitStage(observed.current.story, targetBattle.current);
  }, [commitStage]);

  const finishBattleTransition = useCallback((id: number, settle: boolean) => {
    const request = pendingTransition.current;
    if (!request || request.id !== id) return;
    pendingTransition.current = null;
    setBattleTransition(null);
    if (settle) setCombatSettling(true);
    if (request.kind !== 'enter') setDemoBattle(current => current?.status === 'active' ? null : current);
  }, []);

  useEffect(() => {
    if (!combatSettling) return;
    const timer = window.setTimeout(() => setCombatSettling(false), 320);
    return () => window.clearTimeout(timer);
  }, [combatSettling]);

  const triggerDemo = useCallback((kind: BattleTransitionKind, meta?: BattleMeta, encounter?: {
    item: CommissionItem; party: readonly HeroId[];
  }) => {
    if (engine.available || opening || (kind === 'enter') === (targetBattle.current.signal === true)) return;
    unlockAudio();
    const enemyId = encounter?.item.enemyId ?? 'flower';
    if (kind === 'enter') {
      setWaveBanner(null);
      demoEncounter.current = encounter?.item.id ?? null;
      setDemoBattleLocation(encounter ? {
        path: encounter.item.locationPath, displayName: encounter.item.locationLabel, phase: encounter.item.phase,
      } : DEMO_LOCATION);
      setDemoBattle(makeRegisterDemoBattle(enemyId, encounter?.party, encounter?.item.locationPath ?? DEMO_LOCATION.path, registerProgress));
      setDemoRun(id => id + 1);
      setResult(null);
    }
    const enemy = kind === 'enter' ? demoEnemy(enemyId) : targetBattle.current;
    const battle: BattleSnapshot = {
      enemyName: meta?.enemyName || enemy.enemyName,
      weakness: meta?.weakness === undefined ? enemy.weakness : meta.weakness,
      highThreat: meta?.highThreat ?? enemy.highThreat,
      signal: kind === 'enter',
      exitOutcome: kind === 'exit-disengage' ? 'disengage' : 'victory',
    };
    targetBattle.current = battle;
    startBattleTransition(kind, battle, encounter?.party);
  }, [engine.available, opening, registerProgress, startBattleTransition]);

  function unlockRegisterForCommission(item: CommissionItem) {
    if (!item.enemyId || !Object.hasOwn(REGISTER_CASE_BY_ID, item.enemyId)) return;
    const caseId = item.enemyId as RegisterCaseId;
    setRegisterProgress(prev => {
      const next = markCaseDiscovered(prev, caseId);
      if (next !== prev) saveRegisterProgress(next, registerScope);
      return next;
    });
  }

  function acceptDemoCommission(item: CommissionItem, party: readonly HeroId[]) {
    setDemoCommissionId(item.id);
    setDemoParty(party);
    setDemoCompletedIds(ids => ids.filter(id => id !== item.id));
    unlockRegisterForCommission(item);
  }

  function launchCommissionDemo(item: CommissionItem, party: readonly HeroId[]) {
    if (!item.enemyId || inTransition) return;
    acceptDemoCommission(item, party);
    triggerDemo('enter', undefined, { item, party });
  }

  async function dispatchCommission(
    item: CommissionItem,
    party: readonly HeroId[],
    active: boolean,
    options?: CommissionDispatchOptions,
  ): Promise<CommissionDispatchResult> {
    const result = await runCommissionDispatch({
      available: engine.available,
      isGenerating: engine.isGenerating,
      item,
      party,
      active,
      retryGeneration: options?.retryGeneration,
      acceptDemo: acceptDemoCommission,
      send: (text, mode) => engine.send(text, mode),
      notify: showToast,
    });
    if (result.ok) unlockRegisterForCommission(item);
    return result;
  }

  function carryPhoneToStory(prompt: string) {
    if (!prompt.trim()) return;
    if (!engine.available) {
      showToast('未连接酒馆：本地演示已保留至手机备忘');
      return;
    }
    if (engine.isGenerating) {
      showToast('请等待当前楼层生成完成');
      return;
    }
    void engine.send(prompt);
    showToast('已带入主线剧情');
  }

  function handleAdvanceLocalIntel(caseId: RegisterCaseId) {
    if (engine.available || tutorialActive || registerScopeRef.current !== registerScope) return;
    setRegisterProgress(prev => {
      const next = advanceLocalIntel(prev, caseId);
      if (next !== prev) saveRegisterProgress(next, registerScope);
      return next;
    });
  }

  async function handleRegisterChant(caseId: RegisterCaseId, result: UnlockResult): Promise<boolean> {
    if (engine.available) {
      if (engine.isGenerating) {
        showToast('请等待当前楼层生成完成');
        return false;
      }
      const res = await engine.send(result.prompt);
      if (!res.ok) {
        showToast(res.error || '唱名指令发送失败');
        return false;
      }
    }

    // A response for a previous chat must never update the currently displayed register.
    const sameScope = registerScopeRef.current === registerScope;
    if (!sameScope) {
      const saved = loadRegisterProgress(registerScope);
      const next = markCaseSolved(saved, caseId, result.variant.id, result.branch.id);
      if (next !== saved) saveRegisterProgress(next, registerScope);
      return true;
    }

    setRegisterProgress(prev => {
      const next = markCaseSolved(prev, caseId, result.variant.id, result.branch.id);
      if (next !== prev) saveRegisterProgress(next, registerScope);
      return next;
    });
    if (!engine.available) {
      setDemoBattle(prev => {
        if (!prev || prev.enemyId !== caseId) return prev;
        return breakDemoRegisterLock(prev, result.branch.id);
      });
      if (renderedCombat) showEnemyImpact(['唱名破锁 · 真名已定']);
    }
    showToast(`唱名破锁成功！真名「${result.variant.trueName}」已定`);
    return true;
  }

  useLayoutEffect(() => {
    if (engine.available) return;
    const debug = {
      get snapshot() {
        return Object.freeze({
          renderedCombat,
          transition: battleTransition ? Object.freeze({ ...battleTransition }) : null,
        });
      },
      trigger: triggerDemo,
    };
    window.__koiBattle = debug;
    return () => {
      if (window.__koiBattle === debug) delete window.__koiBattle;
    };
  }, [engine.available, renderedCombat, battleTransition, triggerDemo]);

  function resetDemo(id: EnemyId = demoBattle?.enemyId ?? 'flower') {
    const battle = { ...targetBattle.current, ...demoEnemy(id) };
    targetBattle.current = battle;
    setRenderedBattle(battle);
    if (id !== demoBattle?.enemyId) {
      demoEncounter.current = null;
      setDemoBattleLocation(DEMO_LOCATION);
    }
    setDemoBattle(makeRegisterDemoBattle(
      id,
      demoEncounter.current ? demoBattle?.party : undefined,
      demoEncounter.current ? demoBattleLocation.path : DEMO_LOCATION.path,
      registerProgress,
      demoBattle?.affixes[0],
    ));
    setDemoRun(run => run + 1);
    setResult(null);
    setCombatAim(null);
    setImpact(null);
    setPlayerHit(null);
    setWaveBanner(null);
    setSelectedHero(undefined);
    window.clearTimeout(impactTimer.current);
    window.clearTimeout(playerHitTimer.current);
  }

  async function confirmTutorialTactics(action: BattleAction): Promise<boolean> {
    if (!tutorialBattle || !tutorialStep?.interactive) return false;
    try {
      const next = resolveTurn(tutorialBattle, action);
      const played = Boolean(action.slots?.some(Boolean));
      const labels = demoImpact(next);
      if (!played && labels.length) showTutorialImpact(labels);
      if (next.status !== 'active') {
        setTutorialBattle({ ...createTutorialBattle(), turn: next.turn + 1 });
      } else {
        setTutorialBattle(next);
      }
      if (played) {
        setTutorialSession(session => session && { ...session, practicePlays: session.practicePlays + 1 });
      }
      return true;
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : '本轮演练结算失败');
      return false;
    }
  }

  async function confirmTactics(action: BattleAction, prompt: string): Promise<boolean> {
    if (tutorialActive || inTransition || demoFinishing || !activeBattle || engine.isGenerating) return false;
    const struck = Boolean(action.slots?.some(Boolean));
    if (engine.available) {
      const floor = engine.floorId;
      if (!mvu.canPlan || floor === null || floor !== engine.floors.at(-1)) return false;
      const hit = { floor, enemyId: activeBattle.enemyId, hp: activeBattle.enemyHp, shield: activeBattle.enemyShield };
      pendingHit.current = action.retreat || struck ? null : hit;
      const sentRes = await engine.send(prompt, 'structured');
      const sent = sentRes.ok;
      if (!sent && pendingHit.current === hit) pendingHit.current = null;
      return sent;
    }
    try {
      const next = resolveTurn(activeBattle, action);
      const summary = demoSummary(next);
      setResult({ details: tacticalPromptForDisplay(prompt), summary });
      const labels = demoImpact(next);
      const wave = next.events.find(event => event.type === 'waveTransition');
      if (wave) setWaveBanner(wave);
      const structureBroken = next.events.some(event => event.type === 'companionBroken' || event.type === 'deviceBroken');
      const mirror = next.events.find(event => event.type === 'mirrorEpiphany');
      const mirrorPreviewed = mirror && struck && combatAim?.committed?.perSlot.some(card =>
        card?.heroId === mirror.heroId && (card.isAwakened || card.badges.includes('明镜灵光')));
      const awakening = mirror && !mirrorPreviewed ? {
        heroId: mirror.heroId,
        name: CARD_META[mirror.cardId].name,
        school: CARD_META[mirror.cardId].emblem,
      } : undefined;
      if (!struck || structureBroken || awakening) {
        // 已出牌的伤害数字已播过，结算补播新出现的事件。
        const settlementLabels = struck ? labels.filter(label => !label.startsWith('−')) : labels;
        if (settlementLabels.length || awakening) showEnemyImpact(settlementLabels, null, undefined, awakening);
      }
      const hurt = demoPlayerHit(next);
      if (hurt) triggerPlayerHit(hurt.damage, hurt.label, 'enemy');
      setDemoBattle(next);
      if (next.status !== 'active') {
        if (next.status === 'won' && demoEncounter.current === demoCommissionId) {
          setDemoCompletedIds(ids => ids.includes(demoCommissionId) ? ids : [...ids, demoCommissionId]);
        }
        const exit = () => {
          setDemoFinishing(false);
          triggerDemo(next.status === 'won' ? 'exit-victory' : 'exit-disengage');
          showToast(summary);
        };
        if (labels.length) {
          setDemoFinishing(true);
          demoExitTimer.current = window.setTimeout(exit, COMBAT_IMPACT_MS);
        } else exit();
      }
      return true;
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : '本轮结算失败');
      return false;
    }
  }

  const onTypingChange = useCallback((value: boolean) => {
    typingRef.current = value;
    setTyping(value);
  }, []);

  const advance = useCallback(() => {
    skipRef.current = false;
    if (index < last) playSfx('advance');
    setIndex(i => Math.min(last, i + 1));
  }, [index, last]);

  const back = useCallback(() => {
    skipRef.current = false;
    if (index > 0) playSfx('back');
    setIndex(i => Math.max(0, i - 1));
  }, [index]);

  const handleClick = useCallback(() => {
    unlockAudio();
    if (engine.isGenerating || overlayOpen || renderedCombat) return;
    if (boxHidden) {
      setBoxHidden(false);
      return;
    }
    if (typingRef.current) {
      skipRef.current = true;
      return;
    }
    advance();
  }, [advance, boxHidden, engine.isGenerating, overlayOpen, renderedCombat]);

  useEffect(() => {
    if (!auto || typing || boxHidden || overlayOpen || engine.isGenerating || renderedCombat) return;
    if (index >= last) {
      setAuto(false);
      return;
    }
    const timer = window.setTimeout(() => {
      skipRef.current = false;
      setIndex(i => Math.min(last, i + 1));
    }, AUTO_DELAY[settings.autoWait]);
    return () => window.clearTimeout(timer);
  }, [auto, typing, index, last, boxHidden, overlayOpen, engine.isGenerating, settings.autoWait, renderedCombat]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (tutorialActive || inTransition || event.defaultPrevented) return;
      if (opening) {
        if (event.key === 'Escape' || event.key === ' ' || event.key === 'Enter') {
          event.preventDefault();
          setOpening(false);
        }
        return;
      }
      if (event.key === 'Escape') {
        if (settingsOpen) setSettingsOpen(false);
        else if (registerOpen) setRegisterModal(null);
        else if (archiveOpen) setArchiveOpen(false);
        else if (chaptersOpen) setChaptersOpen(false);
        else if (saveMode !== null) setSaveMode(null);
        else if (historyOpen) setHistoryOpen(false);
        else if (inputOpen) setInputOpen(false);
        else if (boxHidden) setBoxHidden(false);
        else onExit(index);
        return;
      }
      if (overlayOpen || renderedCombat || (event.target instanceof HTMLElement &&
        event.target.closest('button, input, select, textarea, a, summary'))) return;
      if (event.key === ' ' || event.key === 'Enter' || event.key === 'ArrowRight') {
        event.preventDefault();
        handleClick();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        back();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [opening, inTransition, handleClick, back, boxHidden, onExit, historyOpen, index, settingsOpen, archiveOpen, registerOpen, chaptersOpen, inputOpen, saveMode, overlayOpen, renderedCombat, tutorialActive]);

  useEffect(() => {
    if (inputOpen) textareaRef.current?.focus();
  }, [inputOpen]);

  const recentDialogue = sceneCombat ? lines.reduce((last, line, at) => line.type === 'dialog' ? at : last, index) : index;
  const cast = sceneCombat ? [] : computeCast(lines, recentDialogue);

  useEffect(() => {
    if (inTransition) return;
    const nextLocation = lines[index + 1]?.location;
    if (!nextLocation) return;
    const next = imagesFor(nextLocation, playerName);
    for (const url of [next.day, next.night]) {
      if (url) void loadSpriteImage(url, { cors: false }).catch(() => {});
    }
  }, [index, lines, playerName, inTransition]);

  useEffect(() => {
    const curLoc = lines[0]?.location;
    const imgs = curLoc ? imagesFor(curLoc, playerName) : null;
    warmInitialAssets(imgs ? [imgs.day, imgs.night].filter((u): u is string => Boolean(u)) : []);
  }, [lines, playerName]);

  const presetOptionsEnabled = usePresetOptionsEnabled(engine.available);
  const options = useMemo(
    () => (presetOptionsEnabled ? extractOptions(story.raw).map(item => resolvePlayerMacro(item, cleanPlayerName)) : []),
    [presetOptionsEnabled, story.raw, cleanPlayerName],
  );
  const showChoices =
    presetOptionsEnabled && options.length > 0 && index >= last && !typing && !engine.isGenerating && !overlayOpen && !boxHidden && !renderedCombat;

  const pickOption = useCallback(
    (text: string) => {
      if (tutorialActive || engine.isGenerating) return;
      playSfx('click');
      if (!engine.available) {
        showToast('未连接酒馆：当前为本地演示');
        return;
      }
      void engine.send(text);
    },
    [engine, showToast, tutorialActive],
  );

  const stageLocation = renderedCombat && !engine.available ? demoBattleLocation : current?.location;
  const locationPath = stageLocation?.path;
  const locationPhase = stageLocation?.phase;
  const locationLabel = renderedCombat && !engine.available && demoEncounter.current ? demoBattleLocation.displayName :
    stageLocation ? themeFor(stageLocation, playerName).label : null;
  const openingSceneImages = imagesFor(stageLocation, playerName);
  const openingBgUrl = locationPhase === '夜'
    ? (openingSceneImages.night ?? openingSceneImages.day)
    : (openingSceneImages.day ?? openingSceneImages.night);

  useEffect(() => {
    if (!locationPath) return;
    const label = locationLabel ?? locationPath;
    setAmbience(ambienceForThemeLabel(label, locationPhase));
  }, [locationPath, locationPhase, locationLabel]);

  useEffect(() => {
    setBgmMood(moodForPhase(locationPhase, renderedCombat));
  }, [locationPhase, renderedCombat]);

  useEffect(() => {
    setGenerating(engine.isGenerating);
    return () => setGenerating(false);
  }, [engine.isGenerating]);

  useEffect(() => {
    if (!tutorialActive) onProgress(index);
  }, [index, onProgress, tutorialActive]);

  useEffect(() => {
    if (tutorialActive || inTransition || !story.raw || !current) return;
    const timer = window.setTimeout(() => {
      writeChapterSave({
        floorId: story.floorId,
        index,
        preview: resolvePlayerMacro(lines[0]?.text ?? current.text, cleanPlayerName),
      });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [story, inTransition, index, current?.text, lines, cleanPlayerName, tutorialActive]);

  const openChapters = useCallback(() => {
    setChapterSaves(readChapterSaves());
    setChaptersOpen(true);
  }, []);

  const cycleSpeed = () => {
    const next = SPEED_ORDER[(SPEED_ORDER.indexOf(settings.speed) + 1) % SPEED_ORDER.length];
    onSettingsChange({ speed: next });
  };

  const submit = () => {
    const content = draft.trim();
    if (tutorialActive || !content) return;
    if (!engine.available) {
      showToast('未连接酒馆：当前为本地演示');
      return;
    }
    void engine.send(content);
    setDraft('');
    setInputOpen(false);
  };

  const transitionOverlay = battleTransition && (
    <BattleTransition
      key={battleTransition.id}
      request={battleTransition}
      onMidpoint={cutBattleStage}
      onDone={finishBattleTransition}
    />
  );

  return (
    <main
      className={`koi-play${opening ? ' is-opening' : ''}${combatSettling ? ' is-combat-entering' : ''}`}
      data-battle-transition={inTransition || undefined}
      data-combat={sceneCombat || undefined}
      onClick={handleClick}
      role="presentation"
    >
      <SceneBackground location={stageLocation} playerName={playerName} deferPreload={inTransition} />
      <div className="koi-play__shade" aria-hidden />
      {sceneCombat && <div className="koi-play__impact-backdrop" ref={impactBackdrop} aria-hidden />}
      {settings.particles && (
        <AmbientParticles
          paused={overlayOpen}
          density={18}
          tone={locationPhase === '夜' ? 'cool' : 'warm'}
        />
      )}

      <header className="koi-play__header" inert={tutorialActive}>
        {locationLabel && (
          <div className="koi-play__loc" onClick={event => event.stopPropagation()}>
            <span className="koi-play__loc-name">{locationLabel}</span>
            {locationPhase && <span className="koi-play__loc-phase">{locationPhase}</span>}
            {!renderedCombat && <span className="koi-play__resources">体 {statData.守境者.体力} · 灵 {statData.守境者.灵力}</span>}
          </div>
        )}
        {!engine.available && !opening && !tutorialActive && (
          <div className="koi-battle-demo" role="group" aria-label="战斗演练" onClick={event => event.stopPropagation()}>
            {renderedCombat ? <>
              <select aria-label="演练怪异" value={demoBattle?.enemyId ?? 'flower'} disabled={inTransition || demoFinishing}
                onChange={event => {
                  const id = identifyEnemy(event.target.value);
                  if (id) resetDemo(id);
                }}>
                {Object.values(ENEMY_PROFILES).map(profile => <option key={profile.id} value={profile.id}>{profile.shortName}</option>)}
              </select>
              <button type="button" disabled={inTransition || demoFinishing} onClick={() => resetDemo()}>重置演练</button>
              <details className="koi-battle-demo__transitions">
                <summary>退场演示</summary>
                <div>
                  <button type="button" disabled={inTransition || demoFinishing} onClick={() => triggerDemo('exit-victory')}>讨伐结束</button>
                  <button type="button" disabled={inTransition || demoFinishing} onClick={() => triggerDemo('exit-disengage')}>撤离结束</button>
                </div>
              </details>
            </> : <>
              <button type="button" disabled={inTransition} onClick={() => triggerDemo('enter')}>进战</button>
              {result && <details className="koi-battle-demo__transitions">
                <summary>上次行动</summary>
                <pre className="koi-battle-demo__prompt">{result.details}</pre>
              </details>}
            </>}
          </div>
        )}

      <TopNav
        tutorialForceOpen={tutorialIntro}
        onArchive={() => setArchiveOpen(true)}
        onRegister={() => openRegister(null, renderedCombat ? 'chant' : 'exam')}
        registerAlert={registerAlert}
        onChapters={openChapters}
        onRegenerate={() => {
          if (!engine.available) {
            showToast('未连接酒馆：当前为本地演示');
            return;
          }
          if (engine.viewingFloorId != null) {
            showToast('只能重生成最新楼层');
            return;
          }
          if (engine.isGenerating) return;
          writeRerollGuard(index);
          showToast('正在重生成…');
          void engine.reroll();
        }}
        onFullscreen={() => { void fullscreen.toggle(); }}
        fullscreenActive={fullscreen.active}
        onSettings={() => setSettingsOpen(true)}
      />
      </header>
      {!tutorialActive && fullscreen.active && (fullscreen.mode !== 'native' || boxHidden) && (
        <button type="button" className="koi-fullscreen-exit" data-testid="koi-fullscreen-exit" onClick={event => {
          event.stopPropagation();
          void fullscreen.exit();
        }}>退出全屏</button>
      )}

      {sceneCombat ? (
        <div className="koi-battle-stage" ref={battleStage} inert={tutorialActive}
          data-shake={stageImpact ? impactSeverity(stageImpact) : undefined}
          data-player-hit={stagePlayerHit?.source || undefined}
          data-lunge={stageImpact?.card && stageImpact.card.heroId === stageHero ? true : undefined}>
          <CombatTopBar turn={stageBattle?.turn} lines={inTutorialCombat ? [] : lines} playerName={playerName} result={inTutorialCombat ? null : result} />
          <div className="koi-battle-stage__scene">
            <BattleForeground party={stageParty} active={stageHero} state={stageBattle} statData={stageStats}
              impulseKey={stageImpact?.id} attacking={Boolean(stageImpact?.card && stageImpact.card.heroId === stageHero)}
              aiming={Boolean(stageAim?.targeted || stageAim?.preview)}
              playerHit={stagePlayerHit} onSelect={setSelectedHero} />
            <EnemyStage enemy={stageBattle?.enemyId ?? renderedBattle.enemyName} statData={stageStats} state={stageBattle}
              weakness={inTutorialCombat ? demoEnemy('flower').weakness : renderedBattle.weakness}
              highThreat={!inTutorialCombat && renderedBattle.highThreat} ready={inTutorialCombat || !engine.available || renderedHost.mvu.ready}
              committed={stageAim?.committed ?? null} preview={stageAim?.preview ?? null} targeted={stageAim?.targeted ?? false}
              aimedSwift={stageAim?.aimedSwift} liveActionCount={stageAim?.liveActionCount}
              impulseKey={stageImpact?.id} />
            {stageImpact && <CombatVfxLayer key={stageImpact.id} impact={stageImpact} backdrop={impactBackdrop.current} />}
            {stagePlayerHit && <PlayerHitOverlay key={stagePlayerHit.id} hit={stagePlayerHit} backdrop={impactBackdrop.current} />}
          </div>
          {!inTutorialCombat && waveBanner && <div className="koi-vfx__wave-banner" role="status">
            前哨肃清 · <strong>{waveBanner.toName} 现身</strong> · +{waveBanner.mpGain}灵 +{waveBanner.heal}体
          </div>}
        </div>
      ) : <CharacterStage
        cast={cast}
        speakingName={typing && current?.type === 'dialog' && !opening && !inTransition && !tutorialActive
          ? current.speaker
          : undefined}
      />}

      {!current && !sceneCombat && <div className="koi-loading">等待楼层内容…</div>}
      {showChoices && <ChoiceBar options={options} onPick={pickOption} />}

      {engine.isGenerating && !sceneCombat && !tutorialActive && <div className="koi-generating">正在生成新楼层…</div>}

      {sceneCombat ? (
        <SkillCardBar key={inTutorialCombat ? 'tutorial:' + tutorialBattle?.turn : engine.available ? story.storyKey + ':' + activeBattle?.turn : demoRun + ':' + activeBattle?.turn}
          state={stageBattle}
          activeHero={stageHero}
          demo={inTutorialCombat || !engine.available}
          inert={tutorialActive && !tutorialStep?.interactive}
          tutorialPractice={inTutorialCombat && tutorialStep?.interactive}
          result={inTutorialCombat ? null : result}
          onPreview={inTutorialCombat ? setTutorialAim : setCombatAim}
          onHeroFocus={inTutorialCombat ? setTutorialHero : setSelectedHero}
          onCardStrike={inTutorialCombat ? showTutorialImpact : showEnemyImpact}
          onDeckSwap={!tutorialActive && !engine.available && demoBattle?.turn === 1 ? (heroId, nextDeck, nextFixed, initialEpiphany) => {
            const presets = loadEpiphanyPresets();
            if (initialEpiphany) presets[heroId] = initialEpiphany;
            else if (initialEpiphany === null) delete presets[heroId];
            saveEpiphanyPresets(presets);
            setDemoBattle(prev => {
              if (!prev || prev.turn !== 1) return prev;
              const fixed = nextFixed && nextDeck.includes(nextFixed)
                ? nextFixed
                : prev.fixedCardByHero[heroId] && nextDeck.includes(prev.fixedCardByHero[heroId]!)
                  ? prev.fixedCardByHero[heroId]!
                  : nextDeck[0];
              const initialEpiphanyByCard: Partial<Record<RegularCardId, EpiphanyBranchId>> = {};
              for (const [cardId, branchId] of Object.entries(prev.epiphanyByCard)) {
                const owner = prev.party.find(id => prev.deckByHero[id]?.includes(cardId as RegularCardId));
                if (owner && owner !== heroId && branchId) {
                  initialEpiphanyByCard[cardId as RegularCardId] = branchId;
                }
              }
              if (initialEpiphany && nextDeck.includes(initialEpiphany.cardId)) {
                initialEpiphanyByCard[initialEpiphany.cardId] = initialEpiphany.branchId;
              }
              return createBattleState({
                ...prev,
                deckByHero: { ...prev.deckByHero, [heroId]: nextDeck },
                fixedCardByHero: { ...prev.fixedCardByHero, [heroId]: fixed },
                initialEpiphanyByCard,
              });
            });
          } : undefined}
          onChooseEpiphany={!tutorialActive && !engine.available && demoBattle ? (heroId: HeroId, cardId: RegularCardId, branchId: EpiphanyBranchId) => {
            setDemoBattle(prev => {
              if (!prev) return prev;
              try { return chooseEpiphany(prev, heroId, cardId, branchId); } catch { return prev; }
            });
          } : undefined}
          onOpenRegister={tutorialActive ? undefined : enemyId => {
            if (Object.hasOwn(REGISTER_CASE_BY_ID, enemyId)) {
              openRegister(enemyId as RegisterCaseId, 'chant');
            }
          }}
          blocked={tutorialActive ? (tutorialStep?.interactive ? null : '演练讲解中…') : inTransition ? '切屏中…' : demoFinishing ? '演练结算中…' : engine.isGenerating ? '正在生成新楼层…' :
            engine.available && !mvu.checked ? '战局同步中…' :
            engine.available && !activeBattle && renderedHost.mvu.canPlan ? '当前敌方尚无引擎档案' : null}
          onFollow={!tutorialActive && engine.available && engine.floorId !== engine.floors.at(-1) ? engine.followLatest : undefined}
          onConfirm={inTutorialCombat ? confirmTutorialTactics : confirmTactics}
        />
      ) : current && <div className={`koi-bottom ${boxHidden ? 'is-hidden' : ''}`} inert={tutorialActive}>
        <div className="koi-bottom__shell">
          {!opening && (
            <DialogueBox
              line={current}
              index={index}
              total={lines.length}
              cps={cps}
              paused={inTransition || tutorialActive}
              playerName={cleanPlayerName}
              skipRef={skipRef}
              onTypingChange={onTypingChange}
            />
          )}

          <div
            className="koi-bottom__bar"
            onClick={event => {
              event.stopPropagation();
              const btn = (event.target as HTMLElement).closest('button');
              if (btn && !btn.hasAttribute('disabled') && btn.textContent !== '上一句') {
                playSfx('click');
              }
            }}
          >
            <div className="koi-bottom__group">
              <button
                type="button"
                className="koi-bar-btn is-sm-primary"
                title="自由输入"
                onClick={() => {
                  if (!engine.available) {
                    showToast('未连接酒馆：当前为本地演示');
                    return;
                  }
                  setInputOpen(true);
                }}
              >
                ✎ 输入
              </button>
              <button type="button" className="koi-bar-btn is-sm-primary" title="保存当前进度（9 个存档位）" onClick={() => setSaveMode('save')}>
                存档
              </button>
              <button type="button" className="koi-bar-btn is-sm-secondary" title="读取已保存的进度（9 个存档位）" onClick={() => setSaveMode('load')}>
                读档
              </button>
              <button type="button" className="koi-bar-btn is-sm-primary" onClick={() => setHistoryOpen(true)}>
                历史
              </button>
              <button type="button" className="koi-bar-btn is-sm-secondary" onClick={back} disabled={index === 0}>
                上一句
              </button>
              <button
                type="button"
                className={`koi-bar-btn is-sm-primary ${auto ? 'is-active' : ''}`}
                onClick={() => setAuto(value => !value)}
              >
                自动
              </button>
              <button type="button" className="koi-bar-btn is-sm-secondary" onClick={cycleSpeed} title="切换打字速度">
                语速·{SPEED_LABEL[settings.speed]}
              </button>
            </div>

            <div className="koi-bottom__group">
              {engine.viewingFloorId != null && (
                <button type="button" className="koi-bar-btn is-live" onClick={engine.followLatest}>
                  回到最新
                </button>
              )}
              <button
                type="button"
                className="koi-bar-btn is-sm-secondary"
                title="上一楼层"
                onClick={engine.prevFloor}
                disabled={!engine.available || engine.floors.length === 0}
              >
                上层
              </button>
              <button
                type="button"
                className="koi-bar-btn is-sm-secondary"
                title="下一楼层"
                onClick={engine.nextFloor}
                disabled={!engine.available || engine.floors.length === 0}
              >
                下层
              </button>
              <button
                type="button"
                className="koi-bar-btn is-sm-secondary"
                aria-label="隐藏对话框"
                onClick={() => setBoxHidden(true)}
              >
                隐藏框
              </button>
              <details className="koi-bottom__more">
                <summary className="koi-bar-btn" aria-label="更多操作">更多 ⋯</summary>
                <div className="koi-bottom__more-pop">
                  <button type="button" onClick={e => { (e.currentTarget.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open'); setSaveMode('load'); }}>读档</button>
                  <button type="button" disabled={index === 0} onClick={e => { (e.currentTarget.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open'); back(); }}>上一句</button>
                  <button type="button" onClick={cycleSpeed}>语速·{SPEED_LABEL[settings.speed]}</button>
                  <button type="button" disabled={!engine.available || engine.floors.length === 0} onClick={engine.prevFloor}>上层</button>
                  <button type="button" disabled={!engine.available || engine.floors.length === 0} onClick={engine.nextFloor}>下层</button>
                  <button type="button" onClick={e => { (e.currentTarget.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open'); setBoxHidden(true); }}>隐藏框</button>
                </div>
              </details>
            </div>
          </div>
        </div>
      </div>}

      {!sceneCombat && !tutorialActive && boxHidden && (
        <button
          type="button"
          className="koi-play__show"
          aria-label="显示对话框"
          onClick={event => {
            event.stopPropagation();
            setBoxHidden(false);
          }}
        >
          显示对话框
        </button>
      )}

      {historyOpen && (
        <div className="koi-modal koi-history" onClick={() => setHistoryOpen(false)}>
          <section className="koi-panel koi-history__panel" onClick={event => event.stopPropagation()}>
            <header className="koi-panel__head">
              <div className="koi-panel__title">
                <span className="koi-panel__idx">05</span>
                <h2>对话历史</h2>
              </div>
              <button type="button" className="koi-panel__close" aria-label="关闭对话历史" onClick={() => setHistoryOpen(false)}>
                ×
              </button>
            </header>
            <div className="koi-history__list">
              {lines.slice(0, index + 1).map((line, i) => (
                <button
                  key={`${i}-${line.text.slice(0, 8)}`}
                  type="button"
                  className={`koi-history__item is-${line.type} ${i === index ? 'is-current' : ''}`}
                  title="跳回这一句"
                  onClick={() => {
                    skipRef.current = false;
                    setIndex(i);
                    setHistoryOpen(false);
                  }}
                >
                  <span className="koi-history__who">
                    {line.speaker === '<user>' ? (cleanPlayerName || '你') : (line.speaker ? resolvePlayerMacro(line.speaker, cleanPlayerName) : '旁白')}
                  </span>
                  <span className="koi-history__text">{resolvePlayerMacro(line.text, cleanPlayerName)}</span>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {inputOpen && (
        <div className="koi-modal koi-input" onClick={() => setInputOpen(false)}>
          <section className="koi-panel koi-input__panel" onClick={event => event.stopPropagation()}>
            <header className="koi-panel__head">
              <div className="koi-panel__title">
                <span className="koi-panel__idx">✎</span>
                <h2>自由输入</h2>
              </div>
              <button type="button" className="koi-panel__close" aria-label="关闭输入" onClick={() => setInputOpen(false)}>
                ×
              </button>
            </header>
            <div className="koi-input__body">
              <textarea
                ref={textareaRef}
                className="koi-input__area"
                value={draft}
                placeholder="输入你想说的话…（Enter 发送，Shift+Enter 换行）"
                onChange={event => setDraft(event.target.value)}
                onKeyDown={event => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault();
                    submit();
                  }
                }}
              />
            </div>
            <footer className="koi-panel__foot">
              <span className="koi-input__hint">
                {engine.isGenerating ? '生成中，请稍候…' : '发送后锁定画面，等待新楼层'}
              </span>
              <div className="koi-input__actions">
                <button type="button" className="koi-btn koi-btn--ghost" onClick={() => setInputOpen(false)}>
                  取消
                </button>
                <button
                  type="button"
                  className="koi-btn koi-btn--primary"
                  onClick={submit}
                  disabled={!draft.trim() || engine.isGenerating}
                >
                  发送
                </button>
              </div>
            </footer>
          </section>
        </div>
      )}

      {settingsOpen && (
        <SettingsPanel
          settings={settings}
          onChange={onSettingsChange}
          onStartTutorial={startTutorial}
          onClose={() => setSettingsOpen(false)}
          onHome={() => {
            setSettingsOpen(false);
            onExit(index);
          }}
        />
      )}

      {archiveOpen && <CharacterArchive statData={statData} onClose={() => setArchiveOpen(false)} />}

      {tutorialPreview && (
        <RegisterScrollModal
          key="tutorial-register"
          tutorialPreview={tutorialPreview}
          statData={DEFAULT_STAT_DATA}
          inCombat={false}
          connected={false}
          generating={false}
          progress={{}}
          onAdvanceLocalIntel={() => {}}
          onChant={() => false}
          onClose={() => {}}
        />
      )}

      {registerModal && !tutorialActive && (
        <RegisterScrollModal
          statData={statData}
          scenePath={current?.location?.path}
          activeEnemyId={renderedCombat ? (activeEnemyId ?? null) : null}
          inCombat={renderedCombat}
          initialCaseId={registerModal.caseId}
          initialTab={registerModal.tab}
          playerName={cleanPlayerName}
          connected={engine.available}
          generating={engine.isGenerating}
          progress={registerProgress}
          onAdvanceLocalIntel={handleAdvanceLocalIntel}
          onChant={handleRegisterChant}
          onClose={() => setRegisterModal(null)}
        />
      )}

      {chaptersOpen && (
        <ChapterPanel
          saves={chapterSaves}
          currentFloorId={engine.floorId}
          playerName={cleanPlayerName}
          onRestore={save => {
            restoring.current = true;
            setChaptersOpen(false);
            onRestoreChapter(save);
          }}
          onClear={() => {
            clearChapterSaves();
            setChapterSaves([]);
          }}
          onClose={() => setChaptersOpen(false)}
        />
      )}

      {saveMode !== null && current && (
        <SavePanel
          initialMode={saveMode}
          playerName={cleanPlayerName}
          current={{
            floorId: engine.floorId,
            index,
            preview: resolvePlayerMacro(current.text, cleanPlayerName),
            speaker: current.speaker === '<user>' ? (cleanPlayerName || '你') : (current.speaker ? resolvePlayerMacro(current.speaker, cleanPlayerName) : current.speaker),
            location: themeFor(current.location, cleanPlayerName).label,
            phase: current.location?.phase,
          }}
          onLoad={slot => {
            restoring.current = true;
            setSaveMode(null);
            onRestoreAt(slot.floorId, slot.index);
          }}
          onClose={() => setSaveMode(null)}
          onToast={showToast}
        />
      )}

      {opening && (
        <OpeningSequence
          sceneBg={openingBgUrl}
          locationLabel={locationLabel}
          locationPhase={locationPhase}
          onDone={finishOpening}
        />
      )}

      {!renderedCombat && !opening && (
        <div inert={tutorialActive} hidden={inTutorialCombat || tutorialIntro}>
          <FloatingPhoneWidget
            playerName={playerName}
            statData={statData}
            scenePath={current?.location?.path}
            connected={engine.available}
            generating={engine.isGenerating}
            completedIds={engine.available ? [] : demoCompletedIds}
            onDispatchCommission={dispatchCommission}
            onDemoCommission={launchCommissionDemo}
            onOpenRegister={caseId => openRegister(caseId, 'exam')}
            onCarryToStory={carryPhoneToStory}
          />
        </div>
      )}

      {tutorialIntro && <div inert><FloatingPhoneOrb expanded={false} storageKey={null} /></div>}
      {gateOpen && (
        <ExperienceGateModal
          onStart={() => startTutorial('full')}
          onVeteran={() => {
            gateDismissed.current = true;
            claimVeteran();
            setGateOpen(false);
          }}
        />
      )}
      {tutorialSession && (
        <TutorialSpotlightOverlay
          steps={tutorialSession.steps}
          stepIndex={tutorialSession.index}
          practicePlays={tutorialSession.practicePlays}
          onPrev={() => moveTutorial(-1)}
          onNext={() => moveTutorial(1)}
          onSkip={finishTutorial}
          onFinish={finishTutorial}
        />
      )}
      {toast && <div className="koi-toast">{toast}</div>}
      {transitionOverlay}
    </main>
  );
}
