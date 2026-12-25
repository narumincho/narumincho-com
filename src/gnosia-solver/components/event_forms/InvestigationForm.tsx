import { useState } from "preact/hooks";
import { reportersOf } from "../../state/actions.ts";
import type { InvestigationEvent, ReportJudgement } from "../../types.ts";
import {
  type FormProps,
  including,
  PlayerSelect,
  type ReportTarget,
  ReportTiles,
  SaveButton,
} from "./common.tsx";

/** エンジニアの調査の報告 */
export function InvestigationForm(
  { editing, context, initial, onSubmit }: FormProps<InvestigationEvent>,
) {
  const { settings: { players }, events, currentDay, statuses } = context;
  const candidates = reportersOf("ENGINEER", context);
  const [reporterId, setReporterId] = useState(
    editing?.investigatorId ?? initial.playerId ?? candidates[0]?.id ?? "",
  );
  const [selected, setSelected] = useState<
    { readonly targetId: string; readonly result: ReportJudgement } | undefined
  >(editing && { targetId: editing.targetId, result: editing.result });

  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? id;
  const others = events.filter((ev): ev is InvestigationEvent =>
    ev.type === "INVESTIGATION" && ev.investigatorId === reporterId &&
    ev.id !== editing?.id
  );
  const known = new Set(others.map((ev) => ev.targetId));
  const sameDay = others.find((ev) => ev.day === currentDay);
  // 調べた夜に消えた人の報告もありえる
  const lastNight = new Set(
    events.flatMap((ev) =>
      ev.day !== currentDay - 1
        ? []
        : ev.type === "DISAPPEARANCE"
        ? ev.disappearedPlayerIds
        : ev.type === "ATTACK"
        ? [ev.attackedPlayerId]
        : []
    ),
  );
  const targets = players.flatMap((player): ReadonlyArray<ReportTarget> => {
    const status = statuses[player.id] ?? "ALIVE";
    if (player.id === reporterId || known.has(player.id)) return [];
    if (status === "ALIVE") return [{ player, status }];
    return lastNight.has(player.id)
      ? [{ player, status, note: "昨夜に消滅" }]
      : [];
  });

  const submit = (targetId: string, result: ReportJudgement) =>
    onSubmit({
      type: "INVESTIGATION",
      investigatorId: reporterId,
      targetId,
      result,
    });

  return (
    <>
      <PlayerSelect
        label="報告したエンジニア"
        players={including(candidates, players, reporterId)}
        value={reporterId}
        onChange={setReporterId}
      />
      {sameDay && (
        <p className="note note-warning" role="alert">
          {nameOf(reporterId)}は、この日にもう{nameOf(
            sameDay.targetId,
          )}の調査を報告しています。1晩に調べられるのは1人だけです。
        </p>
      )}
      <p className="form-lead">調べた人の、結果のほうを押してください</p>
      {targets.length === 0
        ? <p className="notice">調べられる人がいません</p>
        : (
          <ReportTiles
            targets={targets}
            selected={selected}
            onReport={(targetId, result) =>
              editing
                ? setSelected({ targetId, result })
                : submit(targetId, result)}
          />
        )}
      <SaveButton
        show={editing !== undefined}
        disabled={!selected || selected.targetId === reporterId}
        onSave={() => selected && submit(selected.targetId, selected.result)}
      />
    </>
  );
}
