import { memo, useCallback, useContext, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  analyzePartyTactics,
  buildAcceptCommissionPrompt,
  COMMISSION_CATEGORIES,
  countCommissionsByCategory,
  filterCommissions,
  resolveBoardCommissions,
  resolveCommissionDispatchMode,
  type CommissionDispatchOptions,
  type CommissionDispatchResult,
  type CommissionFilter,
  type CommissionItem,
  type CommissionRetryState,
} from '../game/commissions';
import { DEFAULT_STAT_DATA, resolveStatDataMacros, type StatData } from '../game/mvuState';
import { REGISTER_CASE_BY_ID, type RegisterCaseId } from '../game/registerCases';
import { resolvePlayerMacro, sanitizePlayerName } from '../playerName';
import {
  clearScopedPhoneData,
  getChatScopeId,
  inspectPhoneCapabilities,
  loadPhoneApiConfig,
  loadScopedPhoneData,
  requestPhoneAiReply,
  savePhoneApiConfig,
  saveScopedPhoneData,
  syncPhoneDigestToHost,
  type PhoneHostChannel,
} from '../game/phoneBridge';
import {
  addMomentComment,
  appendContactReply,
  appendUserMessage,
  buildCarryToStoryPrompt,
  buildPhoneMemoryDigest,
  filterContacts,
  formatNowTime,
  getTotalUnreadCount,
  markContactRead,
  publishMomentPost,
  setMapBookmark,
  toggleMomentLike,
  type PhoneApiConfig,
  type PhoneContact,
  type PhoneDataState,
  type PhoneReplyMode,
  type PhoneTab,
} from '../game/phoneStore';
import { HERO_IDS, HEROINES, type HeroId } from '../playback/characters';
import FloatingPhoneOrb, { PhoneClockContext, type FloatingPhoneOrbProps } from './FloatingPhoneOrb';
import PhoneMapApp from './PhoneMapApp';

export interface PhoneDesktopProps {
  data: PhoneDataState;
  statData: StatData;
  scenePath?: string;
  apiConfig: PhoneApiConfig;
  connected: boolean;
  generating: boolean;
  completedIds: readonly string[];
  digestMethod: 'injectPrompts' | 'extensionPrompt' | 'none';
  onChange: (next: PhoneDataState) => void;
  onApiConfigChange: (next: PhoneApiConfig) => void;
  onResetPosition?: () => void;
  onResetData?: () => void;
  onMinimize?: () => void;
  onDispatchCommission?: (
    item: CommissionItem,
    party: readonly HeroId[],
    active: boolean,
    options?: CommissionDispatchOptions,
  ) => Promise<CommissionDispatchResult> | CommissionDispatchResult | void;
  onDemoCommission?: (item: CommissionItem, party: readonly HeroId[]) => void;
  onOpenRegister?: (caseId: RegisterCaseId) => void;
  onCarryToStory?: (prompt: string) => void;
  playerName?: string;
  boardSelection?: {
    selectedBoardId: string | null;
    setSelectedBoardId: (id: string | null) => void;
    partyById: Record<string, HeroId[]>;
    setPartyById: (updater: (prev: Record<string, HeroId[]>) => Record<string, HeroId[]>) => void;
    boardRetry: CommissionRetryState | null;
    setBoardRetry: (next: CommissionRetryState | null) => void;
  };
}

const BOARD_FILTERS: readonly { id: CommissionFilter; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'anomaly', label: COMMISSION_CATEGORIES.anomaly },
  { id: 'patrol', label: COMMISSION_CATEGORIES.patrol },
  { id: 'urgent', label: COMMISSION_CATEGORIES.urgent },
];

const CHANNEL_LABEL: Record<PhoneHostChannel, string> = {
  api: '独立副 API',
  host: '酒馆主线',
  demo: '本地演示',
};

const ContactAvatar = memo(function ContactAvatar({
  contact,
  size = 'md',
}: {
  contact: Pick<PhoneContact, 'name' | 'avatar' | 'initial' | 'color' | 'online'>;
  size?: 'sm' | 'md' | 'lg';
}) {
  const [imgFailed, setImgFailed] = useState(false);
  return (
    <span className={`koi-ph-avatar is-${size}`} style={{ backgroundColor: contact.color }}>
      {contact.avatar && !imgFailed ? (
        <img src={contact.avatar} alt={contact.name} decoding="async" onError={() => setImgFailed(true)} />
      ) : (
        <span className="koi-ph-avatar__init">{contact.initial}</span>
      )}
      {contact.online && <i className="koi-ph-avatar__online" aria-hidden />}
    </span>
  );
});

function DesktopClock() {
  const sharedClock = useContext(PhoneClockContext);
  const [clock, setClock] = useState(formatNowTime);
  const standalone = sharedClock === undefined;

  useEffect(() => {
    if (!standalone) return;
    const id = window.setInterval(() => setClock(formatNowTime()), 5_000);
    return () => window.clearInterval(id);
  }, [standalone]);

  return <div className="koi-ph-wallpaper-card__clock">{sharedClock ?? clock}</div>;
}

const ChatMessages = memo(function ChatMessages({ contact, playerName }: { contact: PhoneContact; playerName: string }) {
  return contact.messages.map(message => (
    <div key={message.id} className={`koi-ph-msg is-${message.sender}`}>
      {message.sender === 'contact' && <ContactAvatar contact={contact} size="sm" />}
      <div className="koi-ph-msg__col">
        <div className="koi-ph-msg__bubble">{resolvePlayerMacro(message.text, playerName)}</div>
        <span className="koi-ph-msg__time">{message.time}</span>
      </div>
    </div>
  ));
});

/**
 * 模拟手机桌面 + 手机原生「委托栏」App + 「夜讯」聊天/朋友圈/设置 App
 * - 委托栏已完全迁入手机端：支持分类筛选、搜索、弱点覆盖与双人协力预演、1-3 人出战编队、接单同步与一键演练开战
 * - 夜讯专注 5 位常驻女主，实时同步 MVU 好感/契约/侵蚀/在场状态，并支持双通道真实 AI 回复与 depth=1 防失忆备忘注入
 */
