import { useRef, useState, type CSSProperties } from 'react';
import { COMBAT_RULES as RULES, TUNING_ACTIONS } from '../battle/combat-engine.generated.mjs';
import type { BattleAction, BattleCard, BattleState, HeroId, Tuning } from '../battle/combat-engine.d.ts';
import { availableCards, cardKey, hitsWeakness, planTurn } from '../battle/skillDeck';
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
  onConfirm: (action: BattleAction, prompt: string) => Promise<boolean>;
}

type Slot = 0 | 1;
type Slots = [BattleCard | null, BattleCard | null];
type Popup = Tuning['type'] | 'emergency' | null;
const SLOT_IDS = [0, 1] as const;
const TUNING_LABELS = {
  catalyze: TUNING_ACTIONS.catalyze.name,
  inspire: '渡灵+1激',
  purify: '净浊-' + RULES.purifyErosion + '蚀',
} as const;
const TUNING_IDS = Object.keys(TUNING_LABELS) as Tuning['type'][];

function headline(line: ScriptLine, name: string) {
  const who = line.speaker === '<user>' ? name : line.speaker;
  return (who ? who + ' · ' : '') + line.text.replaceAll('<user>', name);
}

export default function SkillCardBar(props: Props) {
  const { state, lines, playerName, blocked, result, onFollow } = props;
  const recent = [...lines].reverse().find(line => line.type === 'dialog') ?? lines[lines.length - 1];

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
      {state && !onFollow ? <TacticalControls {...props} state={state} /> : (
        <div className="koi-tactics__waiting" role="status">
          <span>{blocked ?? '等待有效战局数据…'}</span>
          {onFollow && <button type="button" onClick={onFollow}>回到最新</button>}
        </div>
      )}
    </section>
  );
}

