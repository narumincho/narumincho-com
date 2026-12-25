import { Ghost, Snowflake } from "lucide-preact";
import type { PlayerStatus } from "../../types.ts";
import { statusLabel } from "../../utils/labels.ts";

/** 冷凍・消滅の印。生きている人には何も出さない */
export function StatusIcon(
  { status, withLabel = false }: {
    readonly status: PlayerStatus;
    readonly withLabel?: boolean | undefined;
  },
) {
  if (status === "ALIVE") return null;
  const Icon = status === "FROZEN" ? Snowflake : Ghost;
  const label = statusLabel(status);
  return (
    <span
      className={`status status-${status.toLowerCase()}`}
      title={label}
      {...(withLabel ? {} : { role: "img", "aria-label": label })}
    >
      <Icon size={13} aria-hidden="true" />
      {withLabel && label}
    </span>
  );
}
