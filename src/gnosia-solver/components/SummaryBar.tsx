import { useMemo } from "preact/hooks";
import { ROLE_DEFINITIONS } from "../types.ts";
import type { GameStore } from "../state/store.ts";
import { summarize } from "../state/summary.ts";
import { formatPercent } from "../utils/labels.ts";
import { BrokenNotice } from "./BrokenNotice.tsx";
import { t } from "../i18n.ts";

type Entry = {
  readonly id: string;
  readonly name: string;
  readonly note?: string | undefined;
};

/** いま分かっていることのまとめ。名前を押すと、その人をくわしく見られる */
export function SummaryBar({ store, onOpen, onShowEvent }: {
  readonly store: GameStore;
  readonly onOpen: (playerId: string) => void;
  readonly onShowEvent: (eventId: string) => void;
}) {
  const { settings, statuses, solverResult, session } = store;
  const summary = useMemo(
    () =>
      summarize(
        settings.players,
        statuses,
        solverResult,
        session.perspective.id,
      ),
    [settings, statuses, solverResult, session.perspective.id],
  );

  if (solverResult.hasContradiction || solverResult.totalPossibleWorlds === 0) {
    return <BrokenNotice store={store} onShowEvent={onShowEvent} />;
  }

  const group = (
    label: string,
    className: string,
    entries: ReadonlyArray<Entry>,
  ) =>
    entries.length > 0 && (
      <div className={`summary-group ${className}`}>
        <dt>{label}</dt>
        <dd>
          {entries.map(({ id, name, note }) => (
            <button
              key={id}
              type="button"
              onClick={() => onOpen(id)}
            >
              {name}
              {note && <small>{note}</small>}
            </button>
          ))}
        </dd>
      </div>
    );
  const withRole = (
    { player, role }: (typeof summary.humans)[number],
  ): Entry => ({
    ...player,
    note: role && role !== "CREW" ? ROLE_DEFINITIONS[role].name : undefined,
  });

  return (
    <section
      className="summary"
      aria-label={t("分かっていること", "What is known", "Kio estas konata")}
    >
      <dl>
        <div className="summary-group">
          <dt>{t("生存", "Alive", "Vivaj")}</dt>
          <dd>
            <b>{summary.alive}</b>
            {t("人", "", "")} / {settings.players.length}
            {t("人", "", "")}
          </dd>
        </div>
        {group(
          `${ROLE_DEFINITIONS.GNOSIA.name} ${summary.gnosia.length}/${settings.roles.gnosiaCount}`,
          "is-enemy",
          summary.gnosia,
        )}
        {group(
          t("敵で確定", "Certain enemies", "Certaj malamikoj"),
          "is-enemy",
          summary.enemies.map(withRole),
        )}
        {group(
          `${t("怪しい", "Suspicious", "Suspektindaj")} ${
            formatPercent(summary.suspectProbability)
          }`,
          "is-suspect",
          summary.suspects,
        )}
        {group(
          t("人間で確定", "Certain humans", "Certaj homoj"),
          "is-human",
          summary.humans.map(withRole),
        )}
      </dl>
      {store.events.length === 0 && (
        <p className="summary-hint">
          {t(
            "名乗り出や投票の結果を記録すると、ここに分かったことが出ます。",
            "Record role claims and the results of votes, and what can be deduced appears here.",
            "Registru deklarojn de roloj kaj rezultojn de voĉdonoj, kaj ĉi tie aperos tio, kion oni povas dedukti.",
          )}
        </p>
      )}
    </section>
  );
}
