import { Eye } from "lucide-preact";
import { type Role, ROLE_DEFINITIONS } from "../types.ts";
import type { GameStore } from "../state/store.ts";
import { t } from "../i18n.ts";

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
    <section
      className="perspective"
      aria-label={t(
        "だれの目で考えるか",
        "Whose point of view to use",
        "Laŭ kies vidpunkto rezoni",
      )}
    >
      <label className="perspective-field">
        <span>
          <Eye size={16} aria-hidden="true" />
          {t("視点", "Point of view", "Vidpunkto")}
        </span>
        <select
          value={perspective.id}
          onChange={(e) => store.lookAs(e.currentTarget.value)}
        >
          <option value="objective">
            {t(
              "全体（みんなが知っていることだけ）",
              "Everyone (only what everyone knows)",
              "Ĉiuj (nur tio, kion ĉiuj scias)",
            )}
          </option>
          {players.map((p) => (
            <option key={p.id} value={p.id}>
              {t(
                `${p.name}の目`,
                `Through ${p.name}’s eyes`,
                `Per la okuloj de ${p.name}`,
              )}
            </option>
          ))}
        </select>
      </label>

      {!isObjective && (
        <label className="perspective-field">
          <span>
            {perspective.id === "player"
              ? t("自分の役職", "Your role", "Via rolo")
              : t("その人の役職は", "Suppose they are", "Supozu, ke tiu estas")}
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
            <option value="">
              {t("決めない", "Not decided", "Nedecidita")}
            </option>
            {availableRoles.map((role) => (
              <option key={role} value={role}>
                {ROLE_DEFINITIONS[role].name}
                {perspective.id === "player" ? "" : t("だとしたら", "", "")}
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
            {t(
              "主人公の目で見る",
              "See as the protagonist",
              "Vidi kiel la ĉefrolulo",
            )}
          </button>
        )
        : (
          <button
            type="button"
            className="btn btn-small btn-objective"
            onClick={() => store.lookAs("objective")}
          >
            {t("全体に戻す", "Back to everyone", "Reen al ĉiuj")}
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
              {t("仲間のグノーシア", "Fellow Gnosia", "Kunuloj Gnosia")}{" "}
              {gnosiaComrades.length}/{comradeLimit}
              {t("人", "", "")}
              <b>
                {players.filter((p) => gnosiaComrades.includes(p.id))
                  .map((p) => p.name).join(t("・", ", ", ", "))}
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
