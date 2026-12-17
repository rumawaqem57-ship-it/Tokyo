import { useEffect, useEffectEvent, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { COMBAT_RULES as RULES, HEROES, KEYWORD_GLOSSARY, SEAL_LABELS, UNLOCK_CATALOG } from '../battle/combat-engine.generated.mjs';
import type { BattleAction, BattleCard, BattleState, CardEmblem, CardPreview, HeroId, Keyword, RegularCardId, SealType, SlotIndex, Tuning, TurnPreview } from '../battle/combat-engine.d.ts';
import { resolveCardArtUrl } from '../battle/cardAssets';
import { getCachedSprite, loadSpriteImage } from '../battle/spritePreloader';
import { availableCards, cardKey, hasPlayableFollowup, planTurn, previewHandCard } from '../battle/skillDeck';
import { playSfx } from '../audio';
import { HEROINES } from '../playback/characters';
import { PassionPips } from './BattleForeground';
import { COMBAT_IMPACT_MS, type CombatImpact } from './CombatVfxLayer';
import TargetingArrow from './TargetingArrow';

export interface TacticalResult {
  details: string;
  summary: string;
}

export interface CombatAim {
  committed: TurnPreview | null;
  preview: TurnPreview | null;
  targeted: boolean;
}

interface Props {
  state: BattleState | null;
  activeHero: HeroId | undefined;
  blocked: string | null;
  result: TacticalResult | null;
  demo: boolean;
  onFollow?: () => void;
  onPreview: (aim: CombatAim | null) => void;
  onHeroFocus: (heroId: HeroId) => void;
  onCardStrike: (labels: string[], card?: CombatImpact['card']) => void;
  onConfirm: (action: BattleAction, prompt: string) => Promise<boolean>;
  onDeckSwap?: (heroId: HeroId, nextDeck: readonly [RegularCardId, RegularCardId, RegularCardId, RegularCardId]) => void;
}

type HeroTuning = Exclude<Tuning, { type: 'catalyze' }>;
type Popup = HeroTuning['type'] | 'emergency' | 'deck' | null;
type Drag = { key: string; x: number; y: number; anchorX: number; anchorY: number; locked: boolean };
type ThrownCard = { id: number; entry: HandEntry; fromX: number; fromY: number; toX: number; toY: number };
type Press = { id: number; x: number; y: number; anchorX: number; anchorY: number; moved: boolean };
type HandEntry = ReturnType<typeof previewHandCard> & { card: BattleCard; tuning: Tuning | null; used: boolean; locked: boolean };
type GlossaryTip = { keyword: Keyword; id: string; anchor: HTMLButtonElement; pinned: boolean };

const PLAY_THRESHOLD = 70;

const ALL_SEALS: readonly SealType[] = ['break', 'guard', 'arcane'];

function strikeLabels(hit: CardPreview): string[] {
  const labels = [
    ...(hit.willTriggerResonance?.mode === 'triple' ? ['三印合星 · 2★特技'] : []),
    ...(hit.willTriggerResonance?.mode === 'trinity' ? ['三才协力 · 合击+3灵'] : []),
    ...(hit.isCorrupted ? ['明镜觉醒 · 招牌2★'] : []),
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

export default function SkillCardBar(props: Props) {
  const { state, blocked, result, onFollow } = props;
  return (
    <section className="koi-tactics" aria-label="战斗操作" onClick={event => event.stopPropagation()}>
      {state?.status === 'active' && !onFollow ? <TacticalControls {...props} state={state} /> : (
        <div className="koi-tactics__waiting" role="status">
          <span>{blocked ?? result?.summary ?? '等待有效战局数据…'}</span>
          {onFollow && <button type="button" onClick={onFollow}>回到最新</button>}
        </div>
      )}
    </section>
  );
}

function TacticalControls({ state, activeHero, blocked, demo, onConfirm, onPreview, onHeroFocus, onCardStrike, onDeckSwap }: Props & { state: BattleState }) {
  const [played, setPlayed] = useState<BattleCard[]>([]);
  const [tuning, setTuning] = useState<Tuning | null>(null);
  const [popup, setPopup] = useState<Popup>(null);
  const [unlockLock, setUnlockLock] = useState(false);
  const [charm, setCharm] = useState(false);
  const [sending, setSending] = useState(false);
  const [autoCancelled, setAutoCancelled] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [shot, setShot] = useState<Drag | null>(null);
  const [thrown, setThrown] = useState<ThrownCard | null>(null);
  const thrownSeq = useRef(0);
  const [tip, setTip] = useState<GlossaryTip | null>(null);
  const glossaryId = useId();
  const press = useRef<Press | null>(null);
  const suppressClick = useRef(false);
  const confirmLock = useRef(false);
  const autoTimer = useRef<number | null>(null);
  const disabled = Boolean(blocked) || sending;
  const full = played.length >= RULES.slots;
  const action = useMemo<BattleAction>(() => ({
    slots: played, tuning, unlockLock: unlockLock && state.ruleLockActive,
    useCharmOnFatal: charm && state.charmCount > 0, useCharmOnCritical: charm && state.charmCount > 0,
  }), [played, tuning, unlockLock, charm, state.ruleLockActive, state.charmCount]);
  const plan = useMemo(() => planTurn(state, action), [state, action]);
  const outcome = plan.outcome;
  const shouldConfirm = useMemo(() => played.length > 0 && Boolean(plan.prompt) &&
    (full || outcome.willDefeatEnemy || !hasPlayableFollowup(state, action)),
  [state, action, played.length, full, plan.prompt, outcome.willDefeatEnemy]);
  const autoFiring = !disabled && !autoCancelled && shouldConfirm;
  const acceptingCards = !disabled && !full && !outcome.willDefeatEnemy && !autoFiring;
  const slotIndex = Math.min(RULES.slots - 1, played.length) as SlotIndex;

  const hand = useMemo<HandEntry[]>(() => {
    const pool = availableCards(state, { ...action, priorSlots: played });
    return pool.map(card => {
      const isEphemeral = card.kind === 'ephemeral';
      const usedIndex = !isEphemeral ? played.findIndex(used => used.name === card.name) : -1;
      const usedPreview = usedIndex >= 0 ? outcome.perSlot[usedIndex] : null;
      const locked = state.deviceHp > 0 && state.deviceLockedCard === card.cardId;
      if (usedPreview) {
        return {
          card, tuning, preview: usedPreview, error: null, used: true, locked,
          shortLines: usedPreview.shortLines, keywords: usedPreview.keywords,
        };
      }
      if (full || outcome.willDefeatEnemy) {
        return { card, tuning, ...previewHandCard(state, card, {}), used: false, locked };
      }
      const model = previewHandCard(state, card, { ...action, tuning, slotIndex, priorSlots: played });
      return { ...model, card, tuning, used: false, locked };
    });
  }, [state, tuning, played, full, outcome, action, slotIndex]);

  const aimedKey = drag?.key ?? hovered ?? focused;
  const aimedCard = acceptingCards ? hand.find(entry => cardKey(entry.card) === aimedKey && !entry.used) : undefined;
  const preview = useMemo(() => {
    if (!aimedCard || aimedCard.error) return null;
    const projected = planTurn(state, { ...action, slots: [...played, aimedCard.card], tuning: aimedCard.tuning }).outcome;
    return projected.valid ? projected : null;
  }, [state, action, played, aimedCard]);
  const committed = played.length > 0 && outcome.valid ? outcome : null;
  const targeted = acceptingCards && Boolean(drag?.locked);
  const mp = outcome.valid && (played.length > 0 || tuning) ? outcome.mpAfterPlayerAction : state.mp;
  const aimedCost = aimedCard ? aimedCard.preview?.effectiveCost ?? aimedCard.card.cost : null;

  useLayoutEffect(() => {
    onPreview({ committed, preview, targeted });
  }, [onPreview, committed, preview, targeted]);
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
    setHovered(null);
    setFocused(null);
    setProblem(null);
    setShot(null);
    cancelDrag();
    onCardStrike([]);
  }

  const displayedHero: HeroId = activeHero && state.party.includes(activeHero) ? activeHero : state.party[0];
  const displayedHeroMeta = HEROINES[displayedHero];

  const escape = useEffectEvent((event: KeyboardEvent) => {
    const tag = (event.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (!event.defaultPrevented && !disabled && state.party.length > 1) {
      if (event.key === 'q' || event.key === 'Q') {
        const cur = state.party.indexOf(displayedHero);
        const prev = state.party[(cur - 1 + state.party.length) % state.party.length];
        onHeroFocus(prev);
        playSfx('click');
        event.preventDefault();
        return;
      }
      if (event.key === 'e' || event.key === 'E') {
        const cur = state.party.indexOf(displayedHero);
        const next = state.party[(cur + 1) % state.party.length];
        onHeroFocus(next);
        playSfx('click');
        event.preventDefault();
        return;
      }
    }
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (tip) {
      setTip(null);
      event.preventDefault();
      return;
    }
    if (disabled) return;
    if (press.current) cancelDrag();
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

  useEffect(() => {
    if (!shot) return;
    const timer = window.setTimeout(() => setShot(null), 220);
    return () => window.clearTimeout(timer);
  }, [shot]);

  useEffect(() => {
    if (!thrown) return;
    const timer = window.setTimeout(() => setThrown(null), 210);
    return () => window.clearTimeout(timer);
  }, [thrown]);

  useEffect(() => {
    if (!tip) return;
    const close = () => setTip(null);
    const dismiss = (event: MouseEvent) => {
      if (event.target !== tip.anchor) close();
    };
    window.addEventListener('click', dismiss, true);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('click', dismiss, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [tip]);

  function playCard(entry: HandEntry, button: HTMLButtonElement, origin?: Press) {
    if (!acceptingCards || confirmLock.current) return;
    const next = [...played, entry.card];
    const candidate = planTurn(state, { ...action, slots: next, tuning: entry.tuning });
    const hit = candidate.outcome.perSlot[played.length];
    if (candidate.error || !hit?.willPlay) {
      setProblem(candidate.error ?? '当前无法打出这张牌');
      return;
    }
    const target = button.closest('.koi-play')?.querySelector('[data-enemy-drop] .koi-enemy__portrait')?.getBoundingClientRect();
    if (target) {
      const source = button.getBoundingClientRect();
      const fromX = origin?.anchorX ?? source.left + source.width / 2;
      const fromY = origin?.anchorY ?? source.top + 12;
      const toX = target.left + target.width / 2;
      const toY = target.top + target.height * .47;
      setShot({ key: cardKey(entry.card), x: toX, y: toY, anchorX: fromX, anchorY: fromY, locked: true });
      if (hit.enemyHpLoss > 0 || hit.projectedShieldBreak > 0) {
        setThrown({ id: ++thrownSeq.current, entry, fromX, fromY, toX, toY });
      }
    }
    setPlayed(next);
    setTuning(entry.tuning);
    setAutoCancelled(false);
    setPopup(null);
    setTip(null);
    setProblem(null);
    setHovered(null);
    setFocused(null);
    const heavyHit = Boolean(hit.willBreakShield || hit.effectiveStars === 2 || hit.kind === 'ritual' || hit.isFusion || hit.isCorrupted || hit.cardCost >= 9);
    if (hit.willTriggerResonance || hit.isCorrupted) playSfx('resonance');
    if (hit.willBreakShield) playSfx('shield-break');
    else if (hit.enemyHpLoss === 0 && hit.projectedShieldBreak === 0 && hit.block > 0) playSfx('guard');
    else if (hit.multiHitCount >= 3) playSfx('hit-multi');
    else if (heavyHit) playSfx('hit-heavy');
    else if (hit.enemyHpLoss > 0 || hit.projectedShieldBreak > 0) playSfx('hit-light');
    else playSfx('click');
    onCardStrike(strikeLabels(hit), hit);
  }

  function applyTuning(next: Tuning | null) {
    const candidate = planTurn(state, { ...action, tuning: next });
    if (candidate.error) {
      setProblem(candidate.error);
      return false;
    }
    setTuning(next);
    setPopup(null);
    setProblem(null);
    playSfx('click');
    return true;
  }

  function triggerRetreat() {
    const retreat: BattleAction = { retreat: true };
    const candidate = planTurn(state, retreat);
    if (candidate.error || !candidate.prompt) {
      setProblem(candidate.error ?? '当前无法撤退');
      return;
    }
    playSfx('click');
    void submitAction(retreat, candidate.prompt);
  }

  function beginDrag(event: PointerEvent<HTMLButtonElement>, entry: HandEntry) {
    onHeroFocus(entry.card.heroId);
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
    if (!start.moved && (event.pointerType === 'touch' ? -dy < 9 || Math.abs(dx) > -dy : Math.hypot(dx, dy) < 8)) return;
    start.moved = true;
    suppressClick.current = true;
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
      if (lockedAt(event, start)) playCard(entry, event.currentTarget, start);
    }
  }

  const activeCards = useMemo(() => {
    const owned = hand.filter(entry => entry.card.heroId === displayedHero);
    const sortWeight = (card: BattleCard) => (card.corrupted ? -3 : card.fusion ? -2 : card.kind === 'ephemeral' ? -1 : card.cost);
    return [...owned].sort((a, b) => sortWeight(a.card) - sortWeight(b.card));
  }, [hand, displayedHero]);

  const handBadgesByHero = useMemo(() => {
    const eph: Partial<Record<HeroId, number>> = {};
    const fusion: Partial<Record<HeroId, number>> = {};
    const corrupted: Partial<Record<HeroId, boolean>> = {};
    for (const entry of hand) {
      if (entry.card.kind !== 'ephemeral') continue;
      if (entry.card.corrupted) corrupted[entry.card.heroId] = true;
      else if (entry.card.fusion) fusion[entry.card.heroId] = (fusion[entry.card.heroId] ?? 0) + entry.card.copies;
      else eph[entry.card.heroId] = (eph[entry.card.heroId] ?? 0) + entry.card.copies;
    }
    return { eph, fusion, corrupted };
  }, [hand]);

  const activeSealTrack: readonly SealType[] = outcome.valid && played.length > 0 ? outcome.projectedSealTrack : state.sealTrack;
  const aimedSeal = aimedCard && !aimedCard.error ? aimedCard.card.seal : null;
  const aimedResonance = aimedCard && !aimedCard.error ? aimedCard.preview?.willTriggerResonance ?? null : null;
  const sealWhisper = useMemo(() => {
    if (aimedResonance?.mode === 'triple') return `三印合星 · 凝0灵2★`;
    if (aimedResonance?.mode === 'trinity') return `三才协力 · 合击+3灵`;
    if (activeSealTrack.length === 2) {
      const [a, b] = activeSealTrack;
      if (a === b) return `再出「${SEAL_LABELS[a]}」→ 2★特技`;
      const missing = ALL_SEALS.find(s => s !== a && s !== b)!;
      return `补「${SEAL_LABELS[missing]}」→ 三才协力`;
    }
    return '三同合2★ · 三异协力';
  }, [activeSealTrack, aimedResonance]);

  const playedDistinct = useMemo(() => new Set(played.map(c => c.heroId)), [played]);
  const toolsDisabled = disabled || autoFiring || full;
  const note = blocked ?? problem ?? plan.error ?? (autoFiring ? '即将自动出击 · Esc 撤回' : null);
  const ghost = drag && hand.find(entry => cardKey(entry.card) === drag.key);

  const variantForHero = UNLOCK_CATALOG.variantCards.find(v => v.heroId === displayedHero);
  const currentDeck = (state.deckByHero?.[displayedHero] ?? Object.keys(HEROES[displayedHero].cards)) as readonly RegularCardId[];

  function toggleVariantInDeck() {
    if (!variantForHero || !onDeckSwap) return;
    const defaultIds = Object.keys(HEROES[displayedHero].cards) as RegularCardId[];
    const hasVariant = currentDeck.includes(variantForHero.cardId as RegularCardId);
    const nextDeck = (hasVariant
      ? defaultIds.slice(0, 4)
      : [...defaultIds.slice(0, 3), variantForHero.cardId as RegularCardId]) as [RegularCardId, RegularCardId, RegularCardId, RegularCardId];
    onDeckSwap(displayedHero, nextDeck);
    playSfx('click');
  }

  return (
    <div className="koi-tactics__body" style={{ '--active-hero-accent': displayedHeroMeta.color } as CSSProperties}>
      <div className="koi-tactics__left">
        <div className="koi-tactics__energy">
          <div className="koi-tactics__orb" role="img" data-preview={aimedCost !== null}
            aria-label={`灵力 ${mp} / ${RULES.maxMp}${aimedCost === null ? '' : '，出牌消耗 ' + aimedCost}`}
            style={{ '--energy': Math.min(100, mp / RULES.maxMp * 100) + '%', '--cost-angle': Math.min(360, (aimedCost ?? 0) / RULES.maxMp * 360) + 'deg' } as CSSProperties}>
            <b>{mp}</b><span>/{RULES.maxMp} 灵</span>
            {aimedCost !== null && <em aria-hidden>−{aimedCost} 灵</em>}
          </div>
        </div>
        <div className="koi-tactics__tunings" role="group" aria-label="守境律调">
          <span className="koi-tactics__label">守境律调 · {RULES.tuningCost}灵{played.length > 0 ? ` · 连击 ${played.length}` : ''}</span>
          {(['inspire', 'purify'] as const).map(type => (
            <button type="button" key={type} className="koi-tactics__chip" disabled={toolsDisabled}
              title={type === 'inspire' ? '渡灵：激情 +1' : '净浊：侵蚀 −' + RULES.purifyErosion + '（临界拉回60%下可触发灵光觉醒）'}
              aria-expanded={popup === type} aria-pressed={tuning?.type === type}
              onClick={() => {
                setProblem(null);
                if (tuning?.type === type) applyTuning(null);
                else setPopup(popup === type ? null : type);
              }}>{type === 'inspire' ? '渡灵' : '净浊'}</button>
          ))}
          <button type="button" aria-expanded={popup === 'emergency'} className="koi-tactics__chip"
            data-selected={Boolean(action.unlockLock || action.useCharmOnCritical)} disabled={toolsDisabled}
            onClick={() => { setProblem(null); setPopup(popup === 'emergency' ? null : 'emergency'); }}>应急</button>
          {onDeckSwap && variantForHero && (
            <button type="button" aria-expanded={popup === 'deck'} className="koi-tactics__chip"
              data-selected={currentDeck.includes(variantForHero.cardId as RegularCardId)} disabled={disabled || played.length > 0}
              title="切换当前角色的构筑变体牌"
              onClick={() => { setProblem(null); setPopup(popup === 'deck' ? null : 'deck'); }}>配卡</button>
          )}
        </div>
        {popup && !disabled && (
          <div className="koi-tactics__popup" role="group"
            aria-label={popup === 'emergency' ? '应急行动' : popup === 'deck' ? '构筑配卡' : popup === 'inspire' ? '渡灵' : '净浊'}>
            {popup === 'emergency' ? <>
              <button type="button" disabled={!state.ruleLockActive} aria-pressed={action.unlockLock}
                onClick={() => { setUnlockLock(!unlockLock); setPopup(null); }}>破锁互动 0灵</button>
              <button type="button" disabled={state.charmCount === 0} aria-pressed={charm}
                onClick={() => { setCharm(!charm); setPopup(null); }}>授权旧护符 ×{state.charmCount}</button>
              <button type="button" disabled={state.mp < RULES.retreatCost} onClick={triggerRetreat}>
                划裂撤退 {RULES.retreatCost}灵
              </button>
              {state.ruleLockActive && <small>{demo && state.enemyId === 'flower' ? '演练证据已齐，可投递旧信。' : '证据齐备后可执行破锁互动。'}</small>}
            </> : popup === 'deck' && variantForHero ? <>
              <small>{displayedHero} 当前构筑（4 张）：点击切换变体牌</small>
              <button type="button" aria-pressed={currentDeck.includes(variantForHero.cardId as RegularCardId)}
                onClick={toggleVariantInDeck}>
                {currentDeck.includes(variantForHero.cardId as RegularCardId) ? '已装配：' : '装配变体：'}{variantForHero.name}（{variantForHero.cost}灵）
              </button>
              <small>{variantForHero.shortLines.join(' · ')}</small>
            </> : state.party.map(heroId => (
              <button type="button" key={heroId} onClick={() => applyTuning({ type: popup as HeroTuning['type'], heroId })}>{heroId}</button>
            ))}
            <button type="button" className="koi-tactics__popup-close" aria-label="关闭选项" onClick={() => setPopup(null)}>×</button>
          </div>
        )}
      </div>

      <div className="koi-tactics__hand">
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
            const ephCount = handBadgesByHero.eph[heroId] ?? 0;
            const fusionCount = handBadgesByHero.fusion[heroId] ?? 0;
            const isStrained = Boolean(handBadgesByHero.corrupted[heroId] || state.strainedByHero[heroId]);
            const isAwakened = Boolean(state.awakenedCardByHero[heroId]);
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
                data-strained={isStrained || undefined}
                style={{ '--hero-accent': hero.color } as CSSProperties}
                onClick={() => {
                  if (!isSelected) playSfx('click');
                  setTip(null);
                  setHovered(null);
                  onHeroFocus(heroId);
                }}
              >
                <span className="koi-hero-switcher__crest" aria-hidden />
                <strong>{heroId}</strong>
                <span className="koi-hero-switcher__erosion" data-critical={erosion >= RULES.erosionWarning}>
                  蚀{erosion}%
                </span>
                <PassionPips value={passion} />
                {isStrained && <em className="koi-hero-switcher__strain">蚀牌</em>}
                {fusionCount > 0 && <em className="koi-hero-switcher__fusion">2★×{fusionCount}</em>}
                {isAwakened && <em className="koi-hero-switcher__awakened">灵光</em>}
                {ephCount > 0 && <em className="koi-hero-switcher__eph">0灵×{ephCount}</em>}
                {synergyReady && <em className="koi-hero-switcher__synergy">协力+{RULES.synergyMp}灵</em>}
              </button>
            );
          })}
        </div>
        <div
          key={displayedHero}
          className="koi-tactics__deck"
          role="tabpanel"
          aria-label={displayedHero + '的技能牌'}
          data-dragging={Boolean(drag)}
          style={{ '--hero-accent': displayedHeroMeta.color, '--deck-cards': activeCards.length } as CSSProperties}
        >
          {activeCards.map((entry, cardIdx) => {
            const key = cardKey(entry.card);
            const roleBadge = cardRole(entry);
            const labelId = glossaryId + '-card-' + cardIdx;
            return <div key={key} className="koi-skill-slot"
              onPointerEnter={event => {
                if (event.pointerType === 'touch') return;
                setHovered(key);
              }}
              onPointerLeave={() => setHovered(value => value === key ? null : value)}>
              <button type="button" className="koi-skill__play" aria-labelledby={labelId + ' ' + labelId + '-cost'}
                aria-describedby={labelId + '-lines'} title={entry.error ?? (entry.used ? '本轮已出' : undefined)}
                disabled={!acceptingCards || entry.used || entry.locked} aria-disabled={Boolean(entry.error) || entry.locked || undefined}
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
                  if (event.detail !== 0 && suppressClick.current) {
                    suppressClick.current = false;
                    return;
                  }
                  playCard(entry, event.currentTarget);
                }} />
              <div className="koi-skill" {...cardAttributes(entry)} data-used={entry.used}
                data-locked={entry.locked || undefined} data-drag-source={drag?.key === key}>
                <CardFace entry={entry} roleBadge={roleBadge} labelId={labelId}>
                  <div className="koi-skill__keywords">
                    {entry.keywords.length === 0 && <span className="koi-skill__footer-note">
                      {HEROINES[entry.card.heroId].style} · {roleBadge}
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
          <div className="koi-seal-rail" data-resonance={aimedResonance?.mode || undefined} role="status"
            aria-label={`三印灵轨：当前 ${activeSealTrack.map(s => SEAL_LABELS[s]).join('') || '空'}，${sealWhisper}`}>
            <span className="koi-seal-rail__gems" aria-hidden>
              {[0, 1, 2].map(idx => {
                const filled = activeSealTrack[idx];
                const isPreviewSlot = !filled && aimedSeal && idx === activeSealTrack.length;
                const seal = filled ?? (isPreviewSlot ? aimedSeal : undefined);
                return <i key={idx} className="koi-seal-gem" data-seal={seal} data-preview={isPreviewSlot || undefined}>
                  {seal ? SEAL_LABELS[seal] : ''}
                </i>;
              })}
            </span>
            <span className="koi-seal-rail__hint">{sealWhisper}</span>
          </div>
          <div className="koi-tactics__crystals" role="img" aria-label={`剩余出牌 ${RULES.slots - played.length} / ${RULES.slots}`}>
            {Array.from({ length: RULES.slots }, (_, index) => <i key={index} data-full={index < RULES.slots - played.length} aria-hidden />)}
          </div>
        </div>
      </div>

      <button type="button" className="koi-tactics__endturn" disabled={disabled || Boolean(plan.error)}
        onClick={() => { if (plan.prompt) void submitAction(action, plan.prompt); }}>
        {sending ? '出击中…' : '结束回合 »'}
      </button>
      {ghost && drag && acceptingCards && createPortal(
        <>
          <div className="koi-skill koi-skill--drag" aria-hidden {...cardAttributes(ghost)}
            style={{ '--hero-accent': HEROINES[ghost.card.heroId].color,
              left: Math.max(70, Math.min(window.innerWidth - 70, drag.x)), top: Math.max(213, drag.y) } as CSSProperties}>
            <CardFace entry={ghost} roleBadge={cardRole(ghost)} />
          </div>
          <TargetingArrow {...drag} />
        </>, document.body
      )}
      {shot && !drag && createPortal(<TargetingArrow {...shot} strike />, document.body)}
      {thrown && createPortal(
        <div key={thrown.id} className="koi-skill koi-skill--thrown" aria-hidden {...cardAttributes(thrown.entry)}
          style={{
            '--hero-accent': HEROINES[thrown.entry.card.heroId].color,
            '--throw-from-x': `${thrown.fromX}px`, '--throw-from-y': `${thrown.fromY}px`,
            '--throw-dx': `${thrown.toX - thrown.fromX}px`, '--throw-dy': `${thrown.toY - thrown.fromY}px`,
          } as CSSProperties}>
          <CardFace entry={thrown.entry} roleBadge={cardRole(thrown.entry)} />
        </div>, document.body,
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
    'data-emblem': card.emblem,
    'data-kind': card.kind,
    'data-seal': card.seal ?? undefined,
    'data-cost': preview?.effectiveCost ?? card.cost,
    'data-rank': card.kind === 'ritual' ? 'ritual' : card.fusion ? '2' : card.kind === 'ephemeral' ? 'ephemeral' : preview?.effectiveStars ?? card.stars,
    'data-fusion': card.fusion || preview?.isFusion || undefined,
    'data-corrupted': card.corrupted || preview?.isCorrupted || undefined,
    'data-awakened': card.awakened || preview?.isAwakened || undefined,
    'data-resonates': preview?.willTriggerResonance?.mode || undefined,
    'data-discounted': Boolean(preview && (preview.discount > 0 || card.awakened)),
    'data-unaffordable': Boolean(error?.includes('灵力不足')),
  };
}

function cardRole({ card, shortLines }: HandEntry) {
  if (card.kind === 'ritual') return '仪式';
  if (card.kind === 'ephemeral') return '衍生';
  const effects = shortLines.join(' ');
  if (/削盾\s+(?:[2-9]|\d{2,})|破坏器械/.test(effects)) return '破盾';
  if (/格挡\s+\d|回体\s+\d/.test(effects)) return '庇护';
  if (/回灵|降蚀|生成/.test(effects)) return '运转';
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
  破盾: '破', 庇护: '庇', 重击: '重', 运转: '运', 仪式: '仪', 衍生: '吉',
} satisfies Record<ReturnType<typeof cardRole>, string>;

function CardArtwork({ url, emblem }: { url: string; emblem: CardEmblem }) {
  const [src, setSrc] = useState(() => getCachedSprite(url)?.src);

  useEffect(() => {
    if (!url) return;
    let mounted = true;
    void loadSpriteImage(url, { cors: false }).then(img => {
      if (mounted) setSrc(img.src);
    }).catch(() => {});
    return () => { mounted = false; };
  }, [url]);

  return src
    ? <img className="koi-skill__artwork" src={src} alt="" draggable={false}
        onError={() => setSrc(undefined)} />
    : <span className="koi-skill__art" aria-hidden><CardEmblemIcon emblem={emblem} /></span>;
}

function CardFace({ entry: { card, preview, shortLines, locked }, roleBadge, labelId, children }: {
  entry: HandEntry;
  roleBadge: ReturnType<typeof cardRole>;
  labelId?: string;
  children?: ReactNode;
}) {
  const isAwakened = Boolean(card.awakened || preview?.isAwakened);
  const rank = card.corrupted
    ? '蚀牌'
    : card.fusion
      ? (card.kind === 'ephemeral' && card.copies > 1 ? `2★特技×${card.copies}` : '2★特技')
      : card.kind === 'ritual'
        ? '仪式'
        : card.kind === 'ephemeral'
          ? `临时×${card.copies}`
          : isAwakened ? '2★灵光' : (preview?.effectiveStars ?? card.stars) === 2 ? '2★' : '1★';
  const cost = preview?.effectiveCost ?? card.cost;
  const artUrl = resolveCardArtUrl(card);
  const sealType = card.corrupted ? 'corrupted' : card.fusion ? 'fusion' : card.seal ?? undefined;
  const sealText = card.corrupted ? '蚀' : card.fusion ? '星' : card.seal ? SEAL_LABELS[card.seal] : ROLE_SEALS[roleBadge];
  const sealTitle = card.corrupted ? '浊念蚀牌 · 克服后触发觉醒' : card.fusion ? '三印合星 · 0灵2★特技'
    : card.seal ? `灵印·${SEAL_LABELS[card.seal]}（三同合2★ / 三异协力）` : roleBadge;
  return (
    <>
      <CardArtwork key={artUrl} url={artUrl} emblem={card.emblem} />
      <span className="koi-skill__sheen" aria-hidden />
      <div className="koi-skill__head">
        <span className="koi-skill__cost" id={labelId && labelId + '-cost'}>
          <b>{cost}</b><i>灵</i>
        </span>
        <div className="koi-skill__top-right">
          {locked ? <span className="koi-skill__locked-tag">铁索封牌</span> : <>
            {preview?.willTriggerResonance && (
              <span className="koi-skill__resonate" data-mode={preview.willTriggerResonance.mode}>
                {preview.willTriggerResonance.mode === 'triple' ? '合星' : '三才'}
              </span>
            )}
            {Boolean(preview?.discount) && <span className="koi-skill__discount">−{preview?.discount}灵</span>}
            {isAwakened && !preview?.discount && <span className="koi-skill__discount">灵光−2</span>}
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
