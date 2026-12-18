import type { ScriptLine } from '../script/types';
import type { TacticalResult } from './SkillCardBar';
import { resolvePlayerMacro } from '../playerName';

interface Props {
  turn?: number;
  lines: ScriptLine[];
  playerName: string;
  result: TacticalResult | null;
}

function headline(line: ScriptLine, name: string) {
  const who = line.speaker === '<user>' ? name : (line.speaker ? resolvePlayerMacro(line.speaker, name) : line.speaker);
  return (who ? who + ' · ' : '') + resolvePlayerMacro(line.text, name);
}

export default function CombatTopBar({ turn, lines, playerName, result }: Props) {
  const recent = [...lines].reverse().find(line => line.type === 'dialog') ?? lines.at(-1);

  return (
    <div className="koi-combat-top" onClick={event => event.stopPropagation()}>
      <span className="koi-combat-top__round">{turn ? `第 ${turn} 轮` : '战斗中'}</span>
      <details className="koi-combat-story">
        <summary>
          <b>本楼最新台词</b>
          <span>{result?.summary || (recent ? headline(recent, playerName) : '本楼暂无台词')}</span>
          <i aria-hidden>⌄</i>
        </summary>
        <div className="koi-combat-story__body">
          {result && <><p>{result.summary}</p><pre>{result.details}</pre></>}
          {lines.map((line, index) => <p key={index}>{headline(line, playerName)}</p>)}
        </div>
      </details>
    </div>
  );
}
