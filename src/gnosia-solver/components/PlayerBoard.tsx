import { useMemo, useState } from "preact/hooks";
import { LayoutGrid, List } from "lucide-preact";
import {
  type GameSettings,
  type Role,
  ROLE_DEFINITIONS,
  ROLE_ORDER,
} from "../types.ts";
import type { GameStore } from "../state/store.ts";
import type { Conclusion } from "../solver/explain.ts";
import { type Layout, PlayerItem } from "./PlayerItem.tsx";
import { t } from "../i18n.ts";

type Order = "seat" | "enemy";

type View = { readonly layout: Layout; readonly order: Order };

const VIEW_KEY = "gnosia-solver:view";

/** 前に選んだ見せ方。はじめは、狭い画面なら一覧、広い画面ならカード */
function loadView(): View {
  const fallback: View = {
    layout: matchMedia("(width <= 680px)").matches ? "list" : "card",
    order: "seat",
  };
  try {
    const saved = JSON.parse(localStorage.getItem(VIEW_KEY) ?? "{}") as Partial<
      View
    >;
    return {
      layout: saved.layout === "card" || saved.layout === "list"
        ? saved.layout
        : fallback.layout,
      order: saved.order === "enemy" ? "enemy" : fallback.order,
    };
  } catch {
    return fallback;
  }
}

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
  readonly onOpen: (playerId: string) => void;
  readonly onExplain: (playerId: string, conclusion: Conclusion) => void;
};

/** 参加者全員の、いま考えられる役職 */
export function PlayerBoard({ store, onOpen, onExplain }: PlayerBoardProps) {
  const { settings, statuses, claimedRoles, solverResult, session } = store;
  const [view, setView] = useState(loadView);

  const changeView = (next: Partial<View>) => {
    const merged = { ...view, ...next };
    setView(merged);
    try {
      localStorage.setItem(VIEW_KEY, JSON.stringify(merged));
    } catch {
      // 保存できなくても、開いているあいだは使える
    }
  };

  const players = useMemo(() => {
    if (view.order === "seat") return settings.players;
    const isOut = (id: string) => (statuses[id] ?? "ALIVE") !== "ALIVE";
    const enemy = (id: string) => solverResult.enemyProbabilities[id] ?? 0;
    // 投票で選べる、生きている人を先にする
    return settings.players.toSorted((a, b) =>
      Number(isOut(a.id)) - Number(isOut(b.id)) || enemy(b.id) - enemy(a.id)
    );
  }, [view.order, settings.players, statuses, solverResult]);

  const layouts = [
    { value: "card", label: t("カード", "Cards", "Kartoj"), Icon: LayoutGrid },
    { value: "list", label: t("一覧", "List", "Listo"), Icon: List },
  ] as const;

  return (
    <section
      className="board"
      aria-label={t("参加者", "Participants", "Partoprenantoj")}
    >
      <div className="board-bar">
        <ul
          className="legend"
          aria-label={t(
            "グラフの色",
            "Chart colors",
            "Koloroj de la diagramoj",
          )}
        >
          {ROLE_ORDER.filter((role) => hasRole(settings, role)).map((role) => (
            <li key={role} title={ROLE_DEFINITIONS[role].description}>
              <i style={{ background: ROLE_DEFINITIONS[role].color }} />
              {ROLE_DEFINITIONS[role].name}
            </li>
          ))}
        </ul>
        <div className="board-tools">
          <label>
            <span className="visually-hidden">
              {t("並べ方", "Order", "Ordo")}
            </span>
            <select
              value={view.order}
              onChange={(e) =>
                changeView({ order: e.currentTarget.value as Order })}
            >
              <option value="seat">
                {t("参加者の順", "Default order", "Kutima ordo")}
              </option>
              <option value="enemy">
                {t("怪しい順", "Most suspicious", "Plej suspektindaj")}
              </option>
            </select>
          </label>
          <div
            className="segmented"
            role="group"
            aria-label={t("見せ方", "Layout", "Aranĝo")}
          >
            {layouts.map(({ value, label, Icon }) => (
              <button
                key={value}
                type="button"
                aria-pressed={view.layout === value}
                onClick={() => changeView({ layout: value })}
              >
                <Icon size={15} />
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <ul className={`players players-${view.layout}`}>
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
