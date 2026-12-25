import { type Role, ROLE_DEFINITIONS } from "../types.ts";
import { formatPercent } from "../utils/labels.ts";
import type { Slice } from "../utils/slices.ts";
import { useChartTooltip } from "./ui/chartTooltip.tsx";

/** 役職が決まったとき、真ん中に出す短い名前 */
const CENTER_LABELS: Readonly<Record<Role, string>> = {
  ENGINEER: "真エ",
  DOCTOR: "真ド",
  GUARD_DUTY: "留守",
  GUARDIAN_ANGEL: "守護",
  CREW: "乗員",
  GNOSIA: "グノ",
  AC_FOLLOWER: "AC",
  BUG: "バグ",
};

const SIZE = 60;
const CENTER = SIZE / 2;
const OUTER = 30;
const INNER = 20;
/** 円の 1 周を 1 としたときの、となりとのすき間 */
const GAP = 0.008;

const point = (radius: number, turn: number): string => {
  // 12 時から時計回り
  const angle = (turn - 0.25) * 2 * Math.PI;
  return `${(CENTER + radius * Math.cos(angle)).toFixed(2)} ${
    (CENTER + radius * Math.sin(angle)).toFixed(2)
  }`;
};

function arcPath(start: number, end: number): string {
  const large = end - start > 0.5 ? 1 : 0;
  return `M${point(OUTER, start)} A${OUTER} ${OUTER} 0 ${large} 1 ${
    point(OUTER, end)
  } L${point(INNER, end)} A${INNER} ${INNER} 0 ${large} 0 ${
    point(INNER, start)
  }Z`;
}

type RoleDonutProps = {
  readonly slices: ReadonlyArray<Slice>;
  readonly definiteRole: Role | undefined;
  readonly enemyProbability: number | undefined;
};

/** 役職の確率の円グラフ。12 時から時計回りに、敵が先に並ぶ */
export function RoleDonut(
  { slices, definiteRole, enemyProbability }: RoleDonutProps,
) {
  const { hoveredRole, onMove, onLeave, tooltip } = useChartTooltip();
  const main = definiteRole
    ? CENTER_LABELS[definiteRole]
    : enemyProbability === undefined
    ? "-"
    : formatPercent(enemyProbability);

  let turn = 0;
  const arcs = slices.map((slice) => {
    const start = turn;
    turn += slice.probability;
    return { slice, start, end: turn };
  });

  return (
    <div className="donut" onMouseLeave={onLeave}>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
        <circle
          cx={CENTER}
          cy={CENTER}
          r={(OUTER + INNER) / 2}
          stroke-width={OUTER - INNER}
          className="donut-track"
        />
        {arcs.map(({ slice, start, end }) => {
          const color = ROLE_DEFINITIONS[slice.role].color;
          const className = `donut-slice ${
            hoveredRole === slice.role ? "is-hovered" : ""
          }`;
          return slice.probability > 1 - 1e-6
            ? (
              <circle
                key={slice.role}
                cx={CENTER}
                cy={CENTER}
                r={(OUTER + INNER) / 2}
                fill="none"
                stroke={color}
                stroke-width={OUTER - INNER}
                className={className}
                onMouseMove={onMove(slice)}
              />
            )
            : (
              <path
                key={slice.role}
                d={arcPath(start, Math.max(end - GAP, start + GAP / 2))}
                fill={color}
                className={className}
                onMouseMove={onMove(slice)}
              />
            );
        })}
        <text
          x={CENTER}
          y={CENTER - 0.5}
          className="donut-main"
          font-size={main.length >= 4 ? 8 : 12}
        >
          {main}
        </text>
        <text x={CENTER} y={CENTER + 9.5} className="donut-sub">
          {definiteRole ? "確定" : "敵"}
        </text>
      </svg>
      {tooltip}
    </div>
  );
}
