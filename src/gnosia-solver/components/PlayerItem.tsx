import { Eye } from "lucide-preact";
import {
  type ClaimedRole,
  type PlayerStatus,
  ROLE_DEFINITIONS,
  type SolverResult,
} from "../types.ts";
import type { Layout } from "../state/view.ts";
import { type Conclusion, getConclusion } from "../solver/explain.ts";
import {
  conclusionLabel,
  formatPercent,
  reasonTitle,
  shortConclusionLabel,
  statusLabel,
} from "../utils/labels.ts";
import { roleSlices } from "../utils/slices.ts";
import { RoleBar } from "./RoleBar.tsx";
import { RoleDonut } from "./RoleDonut.tsx";
import { ClaimChip } from "./ui/Chip.tsx";
import { StatusIcon } from "./ui/StatusIcon.tsx";
import { t } from "../i18n.ts";

type PlayerItemProps = {
  readonly layout: Layout;
  readonly player: { readonly id: string; readonly name: string };
  readonly status: PlayerStatus;
  readonly claims: ReadonlyArray<ClaimedRole>;
  readonly isPerspective: boolean;
  readonly result: SolverResult;
  readonly onOpen: (playerId: string) => void;
  readonly onLookAs: (playerId: string) => void;
  readonly onExplain: (playerId: string, conclusion: Conclusion) => void;
};

/** カードの下に、役職の名前と「根拠」のボタンを 2 列に並べたときの行数 */
export function legendRows(
  result: SolverResult,
  playerId: string,
  isPerspective: boolean,
): number {
  const { length } = roleSlices(result.roleProbabilities[playerId]);
  const canExplain = !isPerspective &&
    getConclusion(result, playerId) !== undefined;
  return Math.ceil((length + (canExplain ? 1 : 0)) / 2);
}

export function PlayerItem({
  layout,
  player,
  status,
  claims,
  isPerspective,
  result,
  onOpen,
  onLookAs,
  onExplain,
}: PlayerItemProps) {
  const slices = roleSlices(result.roleProbabilities[player.id]);
  const conclusion = getConclusion(result, player.id);
  const definiteRole = conclusion?.kind === "ROLE"
    ? conclusion.role
    : undefined;
  const enemy = result.enemyProbabilities[player.id];
  // 見ている本人の役職は、考える前提なので、根拠は無い
  const explainButton = conclusion !== undefined && !isPerspective && (
    <button
      type="button"
      className="mini-btn"
      onClick={() => onExplain(player.id, conclusion)}
      title={reasonTitle(player.name, conclusion)}
    >
      {t("根拠", "Why", "Kial")}
    </button>
  );

  const summary = [
    player.name,
    status === "ALIVE" ? undefined : statusLabel(status),
    conclusion
      ? conclusionLabel(conclusion)
      : enemy === undefined
      ? undefined
      : `${
        t("敵の確率", "Chance of being an enemy", "Probablo esti malamiko")
      } ${formatPercent(enemy)}`,
  ].filter(Boolean).join(t("、", ", ", ", "));

  const lookAsLabel = t(
    `${player.name}の目で見る`,
    `See through ${player.name}’s eyes`,
    `Vidi per la okuloj de ${player.name}`,
  );
  const nameRow = (
    <span className="player-name">
      <b>{player.name}</b>
      {claims.map((role) => (
        <ClaimChip key={role} role={role} short={layout === "card"} />
      ))}
      <StatusIcon status={status} />
    </span>
  );

  return (
    <li
      className={`player player-${layout} ${
        status === "ALIVE" ? "" : "is-out"
      } ${isPerspective ? "is-perspective" : ""}`}
    >
      {/* カード全体を押せるようにするボタン。中のほかのボタンは、この上に重ねる */}
      <button
        type="button"
        className="player-open"
        onClick={() => onOpen(player.id)}
        aria-label={t(
          `${summary}。くわしく見る・記録する`,
          `${summary}. See details and record`,
          `${summary}. Vidi detalojn kaj registri`,
        )}
      />
      {layout === "card"
        ? (
          <>
            <div className="player-head">{nameRow}</div>
            {/* グラフはマウスを乗せた役職を出すために前に出してあるので、ここでも押せるようにする */}
            <div className="player-chart" onClick={() => onOpen(player.id)}>
              <RoleDonut
                slices={slices}
                definiteRole={definiteRole}
                enemyProbability={enemy}
              />
            </div>
            {/* 色の見本を兼ねるので、ありえる役職を、グラフと同じ順で全部出す */}
            <ul className={`player-roles ${definiteRole ? "is-certain" : ""}`}>
              {slices.map(({ role, probability }) => {
                const { name, compactName, color } = ROLE_DEFINITIONS[role];
                return (
                  <li key={role}>
                    <i style={{ background: color }} />
                    <span className="role-full">{name}</span>
                    <span className="role-compact">{compactName}</span>
                    {!definiteRole && <b>{formatPercent(probability)}</b>}
                  </li>
                );
              })}
              {explainButton && (
                <li className="player-explain">{explainButton}</li>
              )}
            </ul>
          </>
        )
        : (
          <>
            {nameRow}
            <div className="player-chart" onClick={() => onOpen(player.id)}>
              <RoleBar slices={slices} />
            </div>
            <span className="player-value">
              {conclusion
                ? shortConclusionLabel(conclusion)
                : enemy === undefined
                ? "-"
                : (
                  <>
                    {t("敵", "Enemy", "Malamiko")} <b>{formatPercent(enemy)}</b>
                  </>
                )}
            </span>
          </>
        )}
      <span className="player-buttons">
        {layout === "list" && explainButton}
        <button
          type="button"
          className="icon-btn player-eye"
          aria-pressed={isPerspective}
          onClick={() => onLookAs(isPerspective ? "objective" : player.id)}
          title={isPerspective
            ? t("全体から見る", "Back to everyone", "Reen al ĉiuj")
            : lookAsLabel}
          aria-label={isPerspective
            ? t(
              `${player.name}の目で見るのをやめる`,
              `Stop seeing through ${player.name}’s eyes`,
              `Ĉesi vidi per la okuloj de ${player.name}`,
            )
            : lookAsLabel}
        >
          <Eye size={16} />
        </button>
      </span>
    </li>
  );
}
