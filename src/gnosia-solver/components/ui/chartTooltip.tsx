import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { type Role, ROLE_DEFINITIONS } from "../../types.ts";
import type { Slice } from "../../utils/slices.ts";
import { formatPercent } from "../../utils/labels.ts";

type Hovered = Slice & { readonly x: number; readonly y: number };

/** グラフの、マウスを乗せたところの役職と確率を、カーソルの右下に出す */
export function useChartTooltip(): {
  readonly hoveredRole: Role | undefined;
  readonly onMove: (slice: Slice) => (e: MouseEvent) => void;
  readonly onLeave: () => void;
  readonly tooltip: JSX.Element | null;
} {
  const [hovered, setHovered] = useState<Hovered | undefined>(undefined);
  return {
    hoveredRole: hovered?.role,
    onMove: (slice) => (e) =>
      setHovered({ ...slice, x: e.clientX, y: e.clientY }),
    onLeave: () => setHovered(undefined),
    tooltip: hovered
      ? (
        <span
          className="chart-tooltip"
          aria-hidden="true"
          // 右の端では、はみ出さないように左へ出す
          style={hovered.x > innerWidth - 160
            ? {
              right: `${innerWidth - hovered.x + 12}px`,
              top: `${hovered.y + 14}px`,
            }
            : { left: `${hovered.x + 14}px`, top: `${hovered.y + 14}px` }}
        >
          <i style={{ background: ROLE_DEFINITIONS[hovered.role].color }} />
          {ROLE_DEFINITIONS[hovered.role].name}
          <b>{formatPercent(hovered.probability)}</b>
        </span>
      )
      : null,
  };
}
