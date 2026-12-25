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
import { claimLabel, conclusionLabel, formatPercent } from "../utils/labels.ts";
import { roleSlices } from "../utils/slices.ts";
import { RoleBar } from "./RoleBar.tsx";
import { ClaimChip, toneStyle } from "./ui/Chip.tsx";
import { Modal } from "./ui/Modal.tsx";
import { StatusIcon } from "./ui/StatusIcon.tsx";
import { t } from "../i18n.ts";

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

const lieSharedBy = (witness: string): string =>
  t(
    `${witness}が嘘だと教えてくれた`,
    `${witness} told you about a lie`,
    `${witness} rakontis al vi pri mensogo`,
  );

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
          ? t("自分が嘘を見抜いた", "You noticed a lie", "Vi rimarkis mensogon")
          : lieSharedBy(
            settings.players.find((p) => p.id === ev.witnessId)?.name ??
              ev.witnessId,
          ),
      ]
      : []
  );
  const lookAsLabel = t(
    `${name}の目で見る`,
    `See through ${name}’s eyes`,
    `Vidi per la okuloj de ${name}`,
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
      claimLabel(role),
      () =>
        role === "GUARD_DUTY"
          ? onOpenForm({ type: "CO", claimedRole: role, playerId: id })
          : onRecord(
            { type: "CO", playerId: id, claimedRole: role },
            t(
              `${name}の${ROLE_DEFINITIONS[role].name}COを記録しました`,
              `Recorded that ${name} claimed ${ROLE_DEFINITIONS[role].name}`,
              `Registris, ke ${name} deklaris sin ${
                ROLE_DEFINITIONS[role].name
              }`,
            ),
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
            ? t("計算できません", "Cannot be calculated", "Ne kalkulebla")
            : (
              <>
                {t(
                  "敵の確率",
                  "Chance of being an enemy",
                  "Probablo esti malamiko",
                )} <b>{formatPercent(enemy)}</b>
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
            {t("根拠を見る", "See why", "Vidi kial")}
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
          {isPerspective
            ? t("全体から見る", "Back to everyone", "Reen al ĉiuj")
            : lookAsLabel}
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
      {lies.length > 0 && (
        <p className="note">
          {lies.map((lie) => t(`${lie}。`, `${lie}. `, `${lie}. `)).join("")}
        </p>
      )}

      <h3 className="section-title">
        {t(
          `${name}のことを記録する`,
          `Record about ${name}`,
          `Registri pri ${name}`,
        )}
      </h3>
      {store.inspectedIndex !== null
        ? (
          <p className="note">
            {t(
              "前の時点を見ています。いまに戻ると記録できます。",
              "You are looking at an earlier moment. Go back to now to record.",
              "Vi rigardas pli fruan momenton. Revenu al nun por registri.",
            )}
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
                t("調査の結果", "Investigation result", "Rezulto de esploro"),
                () => onOpenForm({ type: "INVESTIGATION", playerId: id }),
              )}
            {reports("DOCTOR") && Object.values(statuses).includes("FROZEN") &&
              action(
                "DOCTOR",
                t("診察の結果", "Examination result", "Rezulto de ekzameno"),
                () => onOpenForm({ type: "DOCTOR_REPORT", playerId: id }),
              )}
            {!isMe && (
              <>
                {action(
                  "LIE",
                  t(
                    "この人の嘘に気づいた",
                    "You noticed their lie",
                    "Vi rimarkis ties mensogon",
                  ),
                  () =>
                    onRecord(
                      {
                        type: "DEFINITE_LIE",
                        targetId: id,
                        witnessId: "player",
                      },
                      t(
                        `${name}の嘘を記録しました`,
                        `Recorded a lie by ${name}`,
                        `Registris mensogon de ${name}`,
                      ),
                    ),
                )}
                {action(
                  "LIE",
                  t(
                    "この人が嘘を教えてくれた",
                    "They told you about a lie",
                    "Tiu rakontis pri mensogo",
                  ),
                  () => onOpenForm({ type: "DEFINITE_LIE", witnessId: id }),
                )}
              </>
            )}
            {action(
              "VOTE",
              t(
                "投票で冷凍された",
                "Voted into cold sleep",
                "Frostigita per voĉdono",
              ),
              () =>
                onRecord(
                  { type: "VOTE", frozenPlayerId: id },
                  t(
                    `投票で${name}がコールドスリープになったことを記録しました`,
                    `Recorded that ${name} was voted into cold sleep`,
                    `Registris, ke ${name} estis frostigita per voĉdono`,
                  ),
                ),
            )}
            {action(
              "NIGHT",
              t("夜に消えた", "Disappeared in the night", "Malaperis nokte"),
              () =>
                onRecord(
                  { type: "DISAPPEARANCE", disappearedPlayerIds: [id] },
                  t(
                    `夜に${name}が消えたことを記録しました`,
                    `Recorded that ${name} disappeared in the night`,
                    `Registris, ke ${name} malaperis nokte`,
                  ),
                ),
            )}
          </div>
        )
        : (
          <p className="note">
            {status === "FROZEN"
              ? t(
                "コールドスリープになったので、新しく記録できることはありません。",
                "They are in cold sleep, so there is nothing new to record.",
                "Tiu estas frostigita, do nenio nova registreblas.",
              )
              : t(
                "消滅したので、新しく記録できることはありません。",
                "They have disappeared, so there is nothing new to record.",
                "Tiu malaperis, do nenio nova registreblas.",
              )}
          </p>
        )}
    </Modal>
  );
}
