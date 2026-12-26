import { useMemo } from "preact/hooks";
import {
  type GameSettings,
  type Role,
  ROLE_DEFINITIONS,
  ROLE_ORDER,
} from "../types.ts";
import type { GameStore } from "../state/store.ts";
import type { ViewStore } from "../state/view.ts";
import type { Conclusion } from "../solver/explain.ts";
import { legendRows, PlayerItem } from "./PlayerItem.tsx";
import { ViewTools } from "./ViewTools.tsx";
import { t } from "../i18n.ts";

function hasRole(settings: GameSettings, role: Role): boolean {
  const { roles } = settings;
  switch (role) {
    case "CREW":
      return true;
    case "GNOSIA":
      return roles.gnosiaCount > 0;
    case "ENGINEER":
      return roles.hasEngineer;
    case "DOCTOR":
      return roles.hasDoctor;
    case "GUARDIAN_ANGEL":
      return roles.hasGuardianAngel;
    case "GUARD_DUTY":
      return roles.hasGuardDuty;
    case "AC_FOLLOWER":
      return roles.hasACFollower;
    case "BUG":
      return roles.hasBug;
  }
}

type PlayerBoardProps = {
  readonly store: GameStore;
  readonly viewStore: ViewStore;
  readonly onOpen: (playerId: string) => void;
  readonly onExplain: (playerId: string, conclusion: Conclusion) => void;
};

/** 参加者全員の、いま考えられる役職 */
export function PlayerBoard(
  { store, viewStore, onOpen, onExplain }: PlayerBoardProps,
) {
  const { settings, statuses, claimedRoles, solverResult, session } = store;
  const { view } = viewStore;

  const players = useMemo(() => {
    if (view.order === "seat") return settings.players;
    const isOut = (id: string) => (statuses[id] ?? "ALIVE") !== "ALIVE";
    const enemy = (id: string) => solverResult.enemyProbabilities[id] ?? 0;
    // 投票で選べる、生きている人を先にする
    return settings.players.toSorted((a, b) =>
      Number(isOut(a.id)) - Number(isOut(b.id)) || enemy(b.id) - enemy(a.id)
    );
  }, [view.order, settings.players, statuses, solverResult]);

  // どのカードのグラフも同じ大きさになるように、文字のところの高さをそろえる
  const rows = Math.max(
    ...players.map((p) =>
      legendRows(solverResult, p.id, session.perspective.id === p.id)
    ),
  );

  return (
    <section
      className="board"
      aria-label={t("参加者", "Participants", "Partoprenantoj")}
    >
      <div className="board-bar">
        {/* カードには、役職の名前と色が 1 枚ずつに出ている */}
        {view.layout === "list" && (
          <ul
            className="legend"
            aria-label={t(
              "グラフの色",
              "Chart colors",
              "Koloroj de la diagramoj",
            )}
          >
            {ROLE_ORDER.filter((role) => hasRole(settings, role)).map((
              role,
            ) => (
              <li key={role} title={ROLE_DEFINITIONS[role].description}>
                <i style={{ background: ROLE_DEFINITIONS[role].color }} />
                {ROLE_DEFINITIONS[role].name}
              </li>
            ))}
          </ul>
        )}
        <ViewTools {...viewStore} />
      </div>
      <ul
        className={`players players-${view.layout}`}
        style={{ "--legend-rows": rows }}
      >
        {players.map((p) => (
          <PlayerItem
            key={p.id}
            layout={view.layout}
            player={p}
            status={statuses[p.id] ?? "ALIVE"}
            claims={claimedRoles[p.id] ?? []}
            isPerspective={session.perspective.id === p.id}
            result={solverResult}
            onOpen={onOpen}
            onLookAs={store.lookAs}
            onExplain={onExplain}
          />
        ))}
      </ul>
    </section>
  );
}
