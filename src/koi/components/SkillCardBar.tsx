import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { COMBAT_RULES as RULES, TUNING_ACTIONS } from '../battle/combat-engine.generated.mjs';
import type { BattleAction, BattleCard, BattleState, CardEmblem, HeroId, Tuning, TurnPreview } from '../battle/combat-engine.d.ts';
import { availableCards, cardKey, planTurn, previewHandCard } from '../battle/skillDeck';
import { playSfx } from '../audio';
import { HEROINES } from '../playback/characters';
import type { ScriptLine } from '../script/types';

export interface TacticalResult {
  prompt: string;
  summary: string;
}

interface Props {
  state: BattleState | null;
  lines: ScriptLine[];
  playerName: string;
  blocked: string | null;
  result: TacticalResult | null;
  demo: boolean;
  onFollow?: () => void;
  onPreview: (preview: TurnPreview | null) => void;
  onConfirm: (action: BattleAction, prompt: string) => Promise<boolean>;
}

type Slot = 0 | 1;
type Slots = [BattleCard | null, BattleCard | null];
type Popup = Tuning['type'] | 'emergency' | null;
type DropTarget = Slot | 'enemy' | null;
type Drag = { card: BattleCard; x: number; y: number; target: DropTarget };
const SLOT_IDS = [0, 1] as const;
const TUNING_LABELS = {
  catalyze: TUNING_ACTIONS.catalyze.name,
  inspire: '渡灵+1激',
  purify: '净浊−' + RULES.purifyErosion + '蚀',
} as const;
const TUNING_IDS = Object.keys(TUNING_LABELS) as Tuning['type'][];

function headline(line: ScriptLine, name: string) {
  const who = line.speaker === '<user>' ? name : line.speaker;
  return (who ? who + ' · ' : '') + line.text.replaceAll('<user>', name);
}

export default function SkillCardBar(props: Props) {
  const { state, lines, playerName, blocked, result, onFollow } = props;
  const recent = [...lines].reverse().find(line => line.type === 'dialog') ?? lines.at(-1);

  return (
    <section className="koi-tactics" aria-label="战斗排轴" onClick={event => event.stopPropagation()}>
      <details className="koi-tactics__story">
        <summary>
          <b>本楼最新台词</b>
          <span>{result?.summary || (recent ? headline(recent, playerName) : '本楼暂无台词')}</span>
          <i aria-hidden>⌄</i>
        </summary>
        <div className="koi-tactics__story-body">
          {result && <><p>{result.summary}</p><pre>{result.prompt}</pre></>}
          {lines.map((line, index) => <p key={index}>{headline(line, playerName)}</p>)}
        </div>
      </details>
      {state?.status === 'active' && !onFollow ? <TacticalControls {...props} state={state} /> : (
        <div className="koi-tactics__waiting" role="status">
          <span>{blocked ?? result?.summary ?? '等待有效战局数据…'}</span>
          {onFollow && <button type="button" onClick={onFollow}>回到最新</button>}
        </div>
      )}
    </section>
  );
}

