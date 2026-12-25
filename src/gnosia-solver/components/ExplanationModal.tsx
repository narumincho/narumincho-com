import { useEffect, useMemo, useState } from "preact/hooks";
import { type GameEvent, ROLE_DEFINITIONS } from "../types.ts";
import type { GameStore } from "../state/store.ts";
import { type Conclusion, isReasonEvent } from "../solver/explain.ts";
import { explainByPatterns } from "../solver/patterns.ts";
import { conclusionLabel } from "../utils/labels.ts";
import { PatternExplanationView } from "./PatternExplanationView.tsx";
import { EventDescription } from "./timeline/EventDescription.tsx";
import { Modal } from "./ui/Modal.tsx";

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
      title={target &&
        `${name}が${conclusionLabel(target.conclusion)}している根拠`}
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

  return (
    <>
      {perspective && (
        <p className="note">
          {perspective}の目で見たときの結論です
          {solverOptions.perspectiveRole &&
            ` (${
              ROLE_DEFINITIONS[solverOptions.perspectiveRole].name
            }だとしたら)`}。
        </p>
      )}

      {patterns && (
        <section>
          <h3 className="section-title">場合分け</h3>
          <PatternExplanationView explanation={patterns} settings={settings} />
        </section>
      )}

      <h3 className="section-title">決め手になった記録</h3>
      {progress.state === "running"
        ? (
          <p className="notice" role="status">
            調べています… ({progress.done}/{events.length})
          </p>
        )
        : progress.reasons.length === 0
        ? (
          <p className="notice">
            1つだけで結論を左右する記録はありません。設定や視点だけで決まるか、いくつかの記録が補い合っています。
          </p>
        )
        : (
          <>
            <p className="form-lead">
              このうちどれか1つでも無ければ、この結論にはなりません。
            </p>
            <ol className="reasons">
              {progress.reasons.map((ev) => (
                <li key={ev.id}>
                  <small>{ev.day}日目</small>
                  <EventDescription event={ev} players={settings.players} />
                </li>
              ))}
            </ol>
          </>
        )}
    </>
  );
}
