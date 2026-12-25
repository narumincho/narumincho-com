import { useState } from "preact/hooks";
import {
  getAttackerId,
  getGuarderId,
  type GnosiaAttackEvent,
  type GuardianGuardEvent,
} from "../../types.ts";
import { PlayerTiles } from "../ui/PlayerTiles.tsx";
import {
  alivePlayers,
  type FormProps,
  including,
  PlayerSelect,
  SaveButton,
} from "./common.tsx";
import { t } from "../../i18n.ts";

const TEXTS = {
  GNOSIA_ATTACK: {
    actor: t("襲ったグノーシア", "Attacking Gnosia", "Atakinta Gnosia"),
    lead: t(
      "襲われた人を選んでください",
      "Choose who was attacked",
      "Elektu, kiu estis atakita",
    ),
    note: t(
      "襲った相手はグノーシアしか知らないので、襲った本人と、仲間のグノーシアの目で見るときだけ推理に使います。襲った人と違う人が消えたら、消えた人はバグです。",
      "Only the Gnosia know whom they attacked, so this is used only when seeing through the eyes of the attacker or a fellow Gnosia. If someone other than the target disappeared, that person is the Bug.",
      "Nur Gnosia scias, kiun ili atakis, do tio estas uzata nur per la okuloj de la atakinto aŭ de kunulo Gnosia. Se malaperis iu alia ol la atakito, tiu estas la Cimo.",
    ),
  },
  GUARDIAN_GUARD: {
    actor: t(
      "守った守護天使",
      "Protecting Guardian Angel",
      "Protektinta Gardanĝelo",
    ),
    lead: t(
      "守られた人を選んでください",
      "Choose who was protected",
      "Elektu, kiu estis protektita",
    ),
    note: t(
      "守った相手は守護天使しか知らないので、守った本人の目で見るときだけ推理に使います。守護天使は、自分を守れません。",
      "Only the Guardian Angel knows whom they protected, so this is used only when seeing through their eyes. The Guardian Angel cannot protect themselves.",
      "Nur la Gardanĝelo scias, kiun ĝi protektis, do tio estas uzata nur per ĝiaj okuloj. La Gardanĝelo ne povas protekti sin mem.",
    ),
  },
} as const;

/** グノーシアの襲撃と守護天使の護衛。本人たちしか知らないこと */
export function SecretForm(
  { type, editing, context, onSubmit }:
    & FormProps<GnosiaAttackEvent | GuardianGuardEvent>
    & { readonly type: "GNOSIA_ATTACK" | "GUARDIAN_GUARD" },
) {
  const { players } = context.settings;
  const alive = alivePlayers(context);
  const text = TEXTS[type];
  // はじめは主人公。いなければ、生きている先頭の人
  const [actorId, setActorId] = useState(
    editing?.type === "GNOSIA_ATTACK"
      ? getAttackerId(editing)
      : editing?.type === "GUARDIAN_GUARD"
      ? getGuarderId(editing)
      : (alive.find((p) => p.id === "player") ?? alive[0])?.id ?? "",
  );
  const [selected, setSelected] = useState(editing?.targetId);
  const submit = (targetId: string) =>
    onSubmit(
      type === "GNOSIA_ATTACK"
        ? { type, attackerId: actorId, targetId }
        : { type, guarderId: actorId, targetId },
    );
  return (
    <>
      <PlayerSelect
        label={text.actor}
        players={including(alive, players, actorId)}
        value={actorId}
        onChange={(id) => {
          setActorId(id);
          if (selected === id) setSelected(undefined);
        }}
      />
      <p className="form-lead">{text.lead}</p>
      <PlayerTiles
        label={text.lead}
        players={alive.filter((p) => p.id !== actorId)}
        selected={selected ? [selected] : []}
        onSelect={(id) => editing ? setSelected(id) : submit(id)}
      />
      <p className="note">{text.note}</p>
      <SaveButton
        show={editing !== undefined}
        disabled={!selected}
        onSave={() => selected && submit(selected)}
      />
    </>
  );
}