export function PhoneDesktop({
  data,
  statData: rawStatData,
  scenePath,
  apiConfig,
  connected,
  generating,
  completedIds,
  digestMethod,
  onChange,
  onApiConfigChange,
  onResetPosition,
  onResetData,
  onMinimize,
  onDispatchCommission,
  onDemoCommission,
  onOpenRegister,
  onCarryToStory,
  playerName: rawPlayerName = '守境者',
  boardSelection,
}: PhoneDesktopProps) {
  const playerName = sanitizePlayerName(rawPlayerName) || '守境者';
  const statData = useMemo(() => resolveStatDataMacros(rawStatData, playerName), [rawStatData, playerName]);
  const [route, setRoute] = useState<'desktop' | 'chat-app' | 'board-app' | 'map-app'>(() =>
    boardSelection?.boardRetry ? 'board-app' : 'desktop',
  );
  const [tab, setTab] = useState<PhoneTab>('contacts');
  const [activeContactId, setActiveContactId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [chatDraft, setChatDraft] = useState('');
  const [replyPendingId, setReplyPendingId] = useState<string | null>(null);
  const [replyError, setReplyError] = useState<{ contactId: string; message: string } | null>(null);
  const [lastChannel, setLastChannel] = useState<PhoneHostChannel | null>(null);

  // 委托栏 App 状态（若外层 FloatingPhoneWidget 托管，则在手机折叠重开后依然完整保留）
  const [boardFilter, setBoardFilter] = useState<CommissionFilter>('all');
  const [boardQuery, setBoardQuery] = useState('');
  const [hideDone, setHideDone] = useState(false);
  const [localSelectedBoardId, setLocalSelectedBoardId] = useState<string | null>(null);
  const [localPartyById, setLocalPartyById] = useState<Record<string, HeroId[]>>({});
  const [localBoardRetry, setLocalBoardRetry] = useState<CommissionRetryState | null>(null);
  const [boardSubmitting, setBoardSubmitting] = useState(false);
  const selectedBoardId = boardSelection ? boardSelection.selectedBoardId : localSelectedBoardId;
  const setSelectedBoardId = boardSelection ? boardSelection.setSelectedBoardId : setLocalSelectedBoardId;
  const partyById = boardSelection ? boardSelection.partyById : localPartyById;
  const setPartyById = boardSelection ? boardSelection.setPartyById : setLocalPartyById;
  const boardRetry = boardSelection ? boardSelection.boardRetry : localBoardRetry;
  const setBoardRetry = boardSelection ? boardSelection.setBoardRetry : setLocalBoardRetry;

  // 朋友圈与设置状态
  const [composeMomentOpen, setComposeMomentOpen] = useState(false);
  const [momentDraft, setMomentDraft] = useState('');
  const [commentPostId, setCommentPostId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [digestPreviewOpen, setDigestPreviewOpen] = useState(false);
  const [apiFormOpen, setApiFormOpen] = useState(false);
  const [notice, setNotice] = useState('');

  const chatListRef = useRef<HTMLDivElement>(null);
  const dataRef = useRef(data);
  dataRef.current = data;
  const statRef = useRef(statData);
  statRef.current = statData;

  const flashNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(prev => (prev === msg ? '' : prev)), 2200);
  }, []);

  // 委托栏派生数据
  const board = useMemo(() => resolveBoardCommissions(statData), [statData]);
  const completedSet = useMemo(() => new Set(completedIds), [completedIds]);
  const boardCounts = useMemo(() => countCommissionsByCategory(board.items), [board.items]);
  const visibleBoards = useMemo(
    () =>
      filterCommissions(board.items, {
        category: boardFilter,
        query: boardQuery,
        hideDone,
        completedIds,
      }),
    [board.items, boardFilter, boardQuery, hideDone, completedIds],
  );
  const selectedCommission = useMemo(
    () => (selectedBoardId ? board.items.find(item => item.id === selectedBoardId) ?? null : null),
    [board.items, selectedBoardId],
  );
  const selectedParty: HeroId[] = useMemo(() => {
    if (!selectedCommission) return ['林栖', '谢霜序'];
    return partyById[selectedCommission.id] ?? [...selectedCommission.recommendedParty];
  }, [partyById, selectedCommission]);
  const selectedTactics = useMemo(
    () => (selectedCommission ? analyzePartyTactics(selectedCommission, selectedParty) : null),
    [selectedCommission, selectedParty],
  );
  const hasActiveCommission = Boolean(board.activeId && !completedSet.has(board.activeId));

  // 夜讯派生数据
  const unreadTotal = useMemo(() => getTotalUnreadCount(data), [data]);
  const filteredContacts = useMemo(() => filterContacts(data.contacts, searchQuery), [data.contacts, searchQuery]);
  const activeContact = useMemo(
    () => (activeContactId ? data.contacts.find(c => c.id === activeContactId) ?? null : null),
    [activeContactId, data.contacts],
  );
  const presentSet = useMemo(() => new Set(statData.战局.在场搭档), [statData.战局.在场搭档]);
  const capabilities = useMemo(() => inspectPhoneCapabilities(apiConfig), [apiConfig]);
  const digestPreview = useMemo(
    () => buildPhoneMemoryDigest(data, statData, { playerName }),
    [data, playerName, statData],
  );

  useEffect(() => {
    if (activeContact && chatListRef.current) {
      chatListRef.current.scrollTop = chatListRef.current.scrollHeight;
    }
  }, [activeContact?.id, activeContact?.messages.length, replyPendingId]);

  const openChatApp = (initialTab: PhoneTab = 'contacts') => {
    setRoute('chat-app');
    setTab(initialTab);
    setActiveContactId(null);
  };

  const openBoardApp = (commissionId?: string) => {
    setRoute('board-app');
    setSelectedBoardId(commissionId ?? null);
  };

  const openMapApp = () => {
    setRoute('map-app');
  };

  const openContactByHero = (heroId: HeroId) => {
    const contact = data.contacts.find(c => c.heroId === heroId);
    setRoute('chat-app');
    setTab('contacts');
    if (contact) openConversation(contact);
  };

  const openConversation = (contact: PhoneContact) => {
    setActiveContactId(contact.id);
    setReplyError(null);
    if (contact.unread > 0) {
      onChange(markContactRead(data, contact.id));
    }
  };

  const triggerAiReply = async (contactId: string, stateWithUserMsg: PhoneDataState) => {
    const contact = stateWithUserMsg.contacts.find(c => c.id === contactId);
    if (!contact) return;
    setReplyPendingId(contactId);
    setReplyError(null);
    try {
      const { reply, channel } = await requestPhoneAiReply({
        contact,
        statData: statRef.current,
        apiConfig,
        playerName,
      });
      setLastChannel(channel);
      const updated = appendContactReply(dataRef.current, contactId, reply);
      onChange(updated);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '回复生成失败，请重试';
      setReplyError({ contactId, message: msg });
    } finally {
      setReplyPendingId(prev => (prev === contactId ? null : prev));
    }
  };

  const submitChat = (event: FormEvent) => {
    event.preventDefault();
    if (!activeContact || !chatDraft.trim() || replyPendingId === activeContact.id) return;
    const nextState = appendUserMessage(data, activeContact.id, chatDraft);
    onChange(nextState);
    setChatDraft('');
    void triggerAiReply(activeContact.id, nextState);
  };

  const retryReply = () => {
    if (!activeContact || replyPendingId === activeContact.id) return;
    void triggerAiReply(activeContact.id, dataRef.current);
  };

  const toggleHeroInParty = (item: CommissionItem, heroId: HeroId) => {
    setPartyById(prev => {
      const cur = prev[item.id] ?? [...item.recommendedParty];
      if (cur.includes(heroId)) {
        if (cur.length <= 1) return prev;
        return { ...prev, [item.id]: cur.filter(id => id !== heroId) };
      }
      if (cur.length >= 3) return prev;
      return { ...prev, [item.id]: [...cur, heroId] };
    });
  };

  const submitMoment = (event: FormEvent) => {
    event.preventDefault();
    if (!momentDraft.trim()) return;
    onChange(publishMomentPost(data, momentDraft, { authorName: playerName, location: statData.世界.当前地点, tag: '巡夜随记' }));
    setMomentDraft('');
    setComposeMomentOpen(false);
    flashNotice('动态已发布');
  };

  const submitComment = (event: FormEvent, postId: string) => {
    event.preventDefault();
    if (!commentDraft.trim()) return;
    onChange(addMomentComment(data, postId, commentDraft, playerName));
    setCommentDraft('');
    setCommentPostId(null);
  };

  return (
    <div className="koi-ph-screen">
      {route === 'desktop' && (
        <div className="koi-ph-desktop" data-testid="phone-desktop">
          <div className="koi-ph-wallpaper-card">
            <span className="koi-ph-wallpaper-card__tag">MUCHUAN OS // {connected ? 'HOST LINK' : 'LOCAL DEMO'}</span>
            <DesktopClock />
            <p className="koi-ph-wallpaper-card__sub">
              {statData.世界.当前地点} · ¥{statData.世界.事务所资金.toLocaleString('zh-CN')}
            </p>
            <div className="koi-ph-wallpaper-card__pills">
              <span>{statData.世界.当前委托.名称 || '暂无委托'}</span>
              <span>{unreadTotal > 0 ? `${unreadTotal} 条未读` : '夜讯已读'}</span>
            </div>
          </div>

          <div className="koi-ph-grid" role="list" aria-label="桌面应用">
            <button
              type="button"
              className="koi-ph-app-tile is-featured"
              data-testid="phone-app-board"
              onClick={() => openBoardApp()}
            >
              <span className="koi-ph-app-icon is-board">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <rect x="4.5" y="4" width="15" height="16" rx="2.2" />
                  <path d="M8 9h8M8 13h8M8 17h5" />
                </svg>
                {hasActiveCommission && <i className="koi-ph-app-dot" aria-label="有受托委托" />}
              </span>
              <span className="koi-ph-app-label">委托栏</span>
            </button>

            <button
              type="button"
              className="koi-ph-app-tile"
              data-testid="phone-app-map"
              onClick={openMapApp}
            >
              <span className="koi-ph-app-icon is-map">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M9 5.5 4.5 7.5v11l4.5-2 6 2 4.5-2v-11l-4.5 2-6-2Z" />
                  <path d="M9 5.5v11M15 7.5v11" />
                </svg>
                {data.mapBookmark && <i className="koi-ph-app-dot" aria-label="已设下一站" />}
              </span>
              <span className="koi-ph-app-label">地图</span>
            </button>

            <button
              type="button"
              className="koi-ph-app-tile"
              data-testid="phone-app-chat"
              onClick={() => openChatApp('contacts')}
            >
              <span className="koi-ph-app-icon is-chat">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M4.5 6.5a3 3 0 0 1 3-3h9a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H10l-4.2 3.2c-.5.4-1.3 0-1.3-.6V6.5Z" />
                  <circle cx="9.2" cy="10" r="0.9" fill="currentColor" stroke="none" />
                  <circle cx="12" cy="10" r="0.9" fill="currentColor" stroke="none" />
                  <circle cx="14.8" cy="10" r="0.9" fill="currentColor" stroke="none" />
                </svg>
                {unreadTotal > 0 && <em className="koi-ph-app-badge">{unreadTotal}</em>}
              </span>
              <span className="koi-ph-app-label">夜讯</span>
            </button>

            <button
              type="button"
              className="koi-ph-app-tile"
              data-testid="phone-app-moments"
              onClick={() => openChatApp('moments')}
            >
              <span className="koi-ph-app-icon is-moments">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <circle cx="12" cy="12" r="8.2" />
                  <path d="M12 3.8v16.4M3.8 12h16.4M6.3 6.3l11.4 11.4M17.7 6.3 6.3 17.7" opacity="0.55" />
                  <circle cx="12" cy="12" r="2.7" fill="currentColor" stroke="none" />
                </svg>
              </span>
              <span className="koi-ph-app-label">朋友圈</span>
            </button>

            <button
              type="button"
              className="koi-ph-app-tile"
              data-testid="phone-app-settings"
              onClick={() => openChatApp('settings')}
            >
              <span className="koi-ph-app-icon is-settings">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <circle cx="12" cy="12" r="3" />
                  <path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.5 1.5M16.5 16.5 18 18M18 6l-1.5 1.5M7.5 16.5 6 18" />
                </svg>
              </span>
              <span className="koi-ph-app-label">设置</span>
            </button>
          </div>

          <div className="koi-ph-tip-card">
            <span className="koi-ph-tip-card__dot" aria-hidden />
            <div>
              <strong>
                {data.syncDigestToStory
                  ? digestMethod !== 'none'
                    ? '主线双向记忆已连通'
                    : '防失忆备忘已就绪'
                  : '主线备忘同步已关闭'}
              </strong>
              <p>委托接单、演练编队与五位搭档私聊均已收进终端，实时跟随当前战局与好感状态。</p>
            </div>
          </div>

          <div className="koi-ph-dock" aria-label="快捷底栏">
            <button type="button" className="koi-ph-dock__btn is-accent" aria-label="委托栏" onClick={() => openBoardApp()}>
              委
            </button>
            <button type="button" className="koi-ph-dock__btn" aria-label="暮川地图" onClick={openMapApp}>
              图
            </button>
            <button type="button" className="koi-ph-dock__btn" aria-label="夜讯" onClick={() => openChatApp('contacts')}>
              讯
            </button>
            <button
              type="button"
              className="koi-ph-dock__btn"
              aria-label="终端设置"
              onClick={() => openChatApp('settings')}
            >
              设
            </button>
          </div>
        </div>
      )}

      {route === 'map-app' && (
        <PhoneMapApp
          statData={statData}
          scenePath={scenePath}
          bookmark={data.mapBookmark ?? null}
          connected={connected}
          generating={generating}
          playerName={playerName}
          onBack={() => setRoute('desktop')}
          onBookmarkChange={next => onChange(setMapBookmark(data, next))}
          onTravel={prompt => onCarryToStory?.(prompt)}
          onOpenCommission={id => openBoardApp(id)}
          onOpenContact={openContactByHero}
          onMinimize={onMinimize}
          onNotice={flashNotice}
        />
      )}

      {route === 'board-app' && (
        <div className="koi-ph-app" data-testid="phone-board-app">
          {selectedCommission && selectedTactics ? (
            <div className="koi-ph-bd-detail" data-testid="phone-board-detail">
              <header className="koi-ph-nav">
                <button
                  type="button"
                  className="koi-ph-nav__back"
                  data-testid="phone-board-back-list"
                  onClick={() => setSelectedBoardId(null)}
                >
                  ‹ 列表
                </button>
                <div className="koi-ph-nav__center">
                  <strong>案卷 {selectedCommission.code}</strong>
                  <span>{selectedCommission.tier}</span>
                </div>
                <span className="koi-ph-nav__badge">{selectedCommission.phase}</span>
              </header>

              <div className="koi-ph-body koi-ph-bd-scroll">
                <div className="koi-ph-bd-hero">
                  <div className="koi-ph-bd-hero__top">
                    <span className={`koi-ph-tier is-${selectedCommission.category}`}>
                      {COMMISSION_CATEGORIES[selectedCommission.category]}
                    </span>
                    {board.activeId === selectedCommission.id && !completedSet.has(selectedCommission.id) && (
                      <em className="koi-ph-state-tag is-live">受托中</em>
                    )}
                    {completedSet.has(selectedCommission.id) && (
                      <em className="koi-ph-state-tag is-done">已结案</em>
                    )}
                  </div>
                  <h3>{selectedCommission.title}</h3>
                  <p className="koi-ph-bd-hero__loc">
                    {selectedCommission.locationLabel} · 委托人：{selectedCommission.client}
                  </p>
                  <p className="koi-ph-bd-hero__desc">{resolvePlayerMacro(selectedCommission.summary, playerName)}</p>
                </div>

                <div className="koi-ph-bd-grid">
                  <div>
                    <span>报酬</span>
                    <strong>{selectedCommission.rewardText}</strong>
                  </div>
                  <div>
                    <span>推荐弱点</span>
                    <strong>{selectedCommission.weaknesses.join(' / ') || '待查'}</strong>
                  </div>
                  <div>
                    <span>掉落灵材</span>
                    <strong>{selectedCommission.drops.join('、') || '按剧情结算'}</strong>
                  </div>
                  <div>
                    <span>破锁提示</span>
                    <strong>{selectedCommission.ruleLockNeeded ? '需勘破规则锁' : '可直接讨伐'}</strong>
                  </div>
                </div>

                <div className="koi-ph-bd-note">
                  <span>调查须知</span>
                  <p>{resolvePlayerMacro(selectedCommission.tabooTip, playerName)}</p>
                  {board.activeId === selectedCommission.id && statData.世界.当前委托.进度 && (
                    <p className="koi-ph-bd-note__live">
                      当前进度（{statData.世界.当前委托.规则锁状态}）：{resolvePlayerMacro(statData.世界.当前委托.进度, playerName)}
                    </p>
                  )}
                </div>

                <div className="koi-ph-bd-party">
                  <div className="koi-ph-bd-party__head">
                    <strong>出战编队 ({selectedParty.length}/3)</strong>
                    <button
                      type="button"
                      onClick={() =>
                        setPartyById(prev => ({
                          ...prev,
                          [selectedCommission.id]: [...selectedCommission.recommendedParty],
                        }))
                      }
                    >
                      推荐配队
                    </button>
                  </div>

                  <div className="koi-ph-bd-heroes">
                    {HERO_IDS.map(heroId => {
                      const hero = HEROINES[heroId];
                      const chosen = selectedParty.includes(heroId);
                      const counters = selectedCommission.weaknesses.includes(hero.weakness);
                      return (
                        <button
                          key={heroId}
                          type="button"
                          className={`koi-ph-bd-hero-btn ${chosen ? 'is-selected' : ''}`}
                          onClick={() => toggleHeroInParty(selectedCommission, heroId)}
                        >
                          <img src={hero.avatar} alt={hero.name} decoding="async" />
                          <span>{hero.name}</span>
                          {counters && <em>克</em>}
                        </button>
                      );
                    })}
                  </div>

                  <div className="koi-ph-bd-tactics">
                    <span>
                      弱点覆盖：
                      {selectedTactics.coveredWeaknesses.length > 0
                        ? selectedTactics.coveredWeaknesses.join(' / ')
                        : '无克制'}
                    </span>
                    {selectedTactics.synergies[0] && (
                      <em className="is-syn">
                        协力 · {selectedTactics.synergies[0].name}（{selectedTactics.synergies[0].summary}）
                      </em>
                    )}
                  </div>
                </div>
              </div>

              {(() => {
                const isSelectedActive = board.activeId === selectedCommission.id && !completedSet.has(selectedCommission.id);
                const activeBoardError = boardRetry && boardRetry.commissionId === selectedCommission.id ? boardRetry : null;
                const currentPrompt = buildAcceptCommissionPrompt(selectedCommission, selectedParty, isSelectedActive);
                const isRetryGeneration = Boolean(
                  activeBoardError &&
                  resolveCommissionDispatchMode(activeBoardError, selectedCommission.id, currentPrompt) === 'retry-generation',
                );
                const handleAccept = async () => {
                  if (boardSubmitting || generating) return;
                  if (!onDispatchCommission) {
                    if (connected) onMinimize?.();
                    else flashNotice(isSelectedActive ? '已更新本地受托编队' : `已接取「${selectedCommission.title}」`);
                    return;
                  }
                  setBoardSubmitting(true);
                  try {
                    const result = await onDispatchCommission(selectedCommission, selectedParty, isSelectedActive, {
                      retryGeneration: isRetryGeneration,
                    });
                    if (!result || result.ok) {
                      setBoardRetry(null);
                      if (connected) onMinimize?.();
                      else flashNotice(isSelectedActive ? '已更新本地受托编队' : `已接取「${selectedCommission.title}」`);
                      return;
                    }
                    setBoardRetry({
                      commissionId: selectedCommission.id,
                      prompt: currentPrompt,
                      written: result.written,
                      error: result.error,
                    });
                  } finally {
                    setBoardSubmitting(false);
                  }
                };
                return <>
                  {activeBoardError && (
                    <div
                      className={`koi-ph-bd-error ${activeBoardError.written ? 'is-written' : 'is-unwritten'}`}
                      role="alert"
                      data-testid="phone-board-error"
                      data-written={String(activeBoardError.written)}
                    >
                      <strong>
                        {activeBoardError.written
                          ? '委托消息已写入酒馆，但 AI 生成失败'
                          : '发送失败（尚未写入酒馆消息）'}
                      </strong>
                      <p>{activeBoardError.error}</p>
                      <small>
                        {activeBoardError.written
                          ? (isRetryGeneration
                            ? '已保留当前委托与编队；再次点击将仅重试生成，不会重复插入用户消息。'
                            : '你修改了编队：酒馆末楼已有上一条未生成委托，请先核对聊天或切回原编队重试生成。')
                          : '已保留当前委托与编队，可直接点击重试。'}
                      </small>
                    </div>
                  )}
                  {selectedCommission.ruleLockNeeded && (isSelectedActive || completedSet.has(selectedCommission.id)) && selectedCommission.enemyId && Object.hasOwn(REGISTER_CASE_BY_ID, selectedCommission.enemyId) && onOpenRegister && (
                    <button
                      type="button"
                      className="koi-ph-bd-register-btn"
                      data-testid="phone-board-register-btn"
                      onClick={() => {
                        onMinimize?.();
                        onOpenRegister(selectedCommission.enemyId as RegisterCaseId);
                      }}
                    >
                      翻开《逢魔残卷》三考勘验 →
                    </button>
                  )}
                  <footer className="koi-ph-bd-foot">
                    <button
                      type="button"
                      className="koi-ph-bd-cta is-pri"
                      disabled={generating || boardSubmitting}
                      data-testid="phone-board-accept-btn"
                      onClick={() => { void handleAccept(); }}
                    >
                      {boardSubmitting
                        ? '正在派发…'
                        : isRetryGeneration
                          ? '仅重试生成'
                          : activeBoardError && !activeBoardError.written
                            ? '重试接取委托'
                            : isSelectedActive
                              ? '继续推进委托'
                              : '接取此委托'}
                    </button>
                    {selectedCommission.enemyId && (
                      <button
                        type="button"
                        className="koi-ph-bd-cta is-sec"
                        disabled={boardSubmitting}
                        data-testid="phone-board-demo-btn"
                        onClick={() => {
                          onMinimize?.();
                          onDemoCommission?.(selectedCommission, selectedParty);
                        }}
                      >
                        演练战斗 →
                      </button>
                    )}
                  </footer>
                </>;
              })()}
            </div>
          ) : (
            <div className="koi-ph-bd-list-wrap" data-testid="phone-board-list">
              <header className="koi-ph-nav">
                <button
                  type="button"
                  className="koi-ph-nav__back"
                  data-testid="phone-board-back-desktop"
                  onClick={() => setRoute('desktop')}
                >
                  ‹ 桌面
                </button>
                <div className="koi-ph-nav__center">
                  <strong>暮川委托栏</strong>
                  <span>资金 ¥{statData.世界.事务所资金.toLocaleString('zh-CN')}</span>
                </div>
                <span className="koi-ph-nav__badge">{board.items.length} 案</span>
              </header>

              <div className="koi-ph-bd-toolbar">
                <div className="koi-ph-bd-filters" role="tablist" aria-label="委托分类">
                  {BOARD_FILTERS.map(f => (
                    <button
                      key={f.id}
                      type="button"
                      className={boardFilter === f.id ? 'is-active' : ''}
                      onClick={() => setBoardFilter(f.id)}
                    >
                      {f.label}
                      <small>{boardCounts[f.id]}</small>
                    </button>
                  ))}
                </div>
                <div className="koi-ph-bd-search-row">
                  <input
                    type="search"
                    value={boardQuery}
                    placeholder="搜索案名、地点、弱点…"
                    aria-label="搜索委托"
                    onChange={e => setBoardQuery(e.target.value)}
                  />
                  <label className="koi-ph-bd-check">
                    <input type="checkbox" checked={hideDone} onChange={e => setHideDone(e.target.checked)} />
                    <span>隐结案</span>
                  </label>
                </div>
              </div>

              <div className="koi-ph-body koi-ph-bd-cards">
                {visibleBoards.length === 0 ? (
                  <div className="koi-ph-empty">当前筛选下没有匹配的委托案卷。</div>
                ) : (
                  visibleBoards.map(item => {
                    const isActive = board.activeId === item.id && !completedSet.has(item.id);
                    const isDone = completedSet.has(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`koi-ph-bd-card is-${item.category} ${isActive ? 'is-live' : ''} ${isDone ? 'is-done' : ''}`}
                        data-testid={`phone-board-item-${item.id}`}
                        onClick={() => setSelectedBoardId(item.id)}
                      >
                        <span className="koi-ph-bd-card__ghost" aria-hidden>{item.code}</span>
                        <div className="koi-ph-bd-card__head">
                          <span className={`koi-ph-tier is-${item.category}`}>{item.tier}</span>
                          {isActive && <em className="koi-ph-state-tag is-live">受托中</em>}
                          {isDone && <em className="koi-ph-state-tag is-done">已结案</em>}
                        </div>
                        <strong>{item.title}</strong>
                        <p>{item.locationLabel}</p>
                        <div className="koi-ph-bd-card__foot">
                          <span>{item.weaknesses.slice(0, 2).join(' · ')}</span>
                          <b>{item.rewardText}</b>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {route === 'chat-app' && (
        <div className="koi-ph-app" data-testid="phone-chat-app">
          {activeContact ? (
            <div className="koi-ph-chat" data-testid="phone-chat-room">
              <header className="koi-ph-nav">
                <button type="button" className="koi-ph-nav__back" onClick={() => setActiveContactId(null)}>
                  ‹ 返回
                </button>
                <div className="koi-ph-nav__center">
                  <strong>{activeContact.name}</strong>
                  <span>
                    {presentSet.has(activeContact.heroId) ? '在场同行' : statData.女主[activeContact.heroId].契约阶段}
                    {' · 好感 '}
                    {statData.女主[activeContact.heroId].好感度}
                  </span>
                </div>
                <button
                  type="button"
                  className="koi-ph-nav__pill"
                  title="把本段私聊带入主线剧情"
                  data-testid="phone-carry-story-btn"
                  onClick={() => {
                    onCarryToStory?.(buildCarryToStoryPrompt(activeContact, playerName));
                    if (connected) onMinimize?.();
                  }}
                >
                  带入主线
                </button>
              </header>

              <div ref={chatListRef} className="koi-ph-chat__msgs">
                <div className="koi-ph-chat__role-pill">
                  {statData.女主[activeContact.heroId].当前状态 || activeContact.role}
                  {lastChannel && ` · ${CHANNEL_LABEL[lastChannel]}`}
                </div>
                <ChatMessages contact={activeContact} playerName={playerName} />
                {replyPendingId === activeContact.id && (
                  <div className="koi-ph-msg is-contact">
                    <ContactAvatar contact={activeContact} size="sm" />
                    <div className="koi-ph-msg__col">
                      <div className="koi-ph-msg__bubble is-typing">对方正在输入…</div>
                    </div>
                  </div>
                )}
                {replyError?.contactId === activeContact.id && (
                  <div className="koi-ph-chat__err">
                    <span>{replyError.message}</span>
                    <button type="button" onClick={retryReply}>重试</button>
                  </div>
                )}
              </div>

              <form className="koi-ph-chat__form" onSubmit={submitChat}>
                <input
                  type="text"
                  value={chatDraft}
                  placeholder={`发消息给 ${activeContact.name}…`}
                  aria-label="输入聊天内容"
                  data-testid="phone-chat-input"
                  onChange={e => setChatDraft(e.target.value)}
                />
                <button
                  type="submit"
                  disabled={!chatDraft.trim() || replyPendingId === activeContact.id}
                  data-testid="phone-chat-send"
                >
                  {replyPendingId === activeContact.id ? '…' : '发送'}
                </button>
              </form>
            </div>
          ) : (
            <>
              <header className="koi-ph-nav">
                <button
                  type="button"
                  className="koi-ph-nav__back"
                  data-testid="phone-back-desktop"
                  onClick={() => setRoute('desktop')}
                >
                  ‹ 桌面
                </button>
                <div className="koi-ph-nav__center">
                  <strong>
                    {tab === 'contacts' ? '联系人' : tab === 'moments' ? '朋友圈' : '设置'}
                  </strong>
                  <span>
                    {tab === 'contacts'
                      ? `${data.contacts.length} 位搭档 · MVU 同步`
                      : tab === 'moments'
                        ? '暮川动态'
                        : '同步与终端'}
                  </span>
                </div>
                {tab === 'moments' ? (
                  <button
                    type="button"
                    className="koi-ph-nav__action"
                    aria-label="发布朋友圈"
                    title="发动态"
                    data-testid="phone-compose-moment-btn"
                    onClick={() => setComposeMomentOpen(v => !v)}
                  >
                    ✎
                  </button>
                ) : (
                  <span className="koi-ph-nav__spacer" aria-hidden />
                )}
              </header>

              <div className="koi-ph-body">
                {tab === 'contacts' && (
                  <div className="koi-ph-contacts" data-testid="phone-tab-contacts">
                    <div className="koi-ph-search">
                      <input
                        type="search"
                        value={searchQuery}
                        placeholder="搜索搭档姓名、身份或签名…"
                        aria-label="搜索联系人"
                        onChange={e => setSearchQuery(e.target.value)}
                      />
                    </div>

                    <div className="koi-ph-contact-list" role="list">
                      {filteredContacts.length === 0 ? (
                        <div className="koi-ph-empty">未找到匹配的搭档联系人。</div>
                      ) : (
                        filteredContacts.map(contact => {
                          const last = contact.messages[contact.messages.length - 1];
                          const isHere = presentSet.has(contact.heroId);
                          return (
                            <button
                              key={contact.id}
                              type="button"
                              className="koi-ph-contact-row"
                              data-testid={`phone-contact-${contact.name}`}
                              onClick={() => openConversation(contact)}
                            >
                              <ContactAvatar contact={contact} />
                              <div className="koi-ph-contact-row__main">
                                <div className="koi-ph-contact-row__top">
                                  <div className="koi-ph-contact-row__name">
                                    <strong>{contact.name}</strong>
                                    {isHere && <em className="koi-ph-here-pill">在场</em>}
                                  </div>
                                  <span>{last?.time ?? ''}</span>
                                </div>
                                <div className="koi-ph-contact-row__bot">
                                  <p>{resolvePlayerMacro(last?.text ?? contact.signature, playerName)}</p>
                                  {contact.unread > 0 && <em className="koi-ph-unread">{contact.unread}</em>}
                                </div>
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

                {tab === 'moments' && (
                  <div className="koi-ph-moments" data-testid="phone-tab-moments">
                    <div className="koi-ph-moments__cover">
                      <div>
                        <span className="koi-ph-moments__eyebrow">NIGHT PATROL FEED</span>
                        <strong>{playerName}的夜行圈</strong>
                      </div>
                      <span className="koi-ph-moments__me">{playerName.slice(0, 1)}</span>
                    </div>

                    {composeMomentOpen && (
                      <form className="koi-ph-moments__compose" onSubmit={submitMoment}>
                        <textarea
                          rows={2}
                          value={momentDraft}
                          placeholder="写一条老街夜巡见闻…"
                          onChange={e => setMomentDraft(e.target.value)}
                        />
                        <div className="koi-ph-moments__compose-foot">
                          <button type="button" onClick={() => setComposeMomentOpen(false)}>取消</button>
                          <button type="submit" className="is-pri" disabled={!momentDraft.trim()}>发布</button>
                        </div>
                      </form>
                    )}

                    <div className="koi-ph-moments__list">
                      {data.moments.map(post => (
                        <article key={post.id} className="koi-ph-post">
                          <div className="koi-ph-post__head">
                            <ContactAvatar
                              contact={{
                                name: post.authorName,
                                avatar: post.avatar,
                                initial: post.initial,
                                color: post.color,
                                online: false,
                              }}
                              size="sm"
                            />
                            <div className="koi-ph-post__meta">
                              <strong>{post.authorName}</strong>
                              <span>
                                {post.time}
                                {post.location ? ` · ${resolvePlayerMacro(post.location, playerName)}` : ''}
                              </span>
                            </div>
                            {post.tag && <em className="koi-ph-post__tag">{post.tag}</em>}
                          </div>
                          <p className="koi-ph-post__text">{resolvePlayerMacro(post.content, playerName)}</p>
                          <div className="koi-ph-post__actions">
                            <button
                              type="button"
                              className={post.liked ? 'is-liked' : ''}
                              onClick={() => onChange(toggleMomentLike(data, post.id))}
                            >
                              {post.liked ? '♥' : '♡'} {post.likes}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setCommentPostId(prev => (prev === post.id ? null : post.id));
                                setCommentDraft('');
                              }}
                            >
                              评论 {post.comments.length}
                            </button>
                          </div>

                          {(post.comments.length > 0 || commentPostId === post.id) && (
                            <div className="koi-ph-post__comments">
                              {post.comments.map(c => (
                                <div key={c.id} className="koi-ph-comment">
                                  <b>{resolvePlayerMacro(c.author, playerName)}：</b>
                                  <span>{resolvePlayerMacro(c.text, playerName)}</span>
                                </div>
                              ))}
                              {commentPostId === post.id && (
                                <form className="koi-ph-comment-form" onSubmit={e => submitComment(e, post.id)}>
                                  <input
                                    type="text"
                                    value={commentDraft}
                                    placeholder="写一句回复…"
                                    onChange={e => setCommentDraft(e.target.value)}
                                  />
                                  <button type="submit" disabled={!commentDraft.trim()}>发送</button>
                                </form>
                              )}
                            </div>
                          )}
                        </article>
                      ))}
                    </div>
                  </div>
                )}

                {tab === 'settings' && (
                  <div className="koi-ph-settings" data-testid="phone-tab-settings">
                    <div className="koi-ph-set-group">
                      <span className="koi-ph-set-group__title">防失忆与主线互通</span>
                      <label className="koi-ph-set-row">
                        <div>
                          <strong>向主线同步私信备忘</strong>
                          <span>
                            {digestMethod !== 'none'
                              ? '已通过深度 1 系统提示注入主线'
                              : '酒馆内自动注入 depth=1 防失忆备忘'}
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          checked={data.syncDigestToStory}
                          data-testid="phone-sync-digest-toggle"
                          onChange={e => onChange({ ...data, syncDigestToStory: e.target.checked })}
                        />
                      </label>
                      <button
                        type="button"
                        className="koi-ph-set-btn"
                        onClick={() => setDigestPreviewOpen(v => !v)}
                      >
                        <span>查看当前私信备忘</span>
                        <em>{digestPreview ? `${digestPreview.length} 字` : '暂无新私聊'}</em>
                      </button>
                      {digestPreviewOpen && (
                        <pre className="koi-ph-digest-box">
                          {digestPreview || '发一条私聊消息后，系统会自动提炼防失忆备忘并按当前会话隔离保存。'}
                        </pre>
                      )}
                    </div>

                    <div className="koi-ph-set-group">
                      <span className="koi-ph-set-group__title">AI 回复通道（{capabilities.hasChatVars ? '酒馆存档变量' : '本地演示'}）</span>
                      <div className="koi-ph-mode-seg" role="radiogroup" aria-label="回复通道">
                        {(
                          [
                            ['auto', '自动'],
                            ['host', '酒馆生成'],
                            ['api', '独立副API'],
                          ] as readonly [PhoneReplyMode, string][]
                        ).map(([modeId, label]) => (
                          <button
                            key={modeId}
                            type="button"
                            className={apiConfig.mode === modeId ? 'is-active' : ''}
                            onClick={() => onApiConfigChange({ ...apiConfig, mode: modeId })}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="koi-ph-set-btn"
                        onClick={() => setApiFormOpen(v => !v)}
                      >
                        <span>独立副 API 配置（可选）</span>
                        <em>{capabilities.hasCustomApi ? apiConfig.model : '未配置'}</em>
                      </button>
                      {apiFormOpen && (
                        <div className="koi-ph-api-form">
                          <label className="koi-ph-field">
                            <span>接口地址 Base URL</span>
                            <input
                              type="url"
                              value={apiConfig.baseUrl}
                              placeholder="https://api.openai.com/v1"
                              onChange={e => onApiConfigChange({ ...apiConfig, baseUrl: e.target.value })}
                            />
                          </label>
                          <label className="koi-ph-field">
                            <span>API Key（仅存本机浏览器，不进酒馆存档）</span>
                            <input
                              type="password"
                              value={apiConfig.apiKey}
                              placeholder="sk-..."
                              onChange={e => onApiConfigChange({ ...apiConfig, apiKey: e.target.value })}
                            />
                          </label>
                          <label className="koi-ph-field">
                            <span>模型名称 Model</span>
                            <input
                              type="text"
                              value={apiConfig.model}
                              placeholder="gpt-4o-mini / deepseek-chat"
                              onChange={e => onApiConfigChange({ ...apiConfig, model: e.target.value })}
                            />
                          </label>
                        </div>
                      )}
                    </div>

                    <div className="koi-ph-set-group">
                      <span className="koi-ph-set-group__title">交互与存储</span>
                      <label className="koi-ph-set-row">
                        <div>
                          <strong>减弱展开/收起动效</strong>
                          <span>开启后挂载 st-reduce-motion，瞬间切换</span>
                        </div>
                        <input
                          type="checkbox"
                          checked={data.reduceMotion}
                          data-testid="phone-reduce-motion-toggle"
                          onChange={e => onChange({ ...data, reduceMotion: e.target.checked })}
                        />
                      </label>
                      <button
                        type="button"
                        className="koi-ph-set-btn"
                        onClick={() => {
                          onResetPosition?.();
                          flashNotice('已重置悬浮球到默认右下角');
                        }}
                      >
                        <span>重置悬浮球位置</span>
                        <em>右下角</em>
                      </button>
                      <button
                        type="button"
                        className="koi-ph-set-btn is-danger"
                        onClick={() => {
                          onResetData?.();
                          flashNotice('已重置当前会话聊天记录');
                        }}
                      >
                        <span>重置当前会话手机记录</span>
                        <em>清空本局</em>
                      </button>
                    </div>

                    <div className="koi-ph-set-foot">
                      <span>会话作用域：{capabilities.scopeId}</span>
                      <span>聊天记录随当前酒馆存档自动隔离保存</span>
                    </div>
                  </div>
                )}
              </div>

              <nav className="koi-ph-tabs" aria-label="夜讯底部标签页">
                <button
                  type="button"
                  className={tab === 'contacts' ? 'is-active' : ''}
                  data-testid="phone-tab-btn-contacts"
                  onClick={() => setTab('contacts')}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <circle cx="9.5" cy="8.5" r="3" />
                    <path d="M4 19c.8-3.3 2.8-5 5.5-5s4.7 1.7 5.5 5" />
                    <circle cx="17" cy="9.5" r="2.2" />
                    <path d="M15.8 14.7c2 .3 3.5 1.8 4.2 4.3" />
                  </svg>
                  <span>联系人</span>
                  {unreadTotal > 0 && <i className="koi-ph-tabs__dot" aria-hidden />}
                </button>
                <button
                  type="button"
                  className={tab === 'moments' ? 'is-active' : ''}
                  data-testid="phone-tab-btn-moments"
                  onClick={() => setTab('moments')}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <circle cx="12" cy="12" r="8" />
                    <circle cx="12" cy="12" r="2.6" />
                    <path d="M12 4v5.4M12 14.6V20M4 12h5.4M14.6 12H20" opacity="0.65" />
                  </svg>
                  <span>朋友圈</span>
                </button>
                <button
                  type="button"
                  className={tab === 'settings' ? 'is-active' : ''}
                  data-testid="phone-tab-btn-settings"
                  onClick={() => setTab('settings')}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <circle cx="12" cy="12" r="3" />
                    <path d="M12 4v2M12 18v2M4 12h2M18 12h2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M17.7 6.3l-1.4 1.4M7.7 16.3l-1.4 1.4" />
                  </svg>
                  <span>设置</span>
                </button>
              </nav>
            </>
          )}
        </div>
      )}

      {notice && <div className="koi-ph-toast">{notice}</div>}

      <button
        type="button"
        className="koi-ph-homebar"
        aria-label="返回手机桌面"
        title="返回桌面"
        onClick={() => {
          if (activeContactId) setActiveContactId(null);
          else if (selectedBoardId) setSelectedBoardId(null);
          else if (route !== 'desktop') setRoute('desktop');
        }}
      >
        <span />
      </button>
    </div>
  );
}

export interface FloatingPhoneWidgetProps
  extends Omit<FloatingPhoneOrbProps, 'children' | 'badgeCount' | 'reduceMotion' | 'onResetHandler' | 'onMinimizeHandler'> {
  playerName?: string;
  statData?: StatData;
  scenePath?: string;
  connected?: boolean;
  generating?: boolean;
  completedIds?: readonly string[];
  onDispatchCommission?: (
    item: CommissionItem,
    party: readonly HeroId[],
    active: boolean,
    options?: CommissionDispatchOptions,
  ) => Promise<CommissionDispatchResult> | CommissionDispatchResult | void;
  onDemoCommission?: (item: CommissionItem, party: readonly HeroId[]) => void;
  onOpenRegister?: (caseId: RegisterCaseId) => void;
  onCarryToStory?: (prompt: string) => void;
}

/**
 * 开箱即用的悬浮小手机组合件：
 * 托管按会话隔离的聊天变量存储、depth=1 防失忆备忘注入、独立副 API 配置与手机内委托栏。
 */
export default function FloatingPhoneWidget({
  playerName,
  statData = DEFAULT_STAT_DATA,
  scenePath,
  connected = false,
  generating = false,
  completedIds = [],
  onDispatchCommission,
  onDemoCommission,
  onOpenRegister,
  onCarryToStory,
  ...orbProps
}: FloatingPhoneWidgetProps) {
  const scopeId = getChatScopeId();
  const [data, setData] = useState<PhoneDataState>(() => loadScopedPhoneData(scopeId).state);
  const [apiConfig, setApiConfig] = useState<PhoneApiConfig>(() => loadPhoneApiConfig());
  const [digestMethod, setDigestMethod] = useState<'injectPrompts' | 'extensionPrompt' | 'none'>('none');
  const [selectedBoardId, setSelectedBoardId] = useState<string | null>(null);
  const [partyById, setPartyById] = useState<Record<string, HeroId[]>>({});
  const [boardRetry, setBoardRetry] = useState<CommissionRetryState | null>(null);
  const resetPosRef = useRef<() => void>(() => {});
  const minimizeRef = useRef<() => void>(() => {});

  // 切换酒馆聊天存档时自动切换到对应作用域记录，防止串档失忆与跨聊天误重试
  useEffect(() => {
    setData(loadScopedPhoneData(scopeId).state);
    setBoardRetry(null);
  }, [scopeId]);

  // 每次聊天记录或主线状态更新时自动刷新 depth=1 防失忆备忘
  useEffect(() => {
    const res = syncPhoneDigestToHost(data, statData, { playerName });
    setDigestMethod(res.method);
  }, [data, playerName, statData]);

  const updateData = useCallback(
    (next: PhoneDataState) => {
      setData(next);
      saveScopedPhoneData(next, scopeId);
    },
    [scopeId],
  );

  const updateApiConfig = useCallback((next: PhoneApiConfig) => {
    setApiConfig(next);
    savePhoneApiConfig(next);
  }, []);

  const handleResetData = useCallback(() => {
    const fresh = clearScopedPhoneData(scopeId);
    setData(fresh);
  }, [scopeId]);

  return (
    <FloatingPhoneOrb
      {...orbProps}
      badgeCount={getTotalUnreadCount(data)}
      reduceMotion={data.reduceMotion}
      onResetHandler={fn => {
        resetPosRef.current = fn;
      }}
      onMinimizeHandler={fn => {
        minimizeRef.current = fn;
      }}
    >
      <PhoneDesktop
        data={data}
        statData={statData}
        scenePath={scenePath}
        apiConfig={apiConfig}
        connected={connected}
        generating={generating}
        completedIds={completedIds}
        digestMethod={digestMethod}
        onChange={updateData}
        onApiConfigChange={updateApiConfig}
        onResetPosition={() => resetPosRef.current()}
        onResetData={handleResetData}
        onMinimize={() => minimizeRef.current()}
        onDispatchCommission={onDispatchCommission}
        onDemoCommission={onDemoCommission}
        onOpenRegister={onOpenRegister}
        onCarryToStory={onCarryToStory}
        playerName={playerName}
        boardSelection={{
          selectedBoardId,
          setSelectedBoardId,
          partyById,
          setPartyById,
          boardRetry,
          setBoardRetry,
        }}
      />
    </FloatingPhoneOrb>
  );
}