function TacticalControls({ state, blocked, demo, onConfirm, onPreview }: Props & { state: BattleState }) {
  const [slots, setSlots] = useState<Slots>([null, null]);
  const [focusedSlot, setFocusedSlot] = useState<Slot | null>(null);
  const [tuning, setTuning] = useState<Tuning | null>(null);
  const [popup, setPopup] = useState<Popup>(null);
  const [unlockLock, setUnlockLock] = useState(false);
  const [charm, setCharm] = useState(false);
  const [retreat, setRetreat] = useState(false);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const press = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const confirmLock = useRef(false);
  const disabled = Boolean(blocked) || sending;
  const cards = useMemo(() => availableCards(state, tuning), [state, tuning]);
  const action = useMemo<BattleAction>(() => retreat ? { retreat: true } : {
    slots, tuning, unlockLock: unlockLock && state.ruleLockActive,
    useCharmOnFatal: charm && state.charmCount > 0, useCharmOnCritical: charm && state.charmCount > 0,
  }, [slots, tuning, unlockLock, charm, retreat, state]);
  const plan = useMemo(() => planTurn(state, action), [state, action]);
  const targetSlot = focusedSlot ?? SLOT_IDS.find(index => slots[index] === null);
  const hasAction = retreat || unlockLock || tuning || slots.some(Boolean) || charm;
  const hand = useMemo(() => cards.map(card => {
    const selected = SLOT_IDS.find(index => slots[index] && cardKey(slots[index]) === cardKey(card));
    const index = selected ?? targetSlot ?? 1;
    const settled = selected === undefined ? null : plan.outcome.perSlot[selected];
    const model = previewHandCard(state, card, {
      ...action, tuning, unlockLock: unlockLock && state.ruleLockActive, slotIndex: index, priorSlots: slots.slice(0, index),
    });
    return { ...model, card, selected, preview: settled ?? model.preview, description: settled?.description ?? model.description };
  }), [cards, slots, targetSlot, plan.outcome, state, action, tuning, unlockLock]);

  useEffect(() => {
    const outcome = plan.outcome;
    onPreview(!retreat && (slots.some(Boolean) || action.unlockLock) && outcome.valid ? outcome : null);
    return () => onPreview(null);
  }, [action.unlockLock, onPreview, plan, retreat, slots]);

  function acceptSlots(next: Slots, validate = true) {
    let nextTuning = tuning;
    if (tuning?.type === 'catalyze') {
      const promoted = slots[tuning.slotIndex];
      const index = promoted && SLOT_IDS.find(i => next[i] && cardKey(next[i]) === cardKey(promoted));
      nextTuning = index == null ? null : { ...tuning, slotIndex: index };
    }
    const candidate = validate ? planTurn(state, { ...action, slots: next, tuning: nextTuning }) : null;
    if (candidate?.error) {
      setProblem(candidate.error);
      return false;
    }
    setSlots(next);
    setTuning(nextTuning);
    setProblem(null);
    return true;
  }

  function setTuningChoice(next: Tuning | null) {
    setTuning(next);
    setPopup(null);
    setProblem(null);
    const allowed = availableCards(state, next);
    setSlots(slots.map(card => card && allowed.some(candidate => cardKey(candidate) === cardKey(card)) ? card : null) as Slots);
  }

  function chooseSlot(index: Slot) {
    if (slots[index]) {
      const next: Slots = [...slots];
      next[index] = null;
      acceptSlots(next, false);
    }
    setFocusedSlot(index);
  }

  function placeCard(card: BattleCard, destination?: Slot) {
    if (disabled || retreat) return;
    const existing = SLOT_IDS.find(index => slots[index] && cardKey(slots[index]) === cardKey(card));
    if (existing !== undefined && destination === undefined) {
      chooseSlot(existing);
      playSfx('click');
      return;
    }
    const index = destination ?? targetSlot;
    if (index === undefined || index === existing) return;
    const next: Slots = [...slots];
    if (existing !== undefined) next[existing] = next[index];
    next[index] = card;
    if (acceptSlots(next)) {
      setFocusedSlot(null);
      playSfx('click');
    }
  }

  function swapSlots() {
    if (acceptSlots([slots[1], slots[0]])) {
      setFocusedSlot(null);
      playSfx('click');
    }
  }

  function applyTuning(next: Tuning) {
    const candidate = planTurn(state, { ...action, tuning: next });
    if (candidate.error && !candidate.error.endsWith('的牌本轮不可用')) {
      setProblem(candidate.error);
      return;
    }
    setTuningChoice(next);
  }

  function targetAt(event: PointerEvent<HTMLButtonElement>): DropTarget {
    const element = event.currentTarget.ownerDocument.elementFromPoint(event.clientX, event.clientY);
    const stage = event.currentTarget.closest('.koi-play');
    if (!element || !stage?.contains(element)) return null;
    const slot = element.closest<HTMLElement>('[data-drop-slot]')?.dataset.dropSlot;
    if (slot === '0' || slot === '1') return slot === '0' ? 0 : 1;
    return element.closest('[data-enemy-drop]') && targetSlot !== undefined ? 'enemy' : null;
  }

  function beginDrag(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0 || disabled || retreat) return;
    suppressClick.current = false;
    press.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: PointerEvent<HTMLButtonElement>, card: BattleCard) {
    const start = press.current;
    if (start?.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.moved && (event.pointerType === 'touch' ? -dy < 9 || Math.abs(dx) > -dy : Math.hypot(dx, dy) < 8)) return;
    start.moved = true;
    suppressClick.current = true;
    setDrag({ card, x: event.clientX, y: event.clientY, target: targetAt(event) });
  }

  function cancelDrag() {
    press.current = null;
    setDrag(null);
  }

  function finishDrag(event: PointerEvent<HTMLButtonElement>, card: BattleCard) {
    if (press.current?.id !== event.pointerId) return;
    const target = press.current.moved ? targetAt(event) : null;
    cancelDrag();
    if (target !== null) placeCard(card, target === 'enemy' ? targetSlot : target);
  }

  async function confirm() {
    if (confirmLock.current || disabled || !plan.prompt) return;
    confirmLock.current = true;
    setSending(true);
    setPopup(null);
    cancelDrag();
    try {
      if (await onConfirm(action, plan.prompt)) {
        setSlots([null, null]);
        setTuning(null);
        setUnlockLock(false);
        setCharm(false);
        setRetreat(false);
        setFocusedSlot(null);
        setProblem(null);
      }
    } finally {
      confirmLock.current = false;
      setSending(false);
    }
  }

  const note = blocked ?? problem ?? plan.error;
  const ghost = drag && hand.find(entry => entry.card === drag.card);
  const outcome = plan.outcome;
  return (
    <div className="koi-tactics__body" onKeyDown={event => {
      if (event.key !== 'Escape' || (!popup && !drag)) return;
      event.stopPropagation();
      setPopup(null);
      cancelDrag();
    }}>
      <div className="koi-tactics__action">
        <div className="koi-tactics__tunings" role="group" aria-label="守境律调">
          <span className="koi-tactics__label">守境律调 · {RULES.tuningCost}灵</span>
          {TUNING_IDS.map(type => (
            <button type="button" key={type} className="koi-tactics__chip" disabled={disabled || retreat}
              title={TUNING_ACTIONS[type].name} aria-expanded={popup === type} aria-pressed={tuning?.type === type}
              onClick={() => {
                setProblem(null);
                if (tuning?.type === type) setTuningChoice(null);
                else setPopup(popup === type ? null : type);
              }}>
              {TUNING_LABELS[type]}
            </button>
          ))}
        </div>
        <div className="koi-tactics__queue" role="group" aria-label="两个行动槽">
          {SLOT_IDS.map(index => {
            const card = slots[index];
            const catalyzed = tuning?.type === 'catalyze' && tuning.slotIndex === index;
            return (
              <Fragment key={index}>
                <button type="button" disabled={disabled || retreat} className="koi-tactics__slot"
                  data-target={targetSlot === index} data-drop-slot={index} data-drop-hover={drag?.target === index}
                  aria-label={'槽' + (index + 1) + (card ? '，撤下' + card.name : '，选择此行动槽')}
                  onClick={() => chooseSlot(index)}>
                  <b>槽{index + 1}</b>
                  <span key={card ? cardKey(card) : 'empty'} className={card ? 'is-slotted' : undefined}>
                    {card ? (catalyzed ? '2★ ' : '') + card.name : '空'}
                  </span>
                </button>
                {index === 0 && (
                  <button type="button" className="koi-tactics__swap" aria-label="交换槽 1 和槽 2"
                    title="交换槽 1 和槽 2" disabled={disabled || retreat || !slots.some(Boolean)} onClick={swapSlots}>⇄</button>
                )}
              </Fragment>
            );
          })}
        </div>
        <div className="koi-tactics__budget" aria-live="polite">
          {outcome.valid && (slots.some(Boolean) || retreat || tuning || unlockLock || charm) ? <>
            <span>预计 <b>{outcome.totalDamage}</b> 伤</span>
            {outcome.willBreakShield && <b>破防</b>}
            {outcome.willDefeatEnemy && <b>讨伐</b>}
            {outcome.totalBlock > 0 && <span>格挡 <b>{outcome.totalBlock}</b></span>}
            {plan.synergy > 0 && <span>协力 <b>+{plan.synergy}</b> 灵</span>}
            <span>耗 <b>{plan.cost}</b> 灵</span>
            <span>行动后 <b>{outcome.mpAfterPlayerAction}</b>
              {!retreat && !outcome.willDefeatEnemy && outcome.projectedPlayerHpAfter > 0 && <> · 下轮 <b>{outcome.mpNextTurn}</b></>} 灵
            </span>
          </> : <span>当前 <b>{state.mp}</b> 灵</span>}
        </div>
        <div className="koi-tactics__controls">
          <button type="button" aria-expanded={popup === 'emergency'} className="koi-tactics__chip"
            data-selected={Boolean(action.unlockLock || action.useCharmOnCritical || retreat)} disabled={disabled}
            onClick={() => { setProblem(null); setPopup(popup === 'emergency' ? null : 'emergency'); }}>应急</button>
          <button type="button" className="koi-btn koi-btn--primary koi-tactics__confirm"
            disabled={disabled || Boolean(plan.error)} title={hasAction ? undefined : '空槽确认会等待下一轮'}
            onClick={() => void confirm()}>
            {sending ? '出击中…' : retreat ? '确认撤退' : '确认出击'}
          </button>
        </div>
        {popup && (
          <div className="koi-tactics__popup" role="group"
            aria-label={popup === 'emergency' ? '应急行动' : TUNING_ACTIONS[popup].name}>
            {popup === 'emergency' ? <>
              <button type="button" disabled={disabled || retreat || !state.ruleLockActive} aria-pressed={unlockLock && state.ruleLockActive}
                onClick={() => { setUnlockLock(!unlockLock); setPopup(null); }}>
                {state.ruleLockActive ? '破锁互动 0灵' : '无需破锁'}
              </button>
              <button type="button" disabled={disabled || retreat || state.charmCount === 0} aria-pressed={charm}
                onClick={() => { setCharm(!charm); setPopup(null); }}>授权旧护符 ×{state.charmCount}</button>
              <button type="button" disabled={disabled || (state.mp < RULES.retreatCost && !retreat)} aria-pressed={retreat} onClick={() => {
                setRetreat(!retreat);
                setPopup(null);
              }}>{retreat ? '取消撤退' : '划裂撤退 ' + RULES.retreatCost + '灵'}</button>
              {state.ruleLockActive && <small>{demo && state.enemyId === 'flower' ? '演练证据已齐，可投递旧信。' : '证据齐备后可执行破锁互动。'}</small>}
            </> : popup === 'catalyze' ?
              SLOT_IDS.some(index => slots[index]?.stars === 1) ? SLOT_IDS.map(index => slots[index]?.stars === 1 && (
                <button type="button" key={index} disabled={disabled} onClick={() => applyTuning({ type: 'catalyze', slotIndex: index })}>
                  槽{index + 1} · {slots[index]?.name}
                </button>
              )) : <small>先将一张 1★ 牌排入槽位</small> :
              state.party.map((heroId: HeroId) => (
                <button type="button" key={heroId} disabled={disabled} onClick={() => applyTuning({ type: popup, heroId })}>{heroId}</button>
              ))
            }
            <button type="button" className="koi-tactics__popup-close" aria-label="关闭选项" onClick={() => setPopup(null)}>×</button>
          </div>
        )}
        {note && <p className="koi-tactics__notice" role="status">{note}</p>}
      </div>
      <div className="koi-tactics__cards" role="group" aria-label="在场搭档技能牌"
        data-dragging={Boolean(drag)} data-drop={drag?.target ?? undefined}
        data-enemy-available={Boolean(drag) && targetSlot !== undefined}
        style={{ '--card-overlap': Math.min(112, Math.max(7, (hand.length - 5) * 24)) + 'px' } as CSSProperties}>
        {hand.map((entry, index) => {
          const distance = hand.length > 1 ? (2 * index / (hand.length - 1)) - 1 : 0;
          return (
            <button type="button" key={cardKey(entry.card)} className="koi-skill"
              {...cardAttributes(entry)}
              style={{
                ...cardStyle(entry),
                '--card-angle': distance * 5 + 'deg',
                '--card-arc': distance ** 2 * 8 + 'px',
              } as CSSProperties}
              data-drag-source={drag?.card === entry.card} title={entry.error ?? undefined}
              disabled={disabled || retreat} aria-pressed={entry.selected !== undefined}
              onPointerDown={beginDrag}
              onPointerMove={event => moveDrag(event, entry.card)}
              onPointerUp={event => finishDrag(event, entry.card)}
              onPointerCancel={cancelDrag}
              onLostPointerCapture={cancelDrag}
              onClick={event => {
                if (event.detail !== 0 && suppressClick.current) {
                  suppressClick.current = false;
                  return;
                }
                placeCard(entry.card);
              }}>
              <CardFace entry={entry} />
            </button>
          );
        })}
      </div>
      {ghost && drag && createPortal(
        <div className="koi-skill koi-skill--drag" aria-hidden {...cardAttributes(ghost)}
          style={{ ...cardStyle(ghost), left: drag.x, top: drag.y }}>
          <CardFace entry={ghost} />
        </div>, document.body
      )}
    </div>
  );
}

