import { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import type { EnemyId } from '../battle/combat-engine';
import type { StatData } from '../game/mvuState.ts';
import {
  buildUnlockResult,
  deriveCaseView,
  isRegisterCaseUnlocked,
  REGISTER_CASE_BY_ID,
  REGISTER_CASES,
  resolveActiveRegisterContext,
  resolveUnlockedRegisterCaseIds,
  type RegisterCaseId,
  type RegisterProgressStore,
  type RegisterVariantId,
  type ResolutionBranchId,
  type UnlockResult,
} from '../game/registerCases.ts';

import type { TutorialRegisterPreview } from '../game/tutorial.ts';

type RegisterTab = 'exam' | 'chant';

export interface RegisterScrollModalProps {
  statData: StatData;
  scenePath?: string;
  activeEnemyId?: EnemyId | null;
  inCombat?: boolean;
  initialCaseId?: RegisterCaseId | null;
  initialTab?: RegisterTab;
  playerName?: string;
  connected: boolean;
  generating: boolean;
  progress: RegisterProgressStore;
  tutorialPreview?: TutorialRegisterPreview | null;
  onAdvanceLocalIntel: (caseId: RegisterCaseId) => void;
  onChant: (caseId: RegisterCaseId, result: UnlockResult) => Promise<boolean> | boolean;
  onClose: () => void;
}

const INTEL_MILESTONES = [
  { percent: 0, label: '初闻异象' },
  { percent: 50, label: '墨迹渐显' },
  { percent: 100, label: '真相显形' },
] as const;

const CASE_SHORT_NAMES: Record<RegisterCaseId, string> = {
  flower: '旧花店',
  platform: '第4站台',
  mirror: '旧穿衣镜',
  high: '覆名大祟',
};

export function RegisterScrollModal({
  statData, scenePath, activeEnemyId, inCombat, initialCaseId, initialTab = 'exam',
  playerName, connected, generating, progress, tutorialPreview, onAdvanceLocalIntel, onChant, onClose,
}: RegisterScrollModalProps) {
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const actionPending = useRef(false);
  const formId = useId();
  const [selectedCase, setSelectedCase] = useState<RegisterCaseId | null>(initialCaseId ?? null);
  const [selectedVariant, setSelectedVariant] = useState<RegisterVariantId>();
  const [manualTab, setSmTab] = useState<RegisterTab>(initialTab);
  const [selectedBranch, setSelectedBranch] = useState<ResolutionBranchId>();
  const [chantError, setChantError] = useState(false);
  const [pending, setPending] = useState(false);
  const closeFromKeyboard = useEffectEvent(onClose);
  const previewing = Boolean(tutorialPreview);
  const smTab = tutorialPreview?.tab ?? manualTab;

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || previewing) return;
    const doc = panel.ownerDocument;
    const previousFocus = doc.activeElement;
    closeRef.current?.focus();

    function keepFocusInside(event: FocusEvent) {
      if (event.target instanceof Node && !panel?.contains(event.target)) closeRef.current?.focus();
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeFromKeyboard();
      }
      if (event.key !== 'Tab') return;
      const focusables = Array.from(
        panel?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)') ?? [],
      ).filter(el => el.getClientRects().length > 0);
      const first = focusables[0];
      const last = focusables.at(-1);
      if (!first || !last || !panel?.contains(doc.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      } else if (event.shiftKey && doc.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && doc.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    doc.addEventListener('focusin', keepFocusInside);
    doc.addEventListener('keydown', handleKeyDown);
    return () => {
      doc.removeEventListener('focusin', keepFocusInside);
      doc.removeEventListener('keydown', handleKeyDown);
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, [previewing]);

  const displayedProgress: RegisterProgressStore = tutorialPreview
    ? { flower: { discovered: true, intelPercent: tutorialPreview.intelPercent } }
    : progress;
  const contextStats = inCombat === undefined ? statData : { ...statData, 战局: { ...statData.战局, 战斗中: inCombat } };
  const context = tutorialPreview
    ? { caseId: 'flower', variantId: 'flower', isMatchedLive: false, needsLockAlert: false } as const
    : resolveActiveRegisterContext(contextStats, { scenePath, enemyId: inCombat === false ? null : activeEnemyId });
  const unlockedCaseIds = resolveUnlockedRegisterCaseIds(context, displayedProgress);
  const resolvedCaseId: RegisterCaseId | null =
    (tutorialPreview ? 'flower' : null)
    ?? (selectedCase && unlockedCaseIds.includes(selectedCase) ? selectedCase : null)
    ?? (context.isMatchedLive && unlockedCaseIds.includes(context.caseId) ? context.caseId : null)
    ?? unlockedCaseIds[0]
    ?? null;
  const caseDef = resolvedCaseId ? REGISTER_CASE_BY_ID[resolvedCaseId] : null;
  const caseProgress = resolvedCaseId ? displayedProgress[resolvedCaseId] : undefined;
  const isLiveCase = Boolean(caseDef && context.isMatchedLive && context.caseId === caseDef.id);
  const preferredVariant = selectedVariant ?? (isLiveCase ? context.variantId : caseProgress?.solvedVariantId);
  const variant = caseDef
    ? caseDef.variants.find(item => item.id === preferredVariant) ?? caseDef.variants[0]
    : null;
  const isLiveVariant = isLiveCase && context.variantId === variant?.id;
  const quest = statData.世界.当前委托;
  const questName = quest.名称.trim();
  // An encountered enemy may belong to a different case than the current commission.
  const useLiveQuest = connected && context.isMatchedLive && (
    !questName || questName === '无' || REGISTER_CASE_BY_ID[context.caseId].questMatch.test(questName)
  );
  const view = caseDef ? deriveCaseView(caseDef, statData, caseProgress, isLiveCase && useLiveQuest) : null;
  const mvuUnlocked = useLiveQuest && quest.规则锁状态 === '已勘破';
  const savedVariant = variant != null && caseProgress?.solvedVariantId === variant.id;
  const unlocked = savedVariant || (isLiveVariant && mvuUnlocked);
  const branchId = unlocked
    ? (savedVariant ? caseProgress?.solvedBranchId : undefined)
    : (tutorialPreview?.preselectBranch ?? selectedBranch ?? variant?.branches[0].id);
  const busy = pending || generating;
  const canChant = previewing || isLiveVariant || (!connected && !inCombat);
  const canPressChant = Boolean(view?.isRevealed && canChant && !unlocked && branchId && !busy);

  function selectCase(caseId: RegisterCaseId) {
    setSelectedCase(caseId);
    setSelectedVariant(undefined);
    setSelectedBranch(undefined);
    setChantError(false);
  }

  async function chant() {
    if (previewing || actionPending.current || !canPressChant || !caseDef || !variant || !branchId) return;
    actionPending.current = true;
    setPending(true);
    setChantError(false);
    try {
      const result = buildUnlockResult(caseDef, variant.id, branchId, playerName);
      setChantError(!await onChant(caseDef.id, result));
    } catch {
      setChantError(true);
    } finally {
      actionPending.current = false;
      setPending(false);
    }
  }

  const sealButtonLabel = unlocked
    ? '此卷真名已定 · 规则锁已破'
    : !view?.isRevealed
      ? '查明度满 100% 后可执刀破锁'
      : !canChant
        ? '当前未遇此祟 · 暂不可破锁'
        : `执刀唱名「${variant?.trueName}」· 破除规则锁`;

  return (
    <div className={previewing ? "koi-modal koi-reg koi-tut-register" : "koi-modal koi-reg"} inert={previewing}
      onClick={event => { if (!previewing && event.target === event.currentTarget) onClose(); }}>
      <section ref={panelRef} className="koi-reg__book" role="dialog" aria-modal="true" aria-labelledby="koi-reg-title">
        {/* 书匣顶部书签栏（四枚绫绢书签 + 合卷按钮；未接取对应委托的卷册呈封印态，不提前剧透） */}
        <header className="koi-reg__topbar">
          <div className="koi-reg__brand">
            <span className="koi-reg__seal-mark" aria-hidden="true">残卷</span>
            <h2 id="koi-reg-title">逢魔残卷</h2>
            <span className="koi-reg__subtitle">
              {caseDef ? `${caseDef.code} · ${caseDef.title}` : '待接委托 · 尚未启卷'}
            </span>
          </div>

          <nav className="koi-reg__bookmarks" data-tutorial-target="reg-tabs" aria-label="残卷卷册">
            {REGISTER_CASES.map(item => {
              const isUnlocked = isRegisterCaseUnlocked(item.id, context, displayedProgress[item.id]);
              const live = context.isMatchedLive && context.caseId === item.id;
              const solved = Boolean(displayedProgress[item.id]?.solvedVariantId) || (live && mvuUnlocked);
              const active = caseDef?.id === item.id;
              if (!isUnlocked) {
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="koi-reg__bm is-locked"
                    disabled
                    aria-label={`${item.code} 未启封，接取对应委托后解锁`}
                    title="接取对应委托或遭遇异象后自动启封"
                  >
                    <span className="koi-reg__bm-code">{item.code}</span>
                    <span className="koi-reg__bm-lock">未启封</span>
                  </button>
                );
              }
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`koi-reg__bm${active ? ' is-active' : ''}${solved ? ' is-solved' : ''}`}
                  aria-pressed={active}
                  disabled={pending}
                  onClick={() => selectCase(item.id)}
                >
                  <span className="koi-reg__bm-code">{item.code}</span>
                  <span className="koi-reg__bm-name">{CASE_SHORT_NAMES[item.id]}</span>
                  {live && <i className="koi-reg__bm-dot" title="当前现行案" aria-label="现行" />}
                  {solved && <span className="koi-reg__bm-ok" aria-label="已定名">定</span>}
                </button>
              );
            })}
          </nav>

          <button ref={closeRef} type="button" className="koi-reg__close" onClick={onClose} aria-label="关闭逢魔残卷">
            合卷 ×
          </button>
        </header>

        {/* 移动端单页切换条 */}
        {caseDef && view && (
          <div className="koi-reg__sm-tabs" role="group" aria-label="残卷左右页">
            <button type="button" aria-pressed={smTab === 'exam'} aria-controls={`${formId}-exam`} onClick={() => setSmTab('exam')}>
              左页 · 异闻显形 ({view.progressPercent}%)
            </button>
            <button type="button" aria-pressed={smTab === 'chant'} aria-controls={`${formId}-chant`} onClick={() => setSmTab('chant')}>
              右页 · 执刀唱名
            </button>
          </div>
        )}

        {/* 宣纸古籍摊开双页（中缝线装书脊） */}
        {!caseDef || !variant || !view ? (
          <div className="koi-reg__spread is-empty" data-sm-tab="exam">
            <section className="koi-reg__page is-left">
              <div className="koi-reg__folio-frame koi-reg__empty">
                <span className="koi-reg__empty-seal" aria-hidden="true">未启卷</span>
                <h3>当前尚无已启封卷册</h3>
                <p>《逢魔残卷》仅随委托与亲历异象显字，不会提前泄露未接取的案卷。</p>
                <div className="koi-reg__empty-steps">
                  <div><b>壹</b><span>打开右下角小手机 → 进入「事务所委托」接取含规则锁的怪谈委托</span></div>
                  <div><b>贰</b><span>或在夜行剧情中踏入异常裂隙、遭遇规则怪异，对应残卷将自动启封</span></div>
                </div>
                <div className="koi-reg__folio-foot">
                  <span>{connected ? '酒馆实录同步中' : '本地演练翻阅'}</span>
                  <span>空白卷 · 左页</span>
                </div>
              </div>
            </section>
            <div className="koi-reg__spine" aria-hidden="true">
              <span className="koi-reg__stitch" />
              <span className="koi-reg__stitch" />
              <span className="koi-reg__stitch" />
              <span className="koi-reg__stitch" />
            </div>
            <section className="koi-reg__page is-right">
              <div className="koi-reg__folio-frame koi-reg__empty">
                <span className="koi-reg__empty-glyph" aria-hidden="true">削箓待命</span>
                <p>对应卷册启封后，查明度达 100% 时，此页将显出真名与破锁之法。</p>
                <div className="koi-reg__folio-foot">
                  <span>已启封 0 / {REGISTER_CASES.length} 卷</span>
                  <span>空白卷 · 右页</span>
                </div>
              </div>
            </section>
          </div>
        ) : (
          <div className="koi-reg__spread" data-sm-tab={smTab}>
            <section id={`${formId}-exam`} className="koi-reg__page is-left" data-tutorial-target="reg-clues" aria-labelledby={`${formId}-exam-title`}>
              <div className="koi-reg__folio-frame">
                <div className="koi-reg__page-head">
                  <div className="koi-reg__page-title">
                    <span className="koi-reg__step-badge">壹</span>
                    <div>
                      <h3 id={`${formId}-exam-title`}>异闻显形录</h3>
                      <p className="koi-reg__loc-line">现行地 · {caseDef.locationHint}</p>
                    </div>
                  </div>
                  <div className="koi-reg__progress-seal" aria-hidden="true">
                    <span>查明度</span>
                    <strong>{view.progressPercent}%</strong>
                  </div>
                </div>

                <div className="koi-reg__meter">
                  <div className="koi-reg__meter-track" role="progressbar" aria-label="查明度"
                    aria-valuemin={0} aria-valuemax={100} aria-valuenow={view.progressPercent}>
                    <span className="koi-reg__meter-fill" style={{ width: `${view.progressPercent}%` }} />
                  </div>
                  <ol className="koi-reg__milestones">
                    {INTEL_MILESTONES.map(({ percent, label }) => (
                      <li key={percent} data-reached={view.progressPercent >= percent}
                        aria-current={view.progressPercent === percent ? 'step' : undefined}>
                        <b>{percent}%</b> {label}
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="koi-reg__clues">
                  <article className="koi-reg__clue">
                    <h4>方向指引</h4>
                    <p className="koi-reg__clue-fact">{caseDef.leadHint}</p>
                    {view.liveNote && (
                      <p className="koi-reg__live-note" title={view.liveNote}><strong>最新实录</strong> {view.liveNote}</p>
                    )}
                  </article>
                  <article className="koi-reg__clue">
                    <h4>初探眉目</h4>
                    {view.progressPercent >= 50
                      ? <p className="koi-reg__clue-fact">{caseDef.midSummary}</p>
                      : <p className="koi-reg__ink-blot">继续在对话中探查，查明度达 50% 自动显字</p>}
                  </article>
                  <article className="koi-reg__clue">
                    <h4>真相与死穴</h4>
                    {view.isRevealed
                      ? <p className="koi-reg__clue-fact">{caseDef.fullSummary}</p>
                      : <p className="koi-reg__ink-blot">查清来历与关键旧物，查明度满 100% 自动显字</p>}
                  </article>
                </div>

                {!connected && !previewing && view.progressPercent < 100 && (
                  <button className="koi-reg__advance-btn" type="button" disabled={busy}
                    onClick={() => onAdvanceLocalIntel(caseDef.id)}>
                    本地演练 · 推进查明度 ({view.progressPercent}% → {view.progressPercent === 0 ? '50%' : '100%'})
                  </button>
                )}

                <div className="koi-reg__folio-foot">
                  <span>{previewing ? '教程演练' : connected ? '酒馆实录同步中' : '本地演练翻阅'}</span>
                  <span>{caseDef.code} · 左页</span>
                </div>
              </div>
            </section>

            <div className="koi-reg__spine" aria-hidden="true">
              <span className="koi-reg__stitch" />
              <span className="koi-reg__stitch" />
              <span className="koi-reg__stitch" />
              <span className="koi-reg__stitch" />
            </div>

            <section id={`${formId}-chant`} className="koi-reg__page is-right" data-tutorial-target="reg-plaques" aria-labelledby={`${formId}-chant-title`}>
              <div className="koi-reg__folio-frame">
                <div className="koi-reg__page-head">
                  <div className="koi-reg__page-title">
                    <span className="koi-reg__step-badge is-crimson">贰</span>
                    <div>
                      <h3 id={`${formId}-chant-title`}>定名破锁台</h3>
                      <p className="koi-reg__loc-line">{variant.subtitle}</p>
                    </div>
                  </div>
                </div>

                {caseDef.variants.length > 1 && (
                  <div className="koi-reg__variant-seg" role="group" aria-label="卷肆个体">
                    {caseDef.variants.map(item => (
                      <button key={item.id} type="button" className={item.id === variant.id ? 'is-active' : undefined}
                        aria-pressed={item.id === variant.id} disabled={pending} onClick={() => {
                          setSelectedVariant(item.id);
                          setSelectedBranch(undefined);
                          setChantError(false);
                        }}>
                        {item.label}
                      </button>
                    ))}
                  </div>
                )}

                <div className="koi-reg__true-plaque" data-revealed={view.isRevealed}>
                  <span className="koi-reg__plaque-status">
                    {unlocked ? <span className="koi-reg__plaque-seal" aria-label="真名已定">定</span> : view.isRevealed ? '真名已显' : '真名未显'}
                  </span>
                  <strong>{view.isRevealed ? variant.trueName : '？ ？ ？'}</strong>
                  <p>{view.isRevealed ? variant.trueNameNote : '在日常聊天或战斗中继续查案，查明度满 100% 后自动显出真名'}</p>
                </div>

                {view.isRevealed ? (
                  <div className={`koi-reg__branches${variant.branches.length === 1 ? ' is-single' : ''}`}
                    role="radiogroup" aria-label="破锁处置方式">
                    {variant.branches.map(branch => {
                      const checked = branch.id === branchId;
                      const disabled = busy || unlocked || !canChant;
                      return (
                        <label key={branch.id} className={`koi-reg__branch${checked ? ' is-selected' : ''}`}
                          aria-disabled={disabled || undefined}>
                          <input className="koi-reg__sr-input" type="radio" name={`${formId}-branch`}
                            checked={checked} disabled={disabled} onChange={() => setSelectedBranch(branch.id)} />
                          <span className="koi-reg__branch-top">
                            <strong>{branch.label}</strong>
                            <i className="koi-reg__branch-dot" aria-hidden="true" />
                          </span>
                          <span className="koi-reg__branch-desc">{branch.rewardHint}</span>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <p className="koi-reg__branch-placeholder">真名显形后，可择定破锁收束方式</p>
                )}

                <button className="koi-reg__seal-btn" data-tutorial-target="reg-chant" type="button"
                  disabled={!canPressChant} onClick={() => void chant()}>
                  <span>{sealButtonLabel}</span>
                  {!unlocked && !view.isRevealed && <em className="koi-reg__seal-cost">当前 {view.progressPercent}%</em>}
                  {canPressChant && <em className="koi-reg__seal-cost">不耗灵力</em>}
                </button>

                {chantError && (
                  <p className="koi-reg__chant-error" role="status">唱名未记入残卷，请重试。</p>
                )}

                <div className="koi-reg__folio-foot">
                  <span>查明度满 100% 自动显名 · 破锁不耗灵力</span>
                  <span>{caseDef.code} · 右页</span>
                </div>
              </div>
            </section>
          </div>
        )}
      </section>
    </div>
  );
}

export default RegisterScrollModal;
