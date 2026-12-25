import { useEffect, useMemo, useState } from "preact/hooks";
import { type GameEvent, ROLE_DEFINITIONS } from "../types.ts";
import type { GameStore } from "../state/store.ts";
import { type Conclusion, isReasonEvent } from "../solver/explain.ts";
import { explainByPatterns } from "../solver/patterns.ts";
import { dayLabel, reasonTitle } from "../utils/labels.ts";
import { PatternExplanationView } from "./PatternExplanationView.tsx";
import { EventDescription } from "./timeline/EventDescription.tsx";
import { Modal } from "./ui/Modal.tsx";
import { t } from "../i18n.ts";

export type ExplanationTarget = {
  readonly playerId: string;
  readonly conclusion: Conclusion;
};

type Progress =
  | { readonly state: "running"; readonly done: number }
  | { readonly state: "done"; readonly reasons: ReadonlyArray<GameEvent> };

type ExplanationModalProps = {
  readonly target: ExplanationTarget | undefined;
  readonly store: GameStore;
  readonly onClose: () => void;
};

/** 確定した理由を説明する窓 */
export function ExplanationModal(
  { target, store, onClose }: ExplanationModalProps,
) {
  const name = store.settings.players.find((p) => p.id === target?.playerId)
    ?.name;
  return (
    <Modal
      open={target !== undefined}
      onClose={onClose}
      title={target && reasonTitle(name ?? target.playerId, target.conclusion)}
    >
      {target && <Explanation target={target} store={store} />}
    </Modal>
  );
}

function Explanation({ target, store }: {
  readonly target: ExplanationTarget;
  readonly store: GameStore;
}) {
  const { settings, effectiveEvents: events, solverOptions } = store;
  const [progress, setProgress] = useState<Progress>({
    state: "running",
    done: 0,
  });

  // イベントを 1 つずつ除いて解き直すので、画面が固まらないように、1 つずつ分けて計算する
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const reasons: Array<GameEvent> = [];
    const step = (index: number) => {
      const ev = events[index];
      if (!ev) {
        setProgress({ state: "done", reasons });
        return;
      }
      if (
        isReasonEvent(
          settings,
          events,
          solverOptions,
          target.playerId,
          target.conclusion,
          index,
        )
      ) {
        reasons.push(ev);
      }
      setProgress({ state: "running", done: index + 1 });
      timer = setTimeout(() => step(index + 1), 0);
    };
    timer = setTimeout(() => step(0), 0);
    return () => clearTimeout(timer);
  }, [target, settings, events, solverOptions]);

  const patterns = useMemo(
    () =>
      explainByPatterns(
        settings,
        events,
        solverOptions,
        target.playerId,
        target.conclusion,
      ),
    [target, settings, events, solverOptions],
  );

  const perspective = settings.players.find((p) =>
    p.id === solverOptions.perspectivePlayerId
  )?.name;
  const role = solverOptions.perspectiveRole &&
    ROLE_DEFINITIONS[solverOptions.perspectiveRole].name;

  return (
    <>
      {perspective && (
        <p className="note">
          {t(
            `${perspective}の目で見たときの結論です${
              role ? ` (${role}だとしたら)` : ""
            }。`,
            `This is the conclusion through ${perspective}’s eyes${
              role ? `, supposing they are ${role}` : ""
            }.`,
            `Ĉi tio estas la konkludo per la okuloj de ${perspective}${
              role ? `, supozante, ke tiu estas ${role}` : ""
            }.`,
          )}
        </p>
      )}

      {patterns && (
        <section>
          <h3 className="section-title">
            {t("場合分け", "Case by case", "Laŭ kazoj")}
          </h3>
          <PatternExplanationView explanation={patterns} settings={settings} />
        </section>
      )}

      <h3 className="section-title">
        {t("決め手になった記録", "Decisive entries", "Decidaj registraĵoj")}
      </h3>
      {progress.state === "running"
        ? (
          <p className="notice" role="status">
            {t("調べています…", "Checking…", "Kontrolado…")}{" "}
            ({progress.done}/{events.length})
          </p>
        )
        : progress.reasons.length === 0
        ? (
          <p className="notice">
            {t(
              "1つだけで結論を左右する記録はありません。設定や視点だけで決まるか、いくつかの記録が補い合っています。",
              "No single entry decides this. Either the settings and the point of view are enough, or several entries support each other.",
              "Neniu sola registraĵo decidas tion. Aŭ sufiĉas la agordoj kaj la vidpunkto, aŭ pluraj registraĵoj subtenas unu la alian.",
            )}
          </p>
        )
        : (
          <>
            <p className="form-lead">
              {t(
                "このうちどれか1つでも無ければ、この結論にはなりません。",
                "Without any one of these, this conclusion would not hold.",
                "Sen iu ajn el ĉi tiuj, la konkludo ne validus.",
              )}
            </p>
            <ol className="reasons">
              {progress.reasons.map((ev) => (
                <li key={ev.id}>
                  <small>{dayLabel(ev.day)}</small>
                  <EventDescription event={ev} players={settings.players} />
                </li>
              ))}
            </ol>
          </>
        )}
    </>
  );
}
