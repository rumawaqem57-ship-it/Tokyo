interface Props {
  options: string[];
  onPick: (text: string) => void;
}

/**
 * 现代构成主义斜切编号选项栏：
 * 浮于对话框上方右侧/居中区域，不挤压对话正文，触控高度 ≥ 46px。
 */
export default function ChoiceBar({ options, onPick }: Props) {
  if (options.length === 0) return null;

  return (
    <div className="koi-choices" role="group" aria-label="剧情选项">
      {options.map((text, i) => (
        <button
          key={`${i}-${text.slice(0, 8)}`}
          type="button"
          className="koi-choice"
          style={{ animationDelay: `${i * 45}ms` }}
          onClick={event => {
            event.stopPropagation();
            onPick(text);
          }}
        >
          <span className="koi-choice__no">{String(i + 1).padStart(2, '0')}</span>
          <span className="koi-choice__text">{text}</span>
        </button>
      ))}
    </div>
  );
}
