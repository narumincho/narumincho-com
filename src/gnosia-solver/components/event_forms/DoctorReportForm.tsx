import { useState } from "preact/hooks";
import { reportersOf } from "../../state/actions.ts";
import type { DoctorReportEvent, ReportJudgement } from "../../types.ts";
import {
  type FormProps,
  including,
  PlayerSelect,
  ReportTiles,
  SaveButton,
} from "./common.tsx";
import { t } from "../../i18n.ts";

/** ドクターの診察の報告 */
export function DoctorReportForm(
  { editing, context, initial, onSubmit }: FormProps<DoctorReportEvent>,
) {
  const { settings: { players }, events, currentDay, statuses } = context;
  const candidates = reportersOf("DOCTOR", context);
  const [reporterId, setReporterId] = useState(
    editing?.reporterId ?? initial.playerId ?? candidates[0]?.id ?? "",
  );
  const [selected, setSelected] = useState<
    { readonly targetId: string; readonly result: ReportJudgement } | undefined
  >(editing && { targetId: editing.targetId, result: editing.result });

  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? id;
  const others = events.filter((ev): ev is DoctorReportEvent =>
    ev.type === "DOCTOR_REPORT" && ev.reporterId === reporterId &&
    ev.id !== editing?.id
  );
  const known: ReadonlySet<string> = new Set(others.map((ev) => ev.targetId));
  const sameDay = others.find((ev) => ev.day === currentDay);
  // 新しく冷凍された人から並べる。ふつうは、いちばん上の人の報告になる
  const votes = events.flatMap((ev) =>
    ev.type === "VOTE" ? [ev.frozenPlayerId] : []
  );
  const targets = players
    .filter((p) => statuses[p.id] === "FROZEN")
    .toSorted((a, b) => votes.lastIndexOf(b.id) - votes.lastIndexOf(a.id))
    .map((player, i) => ({
      player,
      status: "FROZEN" as const,
      note: known.has(player.id)
        ? t("報告ずみ", "Already reported", "Jam raportita")
        : i === 0
        ? t("いちばん新しい冷凍", "Most recent cold sleep", "Laste frostigita")
        : undefined,
    }));

  const submit = (targetId: string, result: ReportJudgement) =>
    onSubmit({ type: "DOCTOR_REPORT", reporterId, targetId, result });

  return (
    <>
      <PlayerSelect
        label={t(
          "報告したドクター",
          "Doctor who reported",
          "Raportinta Doktoro",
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
            }の診察を報告しています。1日に診察できるのは1人だけです。`,
            `${nameOf(reporterId)} has already reported on ${
              nameOf(sameDay.targetId)
            } this day. Only one person can be examined per day.`,
            `${nameOf(reporterId)} jam raportis pri ${
              nameOf(sameDay.targetId)
            } en ĉi tiu tago. Oni povas ekzameni nur unu personon tage.`,
          )}
        </p>
      )}
      <p className="form-lead">
        {t(
          "診察した人の、結果のほうを押してください",
          "Press the result next to the person examined",
          "Premu la rezulton apud la ekzamenita persono",
        )}
      </p>
      {targets.length === 0
        ? (
          <p className="notice">
            {t(
              "まだだれも冷凍されていません",
              "No one is in cold sleep yet",
              "Ankoraŭ neniu estas frostigita",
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
        disabled={!selected}
        onSave={() => selected && submit(selected.targetId, selected.result)}
      />
    </>
  );
}
