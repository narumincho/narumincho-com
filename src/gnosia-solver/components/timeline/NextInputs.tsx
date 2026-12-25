import { Plus } from "lucide-preact";
import {
  type AddAction,
  addActionsOf,
  type AddContext,
  type AddOptions,
  pendingReports,
  phaseLabel,
  phaseOf,
  recommendedKeys,
} from "../../state/actions.ts";
import type { NewGameEvent } from "../../types.ts";
import { claimedRolesOf, statusesOf } from "../../state/session.ts";
import type { GameStore } from "../../state/store.ts";
import { toneStyle } from "../ui/Chip.tsx";

/** 入力の案内に要る、最新の時点の状況 (前の時点を見ているときも、記録は最後に足す) */
export function addContextOf(store: GameStore): AddContext {
  return {
    settings: store.settings,
    events: store.events,
    currentDay: store.currentDay,
    statuses: statusesOf(store.session, store.events),
    claimedRoles: claimedRolesOf(store.events),
    myRole: store.session.myRole,
  };
}

function AddButton({ action, onOpenForm }: {
  readonly action: AddAction;
  readonly onOpenForm: (options: AddOptions) => void;
}) {
  return (
    <button
      type="button"
      className="action"
      style={toneStyle(action.tone)}
      disabled={action.disabledReason !== undefined}
      onClick={() => onOpenForm(action.options)}
    >
      {action.label}
      <small>{action.disabledReason ?? action.hint}</small>
    </button>
  );
}

type NextInputsProps = {
  readonly store: GameStore;
  readonly onRecord: (event: NewGameEvent, message: string) => void;
  readonly onOpenForm: (options: AddOptions) => void;
};

/** 次に入力しそうなことのボタン。まだ聞いていない報告があれば、それを先に出す */
export function NextInputs(
  { store, onRecord, onOpenForm, onOpenAll }: NextInputsProps & {
    readonly onOpenAll: () => void;
  },
) {
  const context = addContextOf(store);
  const phase = phaseOf(store.events);
  const pending = pendingReports(context);
  const { lastFrozen } = pending;
  const actions = addActionsOf(context);
  const recommended = recommendedKeys(phase, store.session.myRole)
    .map((key) => actions.find((a) => a.key === key))
    .filter((a): a is AddAction =>
      a !== undefined && a.disabledReason === undefined
    );

  return (
    <div className="next">
      <p className="next-title">
        次の記録<small>{phaseLabel(phase, store.currentDay)}</small>
      </p>
      {(pending.engineers.length > 0 || pending.doctors.length > 0) && (
        <ul className="pending">
          {pending.engineers.map((p) => (
            <li key={`engineer-${p.id}`}>
              <span>
                <b>{p.name}</b>の調査の結果は？
              </span>
              <button
                type="button"
                className="btn btn-small"
                onClick={() =>
                  onOpenForm({ type: "INVESTIGATION", playerId: p.id })}
              >
                入力
              </button>
            </li>
          ))}
          {lastFrozen && pending.doctors.map((p) => (
            <li key={`doctor-${p.id}`}>
              <span>
                <b>{p.name}</b>の診察で、{lastFrozen.name}は？
              </span>
              {(["HUMAN", "GNOSIA"] as const).map((result) => {
                const label = result === "HUMAN" ? "人間" : "グノーシア";
                return (
                  <button
                    key={result}
                    type="button"
                    className={`judge judge-${result.toLowerCase()}`}
                    onClick={() =>
                      onRecord(
                        {
                          type: "DOCTOR_REPORT",
                          reporterId: p.id,
                          targetId: lastFrozen.id,
                          result,
                        },
                        `${p.name}の診察を記録しました (${lastFrozen.name}は${label})`,
                      )}
                  >
                    {label}
                  </button>
                );
              })}
            </li>
          ))}
        </ul>
      )}
      <div className="next-buttons">
        {recommended.map((action) => (
          <button
            key={action.key}
            type="button"
            className="action"
            style={toneStyle(action.tone)}
            title={action.hint}
            onClick={() => onOpenForm(action.options)}
          >
            {action.label}
          </button>
        ))}
        <button
          type="button"
          className="action action-more"
          onClick={onOpenAll}
        >
          <Plus size={15} />
          ほか
        </button>
      </div>
    </div>
  );
}

/** 入力できることの一覧 */
export function AllInputs(
  { store, onOpenForm }: Omit<NextInputsProps, "onRecord">,
) {
  const actions = addActionsOf(addContextOf(store));
  const groups: ReadonlyArray<{
    readonly title: string;
    readonly keys: ReadonlyArray<string>;
  }> = [
    {
      title: "名乗り出 (CO)",
      keys: ["engineer-co", "doctor-co", "guard-duty-co"],
    },
    { title: "報告", keys: ["investigation", "doctor-report"] },
    { title: "嘘", keys: ["lie", "share-lie"] },
    { title: "投票と夜", keys: ["vote", "disappearance"] },
    {
      title: "本人しか知らないこと",
      keys: ["gnosia-attack", "guard"],
    },
  ];
  return (
    <>
      {groups.map(({ title, keys }) => (
        <section key={title}>
          <h3 className="section-title">{title}</h3>
          <div className="actions">
            {actions.filter((a) => keys.includes(a.key)).map((action) => (
              <AddButton
                key={action.key}
                action={action}
                onOpenForm={onOpenForm}
              />
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
