import { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import type { EnemyId } from '../battle/combat-engine';
import type { StatData } from '../game/mvuState.ts';
import {
  buildInspectPrompt,
  deriveCaseView,
  evaluateChantAttempt,
  isRegisterCaseUnlocked,
  markCaseSolved,
  markExamInspected,
  markWrongChant,
  REGISTER_CASE_BY_ID,
  REGISTER_CASES,
  resolveActiveRegisterContext,
  resolveUnlockedRegisterCaseIds,
  type ChantEvaluationResult,
  type ExamKey,
  type RegisterCaseId,
  type RegisterCaseProgress,
  type RegisterProgressStore,
  type RegisterVariantId,
  type ResolutionBranchId,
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
  onInspect: (caseId: RegisterCaseId, examKey: ExamKey, prompt: string) => Promise<boolean> | boolean;
  onChant: (result: ChantEvaluationResult) => Promise<boolean> | boolean;
  onClose: () => void;
}

type Selection = { variantId: RegisterVariantId; name: string; branchId?: ResolutionBranchId };
type Feedback = {
  variantId: RegisterVariantId;
  page: RegisterTab;
  kind: 'success' | 'backlash' | 'error';
  title: string;
  detail?: string;
};

const CASE_SHORT_NAMES: Record<RegisterCaseId, string> = {
  flower: '旧花店',
  platform: '第4站台',
  mirror: '旧穿衣镜',
  high: '覆名大祟',
};

function stripExamPrefix(label: string, shortLabel: string): string {
  const re = new RegExp(`^${shortLabel}\\s*[·・:：]\\s*`);
  return label.replace(re, '');
}

export function RegisterScrollModal({
  statData, scenePath, activeEnemyId, inCombat, initialCaseId, initialTab = 'exam',
  playerName, connected, generating, progress, tutorialPreview, onInspect, onChant, onClose,
}: RegisterScrollModalProps) {
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const actionPending = useRef(false);
  const formId = useId();
  const [selectedCase, setSelectedCase] = useState<RegisterCaseId | null>(initialCaseId ?? null);
  const [selectedVariant, setSelectedVariant] = useState<RegisterVariantId>();
  const [manualTab, setSmTab] = useState<RegisterTab>(initialTab);
  const [selection, setSelection] = useState<Selection>();
  const [feedback, setFeedback] = useState<Feedback>();
  const [pending, setPending] = useState(false);
  const [confirmed, setConfirmed] = useState<RegisterProgressStore>({});
  const closeFromKeyboard = useEffectEvent(onClose);
  const previewing = Boolean(tutorialPreview);
  const smTab = tutorialPreview ? tutorialPreview.tab ?? 'exam' : manualTab;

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

  function getProgress(caseId: RegisterCaseId): RegisterCaseProgress | undefined {
    if (tutorialPreview) return tutorialPreview.progress[caseId];
    const saved = progress[caseId];
    const recent = confirmed[caseId];
    if (!saved || !recent) return saved ?? recent;
    return {
      ...saved,
      ...recent,
      discovered: Boolean(saved.discovered || recent.discovered),
      inspected: { ...saved.inspected, ...recent.inspected },
      wrongNames: [...new Set([...saved.wrongNames, ...recent.wrongNames])],
    };
  }

  const contextStats = inCombat === undefined ? statData : { ...statData, 战局: { ...statData.战局, 战斗中: inCombat } };
  const context = tutorialPreview
    ? { caseId: 'flower', variantId: 'flower', isMatchedLive: false, needsLockAlert: false } as const
    : resolveActiveRegisterContext(contextStats, { scenePath, enemyId: inCombat === false ? null : activeEnemyId });
  const mergedStore: RegisterProgressStore = {};
  for (const item of REGISTER_CASES) {
    const entry = getProgress(item.id);
    if (entry) mergedStore[item.id] = entry;
  }
  const unlockedCaseIds = resolveUnlockedRegisterCaseIds(context, mergedStore);
  const resolvedCaseId: RegisterCaseId | null =
    (tutorialPreview ? 'flower' : null)
    ?? (selectedCase && unlockedCaseIds.includes(selectedCase) ? selectedCase : null)
    ?? (initialCaseId && unlockedCaseIds.includes(initialCaseId) ? initialCaseId : null)
    ?? (context.isMatchedLive && unlockedCaseIds.includes(context.caseId) ? context.caseId : null)
    ?? unlockedCaseIds[0]
    ?? null;
  const caseDef = resolvedCaseId ? REGISTER_CASE_BY_ID[resolvedCaseId] : null;
  const isLiveCase = Boolean(caseDef && context.isMatchedLive && context.caseId === caseDef.id);
  const variant = caseDef
    ? (caseDef.variants.find(item => item.id === selectedVariant)
      ?? caseDef.variants.find(item => item.id === context.variantId)
      ?? caseDef.variants[0])
    : null;
  const isLiveVariant = Boolean(isLiveCase && variant && context.variantId === variant.id);
  const lockState = statData.世界.当前委托.规则锁状态;
  const mvuUnlocked = context.isMatchedLive && lockState === '已勘破' && !context.needsLockAlert;
  const caseProgress = caseDef ? getProgress(caseDef.id) : undefined;
  const view = caseDef ? deriveCaseView(caseDef, statData, caseProgress, isLiveCase && mvuUnlocked) : null;
  const unlocked = Boolean(variant && (caseProgress?.solvedVariantId === variant.id || (isLiveVariant && mvuUnlocked)));
  const savedBranch = variant && caseProgress?.solvedVariantId === variant.id ? caseProgress.solvedBranchId : undefined;
  const currentSelection = variant && selection?.variantId === variant.id ? selection : undefined;
  const currentFeedback = variant && feedback?.variantId === variant.id ? feedback : undefined;
  const selectedName = tutorialPreview ? tutorialPreview.preselectName : currentSelection?.name;
  // 选中候选名后默认预选第一条破锁之法（可一键切换），减少多余点击步骤
  const branchId = (tutorialPreview ? tutorialPreview.preselectBranch : currentSelection?.branchId) ?? variant?.branches[0]?.id;
  const busy = pending || generating;
  const canInspect = !connected || isLiveCase;
  const canChant = !connected || isLiveVariant;
  const badge = unlocked ? '真名已定' : isLiveVariant ? (context.needsLockAlert && lockState === '已勘破' ? '规则锁封' : lockState) : '规则锁封';

  function selectCase(caseId: RegisterCaseId) {
    if (!unlockedCaseIds.includes(caseId)) return;
    setSelectedCase(caseId);
    setSelectedVariant(undefined);
    setSelection(undefined);
    setFeedback(undefined);
  }

  async function runAction(page: RegisterTab, action: () => Promise<boolean> | boolean, failureMessage: string) {
    if (!variant || actionPending.current || generating) return false;
    actionPending.current = true;
    setPending(true);
    setFeedback(undefined);
    try {
      if (await action()) return true;
    } catch {
      // Rejected actions leave the clues and the verdict unchanged.
    } finally {
      actionPending.current = false;
      setPending(false);
    }
    setFeedback({ variantId: variant.id, page, kind: 'error', title: failureMessage });
    return false;
  }

  async function inspect(examKey: ExamKey) {
    if (tutorialPreview || !caseDef || !view || !canInspect || view.inspected[examKey]) return;
    const accepted = await runAction('exam', () => onInspect(caseDef.id, examKey, buildInspectPrompt(caseDef, examKey)), '勘验未记入残卷，请重试。');
    if (accepted) setConfirmed(store => markExamInspected(store, caseDef.id, examKey));
  }

  async function chant() {
    if (tutorialPreview || !caseDef || !variant || !view || !canChant || unlocked || !selectedName || !branchId || view.wrongNames.includes(selectedName)) return;
    const result = evaluateChantAttempt(caseDef, variant.id, selectedName, branchId, playerName);
    const accepted = await runAction('chant', () => onChant(result), '唱名未记入残卷，请重试。');
    if (!accepted) return;
    if (result.correct) {
      setConfirmed(store => markCaseSolved(store, caseDef.id, variant.id, result.branch.id));
      setFeedback({ variantId: variant.id, page: 'chant', kind: 'success', title: `真名「${variant.trueName}」已定`, detail: `已循「${result.branch.label}」破除核心规则锁` });
    } else {
      setConfirmed(store => markWrongChant(store, caseDef.id, result.wrongName));
      setFeedback({ variantId: variant.id, page: 'chant', kind: 'backlash', title: result.backlash.name, detail: result.backlash.effect });
    }
    setSelection(undefined);
  }

  const canPressChant = Boolean(
    variant && view && !busy && canChant && !unlocked && selectedName && branchId && !view.wrongNames.includes(selectedName),
  );
  const activeBranchObj = variant?.branches.find(b => b.id === (unlocked ? savedBranch : branchId));

  // 引导文案：明确告诉玩家“现在有什么，下一步能干什么”
  const guideMessage = !variant || !view
    ? ''
    : unlocked
      ? `此祟真名已定为「${variant.trueName}」，规则锁已卸。`
      : view.allInspected
        ? '三考线索已全数显字！请核对左页实录，点选下方一枚真名签后执刀破锁。'
        : `左页已录 ${view.inspectedCount}/3 考，建议先点左页「实地勘验」补全线索；也可直接选名盲猜（选错将受反噬）。`;

  const sealButtonLabel = unlocked
    ? '此卷真名已定 · 规则锁已破'
    : !canChant
      ? '当前未遇此祟 · 暂不可唱名'
      : selectedName
        ? `执刀唱名「${selectedName}」破锁`
        : '请先点选上方一枚名签';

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
              const isUnlocked = isRegisterCaseUnlocked(item.id, context, getProgress(item.id));
              const live = context.isMatchedLive && context.caseId === item.id;
              const solved = Boolean(getProgress(item.id)?.solvedVariantId) || (live && mvuUnlocked);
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
              左页 · 手头线索 ({view.inspectedCount}/3)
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
                <p>接取对应委托后，此页将浮现三枚候选名签与破锁之法，供执刀唱破伪箓真名。</p>
                <div className="koi-reg__folio-foot">
                  <span>已启封 0 / {REGISTER_CASES.length} 卷</span>
                  <span>空白卷 · 右页</span>
                </div>
              </div>
            </section>
          </div>
        ) : (
        <div className="koi-reg__spread" data-sm-tab={smTab}>
          {/* ═══ 左页：我有什么（三考线索录） ═══ */}
          <section id={`${formId}-exam`} className="koi-reg__page is-left" data-tutorial-target="reg-clues" aria-labelledby={`${formId}-exam-title`}>
            <div className="koi-reg__folio-frame">
              <div className="koi-reg__page-head">
                <div className="koi-reg__page-title">
                  <span className="koi-reg__step-badge">壹</span>
                  <div>
                    <h3 id={`${formId}-exam-title`}>三考线索录</h3>
                    <p className="koi-reg__loc-line">勘验地：{caseDef.locationHint}</p>
                  </div>
                </div>
                <div className="koi-reg__exam-dots" aria-label={`已录 ${view.inspectedCount} 项，共 3 项`}>
                  {caseDef.exams.map(exam => (
                    <span
                      key={exam.key}
                      className={`koi-reg__exam-dot${view.inspected[exam.key] ? ' is-done' : ''}`}
                      title={exam.label}
                    >
                      {exam.shortLabel}
                    </span>
                  ))}
                </div>
              </div>

              {!canInspect && (
                <p className="koi-reg__notice">当前未处于本卷现行地，酒馆模式下仅可翻阅旧录。</p>
              )}

              <div className="koi-reg__clues">
                {caseDef.exams.map(exam => {
                  const revealed = view.inspected[exam.key];
                  const titleText = stripExamPrefix(exam.label, exam.shortLabel);
                  return (
                    <article key={exam.key} className="koi-reg__clue" data-state={revealed ? 'revealed' : 'redacted'}>
                      <div className="koi-reg__clue-row">
                        <span className="koi-reg__clue-seal" aria-hidden="true">{exam.shortLabel}</span>
                        <div className="koi-reg__clue-body">
                          <div className="koi-reg__clue-top">
                            <h4>{titleText}</h4>
                            {revealed ? (
                              <span className="koi-reg__ink-stamp">已录卷</span>
                            ) : (
                              <button
                                type="button"
                                className="koi-reg__inspect-btn"
                                disabled={busy || !canInspect}
                                aria-label={`实地勘验 ${exam.label}`}
                                onClick={() => void inspect(exam.key)}
                              >
                                实地勘验
                              </button>
                            )}
                          </div>

                          {revealed ? (
                            <p className="koi-reg__clue-fact">{exam.fact}。</p>
                          ) : (
                            <>
                              <p className="koi-reg__clue-hint">{exam.summaryHint}</p>
                              <div className="koi-reg__ink-blot" aria-hidden="true">
                                <span className="koi-reg__blot-stroke" />
                                <span className="koi-reg__blot-note">墨迹残缺 · 待勘验显字</span>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              <div role="status">
                {currentFeedback?.page === 'exam' && (
                  <div className="koi-reg__feedback" data-state={currentFeedback.kind}>
                    <strong>{currentFeedback.title}</strong>
                  </div>
                )}
              </div>

              <div className="koi-reg__folio-foot">
                <span>{connected ? '酒馆实录同步中' : '本地演练翻阅'}</span>
                <span>{caseDef.code} · 左页</span>
              </div>
            </div>
          </section>

          {/* 线装中缝装订线（桌面可见） */}
          <div className="koi-reg__spine" aria-hidden="true">
            <span className="koi-reg__stitch" />
            <span className="koi-reg__stitch" />
            <span className="koi-reg__stitch" />
            <span className="koi-reg__stitch" />
          </div>

          {/* ═══ 右页：我可以干什么（执刀削箓唱名台） ═══ */}
          <section id={`${formId}-chant`} className="koi-reg__page is-right" data-tutorial-target="reg-plaques" aria-labelledby={`${formId}-chant-title`}>
            <div className="koi-reg__folio-frame">
              <div className="koi-reg__page-head">
                <div className="koi-reg__page-title">
                  <span className="koi-reg__step-badge is-crimson">贰</span>
                  <div>
                    <h3 id={`${formId}-chant-title`}>削箓唱名台</h3>
                    <p className="koi-reg__loc-line">择名签 · 定破法 · 执刀唱破</p>
                  </div>
                </div>
                <span className="koi-reg__status-seal" data-unlocked={unlocked ? 'true' : 'false'} aria-live="polite">
                  {badge}
                </span>
              </div>

              {caseDef.variants.length > 1 && (
                <div className="koi-reg__variant-seg" role="group" aria-label="遭遇个体">
                  {caseDef.variants.map(item => (
                    <button
                      key={item.id}
                      type="button"
                      className={variant.id === item.id ? 'is-active' : undefined}
                      disabled={pending}
                      aria-pressed={variant.id === item.id}
                      onClick={() => {
                        setSelectedVariant(item.id);
                        setSelection(undefined);
                        setFeedback(undefined);
                      }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}

              <p className="koi-reg__guide" data-tone={unlocked ? 'unlocked' : view.allInspected ? 'ready' : 'hint'}>
                {guideMessage}
              </p>

              {/* 三枚古风名签（横向并排，告别网页表单列表） */}
              <div className="koi-reg__section-block">
                <div className="koi-reg__block-label">
                  <span>一、点选疑似真名</span>
                  <em>{unlocked ? '真名已钤印' : selectedName ? `已择「${selectedName}」` : '三选一'}</em>
                </div>

                <div className="koi-reg__names" role="radiogroup" aria-label="候选真名">
                  {variant.candidates.map(({ name }) => {
                    const verified = unlocked && name === variant.trueName;
                    const refuted = !verified && view.wrongNames.includes(name);
                    const checked = unlocked ? verified : name === selectedName;
                    const disabled = busy || unlocked || !canChant || refuted;
                    const cls = [
                      'koi-reg__plaque',
                      verified ? 'is-verified' : refuted ? 'is-refuted' : checked ? 'is-selected' : '',
                    ].filter(Boolean).join(' ');
                    return (
                      <label key={name} className={cls} aria-disabled={disabled || undefined}>
                        <input
                          className="koi-reg__sr-input"
                          type="radio"
                          name={`${formId}-name`}
                          checked={checked}
                          disabled={disabled}
                          onChange={() => setSelection({
                            variantId: variant.id,
                            name,
                            branchId: currentSelection?.branchId ?? variant.branches[0]?.id,
                          })}
                        />
                        <span className="koi-reg__plaque-pin" aria-hidden="true" />
                        <span className="koi-reg__plaque-name">{name}</span>
                        <span className="koi-reg__plaque-foot">
                          {verified ? '真名' : refuted ? '已证伪' : checked ? '已择此名' : '点选'}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* 破锁之法（直接可见，不突然弹跳，选名后自动默认第一条，可随时切换） */}
              {(!unlocked || Boolean(savedBranch)) && (
                <div className="koi-reg__section-block">
                  <div className="koi-reg__block-label">
                    <span>二、择定破锁之法</span>
                    <em>{activeBranchObj ? activeBranchObj.label : '二选一'}</em>
                  </div>

                  <div
                    className={`koi-reg__branches${(unlocked || variant.branches.length === 1) ? ' is-single' : ''}`}
                    role="radiogroup"
                    aria-label={unlocked ? '已选破锁路线' : '破锁路线'}
                  >
                    {variant.branches.filter(branch => !unlocked || branch.id === savedBranch).map(branch => {
                      const checked = branch.id === (unlocked ? savedBranch : branchId);
                      const disabled = busy || unlocked || !canChant;
                      return (
                        <label
                          key={branch.id}
                          className={`koi-reg__branch${checked ? ' is-selected' : ''}`}
                          aria-disabled={disabled || undefined}
                        >
                          <input
                            className="koi-reg__sr-input"
                            type="radio"
                            name={`${formId}-branch`}
                            checked={checked}
                            disabled={disabled}
                            onChange={() => {
                              setSelection({
                                variantId: variant.id,
                                name: selectedName ?? '',
                                branchId: branch.id,
                              });
                            }}
                          />
                          <span className="koi-reg__branch-top">
                            <strong>{branch.label}</strong>
                            <i className="koi-reg__branch-dot" aria-hidden="true" />
                          </span>
                          <span className="koi-reg__branch-desc">{branch.rewardHint}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 朱砂钤印·执刀唱名按钮 */}
              <button
                className="koi-reg__seal-btn"
                data-tutorial-target="reg-chant"
                type="button"
                disabled={!canPressChant}
                onClick={() => void chant()}
              >
                <span className="koi-reg__seal-btn-main">{sealButtonLabel}</span>
                {!unlocked && <em className="koi-reg__seal-cost">不耗灵力</em>}
              </button>

              <div role="status" aria-atomic="true">
                {currentFeedback?.page === 'chant' && (
                  <div className="koi-reg__feedback" data-state={currentFeedback.kind}>
                    <strong>{currentFeedback.title}</strong>
                    {currentFeedback.detail && <p>{currentFeedback.detail}</p>}
                  </div>
                )}
              </div>

              <div className="koi-reg__folio-foot">
                <span>妄呼假名将遭错页反噬</span>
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
