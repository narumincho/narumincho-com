import type { ComponentChildren } from "preact";
import { Eye, Lightbulb } from "lucide-preact";
import {
  type ClaimedRole,
  type NewGameEvent,
  ROLE_DEFINITIONS,
} from "../types.ts";
import type { GameStore } from "../state/store.ts";
import type { AddOptions, Tone } from "../state/actions.ts";
import { type Conclusion, getConclusion } from "../solver/explain.ts";
import { conclusionLabel, formatPercent } from "../utils/labels.ts";
import { roleSlices } from "../utils/slices.ts";
import { RoleBar } from "./RoleBar.tsx";
import { ClaimChip, toneStyle } from "./ui/Chip.tsx";
import { Modal } from "./ui/Modal.tsx";
import { StatusIcon } from "./ui/StatusIcon.tsx";

type PlayerSheetProps = {
  readonly store: GameStore;
  readonly playerId: string | undefined;
  readonly onClose: () => void;
  /** その場で記録する */
  readonly onRecord: (event: NewGameEvent, message: string) => void;
  /** もう 1 人や結果を選ぶ画面を開く */
  readonly onOpenForm: (options: AddOptions) => void;
  readonly onExplain: (playerId: string, conclusion: Conclusion) => void;
};

/** 1 人をくわしく見る窓。その人に起きたことを、ここから記録できる */
export function PlayerSheet({
  store,
  playerId,
  onClose,
  onRecord,
  onOpenForm,
  onExplain,
}: PlayerSheetProps) {
  const { settings, claimedRoles, statuses, solverResult, session, events } =
    store;
  const player = settings.players.find((p) => p.id === playerId);
  if (!player) {
    return <Modal open={false} onClose={onClose} title="">{null}</Modal>;
  }

  const { id, name } = player;
  const { roles } = settings;
  const status = statuses[id] ?? "ALIVE";
  const claims = claimedRoles[id] ?? [];
  const isMe = id === "player";
  const isPerspective = session.perspective.id === id;
  const conclusion = getConclusion(solverResult, id);
  const enemy = solverResult.enemyProbabilities[id];
  const slices = roleSlices(solverResult.roleProbabilities[id]);
  const lies = events.flatMap((ev) =>
    ev.type === "DEFINITE_LIE" && ev.targetId === id
      ? [
        !ev.witnessId || ev.witnessId === "player"
          ? "自分が嘘を見抜いた"
          : `${
            settings.players.find((p) => p.id === ev.witnessId)?.name ??
              ev.witnessId
          }が嘘だと教えてくれた`,
      ]
      : []
  );
  const reports = (role: "ENGINEER" | "DOCTOR") =>
    claims.includes(role) || (isMe && session.myRole === role);

  const action = (tone: Tone, label: ComponentChildren, run: () => void) => (
    <button
      type="button"
      className="action"
      style={toneStyle(tone)}
      onClick={run}
    >
      {label}
    </button>
  );
  const claim = (role: ClaimedRole) =>
    action(
      role,
      `${ROLE_DEFINITIONS[role].name}CO`,
      () =>
        role === "GUARD_DUTY"
          ? onOpenForm({ type: "CO", claimedRole: role, playerId: id })
          : onRecord(
            { type: "CO", playerId: id, claimedRole: role },
            `${name}の${ROLE_DEFINITIONS[role].name}COを記録しました`,
          ),
    );

  return (
    <Modal
      open
      onClose={onClose}
      title={
        <span className="player-name">
          {name}
          {claims.map((role) => <ClaimChip key={role} role={role} />)}
          <StatusIcon status={status} withLabel />
        </span>
      }
    >
      <div className="sheet-head">
        <p className="sheet-value">
          {conclusion
            ? <b>{conclusionLabel(conclusion)}</b>
            : enemy === undefined
            ? "計算できません"
            : (
              <>
                敵の確率 <b>{formatPercent(enemy)}</b>
              </>
            )}
        </p>
        {conclusion && !isPerspective && (
          <button
            type="button"
            className="btn btn-small"
            onClick={() => onExplain(id, conclusion)}
          >
            <Lightbulb size={15} />
            根拠を見る
          </button>
        )}
        <button
          type="button"
          className="btn btn-small"
          onClick={() => {
            store.lookAs(isPerspective ? "objective" : id);
            onClose();
          }}
        >
          <Eye size={15} />
          {isPerspective ? "全体から見る" : `${name}の目で見る`}
        </button>
      </div>

      {slices.length > 0 && <RoleBar slices={slices} />}
      {slices.length > 1 && (
        <ul className="sheet-roles">
          {slices.map(({ role, probability }) => (
            <li key={role}>
              <i style={{ background: ROLE_DEFINITIONS[role].color }} />
              <span>{ROLE_DEFINITIONS[role].name}</span>
              <b>{formatPercent(probability)}</b>
            </li>
          ))}
        </ul>
      )}
      {lies.length > 0 && <p className="note">{lies.join("。")}。</p>}

      <h3 className="section-title">{name}のことを記録する</h3>
      {store.inspectedIndex !== null
        ? (
          <p className="note">
            前の時点を見ています。いまに戻ると記録できます。
          </p>
        )
        : status === "ALIVE"
        ? (
          <div className="actions">
            {claims.length === 0 && (
              <>
                {roles.hasEngineer && claim("ENGINEER")}
                {roles.hasDoctor && claim("DOCTOR")}
                {roles.hasGuardDuty && claim("GUARD_DUTY")}
              </>
            )}
            {reports("ENGINEER") &&
              action(
                "ENGINEER",
                "調査の結果",
                () => onOpenForm({ type: "INVESTIGATION", playerId: id }),
              )}
            {reports("DOCTOR") && Object.values(statuses).includes("FROZEN") &&
              action(
                "DOCTOR",
                "診察の結果",
                () => onOpenForm({ type: "DOCTOR_REPORT", playerId: id }),
              )}
            {!isMe && (
              <>
                {action(
                  "LIE",
                  "この人の嘘に気づいた",
                  () =>
                    onRecord(
                      {
                        type: "DEFINITE_LIE",
                        targetId: id,
                        witnessId: "player",
                      },
                      `${name}の嘘を記録しました`,
                    ),
                )}
                {action(
                  "LIE",
                  "この人が嘘を教えてくれた",
                  () => onOpenForm({ type: "DEFINITE_LIE", witnessId: id }),
                )}
              </>
            )}
            {action(
              "VOTE",
              "投票で冷凍された",
              () =>
                onRecord(
                  { type: "VOTE", frozenPlayerId: id },
                  `投票で${name}がコールドスリープになったことを記録しました`,
                ),
            )}
            {action(
              "NIGHT",
              "夜に消えた",
              () =>
                onRecord(
                  { type: "DISAPPEARANCE", disappearedPlayerIds: [id] },
                  `夜に${name}が消えたことを記録しました`,
                ),
            )}
          </div>
        )
        : (
          <p className="note">
            {status === "FROZEN"
              ? "コールドスリープになったので、新しく記録できることはありません。"
              : "消滅したので、新しく記録できることはありません。"}
          </p>
        )}
    </Modal>
  );
}
