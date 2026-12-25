import { Eye } from "lucide-preact";
import { type Role, ROLE_DEFINITIONS } from "../types.ts";
import type { GameStore } from "../state/store.ts";

/** だれの目で考えるかと、その人の役職を選ぶところ */
export function PerspectiveBar({ store }: { readonly store: GameStore }) {
  const { settings, session, solverOptions } = store;
  const { roles, players } = settings;
  const { perspective, myRole, gnosiaComrades } = session;
  const isObjective = perspective.id === "objective";
  const hasPlayer = players.some((p) => p.id === "player");
  const comradeLimit = roles.gnosiaCount - 1;

  const availableRoles: ReadonlyArray<Role> = [
    "CREW",
    ...(roles.hasEngineer ? ["ENGINEER" as const] : []),
    ...(roles.hasDoctor ? ["DOCTOR" as const] : []),
    ...(roles.hasGuardianAngel ? ["GUARDIAN_ANGEL" as const] : []),
    ...(roles.hasGuardDuty ? ["GUARD_DUTY" as const] : []),
    ...(roles.gnosiaCount > 0 ? ["GNOSIA" as const] : []),
    ...(roles.hasACFollower ? ["AC_FOLLOWER" as const] : []),
    ...(roles.hasBug ? ["BUG" as const] : []),
  ];

  return (
    <section className="perspective" aria-label="だれの目で考えるか">
      <label className="perspective-field">
        <span>
          <Eye size={16} aria-hidden="true" />
          視点
        </span>
        <select
          value={perspective.id}
          onChange={(e) => store.lookAs(e.currentTarget.value)}
        >
          <option value="objective">全体（みんなが知っていることだけ）</option>
          {players.map((p) => (
            <option key={p.id} value={p.id}>{p.name}の目</option>
          ))}
        </select>
      </label>

      {!isObjective && (
        <label className="perspective-field">
          <span>
            {perspective.id === "player" ? "自分の役職" : "その人の役職は"}
          </span>
          <select
            value={solverOptions.perspectiveRole ?? ""}
            onChange={(e) =>
              store.assumeRole(
                (e.currentTarget.value || undefined) as
                  | Role
                  | undefined,
              )}
          >
            <option value="">決めない</option>
            {availableRoles.map((role) => (
              <option key={role} value={role}>
                {ROLE_DEFINITIONS[role].name}
                {perspective.id === "player" ? "" : "だとしたら"}
              </option>
            ))}
          </select>
        </label>
      )}

      {isObjective
        ? hasPlayer && (
          <button
            type="button"
            className="btn btn-small"
            onClick={() => store.lookAs("player")}
          >
            主人公の目で見る
          </button>
        )
        : (
          <button
            type="button"
            className="btn btn-small btn-objective"
            onClick={() => store.lookAs("objective")}
          >
            全体に戻す
          </button>
        )}

      {perspective.id === "player" && myRole === "GNOSIA" &&
        comradeLimit > 0 && (
          // 全員を選んだら、場所を取らないように閉じる
          <details
            className="comrades"
            open={gnosiaComrades.length < comradeLimit}
          >
            <summary>
              仲間のグノーシア {gnosiaComrades.length}/{comradeLimit}人
              <b>
                {players.filter((p) => gnosiaComrades.includes(p.id))
                  .map((p) => p.name).join("・")}
              </b>
            </summary>
            <div>
              {players.filter((p) => p.id !== "player").map((p) => {
                const isSelected = gnosiaComrades.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    className="toggle"
                    aria-pressed={isSelected}
                    disabled={!isSelected &&
                      gnosiaComrades.length >= comradeLimit}
                    onClick={() => store.toggleComrade(p.id)}
                  >
                    {p.name}
                  </button>
                );
              })}
            </div>
          </details>
        )}
    </section>
  );
}
