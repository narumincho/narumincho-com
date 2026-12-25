import type { PlayerStatus } from "../../types.ts";
import { StatusIcon } from "./StatusIcon.tsx";
import { t } from "../../i18n.ts";

type PlayerTilesProps = {
  readonly label: string;
  readonly players: ReadonlyArray<
    { readonly id: string; readonly name: string }
  >;
  readonly statuses?: Readonly<Record<string, PlayerStatus>> | undefined;
  readonly selected?: ReadonlyArray<string> | undefined;
  /** これ以上は選べないとき、選んでいない人を押せなくする */
  readonly full?: boolean | undefined;
  readonly empty?: string | undefined;
  readonly onSelect: (playerId: string) => void;
};

/** 人を選ぶボタンの並び */
export function PlayerTiles({
  label,
  players,
  statuses = {},
  selected = [],
  full = false,
  empty = t(
    "選べる人がいません",
    "No one can be chosen",
    "Neniu estas elektebla",
  ),
  onSelect,
}: PlayerTilesProps) {
  if (players.length === 0) return <p className="notice">{empty}</p>;
  return (
    <div className="tiles" role="group" aria-label={label}>
      {players.map((p) => {
        const isSelected = selected.includes(p.id);
        return (
          <button
            key={p.id}
            type="button"
            className="tile"
            aria-pressed={isSelected}
            disabled={full && !isSelected}
            onClick={() => onSelect(p.id)}
          >
            {p.name}
            <StatusIcon status={statuses[p.id] ?? "ALIVE"} />
          </button>
        );
      })}
    </div>
  );
}
