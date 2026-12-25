import { ROLE_DEFINITIONS } from "../types.ts";
import type { GameStore } from "../state/store.ts";
import { formatWithSpaces } from "../utils/format.ts";
import { toneStyle } from "./ui/Chip.tsx";
import { Modal } from "./ui/Modal.tsx";
import { t } from "../i18n.ts";

/** 記録どおりになる配役の一覧。縦の 1 列が 1 つの配役 */
export function WorldListModal({ open, store, onClose }: {
  readonly open: boolean;
  readonly store: GameStore;
  readonly onClose: () => void;
}) {
  const { solverResult: { sampleWorlds, totalPossibleWorlds }, settings } =
    store;
  const isAll = totalPossibleWorlds <= sampleWorlds.length;
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="wide"
      title={t(
        `可能世界 ${formatWithSpaces(totalPossibleWorlds)}通り`,
        `Possible worlds: ${formatWithSpaces(totalPossibleWorlds)}`,
        `Eblaj mondoj: ${formatWithSpaces(totalPossibleWorlds)}`,
      )}
    >
      {sampleWorlds.length === 0
        ? (
          <p className="notice">
            {t(
              "記録どおりになる配役がありません。",
              "No role assignment fits the record.",
              "Neniu disdono de roloj kongruas kun la registro.",
            )}
          </p>
        )
        : (
          <>
            <p className="form-lead">
              {t(
                "記録どおりになる配役です。縦の1列が、1つの配役を表します。",
                "These are the role assignments that fit the record. Each column is one assignment. ",
                "Jen la disdonoj de roloj, kiuj kongruas kun la registro. Ĉiu kolumno estas unu disdono. ",
              )}
              {!isAll &&
                t(
                  `多いので、はじめの${sampleWorlds.length}通りだけを出しています。`,
                  `There are many, so only ${sampleWorlds.length} of them can be seen here.`,
                  `Estas multaj, do ĉi tie videblas nur ${sampleWorlds.length} el ili.`,
                )}
            </p>
            <div className="worlds">
              <table>
                <thead>
                  <tr>
                    <th scope="col">
                      <span className="visually-hidden">
                        {t("参加者", "Participants", "Partoprenantoj")}
                      </span>
                    </th>
                    {sampleWorlds.map((_, i) => (
                      <th key={i} scope="col">{i + 1}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {settings.players.map((p) => (
                    <tr key={p.id}>
                      <th scope="row">{p.name}</th>
                      {sampleWorlds.map((world, i) => {
                        const role = world[p.id];
                        return (
                          <td key={i}>
                            {role && (
                              <span
                                style={toneStyle(role)}
                                className={role === "CREW" ? "is-crew" : ""}
                                title={ROLE_DEFINITIONS[role].name}
                              >
                                {ROLE_DEFINITIONS[role].shortName}
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
    </Modal>
  );
}
