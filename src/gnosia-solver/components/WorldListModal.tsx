import { ROLE_DEFINITIONS } from "../types.ts";
import type { GameStore } from "../state/store.ts";
import { formatWithSpaces } from "../utils/format.ts";
import { toneStyle } from "./ui/Chip.tsx";
import { Modal } from "./ui/Modal.tsx";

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
      title={`可能世界 ${formatWithSpaces(totalPossibleWorlds)}通り`}
    >
      {sampleWorlds.length === 0
        ? <p className="notice">記録どおりになる配役がありません。</p>
        : (
          <>
            <p className="form-lead">
              記録どおりになる配役です。縦の1列が、1つの配役を表します。
              {!isAll &&
                `多いので、はじめの${sampleWorlds.length}通りだけを出しています。`}
            </p>
            <div className="worlds">
              <table>
                <thead>
                  <tr>
                    <th scope="col">
                      <span className="visually-hidden">参加者</span>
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