function TacticalControls({ state, blocked, demo, onConfirm }: Props & { state: BattleState }) {
  const [slots, setSlots] = useState<Slots>([null, null]);
  const [focusedSlot, setFocusedSlot] = useState<Slot | null>(null);
  const [tuning, setTuning] = useState<Tuning | null>(null);
  const [popup, setPopup] = useState<Popup>(null);
  const [unlockLock, setUnlockLock] = useState(false);
  const [charm, setCharm] = useState(false);
  const [retreat, setRetreat] = useState(false);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const confirmLock = useRef(false);
  const disabled = Boolean(blocked) || sending;
  const cards = availableCards(state, tuning);
  const action: BattleAction = retreat ? { retreat: true } : {
    slots, tuning, unlockLock: unlockLock && state.ruleLockActive,
    useCharmOnFatal: charm && state.charmCount > 0, useCharmOnCritical: charm && state.charmCount > 0,
  };
  const plan = planTurn(state, action);
  const targetSlot = focusedSlot ?? SLOT_IDS.find(index => slots[index] === null);
  const hasAction = retreat || unlockLock || tuning || slots.some(Boolean) || charm;

  function setTuningChoice(next: Tuning | null) {
    setTuning(next);
    setPopup(null);
    setProblem(null);
    const allowed = availableCards(state, next);
    if (slots.some(card => card?.kind === 'ritual' && !allowed.some(candidate => cardKey(candidate) === cardKey(card)))) {
      setSlots([0, 1].map(index => {
        const card = slots[index];
        return card && allowed.some(candidate => cardKey(candidate) === cardKey(card)) ? card : null;
      }) as Slots);
    }
  }

  function chooseSlot(index: Slot) {
    const next = [...slots] as Slots;
    next[index] = null;
    setSlots(next);
    setFocusedSlot(index);
    setProblem(null);
    if (tuning?.type === 'catalyze' && tuning.slotIndex === index) setTuning(null);
  }

  function placeCard(card: BattleCard) {
    const existing = SLOT_IDS.find(index => slots[index] && cardKey(slots[index]) === cardKey(card));
    if (existing !== undefined) {
      chooseSlot(existing);
      return;
    }
    if (targetSlot === undefined || disabled || retreat) return;
    const next = [...slots] as Slots;
    next[targetSlot] = card;
    const candidate = planTurn(state, { ...action, slots: next });
    if (candidate.error) {
      setProblem(candidate.error);
      return;
    }
    setSlots(next);
    setFocusedSlot(null);
    setProblem(null);
  }

  function applyTuning(next: Tuning) {
    const candidate = planTurn(state, { ...action, tuning: next });
    // 取消「渡灵」会自动撤回由它提前解锁的仪式牌。
    if (candidate.error && !candidate.error.endsWith('的牌本轮不可用')) {
      setProblem(candidate.error);
      return;
    }
    setTuningChoice(next);
  }

  async function confirm() {
    if (confirmLock.current || disabled || !plan.prompt) return;
    confirmLock.current = true;
    setSending(true);
    setPopup(null);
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
  return (
    <>
      <div className="koi-tactics__action" onKeyDown={event => {
        if (event.key === 'Escape' && popup) {
          event.stopPropagation();
          setPopup(null);
        }
      }}>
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
              <button type="button" key={index} disabled={disabled || retreat}
                className="koi-tactics__slot" data-target={targetSlot === index}
                aria-label={'槽' + (index + 1) + (card ? '，撤下' + card.name : '，选择此行动槽')}
                onClick={() => chooseSlot(index)}>
                <b>槽{index + 1}</b>
                <span>{card ? (catalyzed ? '2★ ' : '') + card.name : '空'}</span>
              </button>
            );
          })}
          <div className="koi-tactics__budget" aria-live="polite">
            <span>耗 <b>{plan.cost}</b> · 余 <b>{plan.remaining}</b> 灵</span>
            {plan.synergy > 0 && <span title="两个槽位均出手后返还">双人协力 +{plan.synergy}灵</span>}
          </div>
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
              <button type="button" disabled={retreat || !state.ruleLockActive} aria-pressed={unlockLock && state.ruleLockActive}
                onClick={() => { setUnlockLock(!unlockLock); setPopup(null); }}>
                {state.ruleLockActive ? '破锁互动 0灵' : '无需破锁'}
              </button>
              <button type="button" disabled={retreat || state.charmCount === 0} aria-pressed={charm}
                onClick={() => { setCharm(!charm); setPopup(null); }}>授权旧护符 ×{state.charmCount}</button>
              <button type="button" disabled={state.mp < RULES.retreatCost && !retreat} aria-pressed={retreat} onClick={() => {
                setRetreat(!retreat);
                setPopup(null);
              }}>{retreat ? '取消撤退' : '划裂撤退 ' + RULES.retreatCost + '灵'}</button>
              {state.ruleLockActive && <small>{demo ? '演练证据已齐，可投递旧信。' : '证据齐备后可执行破锁互动。'}</small>}
            </> : popup === 'catalyze' ?
              SLOT_IDS.some(index => slots[index]?.stars === 1) ? SLOT_IDS.map(index => slots[index]?.stars === 1 && (
                <button type="button" key={index} onClick={() => applyTuning({ type: 'catalyze', slotIndex: index })}>
                  槽{index + 1} · {slots[index]?.name}
                </button>
              )) : <small>先将一张 1★ 牌排入槽位</small> :
              state.party.map((heroId: HeroId) => (
                <button type="button" key={heroId} onClick={() => applyTuning({ type: popup, heroId })}>{heroId}</button>
              ))
            }
            <button type="button" className="koi-tactics__popup-close" aria-label="关闭轻选条" onClick={() => setPopup(null)}>×</button>
          </div>
        )}
        {note && <p className="koi-tactics__notice" role="status">{note}</p>}
      </div>
      <div className="koi-tactics__cards" role="group" aria-label="在场搭档技能牌" tabIndex={0}>
        {cards.map(card => {
          const selected = slots.some(slot => slot && cardKey(slot) === cardKey(card));
          const weak = hitsWeakness(state, card);
          return (
            <button type="button" key={cardKey(card)} className="koi-skill" data-ritual={card.kind === 'ritual'}
              style={{ '--card-accent': HEROINES[card.heroId].color } as CSSProperties}
              disabled={disabled || retreat || (!selected && targetSlot === undefined)} aria-pressed={selected}
              onClick={() => placeCard(card)}>
              <span className="koi-skill__meta">
                <span>{card.heroId} · {card.stars === null ? '真名仪式' : card.stars + '★'}</span><b>{card.cost}灵</b>
              </span>
              <strong>{card.name}</strong>
              <span className="koi-skill__tags">
                {weak && <span>弱点命中</span>}
                {card.effects.pursuit && <span>槽2追击</span>}
                {card.kind === 'ritual' && <span>仪式就绪</span>}
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}