type HandEntry = ReturnType<typeof previewHandCard> & { card: BattleCard; selected?: Slot };

function cardStyle({ card }: HandEntry): CSSProperties {
  return { '--card-accent': HEROINES[card.heroId].color } as CSSProperties;
}

function cardAttributes({ card, preview, error }: HandEntry) {
  return {
    'data-emblem': card.emblem,
    'data-rank': card.kind === 'ritual' ? 'ritual' : preview?.effectiveStars ?? card.stars,
    'data-catalyzed': Boolean(preview?.tuningExtraCost),
    'data-unaffordable': Boolean(error?.includes('灵力不足')),
  };
}

function CardFace({ entry: { card, meta, preview, description, selected, single } }: { entry: HandEntry }) {
  const rank = card.kind === 'ritual' ? '真名仪式' : (preview?.effectiveStars ?? card.stars) === 2 ? '2★ 合星' :
    meta.category === 'attack' ? '1★ 攻击' : '1★ 防辅';
  const value = preview && (meta.category === 'attack' || card.effects.attack > 0 ?
    { label: '预计伤', amount: preview.projectedDamage } :
    preview.block > 0 ? { label: '格挡', amount: preview.block } :
    preview.mpGain > 0 ? { label: '回灵', amount: preview.mpGain } : null);
  const badges = [
    ...(single ? ['单牌预估'] : []),
    ...(preview?.badges.filter(badge => !badge.startsWith('弱点') && !badge.startsWith('催化')) ?? []),
  ].slice(0, 2);
  return (
    <>
      <span className="koi-skill__head">
        <span className="koi-skill__cost" aria-label={(preview?.effectiveCost ?? card.cost) + ' 灵'}>
          <b>{preview?.effectiveCost ?? card.cost}</b>
        </span>
        <span className="koi-skill__meta"><b>{card.heroId}</b><span>{rank}</span></span>
        {preview?.isWeaknessHit && <span className="koi-skill__weak">弱点</span>}
      </span>
      <span className="koi-skill__art">
        <CardEmblemIcon emblem={meta.emblem} />
        {value && <span className="koi-skill__value" data-delta={preview?.damageDelta}>
          <span>{value.label}</span><b>{value.amount}</b>
        </span>}
        {selected !== undefined && <span className="koi-skill__placed">已入槽 {selected + 1}</span>}
      </span>
      <strong className="koi-skill__name">{card.name}</strong>
      <span className="koi-skill__description">{description}</span>
      <span className="koi-skill__tags">
        {badges?.map(badge => <span key={badge}>{badge}</span>)}
      </span>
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
