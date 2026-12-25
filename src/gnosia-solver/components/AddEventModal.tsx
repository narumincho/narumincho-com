import type { GameEvent, NewGameEvent } from "../types.ts";
import { ROLE_DEFINITIONS } from "../types.ts";
import type { AddOptions } from "../state/actions.ts";
import { claimedRolesOf, statusesOf } from "../state/session.ts";
import type { GameStore } from "../state/store.ts";
import { ClaimForm } from "./event_forms/ClaimForm.tsx";
import { DoctorReportForm } from "./event_forms/DoctorReportForm.tsx";
import { InvestigationForm } from "./event_forms/InvestigationForm.tsx";
import { LieForm } from "./event_forms/LieForm.tsx";
import { NightForm } from "./event_forms/NightForm.tsx";
import { SecretForm } from "./event_forms/SecretForm.tsx";
import { VoteForm } from "./event_forms/VoteForm.tsx";
import { addContextOf } from "./timeline/NextInputs.tsx";
import { Modal } from "./ui/Modal.tsx";

/** 新しく記録するか、前の記録を直すか */
export type FormTarget =
  | { readonly kind: "add"; readonly options: AddOptions }
  | { readonly kind: "edit"; readonly event: GameEvent };

function titleOf({ type, claimedRole, witnessId }: AddOptions): string {
  switch (type) {
    case "CO":
      return claimedRole
        ? `${ROLE_DEFINITIONS[claimedRole].name}CO`
        : "名乗り出 (CO)";
    case "INVESTIGATION":
      return "エンジニアの調査";
    case "DOCTOR_REPORT":
      return "ドクターの報告";
    case "DEFINITE_LIE":
      return !witnessId || witnessId === "player" ? "嘘に気づいた" : "嘘の共有";
    case "VOTE":
      return "投票の結果";
    case "GNOSIA_ATTACK":
      return "グノーシアの襲撃";
    case "GUARDIAN_GUARD":
      return "守護天使の護衛";
    default:
      return "夜の消滅";
  }
}

type AddEventModalProps = {
  readonly store: GameStore;
  readonly target: FormTarget | undefined;
  readonly onClose: () => void;
  readonly onAdd: (event: NewGameEvent, message: string) => void;
  readonly onUpdate: (event: GameEvent) => void;
};

/** 起きたことを入力する窓 */
export function AddEventModal(
  { store, target, onClose, onAdd, onUpdate }: AddEventModalProps,
) {
  if (!target) {
    return <Modal open={false} onClose={onClose} title="">{null}</Modal>;
  }

  const event = target.kind === "edit" ? target.event : undefined;
  const options: AddOptions = target.kind === "add"
    ? target.options
    : target.event.type === "CO"
    ? { type: "CO", claimedRole: target.event.claimedRole }
    : target.event.type === "DEFINITE_LIE"
    ? { type: "DEFINITE_LIE", witnessId: target.event.witnessId }
    : { type: target.event.type };
  const title = titleOf(options);

  const latest = addContextOf(store);
  // 直すときは、そのイベントが起きる直前に、だれが生きていて何を名乗っていたかで候補を出す
  const before = event
    ? store.events.slice(0, store.events.indexOf(event))
    : undefined;
  const context = event && before
    ? {
      ...latest,
      currentDay: event.day,
      statuses: statusesOf(store.session, before),
      claimedRoles: claimedRolesOf(before),
    }
    : latest;

  const common = {
    context,
    initial: options,
    onSubmit: (next: NewGameEvent) =>
      event
        ? onUpdate({ ...next, id: event.id, day: event.day } as GameEvent)
        : onAdd(next, `${title}を記録しました`),
  };
  const editing = <T extends GameEvent["type"]>(type: T) =>
    event?.type === type
      ? event as Extract<GameEvent, { readonly type: T }>
      : undefined;

  const form = () => {
    switch (options.type) {
      case "CO":
        return <ClaimForm {...common} editing={editing("CO")} />;
      case "INVESTIGATION":
        return (
          <InvestigationForm {...common} editing={editing("INVESTIGATION")} />
        );
      case "DOCTOR_REPORT":
        return (
          <DoctorReportForm {...common} editing={editing("DOCTOR_REPORT")} />
        );
      case "DEFINITE_LIE":
        return <LieForm {...common} editing={editing("DEFINITE_LIE")} />;
      case "VOTE":
        return <VoteForm {...common} editing={editing("VOTE")} />;
      case "GNOSIA_ATTACK":
      case "GUARDIAN_GUARD":
        return (
          <SecretForm
            {...common}
            type={options.type}
            editing={editing(options.type)}
          />
        );
      default:
        return (
          <NightForm
            {...common}
            editing={editing("DISAPPEARANCE") ?? oldNight(event)}
          />
        );
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={event ? `${title}を直す` : title}
    >
      {form()}
    </Modal>
  );
}

/** 前の形式の夜の記録 (ATTACK と NO_ATTACK) を、いまの形式で直せるようにする */
function oldNight(event: GameEvent | undefined) {
  if (event?.type !== "ATTACK" && event?.type !== "NO_ATTACK") return undefined;
  return {
    id: event.id,
    day: event.day,
    type: "DISAPPEARANCE" as const,
    disappearedPlayerIds: event.type === "ATTACK"
      ? [event.attackedPlayerId]
      : [],
    guardedPlayerId: event.type === "NO_ATTACK"
      ? event.guardedPlayerId
      : undefined,
  };
}
