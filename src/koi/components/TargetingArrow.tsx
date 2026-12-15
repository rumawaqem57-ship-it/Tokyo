import { useId } from 'react';

interface Props {
  anchorX: number;
  anchorY: number;
  x: number;
  y: number;
  locked: boolean;
  strike?: boolean;
}

export default function TargetingArrow({ anchorX, anchorY, x, y, locked, strike = false }: Props) {
  const head = useId();
  const lift = Math.max(22, Math.min(135, Math.hypot(x - anchorX, y - anchorY) * .53));
  const path = `M ${anchorX} ${anchorY} C ${anchorX} ${anchorY - lift}, ${x} ${y + lift * .5}, ${x} ${y}`;

  return (
    <svg className="koi-targeting-arrow" data-locked={locked} data-strike={strike} aria-hidden="true">
      <defs>
        <marker id={head} viewBox="0 0 12 12" refX="11" refY="6" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M 0 0 L 12 6 L 0 12 L 3 6 Z" fill="currentColor" />
        </marker>
      </defs>
      <path d={path} fill="none" stroke="currentColor" strokeWidth="8" strokeOpacity=".16" />
      <path d={path} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" pathLength={100}
        strokeDasharray={locked ? undefined : '2 3'} markerEnd={`url(#${head})`} />
    </svg>
  );
}
