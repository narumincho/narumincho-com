import { useState } from "preact/hooks";
import type { DefiniteLieEvent } from "../../types.ts";
import { PlayerTiles } from "../ui/PlayerTiles.tsx";
import { type FormProps, PlayerSelect, SaveButton } from "./common.tsx";

/** 自分で気づいた嘘と、ほかの人が教えてくれた嘘 */
export function LieForm(
  { editing, context, initial, onSubmit }: FormProps<DefiniteLieEvent>,
) {
  const { settings: { players }, statuses } = context;
  const [witnessId, setWitnessId] = useState(
    editing?.witnessId || initial.witnessId || "player",
  );
  const [selected, setSelected] = useState(editing?.targetId);
  const isMine = witnessId === "player";
  const isAlive = (id: string) => (statuses[id] ?? "ALIVE") === "ALIVE";
  // 生きている人を先に並べる
  const targets = players
    .filter((p) => p.id !== witnessId)
    .toSorted((a, b) => Number(isAlive(b.id)) - Number(isAlive(a.id)));

  const submit = (targetId: string) =>
    onSubmit({ type: "DEFINITE_LIE", targetId, witnessId });

  return (
    <>
      {(!isMine || editing) && (
        <PlayerSelect
          label={editing ? "嘘に気づいた人" : "嘘を教えてくれた人"}
          players={editing ? players : players.filter((p) => p.id !== "player")}
          value={witnessId}
          onChange={(id) => {
            setWitnessId(id);
            if (selected === id) setSelected(undefined);
          }}
        />
      )}
      <p className="form-lead">嘘をついた人を選んでください</p>
      <PlayerTiles
        label="嘘をついた人"
        players={targets}
        statuses={statuses}
        selected={selected ? [selected] : []}
        onSelect={(id) => editing ? setSelected(id) : submit(id)}
      />
      <p className="note">
        {isMine
          ? "自分で気づいた嘘は確かなので、その人は敵 (グノーシア・AC主義者・バグ) に決まります。"
          : "教えてくれた人が人間なら、嘘をついた人は敵です。教えてくれた人が敵なら、作り話かもしれません。"}
      </p>
      <SaveButton
        show={editing !== undefined}
        disabled={!selected}
        onSave={() => selected && submit(selected)}
      />
    </>
  );
}
