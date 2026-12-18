import { useEffect, useRef, useState } from 'react';
import { COMBAT_RULES as RULES, UNLOCK_CATALOG } from '../battle/combat-engine.generated.mjs';
import { readEngraving } from '../battle/skillDeck';
import type { StatData } from '../game/mvuState';
import { HERO_IDS } from '../playback/characters';

interface Props {
  statData: StatData;
  status: 'host' | 'pending' | 'demo';
  onClose: () => void;
}

export default function HunterHudModal({ statData, status, onClose }: Props) {
  const closeBtn = useRef<HTMLButtonElement>(null);
  const [catalog, setCatalog] = useState(false);
  const { 世界: world, 守境者: hunter, 女主: heroines } = statData;
  const quest = world.当前委托;
  const loot = Object.entries(hunter.战利品与灵材);

  useEffect(() => {
    const previousFocus = document.activeElement;
    closeBtn.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, [onClose]);

  return (
    <div
      className="koi-modal koi-hunter-modal"
      onClick={event => {
        event.stopPropagation();
        onClose();
      }}
    >
      <section
        className="koi-panel koi-hunter"
        role="dialog"
        aria-modal="true"
        aria-labelledby="koi-hunter-title"
        onClick={event => event.stopPropagation()}
      >
        <header className="koi-panel__head">
          <div className="koi-panel__title">
            <h2 id="koi-hunter-title">守境手帐</h2>
            {status !== 'host' && <span>{status === 'demo' ? '本地演练' : '变量待同步 · 显示初值'}</span>}
          </div>
          <button ref={closeBtn} type="button" className="koi-panel__close" aria-label="关闭守境手帐" onClick={onClose}>×</button>
        </header>
        <nav className="koi-hunter__sections" aria-label="手帐章节">
          <button type="button" aria-pressed={!catalog} onClick={() => setCatalog(false)}>委托与契约</button>
          <button type="button" aria-pressed={catalog} onClick={() => setCatalog(true)}>解锁图鉴</button>
        </nav>
        {catalog ? <UnlockCatalog /> : <div className="koi-hunter__body">
          <div className="koi-hunter__readouts">
            <span>体力 <b>{hunter.体力} / {RULES.maxHp}</b></span>
            <span>灵力 <b>{hunter.灵力} / {RULES.maxMp}</b></span>
            <span>事务所资金 <b>{world.事务所资金.toLocaleString('zh-CN')}</b></span>
          </div>
          <section>
            <h3>当前委托</h3>
            <b>{quest.名称}</b>
            <div className="koi-hunter__quest-tags">
              <span className="koi-combat-tag">{quest.怪异阶级}</span><span className="koi-combat-tag">规则锁 {quest.规则锁状态}</span>
            </div>
            <p>{world.当前时间} · {world.当前地点}</p>
            <p>{quest.表层要求}</p>
            <p>{quest.核心规则与弱点}</p>
            <p>进度 · {quest.进度.replaceAll('<user>', '守境者')}</p>
          </section>
          <section>
            <h3>守境武装</h3>
            <p>{hunter.守境武装}</p>
            <p>刻铭遗物 · {readEngraving(hunter.守境武装) ?? '空置'}（1 格）</p>
            <p>{hunter.血脉共鸣}</p>
          </section>
          <section>
            <h3>战利品与灵材</h3>
            {loot.length ? <ul>{loot.map(([name, item]) => <li key={name}>
              <b>{name} ×{item.数量}</b><span>{item.类型} · {item.用途}</span>
            </li>)}</ul> : <p>暂无战利品或灵材</p>}
          </section>
          <section>
            <h3>搭档契约</h3>
            <ul>{HERO_IDS.map(id => {
              const hero = heroines[id];
              return <li key={id}><b>{id} · {hero.契约阶段}</b>
                <span>好感 {hero.好感度} · 侵蚀 {hero.侵蚀度} · 激情 {hero.激情}/{RULES.maxPassion}</span>
              </li>;
            })}</ul>
          </section>
        </div>}
      </section>
    </div>
  );
}

function UnlockCatalog() {
  return <div className="koi-hunter__body koi-hunter__catalog">
    <section>
      <h3>变体技能</h3>
      <ul>{UNLOCK_CATALOG.variantCards.map(card => <li key={card.cardId}>
        <b>{card.name}</b><span>{card.heroId} · {card.unlockCondition}</span>
        <p>{card.shortLines.join(' / ')}</p>
      </li>)}</ul>
    </section>
    <section>
      <h3>战术刻铭</h3>
      <ul>{UNLOCK_CATALOG.engravings.map(item => <li key={item.name}>
        <b>{item.name}</b><span>{item.unlockCondition}</span>
        <p>{item.description}</p>
      </li>)}</ul>
    </section>
    <section>
      <h3>搭档协力</h3>
      <ul>{UNLOCK_CATALOG.duoSynergies.map(combo => {
        const { name, party, block, frost, damage, heal, mp, cleanse } = combo;
        const effects = [
          block && `格挡 +${block}`, frost && `寒霜 +${frost}`, damage && `追加 ${damage} 伤`,
          heal && `回体 ${heal}`, mp && `回灵 ${mp}`, cleanse && `${cleanse.heroId}降蚀 ${cleanse.amount}`,
        ].filter(Boolean);
        return <li key={name}><b>{name}</b><span>{party.join(' · ')}</span>
          <p>{effects.join(' · ')}</p>
        </li>;
      })}</ul>
    </section>
  </div>;
}
