import { Eye } from "lucide-preact";
import {
  type ClaimedRole,
  type PlayerStatus,
  ROLE_DEFINITIONS,
  type SolverResult,
} from "../types.ts";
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

/** 人の並べ方。card は円グラフのカード、list は帯グラフの行 */
export type Layout = "card" | "list";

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

/** カードに文字で出す役職の数 */
const TOP = 3;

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
  const likely = slices.toSorted((a, b) => b.probability - a.probability);
  // 見ている本人の役職は、考える前提なので、根拠は無い
  const canExplain = conclusion !== undefined && !isPerspective;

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
            <div className="player-side">
              {slices.length > 1 && (
                <ul className="player-roles">
                  {likely.slice(0, TOP).map(({ role, probability }) => (
                    <li key={role}>
                      <i style={{ background: ROLE_DEFINITIONS[role].color }} />
                      <span>{ROLE_DEFINITIONS[role].name}</span>
                      <b>{formatPercent(probability)}</b>
                    </li>
                  ))}
                  {likely.length > TOP && (
                    <li className="player-rest">
                      {t(
                        `ほか${likely.length - TOP}役職`,
                        `${likely.length - TOP} more`,
                        `${likely.length - TOP} pliaj`,
                      )}
                    </li>
                  )}
                </ul>
              )}
            </div>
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
        {canExplain && (
          <button
            type="button"
            className="mini-btn"
            onClick={() => onExplain(player.id, conclusion)}
            title={reasonTitle(player.name, conclusion)}
          >
            {t("根拠", "Why", "Kial")}
          </button>
        )}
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
