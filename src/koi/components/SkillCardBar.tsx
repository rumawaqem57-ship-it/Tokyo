import { useEffect, useEffectEvent, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  BATTLE_FORMS, CARD_META, COMBAT_RULES as RULES, DEFAULT_FIXED_CARD_BY_HERO,
  EPIPHANY_BY_CARD, HEROES, KEYWORD_GLOSSARY, UNLOCK_CATALOG, swapHandCard,
} from '../battle/combat-engine.generated.mjs';
import type {
  BattleAction, BattleCard, BattleState, CardEmblem, CardPreview, EnemyId, EpiphanyBranchId,
  FormId, HeroId, HeroMap, Keyword, PendingEpiphany, RegularCardId, SlotIndex, Tuning, TurnPreview,
} from '../battle/combat-engine.d.ts';
import { resolveCardArtCandidates } from '../battle/cardAssets';
import { getCachedSprite, loadSpriteImage } from '../battle/spritePreloader';
import { availableCards, cardKey, hasPlayableFollowup, planTurn, previewHandCard } from '../battle/skillDeck';
import { playSfx } from '../audio';
import { HEROINES } from '../playback/characters';
import { PassionPips } from './BattleForeground';
import { COMBAT_IMPACT_MS, isFormCardPreview, type CombatImpact } from './CombatVfxLayer';

export interface TacticalResult {
  details: string;
  summary: string;
}

export interface CombatAim {
  committed: TurnPreview | null;
  preview: TurnPreview | null;
  targeted: boolean;
  aimedSwift?: boolean;
  liveActionCount?: number;
}

interface Props {
  state: BattleState | null;
  activeHero: HeroId | undefined;
  blocked: string | null;
  result: TacticalResult | null;
  demo: boolean;
  inert?: boolean;
  tutorialPractice?: boolean;
  onFollow?: () => void;
  onPreview: (aim: CombatAim | null) => void;
  onHeroFocus: (heroId: HeroId) => void;
  onCardStrike: (labels: string[], card?: CombatImpact['card'], formActivated?: boolean) => void;
  onConfirm: (action: BattleAction, prompt: string) => Promise<boolean>;
  onDeckSwap?: (
    heroId: HeroId,
    nextDeck: readonly [RegularCardId, RegularCardId, RegularCardId, RegularCardId],
    nextFixed?: RegularCardId,
    initialEpiphany?: { cardId: RegularCardId; branchId: EpiphanyBranchId } | null,
  ) => void;
  onChooseEpiphany?: (heroId: HeroId, cardId: RegularCardId, branchId: EpiphanyBranchId) => void;
  onOpenRegister?: (enemyId: EnemyId) => void;
}

type HeroTuning = Exclude<Tuning, { type: 'catalyze' }>;
type Popup = HeroTuning['type'] | 'emergency' | 'deck' | null;
type Drag = { key: string; x: number; y: number; anchorX: number; anchorY: number; locked: boolean };
type ThrownCard = {
  id: number;
  entry: HandEntry;
  mode: 'discard' | 'exhaust';
  fromX: number;
  fromY: number;
  midX: number;
  midY: number;
  toX: number;
  toY: number;
};
type Press = { id: number; x: number; y: number; anchorX: number; anchorY: number; moved: boolean };
type ScheduledSwap = { target: string; beforeSlot: number };
type HandEntry = ReturnType<typeof previewHandCard> & { card: BattleCard; tuning: Tuning | null; used: boolean; locked: boolean };
type GlossaryTip = { keyword: Keyword; id: string; anchor: HTMLButtonElement; pinned: boolean };

const PLAY_THRESHOLD = 70;
const BRANCH_ORDER: readonly EpiphanyBranchId[] = ['swift', 'power', 'guard'];
const BRANCH_SUBTITLE: Readonly<Record<EpiphanyBranchId, string>> = {
  swift: '控条速转',
  power: '强化爆发',
  guard: '护阵续航',
};
const BRANCH_BADGE: Readonly<Record<EpiphanyBranchId, string>> = {
  swift: '灵光·疾',
  power: '灵光·破',
  guard: '灵光·镇',
};

function strikeLabels(hit: CardPreview): string[] {
  const labels = [
    ...(hit.isCorrupted ? ['浊念净除'] : []),
    ...(hit.swift && hit.kind === 'tactic' ? ['守境策令'] : []),
    ...(!hit.willBreakShield && hit.projectedShieldBreak > 0 ? ['削 ' + hit.projectedShieldBreak + ' 盾'] : []),
    ...(hit.frostDetonateDamage > 0 ? ['碎冰引爆 −' + hit.frostDetonateDamage] : hit.frostGain > 0 ? ['寒霜 +' + hit.frostGain] : []),
    ...(hit.multiHitCount >= 3 ? [`${hit.multiHitCount} 连击`] : []),
    ...(hit.block > 0 ? ['格挡 +' + hit.block] : []),
    ...(hit.mpGain > 0 ? ['回灵 +' + hit.mpGain] : []),
  ];
  return labels.length || hit.enemyHpLoss > 0 || hit.willBreakShield ? labels.slice(0, 2) : [hit.name];
}

function lockedAt(event: PointerEvent<HTMLButtonElement>, start: Press) {
  if (start.y - event.clientY >= PLAY_THRESHOLD) return true;
  const element = event.currentTarget.ownerDocument.elementFromPoint(event.clientX, event.clientY);
  const target = element?.closest('[data-enemy-drop]');
  return Boolean(target && event.currentTarget.closest('.koi-play')?.contains(target));
}

function allHeroRegularCards(heroId: HeroId): RegularCardId[] {
  const base = Object.keys(HEROES[heroId].cards) as RegularCardId[];
  const extras = UNLOCK_CATALOG.variantCards.filter(v => v.heroId === heroId).map(v => v.cardId);
  return [...new Set([...base, ...extras])];
}

function computeLiveActionCount(state: BattleState, perSlot: readonly (CardPreview | null)[]): number {
  let count = state.enemyActionCount;
  for (const slot of perSlot) {
    if (!slot?.willPlay) continue;
    if (slot.cardId === 'tacticWard' && count <= 2) {
      count = Math.min(state.enemyActionMax, count + 1);
    } else if (!slot.swift) {
      count--;
      if (count <= 0) count = state.enemyActionMax;
    }
  }
  return count;
}

export default function SkillCardBar(props: Props) {
  const { state, blocked, result, onFollow } = props;
  return (
    <section className="koi-tactics" inert={props.inert} aria-label="战斗操作" onClick={event => event.stopPropagation()}>
      {state?.status === 'active' && !onFollow ? <TacticalControls {...props} state={state} /> : (
        <div className="koi-tactics__waiting" role="status">
          <span>{blocked ?? result?.summary ?? '等待有效战局数据…'}</span>
          {onFollow && <button type="button" onClick={onFollow}>回到最新</button>}
        </div>
      )}
    </section>
  );
}

