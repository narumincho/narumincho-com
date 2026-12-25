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

const TEXTS = {
  GNOSIA_ATTACK: {
    actor: "襲ったグノーシア",
    lead: "襲われた人を選んでください",
    note:
      "襲った相手はグノーシアしか知らないので、襲った本人と、仲間のグノーシアの目で見るときだけ推理に使います。襲った人と違う人が消えたら、消えた人はバグです。",
  },
  GUARDIAN_GUARD: {
    actor: "守った守護天使",
    lead: "守られた人を選んでください",
    note:
      "守った相手は守護天使しか知らないので、守った本人の目で見るときだけ推理に使います。守護天使は、自分を守れません。",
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
