import { ROLE_DEFINITIONS } from "../types.ts";
import type { Slice } from "../utils/slices.ts";
import { useChartTooltip } from "./ui/chartTooltip.tsx";

/** 役職の確率の帯グラフ。左から、敵が先に並ぶ */
export function RoleBar({ slices }: { readonly slices: ReadonlyArray<Slice> }) {
  const { onMove, onLeave, tooltip } = useChartTooltip();
  return (
    <span className="role-bar" aria-hidden="true" onMouseLeave={onLeave}>
      {slices.map((slice) => (
        <i
          key={slice.role}
          style={{
            flexGrow: slice.probability,
            background: ROLE_DEFINITIONS[slice.role].color,
          }}
          onMouseMove={onMove(slice)}
        />
      ))}
      {tooltip}
    </span>
  );
}
