import type { ComponentChildren } from "preact";
import type { AddContext, AddOptions } from "../../state/actions.ts";
import type { NewGameEvent, ReportJudgement } from "../../types.ts";
import { judgementLabel } from "../../utils/labels.ts";
import { StatusIcon } from "../ui/StatusIcon.tsx";
import { t } from "../../i18n.ts";

export type FormProps<E> = {
  /** 直すイベント。新しく記録するときは undefined */
  readonly editing: E | undefined;
  /** 記録する時点の状況。直すときは、そのイベントが起きる直前 */
  readonly context: AddContext;
  readonly initial: AddOptions;
  readonly onSubmit: (event: NewGameEvent) => void;
};

type Player = { readonly id: string; readonly name: string };

export function alivePlayers(
  { settings, statuses }: AddContext,
): ReadonlyArray<Player> {
  return settings.players.filter((p) =>
    (statuses[p.id] ?? "ALIVE") === "ALIVE"
  );
}

/** 選んでいた人が候補にいなければ加える */
export function including(
  candidates: ReadonlyArray<Player>,
  all: ReadonlyArray<Player>,
  id: string,
): ReadonlyArray<Player> {
  return candidates.some((p) => p.id === id)
    ? candidates
    : all.filter((p) => p.id === id || candidates.includes(p));
}

/** 直すときだけ出す、保存のボタン。新しく記録するときは、人を押したらすぐに決まる */
export function SaveButton(
  {
    show,
    disabled = false,
    onSave,
    children = t("保存する", "Save", "Konservi"),
  }: {
    readonly show: boolean;
    readonly disabled?: boolean | undefined;
    readonly onSave: () => void;
    readonly children?: ComponentChildren;
  },
) {
  if (!show) return null;
  return (
    <div className="form-foot">
      <button
        type="button"
        className="btn btn-primary"
        disabled={disabled}
        onClick={onSave}
      >
        {children}
      </button>
    </div>
  );
}

/** 人を 1 人選ぶ欄 */
export function PlayerSelect({ label, players, value, onChange }: {
  readonly label: string;
  readonly players: ReadonlyArray<Player>;
  readonly value: string;
  readonly onChange: (playerId: string) => void;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {players.length > 1
        ? (
          <select
            value={value}
            onChange={(e) => onChange(e.currentTarget.value)}
          >
            {players.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        )
        : <b>{players[0]?.name}</b>}
    </label>
  );
}

export type ReportTarget = {
  readonly player: Player;
  readonly status: AddContext["statuses"][string];
  readonly note?: string | undefined;
};

/** 人ごとに、人間とグノーシアのボタンを並べる */
export function ReportTiles({ targets, selected, onReport }: {
  readonly targets: ReadonlyArray<ReportTarget>;
  readonly selected:
    | { readonly targetId: string; readonly result: ReportJudgement }
    | undefined;
  readonly onReport: (targetId: string, result: ReportJudgement) => void;
}) {
  return (
    <ul className="reports">
      {targets.map(({ player, status, note }) => (
        <li key={player.id}>
          <span className="player-name">
            {player.name}
            <StatusIcon status={status} />
            {note && <small>{note}</small>}
          </span>
          {(["HUMAN", "GNOSIA"] as const).map((result) => (
            <button
              key={result}
              type="button"
              className={`judge judge-${result.toLowerCase()}`}
              aria-pressed={selected?.targetId === player.id &&
                selected.result === result}
              onClick={() => onReport(player.id, result)}
            >
              {judgementLabel(result)}
            </button>
          ))}
        </li>
      ))}
    </ul>
  );
}
