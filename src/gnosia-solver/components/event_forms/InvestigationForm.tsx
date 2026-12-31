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
import { t } from "../../i18n.ts";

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
  const known: ReadonlySet<string> = new Set(others.map((ev) => ev.targetId));
  const sameDay = others.find((ev) => ev.day === currentDay);
  // 調べた夜に消えた人の報告もありえる
  const lastNight: ReadonlySet<string> = new Set(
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
      ? [{
        player,
        status,
        note: t("昨夜に消滅", "Disappeared last night", "Malaperis lastnokte"),
      }]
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
        label={t(
          "報告したエンジニア",
          "Engineer who reported",
          "Raportinta Inĝeniero",
        )}
        players={including(candidates, players, reporterId)}
        value={reporterId}
        onChange={setReporterId}
      />
      {sameDay && (
        <p className="note note-warning" role="alert">
          {t(
            `${nameOf(reporterId)}は、この日にもう${
              nameOf(sameDay.targetId)
            }の調査を報告しています。1晩に調べられるのは1人だけです。`,
            `${nameOf(reporterId)} has already reported on ${
              nameOf(sameDay.targetId)
            } this day. Only one person can be investigated per night.`,
            `${nameOf(reporterId)} jam raportis pri ${
              nameOf(sameDay.targetId)
            } en ĉi tiu tago. Oni povas esplori nur unu personon nokte.`,
          )}
        </p>
      )}
      <p className="form-lead">
        {t(
          "調べた人の、結果のほうを押してください",
          "Press the result next to the person investigated",
          "Premu la rezulton apud la esplorita persono",
        )}
      </p>
      {targets.length === 0
        ? (
          <p className="notice">
            {t(
              "調べられる人がいません",
              "No one can be investigated",
              "Neniu estas esplorebla",
            )}
          </p>
        )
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