function TacticalControls({
  state, activeHero, blocked, demo, inert, tutorialPractice, onConfirm, onPreview, onHeroFocus, onCardStrike, onDeckSwap, onChooseEpiphany, onOpenRegister,
}: Props & { state: BattleState }) {
  const [played, setPlayed] = useState<BattleCard[]>([]);
  const [swaps, setSwaps] = useState<ScheduledSwap[]>([]);
  const [swapMode, setSwapMode] = useState(false);
  const [epiphanyChoices, setEpiphanyChoices] = useState<HeroMap<EpiphanyBranchId>>({});
  const [tuning, setTuning] = useState<Tuning | null>(null);
  const [popup, setPopup] = useState<Popup>(null);
  const [unlockLock, setUnlockLock] = useState(false);
  const [charm, setCharm] = useState(false);
  const [sending, setSending] = useState(false);
  const [autoCancelled, setAutoCancelled] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [armedKey, setArmedKey] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [thrownCards, setThrownCards] = useState<ThrownCard[]>([]);
  const thrownSeq = useRef(0);
  const thrownTimers = useRef<number[]>([]);
  const seenUids = useRef<Set<string>>(new Set());
  const prevStateRef = useRef<BattleState | null>(null);
  const drawTimers = useRef<number[]>([]);
  const [freshDrawOrder, setFreshDrawOrder] = useState<Readonly<Record<string, number>>>({});
  const [tip, setTip] = useState<GlossaryTip | null>(null);
  const glossaryId = useId();
  const press = useRef<Press | null>(null);
  const suppressClick = useRef(false);
  const confirmLock = useRef(false);
  const autoTimer = useRef<number | null>(null);

  const disabled = Boolean(blocked) || sending;
  const full = played.length >= RULES.slots;
  const hasChoices = Object.keys(epiphanyChoices).length > 0;
  const action = useMemo<BattleAction>(() => ({
    slots: played,
    tuning,
    swaps: swaps.length ? swaps : undefined,
    epiphanyChoice: hasChoices ? epiphanyChoices : undefined,
    unlockLock: unlockLock && state.ruleLockActive,
    useCharmOnFatal: charm && state.charmCount > 0,
    useCharmOnCritical: charm && state.charmCount > 0,
  }), [played, tuning, swaps, hasChoices, epiphanyChoices, unlockLock, charm, state.ruleLockActive, state.charmCount]);

  const plan = useMemo(() => planTurn(state, action), [state, action]);
  const outcome = plan.outcome;

  // 若回合初或排牌途中触发灵光一闪且尚未选择，则弹出三选一进化框并暂缓自动出击
  const activeEpiphany: PendingEpiphany | null = useMemo(() => {
    if (state.pendingEpiphany && !epiphanyChoices[state.pendingEpiphany.heroId]) {
      return state.pendingEpiphany;
    }
    const offered = outcome.valid ? outcome.result?.pendingEpiphany ?? null : null;
    if (offered && !epiphanyChoices[offered.heroId]) return offered;
    return null;
  }, [state.pendingEpiphany, outcome, epiphanyChoices]);

  const shouldConfirm = useMemo(() => played.length > 0 && Boolean(plan.prompt) && !activeEpiphany &&
    (full || outcome.willDefeatEnemy || !hasPlayableFollowup(state, action)),
  [state, action, played.length, full, plan.prompt, outcome.willDefeatEnemy, activeEpiphany]);
  const autoFiring = !disabled && !autoCancelled && shouldConfirm;
  const acceptingCards = !disabled && !full && !outcome.willDefeatEnemy && !autoFiring && !activeEpiphany;
  const slotIndex = Math.min(RULES.slots - 1, played.length) as SlotIndex;

  // 计算当前换牌后的实时牌库与剩余换牌次数
  const prePlaySwappedState = useMemo(() => {
    if (played.length > 0 || swaps.length === 0) return state;
    let cur = state;
    for (const s of swaps) {
      try { cur = swapHandCard(cur, s.target); } catch { break; }
    }
    return cur;
  }, [state, swaps, played.length]);

  const bonusSwaps = useMemo(
    () => played.reduce((acc, card) => acc + (card.effects.swaps ?? 0), 0),
    [played],
  );
  const liveSwapsLeft = Math.max(0, state.swapsLeft + bonusSwaps - swaps.length);
  const drawCount = played.length > 0 && outcome.valid && outcome.result ? outcome.result.drawPile.length : prePlaySwappedState.drawPile.length;
  const discardCount = played.length > 0 && outcome.valid && outcome.result ? outcome.result.discardPile.length : prePlaySwappedState.discardPile.length;
  const exhaustCount = played.length > 0 && outcome.valid && outcome.result ? outcome.result.exhaustPile.length : prePlaySwappedState.exhaustPile.length;
  const liveActionCount = useMemo(
    () => outcome.valid && played.length > 0 ? computeLiveActionCount(state, outcome.perSlot) : state.enemyActionCount,
    [state, outcome, played.length],
  );
  const liveBlock = outcome.valid && played.length > 0 ? outcome.totalBlock : state.block;
  const liveActiveForms = useMemo<readonly FormId[]>(() => {
    const ids = new Set<FormId>(state.activeForms);
    if (outcome.valid && played.length > 0) {
      for (const formId of outcome.result?.activeForms ?? []) ids.add(formId);
    }
    return [...ids];
  }, [state.activeForms, outcome, played.length]);

  const hand = useMemo<HandEntry[]>(() => {
    const pool = availableCards(state, { ...action, priorSlots: played });
    return pool.map(card => {
      const usedIndex = played.findIndex(used => used.uid === card.uid);
      const usedPreview = usedIndex >= 0 ? outcome.perSlot[usedIndex] : null;
      const locked = state.deviceHp > 0 && state.deviceLockedCard === card.cardId;
      if (usedPreview) {
        return {
          card, tuning, preview: usedPreview, error: null, used: true, locked,
          shortLines: usedPreview.shortLines, keywords: usedPreview.keywords,
        };
      }
      if (full || outcome.willDefeatEnemy) {
        return { card, tuning, ...previewHandCard(state, card, { swaps: action.swaps, epiphanyChoice: action.epiphanyChoice }), used: false, locked };
      }
      const model = previewHandCard(state, card, { ...action, tuning, slotIndex, priorSlots: played });
      return { ...model, card, tuning, used: false, locked };
    });
  }, [state, tuning, played, full, outcome, action, slotIndex]);

  const aimedKey = drag?.key ?? hovered ?? armedKey ?? focused;
  const aimedCard = acceptingCards && !swapMode ? hand.find(entry => cardKey(entry.card) === aimedKey && !entry.used) : undefined;
  const preview = useMemo(() => {
    if (!aimedCard || aimedCard.error) return null;
    const projected = planTurn(state, { ...action, slots: [...played, aimedCard.card], tuning: aimedCard.tuning }).outcome;
    return projected.valid ? projected : null;
  }, [state, action, played, aimedCard]);
  const committed = played.length > 0 && outcome.valid ? outcome : null;
  const targeted = acceptingCards && !swapMode && Boolean(drag?.locked);
  const mp = outcome.valid && (played.length > 0 || tuning) ? outcome.mpAfterPlayerAction : state.mp;
  const aimedCost = aimedCard ? aimedCard.preview?.effectiveCost ?? aimedCard.card.cost : null;
  const aimedSwift = Boolean(aimedCard?.card.swift || aimedCard?.preview?.swift);

  useLayoutEffect(() => {
    onPreview({ committed, preview, targeted, aimedSwift, liveActionCount });
  }, [onPreview, committed, preview, targeted, aimedSwift, liveActionCount]);
  useLayoutEffect(() => () => onPreview(null), [onPreview]);

  function stopAuto() {
    if (autoTimer.current !== null) window.clearTimeout(autoTimer.current);
    autoTimer.current = null;
  }

  function cancelDrag() {
    press.current = null;
    setDrag(null);
  }

  async function submitAction(nextAction: BattleAction, prompt: string) {
    if (confirmLock.current || disabled) return;
    stopAuto();
    confirmLock.current = true;
    setAutoCancelled(true);
    setSending(true);
    setPopup(null);
    setSwapMode(false);
    cancelDrag();
    let accepted = false;
    try {
      accepted = await onConfirm(nextAction, prompt);
    } finally {
      if (!accepted) {
        confirmLock.current = false;
        setSending(false);
      }
    }
  }

  const submitPlanned = useEffectEvent((turnAction: BattleAction, prompt: string) => {
    void submitAction(turnAction, prompt);
  });

  useEffect(() => {
    if (!autoFiring || !plan.prompt) return;
    const prompt = plan.prompt;
    const delay = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 260 : COMBAT_IMPACT_MS - 35;
    autoTimer.current = window.setTimeout(() => submitPlanned(action, prompt), delay);
    return stopAuto;
  }, [autoFiring, plan.prompt, action]);

  function recall(remaining: number) {
    stopAuto();
    setAutoCancelled(true);
    setPlayed(played.slice(0, remaining));
    setSwaps(prev => prev.filter(item => item.beforeSlot <= remaining));
    setSwapMode(false);
    setHovered(null);
    setFocused(null);
    setArmedKey(null);
    setProblem(null);
    cancelDrag();
    onCardStrike([]);
  }

  function canSwapEntry(entry: HandEntry): boolean {
    return liveSwapsLeft > 0 && !entry.used && !entry.locked && !entry.card.fixed &&
      entry.card.kind !== 'ritual' && !entry.card.corrupted && drawCount + discardCount > 0;
  }

  function executeSwap(entry: HandEntry) {
    if (!canSwapEntry(entry)) {
      setProblem('这张牌当前不可免费换出');
      return;
    }
    const nextSwaps = [...swaps, { target: entry.card.uid, beforeSlot: played.length }];
    const check = planTurn(state, { ...action, swaps: nextSwaps });
    if (check.error) {
      setProblem(check.error);
      return;
    }
    setSwaps(nextSwaps);
    setSwapMode(false);
    setHovered(null);
    setFocused(null);
    setArmedKey(null);
    setProblem(null);
    playSfx('click');
  }

  function pickEpiphanyBranch(branchId: EpiphanyBranchId) {
    if (!activeEpiphany) return;
    const { heroId, cardId } = activeEpiphany;
    playSfx('resonance');
    if (state.pendingEpiphany?.heroId === heroId && state.pendingEpiphany.cardId === cardId && onChooseEpiphany && played.length === 0 && swaps.length === 0) {
      onChooseEpiphany(heroId, cardId, branchId);
      return;
    }
    setEpiphanyChoices(prev => ({ ...prev, [heroId]: branchId }));
  }

  const displayedHero: HeroId = activeHero && state.party.includes(activeHero) ? activeHero : state.party[0];
  const displayedHeroMeta = HEROINES[displayedHero];

  // 配卡弹窗本地草稿状态（6 选 4 + 指定常驻秘技 + 战前预装 1 枚流派灵光）
  const [deckDraft, setDeckDraft] = useState<RegularCardId[]>([]);
  const [fixedDraft, setFixedDraft] = useState<RegularCardId>(DEFAULT_FIXED_CARD_BY_HERO[displayedHero]);
  const [imprintCardDraft, setImprintCardDraft] = useState<RegularCardId | null>(null);
  const [imprintBranchDraft, setImprintBranchDraft] = useState<EpiphanyBranchId>('power');

  function openDeckPopup() {
    const curDeck = [...(state.deckByHero[displayedHero] ?? Object.keys(HEROES[displayedHero].cards).slice(0, 4))] as RegularCardId[];
    const curFixed = state.fixedCardByHero[displayedHero] ?? curDeck[0];
    const existingImprintCard = curDeck.find(cardId => state.epiphanyByCard[cardId]);
    setDeckDraft(curDeck);
    setFixedDraft(curDeck.includes(curFixed) ? curFixed : curDeck[0]);
    setImprintCardDraft(existingImprintCard ?? null);
    setImprintBranchDraft(existingImprintCard ? state.epiphanyByCard[existingImprintCard] ?? 'power' : 'power');
    setPopup(popup === 'deck' ? null : 'deck');
  }

  function toggleCardInDraft(cardId: RegularCardId) {
    setDeckDraft(prev => {
      if (prev.includes(cardId)) {
        if (prev.length <= 1) return prev;
        const next = prev.filter(id => id !== cardId);
        if (fixedDraft === cardId) setFixedDraft(next[0]);
        if (imprintCardDraft === cardId) setImprintCardDraft(null);
        return next;
      }
      if (prev.length >= 4) return prev;
      return [...prev, cardId];
    });
    playSfx('click');
  }

  function commitDeckDraft() {
    if (!onDeckSwap || deckDraft.length !== 4) return;
    const tuple = deckDraft as [RegularCardId, RegularCardId, RegularCardId, RegularCardId];
    const nextFixed = tuple.includes(fixedDraft) ? fixedDraft : tuple[0];
    const nextImprint = imprintCardDraft && tuple.includes(imprintCardDraft)
      ? { cardId: imprintCardDraft, branchId: imprintBranchDraft }
      : null;
    onDeckSwap(displayedHero, tuple, nextFixed, nextImprint);
    setPopup(null);
    playSfx('resonance');
  }

  const escape = useEffectEvent((event: KeyboardEvent) => {
    const tag = (event.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (!event.defaultPrevented && !disabled && !activeEpiphany && state.party.length > 1) {
      if (event.key === 'q' || event.key === 'Q') {
        const cur = state.party.indexOf(displayedHero);
        onHeroFocus(state.party[(cur - 1 + state.party.length) % state.party.length]);
        playSfx('click');
        event.preventDefault();
        return;
      }
      if (event.key === 'e' || event.key === 'E') {
        const cur = state.party.indexOf(displayedHero);
        onHeroFocus(state.party[(cur + 1) % state.party.length]);
        playSfx('click');
        event.preventDefault();
        return;
      }
    }
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (tip) { setTip(null); event.preventDefault(); return; }
    if (disabled || activeEpiphany) return;
    if (swapMode) setSwapMode(false);
    else if (press.current) cancelDrag();
    else if (armedKey) { setArmedKey(null); setFocused(null); }
    else if (popup) setPopup(null);
    else if (autoFiring || played.length > 0) recall(Math.max(0, played.length - 1));
    else return;
    event.preventDefault();
  });

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => escape(event);
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, []);

  useEffect(() => () => {
    for (const timer of thrownTimers.current) window.clearTimeout(timer);
    thrownTimers.current = [];
    for (const timer of drawTimers.current) window.clearTimeout(timer);
    drawTimers.current = [];
  }, []);

  useEffect(() => {
    if (!tip) return;
    const close = () => setTip(null);
    const dismiss = (event: MouseEvent) => { if (event.target !== tip.anchor) close(); };
    window.addEventListener('click', dismiss, true);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('click', dismiss, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [tip]);

  function playCard(entry: HandEntry, button: HTMLButtonElement, release?: { x: number; y: number }) {
    if (!acceptingCards || confirmLock.current) return;
    const next = [...played, entry.card];
    const nextAction = { ...action, slots: next, tuning: entry.tuning };
    const candidate = planTurn(state, nextAction);
    const hit = candidate.outcome.perSlot[played.length];
    if (candidate.error || !hit?.willPlay) {
      setProblem(candidate.error ?? '当前无法打出这张牌');
      return;
    }
    const stageRect = button.closest('.koi-play')?.getBoundingClientRect();
    const discardRect = button.closest('.koi-tactics')?.querySelector('.koi-tactics__label, .koi-tactics__left')?.getBoundingClientRect();
    const sourceRect = button.getBoundingClientRect();
    const fromX = release?.x ?? (sourceRect.left + sourceRect.width / 2);
    const fromY = release?.y ?? (sourceRect.top + sourceRect.height / 2);
    const midX = stageRect ? stageRect.left + stageRect.width * 0.5 : window.innerWidth * 0.5;
    const midY = stageRect ? stageRect.top + stageRect.height * 0.42 : window.innerHeight * 0.42;
    const toX = discardRect ? discardRect.left + discardRect.width * 0.5 : (stageRect ? stageRect.left + 84 : 84);
    const toY = discardRect ? discardRect.top + discardRect.height * 0.5 : (stageRect ? stageRect.bottom - 42 : window.innerHeight - 42);
    const isFormCard = entry.card.kind === 'normal'
      && Boolean(entry.card.branchId && EPIPHANY_BY_CARD[entry.card.cardId]?.[entry.card.branchId]?.form);
    const mode: ThrownCard['mode'] = (
      entry.card.exhaust
      || entry.card.ethereal
      || entry.card.corrupted
      || isFormCard
      || entry.card.kind === 'ephemeral'
      || entry.card.kind === 'tactic'
      || entry.card.kind === 'ritual'
    ) ? 'exhaust' : 'discard';
    const thrownId = ++thrownSeq.current;
    setThrownCards(prev => [...prev, { id: thrownId, entry, mode, fromX, fromY, midX, midY, toX, toY }]);
    const timer = window.setTimeout(() => {
      thrownTimers.current = thrownTimers.current.filter(id => id !== timer);
      setThrownCards(prev => prev.filter(item => item.id !== thrownId));
    }, 410);
    thrownTimers.current.push(timer);
    setPlayed(next);
    setTuning(entry.tuning);
    setAutoCancelled(false);
    setPopup(null);
    setTip(null);
    setProblem(null);
    setHovered(null);
    setFocused(null);
    setArmedKey(null);
    setSwapMode(false);
    const heavyHit = Boolean(hit.willBreakShield || hit.effectiveStars === 2 || hit.kind === 'ritual' || hit.isCorrupted || hit.cardCost >= 9);
    if (hit.isCorrupted || hit.branchId) playSfx('resonance');
    if (hit.willBreakShield) playSfx('shield-break');
    else if (hit.enemyHpLoss === 0 && hit.projectedShieldBreak === 0 && hit.block > 0) playSfx('guard');
    else if (hit.multiHitCount >= 3) playSfx('hit-multi');
    else if (heavyHit) playSfx('hit-heavy');
    else if (hit.enemyHpLoss > 0 || hit.projectedShieldBreak > 0) playSfx('hit-light');
    else playSfx('click');
    const formActivated = isFormCardPreview(hit) && !(hit.form && (outcome.result ?? state).activeForms.includes(hit.form));
    onCardStrike([
      ...(formActivated ? ['✦ 形态展开'] : []),
      ...(hit.triggersSynergy ? ['双人协力'] : []),
      ...strikeLabels(hit),
    ], hit, formActivated);
    if (tutorialPractice && candidate.prompt) void submitAction(nextAction, candidate.prompt);
  }

  function applyTuning(next: Tuning | null) {
    const candidate = planTurn(state, { ...action, tuning: next });
    if (candidate.error) { setProblem(candidate.error); return false; }
    setTuning(next);
    setPopup(null);
    setProblem(null);
    playSfx('click');
    return true;
  }

  function triggerRetreat() {
    const retreat: BattleAction = { retreat: true };
    const candidate = planTurn(state, retreat);
    if (candidate.error || !candidate.prompt) { setProblem(candidate.error ?? '当前无法撤退'); return; }
    playSfx('click');
    void submitAction(retreat, candidate.prompt);
  }

  function beginDrag(event: PointerEvent<HTMLButtonElement>, entry: HandEntry) {
    if (entry.card.heroId) onHeroFocus(entry.card.heroId);
    if (swapMode) return;
    if (!event.isPrimary || event.button !== 0 || !acceptingCards || entry.error) return;
    const rect = (event.currentTarget.nextElementSibling ?? event.currentTarget).getBoundingClientRect();
    suppressClick.current = false;
    press.current = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      anchorX: rect.left + rect.width / 2, anchorY: rect.top + 12, moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: PointerEvent<HTMLButtonElement>, entry: HandEntry) {
    const start = press.current;
    if (start?.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.moved && (event.pointerType === 'touch' ? -dy < 16 || Math.abs(dx) * 1.4 > -dy : Math.hypot(dx, dy) < 8)) return;
    start.moved = true;
    suppressClick.current = true;
    setArmedKey(null);
    setDrag({
      key: cardKey(entry.card), x: event.clientX, y: event.clientY,
      anchorX: start.anchorX, anchorY: start.anchorY, locked: lockedAt(event, start),
    });
  }

  function finishDrag(event: PointerEvent<HTMLButtonElement>, entry: HandEntry) {
    const start = press.current;
    if (start?.id !== event.pointerId) return;
    const moved = start.moved || Math.hypot(event.clientX - start.x, event.clientY - start.y) >= 8;
    cancelDrag();
    if (moved) {
      suppressClick.current = true;
      if (lockedAt(event, start)) playCard(entry, event.currentTarget, { x: event.clientX, y: event.clientY });
    }
  }

  // 当前视图卡牌：崩溃妄执 > 常驻秘技 > 0灵衍生 > 角色常规手牌(按费) > 真名仪式 > 守境策令(末尾常显)
  const activeCards = useMemo(() => {
    const owned = hand.filter(entry => entry.card.heroId === displayedHero || entry.card.heroId === null);
    const sortWeight = (card: BattleCard) => (
      card.corrupted ? -40
        : card.fixed ? -30
          : card.kind === 'ephemeral' ? -20
            : card.kind === 'tactic' ? 40 + card.cost
              : card.kind === 'ritual' ? 30
                : card.cost
    );
    return [...owned].sort((a, b) => sortWeight(a.card) - sortWeight(b.card));
  }, [hand, displayedHero]);

  useLayoutEffect(() => {
    const prevState = prevStateRef.current;
    const isFreshDeal = prevState !== state
      && played.length === 0
      && swaps.length === 0
      && (prevState === null
        || prevState.turn !== state.turn
        || prevState.enemyId !== state.enemyId
        || state.turn === 1);
    if (isFreshDeal) seenUids.current.clear();
    prevStateRef.current = state;

    const added: string[] = [];
    for (const entry of hand) {
      const uid = entry.card.uid;
      if (!seenUids.current.has(uid)) {
        seenUids.current.add(uid);
        added.push(uid);
      }
    }
    if (added.length === 0) return;

    const addedSet = new Set(added);
    const ordered: Record<string, number> = {};
    let idx = 0;
    for (const entry of activeCards) {
      const uid = entry.card.uid;
      if (addedSet.has(uid)) {
        ordered[uid] = idx++;
      }
    }
    for (const uid of added) {
      if (ordered[uid] === undefined) ordered[uid] = idx++;
    }
    setFreshDrawOrder(prev => ({ ...prev, ...ordered }));
    const timer = window.setTimeout(() => {
      drawTimers.current = drawTimers.current.filter(id => id !== timer);
      setFreshDrawOrder(prev => {
        const next = { ...prev };
        let changed = false;
        for (const uid of added) {
          if (uid in next) {
            delete next[uid];
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }, 620);
    drawTimers.current.push(timer);
  }, [state, hand, activeCards, played.length, swaps.length]);

  const handStatsByHero = useMemo(() => {
    const count: Partial<Record<HeroId, number>> = {};
    const corrupted: Partial<Record<HeroId, number>> = {};
    const spark: Partial<Record<HeroId, boolean>> = {};
    let tacticCount = 0;
    for (const entry of hand) {
      if (entry.used) continue;
      if (entry.card.kind === 'tactic') { tacticCount++; continue; }
      const h = entry.card.heroId;
      if (!h) continue;
      if (entry.card.corrupted) corrupted[h] = (corrupted[h] ?? 0) + 1;
      else if (!entry.card.fixed && entry.card.kind !== 'ritual') count[h] = (count[h] ?? 0) + 1;
      if (entry.card.spark) spark[h] = true;
    }
    return { count, corrupted, spark, tacticCount };
  }, [hand]);

  const playedDistinct = useMemo(() => new Set(played.map(c => c.heroId).filter(Boolean)), [played]);
  const toolsDisabled = disabled || autoFiring || full || Boolean(activeEpiphany);
  const note = blocked ?? problem ?? plan.error ?? (swapMode ? '点选一张手牌免费洗回重抽 · Esc 取消' : autoFiring ? '即将自动出击 · Esc 撤回' : null);
  const ghost = drag && hand.find(entry => cardKey(entry.card) === drag.key);
  const heroPool = useMemo(() => allHeroRegularCards(displayedHero), [displayedHero]);

  const clockWillTick = Boolean(aimedCard && !aimedCard.error && !aimedSwift);
  const clockHint = aimedCard && !aimedCard.error
    ? (aimedSwift ? '迅速 · 不推敌动' : liveActionCount <= 1 ? '敌动归零 · 触发反击' : `出牌后敌动 ${liveActionCount - 1}`)
    : (liveActionCount <= 1 ? '下张非迅速牌触发敌动' : `敌动倒计时 ${liveActionCount}/${state.enemyActionMax}`);

  return (
    <div className="koi-tactics__body" style={{ '--active-hero-accent': displayedHeroMeta.color } as CSSProperties}
      onClick={event => {
        if (armedKey && !(event.target as HTMLElement | null)?.closest('.koi-skill-slot')) {
          setArmedKey(null);
          setFocused(null);
        }
      }}>
      <div className="koi-tactics__left" data-tutorial-target="combat-resources">
        <div className="koi-tactics__energy">
          <div className="koi-tactics__orb" role="img" data-preview={aimedCost !== null}
            aria-label={`灵力 ${mp} / ${RULES.maxMp}${aimedCost === null ? '' : '，出牌消耗 ' + aimedCost}`}
            style={{ '--energy': Math.min(100, mp / RULES.maxMp * 100) + '%', '--cost-angle': Math.min(360, (aimedCost ?? 0) / RULES.maxMp * 360) + 'deg' } as CSSProperties}>
            <b>{mp}</b><span>/{RULES.maxMp} 灵</span>
            {aimedCost !== null && <em aria-hidden>−{aimedCost} 灵</em>}
          </div>
          {liveBlock > 0 && (
            <span className="koi-tactics__shield-pill" title="本回合已累积护盾：完全挡住敌方攻击伤害时，本次攻击附带的侵蚀也将归零">
              盾 +{liveBlock}
            </span>
          )}
        </div>
        <div className="koi-tactics__tunings" role="group" aria-label="构筑与守境律调">
          <span className="koi-tactics__label">
            抽{drawCount} · 弃{discardCount}{exhaustCount > 0 ? ` · 耗${exhaustCount}` : ''}{played.length > 0 ? ` · 连${played.length}` : ''}
          </span>
          <button
            type="button"
            className="koi-tactics__chip koi-tactics__chip--swap"
            disabled={toolsDisabled || liveSwapsLeft <= 0 || drawCount + discardCount === 0}
            aria-pressed={swapMode}
            data-selected={swapMode || undefined}
            title="每回合 1 次免费换牌：把卡手牌洗回抽牌堆再抽 1 张，不耗灵力、不扣敌动"
            onClick={() => {
              setProblem(null);
              setPopup(null);
              setSwapMode(v => !v);
              playSfx('click');
            }}
          >
            换牌 ×{liveSwapsLeft}
          </button>
          {(['inspire', 'purify'] as const).map(type => (
            <button type="button" key={type} className="koi-tactics__chip" disabled={toolsDisabled}
              title={type === 'inspire' ? `渡灵（${RULES.tuningCost}灵）：激情 +1` : `净浊（${RULES.tuningCost}灵）：侵蚀 −${RULES.purifyErosion}`}
              aria-expanded={popup === type} aria-pressed={tuning?.type === type}
              onClick={() => {
                setProblem(null);
                setSwapMode(false);
                if (tuning?.type === type) applyTuning(null);
                else setPopup(popup === type ? null : type);
              }}>{type === 'inspire' ? '渡灵' : '净浊'}</button>
          ))}
          <button type="button" aria-expanded={popup === 'emergency'} className="koi-tactics__chip"
            data-selected={Boolean(action.unlockLock || action.useCharmOnCritical)} disabled={toolsDisabled}
            onClick={() => { setProblem(null); setSwapMode(false); setPopup(popup === 'emergency' ? null : 'emergency'); }}>应急</button>
          {onDeckSwap && (
            <button type="button" aria-expanded={popup === 'deck'} className="koi-tactics__chip"
              disabled={disabled || played.length > 0 || swaps.length > 0}
              title="开战首轮可从 6 张角色牌中编选 4 张并指定常驻秘技"
              onClick={() => { setProblem(null); setSwapMode(false); openDeckPopup(); }}>配卡</button>
          )}
        </div>
        {popup && !disabled && (
          <div className="koi-tactics__popup" data-kind={popup} role="group"
            aria-label={popup === 'emergency' ? '应急行动' : popup === 'deck' ? '构筑配卡' : popup === 'inspire' ? '渡灵' : '净浊'}>
            {popup === 'emergency' ? <>
              <button type="button" disabled={!state.ruleLockActive} aria-pressed={action.unlockLock}
                onClick={() => {
                  setPopup(null);
                  if (onOpenRegister && state.ruleLockActive) {
                    onOpenRegister(state.enemyId);
                  } else {
                    setUnlockLock(!unlockLock);
                  }
                }}>唱名破锁 0灵</button>
              <button type="button" disabled={state.charmCount === 0} aria-pressed={charm}
                onClick={() => { setCharm(!charm); setPopup(null); }}>授权旧护符 ×{state.charmCount}</button>
              <button type="button" disabled={state.mp < RULES.retreatCost} onClick={triggerRetreat}>
                割页撤退 {RULES.retreatCost}灵
              </button>
              {state.ruleLockActive && <small>{demo && state.enemyId === 'flower' ? '演练三考证据已齐，可投递旧信唱名破锁。' : '三考证据齐备后可执行唱名破锁。'}</small>}
            </> : popup === 'deck' ? (
              <div className="koi-deck-builder">
                <div className="koi-deck-builder__head">
                  <b>{displayedHero} 构筑（{deckDraft.length}/4）</b>
                  <small>选 4 张入库，点 ★ 设为常驻秘技</small>
                </div>
                <div className="koi-deck-builder__list">
                  {heroPool.map(cardId => {
                    const meta = CARD_META[cardId];
                    const selected = deckDraft.includes(cardId);
                    const isFixed = selected && fixedDraft === cardId;
                    return (
                      <div key={cardId} className="koi-deck-builder__row" data-selected={selected || undefined} data-fixed={isFixed || undefined}>
                        <button type="button" className="koi-deck-builder__pick" onClick={() => toggleCardInDraft(cardId)}>
                          <span>{selected ? '✓' : '+'} {meta.name}</span>
                          <em>{meta.cost}灵{meta.swift ? ' · 迅速' : ''}</em>
                          <small>{meta.shortLines[0]}</small>
                        </button>
                        {selected && (
                          <button type="button" className="koi-deck-builder__star" aria-pressed={isFixed}
                            title="设为每回合常驻秘技（固定槽）"
                            onClick={() => { setFixedDraft(cardId); playSfx('click'); }}>
                            {isFixed ? '★ 常驻' : '☆ 设常驻'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="koi-deck-builder__imprint">
                  <div className="koi-deck-builder__imprint-head">
                    <b>✦ 流派灵光印记（战前预装 1 枚）</b>
                    <small>开局即生效，战中仍可再触发 1 次灵光</small>
                  </div>
                  <div className="koi-deck-builder__imprint-cards">
                    <button type="button" className="koi-deck-builder__chip"
                      aria-pressed={imprintCardDraft === null}
                      onClick={() => { setImprintCardDraft(null); playSfx('click'); }}>
                      随机领悟
                    </button>
                    {deckDraft.map(cardId => (
                      <button type="button" key={cardId} className="koi-deck-builder__chip"
                        aria-pressed={imprintCardDraft === cardId}
                        onClick={() => { setImprintCardDraft(cardId); playSfx('click'); }}>
                        {CARD_META[cardId].name}
                      </button>
                    ))}
                  </div>
                  {imprintCardDraft && (
                    <div className="koi-deck-builder__imprint-branches">
                      {BRANCH_ORDER.map(branchId => {
                        const branch = EPIPHANY_BY_CARD[imprintCardDraft]?.[branchId];
                        if (!branch) return null;
                        return (
                          <button type="button" key={branchId} className="koi-deck-builder__branch"
                            data-branch={branchId} data-form={branch.form ? 'true' : undefined}
                            aria-pressed={imprintBranchDraft === branchId}
                            title={branch.description}
                            onClick={() => { setImprintBranchDraft(branchId); playSfx('click'); }}>
                            <span>{branch.form ? '✦ ' : ''}{branch.title}</span>
                            <small>{branch.tag ?? BRANCH_SUBTITLE[branchId]}</small>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
                <div className="koi-deck-builder__foot">
                  <button type="button" className="koi-deck-builder__apply" disabled={deckDraft.length !== 4} onClick={commitDeckDraft}>
                    应用构筑并重发手牌
                  </button>
                </div>
              </div>
            ) : state.party.map(heroId => (
              <button type="button" key={heroId} onClick={() => applyTuning({ type: popup as HeroTuning['type'], heroId })}>{heroId}</button>
            ))}
            <button type="button" className="koi-tactics__popup-close" aria-label="关闭选项" onClick={() => setPopup(null)}>×</button>
          </div>
        )}
      </div>

      <div className="koi-tactics__hand" data-tutorial-target="combat-hand">
        {(played.length > 0 || note) && (
          <div className="koi-tactics__above-hand">
            {played.length > 0 && <button type="button" className="koi-tactics__recall" disabled={disabled}
              aria-label={'撤回 ' + played[played.length - 1].name} onClick={() => recall(played.length - 1)}>
              <span>已出（{played.length}/{RULES.slots}）：{played.map(c => c.name).join(' → ')}</span> <b aria-hidden>×</b>
            </button>}
            {note && <span className="koi-tactics__notice" role="status">{note}</span>}
          </div>
        )}
        <div className="koi-hero-switcher" role="tablist" aria-label="切换在场角色手牌">
          {state.party.map(heroId => {
            const hero = HEROINES[heroId];
            const isSelected = heroId === displayedHero;
            const erosion = (outcome.valid && played.length > 0 ? outcome.result?.erosionByHero[heroId] : undefined) ?? state.erosionByHero[heroId] ?? 0;
            const passion = Math.min(
              RULES.maxPassion,
              (state.passionByHero[heroId] ?? 0) + Number(tuning?.type === 'inspire' && tuning.heroId === heroId),
            );
            const synergyReady = played.length > 0 && playedDistinct.size === 1 && !playedDistinct.has(heroId) && !full;
            const breakdown = (outcome.valid && played.length > 0 ? outcome.result?.breakdownByHero[heroId] : undefined) ?? state.breakdownByHero[heroId];
            const ritualDiscount = state.ritualDiscountByHero[heroId] ?? 0;
            const hasEpiphany = Boolean(state.epiphanyChosenByHero[heroId] || epiphanyChoices[heroId]);
            const heroDeck = state.deckByHero[heroId] ?? [];
            const preinstalledCount = heroDeck.filter(id => Boolean(state.epiphanyByCard[id])).length;
            const hasSpark = Boolean(handStatsByHero.spark[heroId]);
            const handCount = handStatsByHero.count[heroId] ?? 0;
            const ritualReady = passion >= RULES.maxPassion;
            return (
              <button
                type="button"
                role="tab"
                key={heroId}
                aria-selected={isSelected}
                className="koi-hero-switcher__tab"
                data-synergy={synergyReady || undefined}
                data-ritual={ritualReady || undefined}
                data-strained={Boolean(breakdown) || undefined}
                style={{ '--hero-accent': hero.color } as CSSProperties}
                onClick={() => {
                  if (!isSelected) playSfx('click');
                  setTip(null);
                  setHovered(null);
                  setArmedKey(null);
                  onHeroFocus(heroId);
                }}
              >
                <span className="koi-hero-switcher__crest" aria-hidden />
                <strong>{heroId}</strong>
                <span className="koi-hero-switcher__count">{handCount}手</span>
                <span className="koi-hero-switcher__erosion" data-critical={erosion >= RULES.erosionWarning}>
                  蚀{erosion}%
                </span>
                <PassionPips value={passion} />
                {breakdown && <em className="koi-hero-switcher__strain">崩·剩{breakdown.remaining}</em>}
                {ritualDiscount > 0 && <em className="koi-hero-switcher__awakened">仪−{ritualDiscount}</em>}
                {!breakdown && hasSpark && !hasEpiphany && <em className="koi-hero-switcher__fusion">✦灵光</em>}
                {preinstalledCount > 0 && !hasEpiphany && <em className="koi-hero-switcher__imprint">印×{preinstalledCount}</em>}
                {hasEpiphany && <em className="koi-hero-switcher__awakened">已进化</em>}
                {synergyReady && <em className="koi-hero-switcher__synergy">协力+{RULES.synergyMp}灵</em>}
              </button>
            );
          })}
          {handStatsByHero.tacticCount > 0 && (
            <span className="koi-hero-switcher__tactic-pill" title="已抽到的守境策令显示在手牌末尾，迅速不推敌动">
              策令 ×{handStatsByHero.tacticCount}
            </span>
          )}
          {liveActiveForms.length > 0 && (
            <div className="koi-hero-switcher__forms" aria-label="已激活常驻形态">
              {liveActiveForms.map(formId => {
                const form = BATTLE_FORMS[formId];
                return (
                  <span key={formId} className="koi-form-chip"
                    style={{ '--hero-accent': HEROINES[form.heroId].color } as CSSProperties}
                    title={`${form.heroId} · ${form.name}：${form.description}`}>
                    ✦ {form.shortLabel}
                  </span>
                );
              })}
            </div>
          )}
        </div>
        <div
          key={displayedHero}
          className="koi-tactics__deck"
          role="tabpanel"
          aria-label={displayedHero + '的技能牌'}
          data-dragging={Boolean(drag)}
          data-swap-mode={swapMode || undefined}
          style={{ '--hero-accent': displayedHeroMeta.color, '--deck-cards': activeCards.length } as CSSProperties}
        >
          {activeCards.map((entry, cardIdx) => {
            const key = cardKey(entry.card);
            const roleBadge = cardRole(entry);
            const labelId = glossaryId + '-card-' + cardIdx;
            const swappable = swapMode && canSwapEntry(entry);
            const cardAccent = entry.card.heroId ? HEROINES[entry.card.heroId].color : '#eab308';
            const drawIdx = freshDrawOrder[entry.card.uid];
            const isDrawIn = drawIdx !== undefined;
            return <div key={key} className="koi-skill-slot"
              data-draw-in={isDrawIn || undefined}
              style={{
                '--hero-accent': cardAccent,
                ...(isDrawIn ? {
                  '--draw-delay': `${Math.min(drawIdx, 6) * 46}ms`,
                  '--draw-from-x': `${-150 - cardIdx * 116}px`,
                  '--draw-from-y': '88px',
                } : {}),
              } as CSSProperties}
              onPointerEnter={event => {
                if (event.pointerType === 'touch') return;
                setHovered(key);
              }}
              onPointerLeave={() => setHovered(value => value === key ? null : value)}>
              <button type="button" className="koi-skill__play" aria-labelledby={labelId + ' ' + labelId + '-cost'}
                aria-describedby={labelId + '-lines'}
                aria-pressed={!swapMode && armedKey === key}
                title={swapMode ? (swappable ? '点击免费换牌（洗回重抽）' : '此牌不可换出') : entry.error ?? (entry.used ? '本轮已出' : '单点切牌预览，向上拖出释放')}
                disabled={swapMode ? !swappable : (!acceptingCards || entry.used || entry.locked)}
                aria-disabled={swapMode ? !swappable : (Boolean(entry.error) || entry.locked || undefined)}
                onFocus={event => {
                  if (!event.currentTarget.matches(':focus-visible')) return;
                  setFocused(key);
                }}
                onBlur={() => setFocused(value => value === key ? null : value)}
                onPointerDown={event => {
                  suppressClick.current = false;
                  beginDrag(event, entry);
                }}
                onPointerMove={event => moveDrag(event, entry)}
                onPointerUp={event => finishDrag(event, entry)}
                onPointerCancel={cancelDrag}
                onLostPointerCapture={cancelDrag}
                onClick={event => {
                  if (swapMode) {
                    if (swappable) executeSwap(entry);
                    return;
                  }
                  if (event.detail !== 0 && suppressClick.current) {
                    suppressClick.current = false;
                    return;
                  }
                  if (event.detail === 0) {
                    playCard(entry, event.currentTarget);
                    return;
                  }
                  if (armedKey === key) {
                    setArmedKey(null);
                    setFocused(null);
                  } else {
                    setArmedKey(key);
                    setFocused(key);
                    if (entry.card.heroId) onHeroFocus(entry.card.heroId);
                  }
                  playSfx('click');
                }} />
              <div className="koi-skill" {...cardAttributes(entry)} data-used={entry.used}
                data-locked={entry.locked || undefined} data-drag-source={drag?.key === key}
                data-armed={armedKey === key || undefined} data-swappable={swappable || undefined}>
                <CardFace entry={entry} roleBadge={roleBadge} labelId={labelId} swappable={swappable}>
                  <div className="koi-skill__keywords">
                    {entry.keywords.length === 0 && <span className="koi-skill__footer-note">
                      {entry.card.heroId ? HEROINES[entry.card.heroId].style : '守境策令'} · {roleBadge}
                    </span>}
                    {entry.keywords.map(keyword => {
                      const id = glossaryId + key + keyword;
                      const active = tip?.id === id;
                      return <button type="button" key={keyword} className="koi-skill__keyword"
                        aria-describedby={active ? glossaryId : undefined} aria-pressed={active && tip.pinned}
                        onPointerDown={event => event.stopPropagation()}
                        onPointerEnter={event => {
                          if (event.pointerType !== 'touch' && !tip?.pinned) {
                            setTip({ keyword, id, anchor: event.currentTarget, pinned: false });
                          }
                        }}
                        onPointerLeave={() => setTip(current => current?.id === id && !current.pinned ? null : current)}
                        onFocus={event => {
                          if (event.currentTarget.matches(':focus-visible')) {
                            setTip({ keyword, id, anchor: event.currentTarget, pinned: false });
                          }
                        }}
                        onBlur={() => setTip(current => current?.id === id ? null : current)}
                        onClick={event => {
                          event.stopPropagation();
                          const anchor = event.currentTarget;
                          setTip(current => current?.id === id && current.pinned ? null : { keyword, id, anchor, pinned: true });
                        }}>{keyword}</button>;
                    })}
                  </div>
                </CardFace>
              </div>
            </div>;
          })}
        </div>
        <div className="koi-tactics__bottom-rail">
          <div className="koi-clock-rail" data-urgent={liveActionCount <= 1 || undefined} data-swift={aimedSwift || undefined} role="status"
            aria-label={`敌方行动计数 ${liveActionCount} / ${state.enemyActionMax}，${clockHint}`}>
            <span className="koi-clock-rail__pips" aria-hidden>
              {Array.from({ length: state.enemyActionMax }, (_, idx) => {
                const fullPip = idx < liveActionCount;
                const willDrop = clockWillTick && idx === liveActionCount - 1;
                return <i key={idx} className="koi-clock-pip" data-state={willDrop ? 'drop' : fullPip ? 'full' : 'empty'} />;
              })}
            </span>
            <span className="koi-clock-rail__hint">{clockHint}</span>
          </div>
          <div className="koi-tactics__crystals" data-tutorial-target="combat-slots" role="img" aria-label={`剩余出牌 ${RULES.slots - played.length} / ${RULES.slots}`}>
            {Array.from({ length: RULES.slots }, (_, index) => <i key={index} data-full={index < RULES.slots - played.length} aria-hidden />)}
          </div>
        </div>
      </div>

      <button type="button" className="koi-tactics__endturn" disabled={disabled || Boolean(plan.error) || Boolean(activeEpiphany)}
        onClick={() => { if (plan.prompt) void submitAction(action, plan.prompt); }}>
        {sending ? '出击中…' : '结束回合 »'}
      </button>

      {activeEpiphany && !inert && createPortal(
        <div className="koi-epiphany-backdrop" role="dialog" aria-modal="true" aria-label="灵光一闪 · 选择流派进化"
          onClick={event => event.stopPropagation()}>
          <div className="koi-epiphany-modal">
            <div className="koi-epiphany-modal__head">
              <span className="koi-epiphany-modal__eyebrow">✦ 灵光一闪 · 永久流派进化</span>
              <h3>{activeEpiphany.heroId} · 《{CARD_META[activeEpiphany.cardId].name}》</h3>
              <p>三选一永久改造本场牌库中所有同名牌（含常驻秘技）</p>
            </div>
            <div className="koi-epiphany-modal__grid">
              {BRANCH_ORDER.map(branchId => {
                const branch = activeEpiphany.branches[branchId];
                const baseMeta = CARD_META[activeEpiphany.cardId];
                const nextCost = Math.max(0, baseMeta.cost - (branch.costReduction ?? 0));
                const isForm = Boolean(branch.form);
                return (
                  <button
                    type="button"
                    key={branchId}
                    className="koi-epiphany-card"
                    data-branch={branchId}
                    data-form={isForm || undefined}
                    onClick={() => pickEpiphanyBranch(branchId)}
                  >
                    <div className="koi-epiphany-card__top">
                      <span className="koi-epiphany-card__tag">
                        {isForm ? '✦ 形态·本场常驻' : (branch.tag ?? BRANCH_SUBTITLE[branchId])}
                      </span>
                      <b className="koi-epiphany-card__cost">
                        {nextCost !== baseMeta.cost ? <>{baseMeta.cost}→<em>{nextCost}灵</em></> : `${nextCost}灵`}
                      </b>
                    </div>
                    <strong>{branch.title}</strong>
                    <p>{branch.description}</p>
                    <span className="koi-epiphany-card__cta">{isForm ? '展开形态 →' : '选择此进化 →'}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>,
        document.body,
      )}

      {ghost && drag && acceptingCards && createPortal(
        <div className="koi-skill koi-skill--drag" aria-hidden {...cardAttributes(ghost)}
          data-locked={drag.locked || undefined}
          style={{ '--hero-accent': ghost.card.heroId ? HEROINES[ghost.card.heroId].color : '#eab308',
            left: Math.max(66, Math.min(window.innerWidth - 66, drag.x)),
            top: Math.max(96, Math.min(window.innerHeight - 96, drag.y)) } as CSSProperties}>
          <CardFace entry={ghost} roleBadge={cardRole(ghost)} />
          <span className="koi-skill__drag-hint">{drag.locked ? '松手释放' : '上拖释放'}</span>
        </div>, document.body,
      )}
      {thrownCards.length > 0 && createPortal(
        <>
          {thrownCards.map(item => (
            <div key={item.id} className="koi-skill koi-skill--thrown" aria-hidden
              data-throw-mode={item.mode} {...cardAttributes(item.entry)}
              style={{
                '--hero-accent': item.entry.card.heroId ? HEROINES[item.entry.card.heroId].color : '#eab308',
                '--throw-from-x': `${item.fromX}px`, '--throw-from-y': `${item.fromY}px`,
                '--sts-mid-dx': `${item.midX - item.fromX}px`, '--sts-mid-dy': `${item.midY - item.fromY}px`,
                '--sts-end-dx': `${item.toX - item.fromX}px`, '--sts-end-dy': `${item.toY - item.fromY}px`,
              } as CSSProperties}>
              <CardFace entry={item.entry} roleBadge={cardRole(item.entry)} />
            </div>
          ))}
        </>, document.body,
      )}
      {tip && tip.anchor.isConnected && createPortal(
        <GlossaryPopover id={glossaryId} tip={tip} />, document.body,
      )}
    </div>
  );
}

function GlossaryPopover({ id, tip }: { id: string; tip: GlossaryTip }) {
  const bubble = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const position = () => {
      const rect = tip.anchor.getBoundingClientRect();
      const width = Math.min(228, window.innerWidth - 24);
      const left = Math.max(12, Math.min(window.innerWidth - width - 12, rect.left + rect.width / 2 - width / 2));
      Object.assign(bubble.current?.style ?? {}, { width: width + 'px', left: left + 'px', bottom: window.innerHeight - rect.top + 7 + 'px' });
    };
    position();
    const card = tip.anchor.closest('.koi-skill');
    card?.addEventListener('transitionend', position);
    return () => card?.removeEventListener('transitionend', position);
  }, [tip.anchor]);

  return <div ref={bubble} className="koi-keyword-popover" id={id} role="tooltip">
    <b>{tip.keyword}</b>
    <span>{KEYWORD_GLOSSARY[tip.keyword]}</span>
  </div>;
}

function cardAttributes({ card, preview, error }: HandEntry) {
  return {
    'data-emblem': card.emblem ?? 'tactic',
    'data-kind': card.kind,
    'data-cost': preview?.effectiveCost ?? card.cost,
    'data-rank': card.kind === 'ritual' ? 'ritual' : card.kind === 'tactic' ? 'tactic' : card.kind === 'ephemeral' ? 'ephemeral' : preview?.effectiveStars ?? card.stars,
    'data-fixed': card.fixed || undefined,
    'data-swift': card.swift || preview?.swift || undefined,
    'data-spark': card.spark || undefined,
    'data-branch': card.branchId || preview?.branchId || undefined,
    'data-corrupted': card.corrupted || preview?.isCorrupted || undefined,
    'data-awakened': card.awakened || preview?.isAwakened || undefined,
    'data-discounted': Boolean(preview && (preview.discount > 0 || card.awakened || card.branchId === 'swift')),
    'data-unaffordable': Boolean(error?.includes('灵力不足')),
  };
}

function cardRole({ card, shortLines }: HandEntry) {
  if (card.kind === 'ritual') return '仪式';
  if (card.kind === 'tactic') return '策令';
  if (card.kind === 'ephemeral') return card.corrupted ? '妄执' : '衍生';
  const effects = shortLines.join(' ');
  if (/削盾\s+(?:[2-9]|\d{2,})|破坏器械/.test(effects)) return '破盾';
  if (/格挡\s+\d|回体\s+\d/.test(effects)) return '庇护';
  if (/回灵|降蚀|抽\s*\d|换牌|生成/.test(effects)) return '运转';
  if (/伤\s+\d/.test(effects)) return '重击';
  return effects.includes('削盾') ? '破盾' : '运转';
}

const CARD_LINE_HIGHLIGHTS = /(【[^】]+】|(?:多段伤|伤|格挡|削盾|回体|回灵|降蚀|自蚀)\s+[+−-]?\d+(?:\.\d+)?%?|\d+张(?:吉签|猫影爪)|[+−-]?\d+(?:\.\d+)?(?:%|灵|伤|张|层|轮|盾|霜)?)/g;

function renderCardLine(line: string) {
  return line.split(CARD_LINE_HIGHLIGHTS).map((part, index) => {
    if (index % 2 === 0) return part;
    if (part.startsWith('【')) return <b key={index}>{part}</b>;
    return <em key={index} className="koi-skill__num">{part}</em>;
  });
}

const ROLE_SEALS = {
  破盾: '破', 庇护: '庇', 重击: '重', 运转: '运', 仪式: '仪', 衍生: '吉', 策令: '策', 妄执: '蚀',
} satisfies Record<ReturnType<typeof cardRole>, string>;

function CardArtwork({ primary, fallback, emblem }: { primary?: string; fallback?: string; emblem: CardEmblem | null }) {
  const [attempt, setAttempt] = useState(0);
  const url = attempt === 0 ? primary : attempt === 1 ? fallback : undefined;
  const [loaded, setLoaded] = useState<{ url: string; src: string }>();
  const src = url ? (loaded?.url === url ? loaded.src : getCachedSprite(url, { cors: false })?.src) : undefined;
  const advance = () => setAttempt(attempt + 1);

  useEffect(() => {
    if (!url || src) return;
    let mounted = true;
    void loadSpriteImage(url, { cors: false }).then(img => {
      if (mounted) setLoaded({ url, src: img.src });
    }, () => {
      if (mounted) setAttempt(attempt + 1);
    });
    return () => { mounted = false; };
  }, [attempt, url, src]);

  return src
    ? <img className="koi-skill__artwork" src={src} alt="" draggable={false} onError={advance} />
    : <span className="koi-skill__art" aria-hidden>{emblem && <CardEmblemIcon emblem={emblem} />}</span>;
}

function CardFace({ entry: { card, preview, shortLines, locked }, roleBadge, labelId, swappable, children }: {
  entry: HandEntry;
  roleBadge: ReturnType<typeof cardRole>;
  labelId?: string;
  swappable?: boolean;
  children?: ReactNode;
}) {
  const isAwakened = Boolean(card.awakened || preview?.isAwakened);
  const branchId = card.branchId ?? preview?.branchId;
  const branchInfo = card.kind === 'normal' && branchId ? EPIPHANY_BY_CARD[card.cardId]?.[branchId] : undefined;
  const branchLabel = branchInfo?.form
    ? '形态'
    : branchInfo?.title ?? (branchId ? BRANCH_BADGE[branchId] : undefined);
  const isSwift = Boolean(card.swift || preview?.swift);
  const rank = card.corrupted
    ? '妄执·耗尽'
    : card.kind === 'tactic'
      ? '策令·耗尽'
      : card.kind === 'ritual'
        ? (card.cost < RULES.ritualCost ? '解封仪式' : '真名仪式')
        : card.fixed
          ? (branchLabel ? `常驻·${branchLabel}` : '常驻秘技')
          : branchLabel
            ? (branchInfo?.form ? `形态·${BATTLE_FORMS[branchInfo.form].name.slice(0, 2)}` : branchLabel)
            : card.kind === 'ephemeral'
              ? `临时×${card.copies}`
              : isAwakened ? '2★灵光' : '常规';
  const cost = preview?.effectiveCost ?? card.cost;
  const [primaryArt, fallbackArt] = resolveCardArtCandidates(card);
  const sealType = card.corrupted ? 'corrupted' : card.kind === 'tactic' ? 'tactic' : card.fixed ? 'fixed' : undefined;
  const sealText = card.corrupted ? '蚀' : card.fixed ? '固' : card.kind === 'tactic' ? '策' : ROLE_SEALS[roleBadge];
  const sealTitle = card.corrupted ? '浊念妄执 · 打出两张解封并使真名仪式 −6 灵'
    : card.fixed ? '常驻秘技 · 每回合固定就绪不占抽牌'
      : card.kind === 'tactic' ? '守境策令 · 迅速不推敌动，打出后本场耗尽'
        : roleBadge;

  return (
    <>
      <CardArtwork key={primaryArt} primary={primaryArt} fallback={fallbackArt} emblem={card.emblem} />
      <span className="koi-skill__sheen" aria-hidden />
      {swappable && <span className="koi-skill__swap-banner">⇄ 点击换牌</span>}
      <div className="koi-skill__head">
        <span className="koi-skill__cost" id={labelId && labelId + '-cost'}>
          <b>{cost}</b><i>灵</i>
        </span>
        <div className="koi-skill__top-right">
          {locked ? <span className="koi-skill__locked-tag">铁索封牌</span> : <>
            {card.spark && !branchId && <span className="koi-skill__spark" title="打出将触发灵光一闪 3 选 1 永久进化">✦灵光</span>}
            {isSwift && <span className="koi-skill__swift" title="迅速：打出不扣减敌方行动计数">⚡迅速</span>}
            {Boolean(preview?.discount) && <span className="koi-skill__discount">−{preview?.discount}灵</span>}
            {preview?.isWeaknessHit && <span className="koi-skill__weak">弱点</span>}
          </>}
          <span className="koi-skill__seal" data-seal={sealType} title={sealTitle}>{sealText}</span>
        </div>
      </div>
      <div className="koi-skill__overlay">
        <div className="koi-skill__title">
          <strong className="koi-skill__name" data-long={card.name.length >= 7 || undefined} id={labelId}>{card.name}</strong>
          <span className="koi-skill__meta">{rank}</span>
        </div>
        <div className="koi-skill__details">
          <div className="koi-skill__lines" id={labelId && labelId + '-lines'}>
            {shortLines.map((line, index) => <span key={index}>{renderCardLine(line)}</span>)}
          </div>
          {children}
        </div>
      </div>
    </>
  );
}

const EMBLEM_PATHS = {
  fortune: <><path d="M32 5 57 19v26L32 59 7 45V19Z M32 10 49 32 32 54 15 32Z M32 23l9 9-9 9-9-9Z" /><path d="M7 19h12m26 0h12M7 45h12m26 0h12M32 5v12m0 30v12M4 32h11m34 0h11" /><circle cx="32" cy="32" r="3" /></>,
  frost: <><path d="M32 5v54M9 18l46 28M9 46l46-28M24 9l8 9 8-9M24 55l8-9 8 9M9 28l12-2-3-12m37 22-12 2 3 12M18 50l3-12-12-2m37-22-3 12 12 2" /><path d="m32 20 10 6v12l-10 6-10-6V26Z" /></>,
  silk: <><path d="M32 5v54M5 32h54M13 13l38 38m0-38L13 51M32 5q9 9 19 8-1 10 8 19-9 9-8 19-10-1-19 8-9-9-19-8 1-10-8-19 9-9 8-19 10 1 19-8Z" /><path d="M32 16q5 5 11 5 0 6 5 11-5 5-5 11-6 0-11 5-5-5-11-5 0-6-5-11 5-5 5-11 6 0 11-5Z" /><circle cx="32" cy="32" r="5" /></>,
  speed: <><path d="M8 52C11 29 24 16 51 7L35 29l-10 2-8 15ZM25 57C28 37 41 27 57 21l-9 17-10 4-6 10Z" /><path d="m8 26 11-10M5 39l9-9m36 20-7 7M29 11l5-5" /></>,
  hannya: <><path d="M15 24 10 6l15 15 7-4 7 4L54 6l-5 18 4 13-8 13-13 8-13-8-8-13Z" /><path d="m17 28 12 6-10 3Zm30 0-12 6 10 3ZM32 31l-5 10h10ZM20 43l8 6 4-4 4 4 8-6M6 48l-2-12m54 12 2-12M32 3v8" /></>,
} satisfies Record<CardEmblem, ReactNode>;

function CardEmblemIcon({ emblem }: { emblem: CardEmblem }) {
  return <svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor"
    strokeWidth="1.45" strokeLinejoin="round" strokeLinecap="round">{EMBLEM_PATHS[emblem]}</svg>;
}
