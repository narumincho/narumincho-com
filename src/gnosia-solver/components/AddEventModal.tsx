import type { GameEvent, NewGameEvent } from "../types.ts";
import type { AddOptions } from "../state/actions.ts";
import { claimedRolesOf, statusesOf } from "../state/session.ts";
import type { GameStore } from "../state/store.ts";
import { claimLabel } from "../utils/labels.ts";
import { ClaimForm } from "./event_forms/ClaimForm.tsx";
import { DoctorReportForm } from "./event_forms/DoctorReportForm.tsx";
import { InvestigationForm } from "./event_forms/InvestigationForm.tsx";
import { LieForm } from "./event_forms/LieForm.tsx";
import { NightForm } from "./event_forms/NightForm.tsx";
import { SecretForm } from "./event_forms/SecretForm.tsx";
import { VoteForm } from "./event_forms/VoteForm.tsx";
import { addContextOf } from "./timeline/NextInputs.tsx";
import { Modal } from "./ui/Modal.tsx";
import { t } from "../i18n.ts";

/** 新しく記録するか、前の記録を直すか */
export type FormTarget =
  | { readonly kind: "add"; readonly options: AddOptions }
  | { readonly kind: "edit"; readonly event: GameEvent };

function titleOf({ type, claimedRole, witnessId }: AddOptions): string {
  switch (type) {
    case "CO":
      return claimedRole
        ? claimLabel(claimedRole)
        : t("名乗り出 (CO)", "Role claim", "Deklaro de rolo");
    case "INVESTIGATION":
      return t(
        "エンジニアの調査",
        "Engineer’s investigation",
        "Esploro de Inĝeniero",
      );
    case "DOCTOR_REPORT":
      return t("ドクターの報告", "Doctor’s report", "Raporto de Doktoro");
    case "DEFINITE_LIE":
      return !witnessId || witnessId === "player"
        ? t("嘘に気づいた", "Noticed a lie", "Rimarkita mensogo")
        : t("嘘の共有", "Shared lie", "Dividita mensogo");
    case "VOTE":
      return t("投票の結果", "Vote result", "Rezulto de voĉdono");
    case "GNOSIA_ATTACK":
      return t("グノーシアの襲撃", "Gnosia attack", "Atako de Gnosia");
    case "GUARDIAN_GUARD":
      return t(
        "守護天使の護衛",
        "Guardian Angel’s protection",
        "Protekto de Gardanĝelo",
      );
    default:
      return t("夜の消滅", "Disappearance in the night", "Nokta malapero");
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
        ? onUpdate({ ...next, id: event.id, day: event.day })
        : onAdd(
          next,
          t(
            `${title}を記録しました`,
            `Recorded: ${title}`,
            `Registris: ${title}`,
          ),
        ),
  };
  const form = () => {
    switch (options.type) {
      case "CO":
        return (
          <ClaimForm
            {...common}
            editing={event?.type === "CO" ? event : undefined}
          />
        );
      case "INVESTIGATION":
        return (
          <InvestigationForm
            {...common}
            editing={event?.type === "INVESTIGATION" ? event : undefined}
          />
        );
      case "DOCTOR_REPORT":
        return (
          <DoctorReportForm
            {...common}
            editing={event?.type === "DOCTOR_REPORT" ? event : undefined}
          />
        );
      case "DEFINITE_LIE":
        return (
          <LieForm
            {...common}
            editing={event?.type === "DEFINITE_LIE" ? event : undefined}
          />
        );
      case "VOTE":
        return (
          <VoteForm
            {...common}
            editing={event?.type === "VOTE" ? event : undefined}
          />
        );
      case "GNOSIA_ATTACK":
      case "GUARDIAN_GUARD":
        return (
          <SecretForm
            {...common}
            type={options.type}
            editing={event?.type === options.type ? event : undefined}
          />
        );
      default:
        return (
          <NightForm
            {...common}
            editing={event?.type === "DISAPPEARANCE" ? event : oldNight(event)}
          />
        );
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={event
        ? t(`${title}を直す`, `Edit: ${title}`, `Ŝanĝi: ${title}`)
        : title}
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
