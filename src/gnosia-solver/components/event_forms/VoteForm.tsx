import { useState } from "preact/hooks";
import type { VoteEvent } from "../../types.ts";
import { PlayerTiles } from "../ui/PlayerTiles.tsx";
import { alivePlayers, type FormProps, SaveButton } from "./common.tsx";

/** 投票の結果 */
export function VoteForm({ editing, context, onSubmit }: FormProps<VoteEvent>) {
  const [selected, setSelected] = useState(editing?.frozenPlayerId);
  const submit = (frozenPlayerId: string) =>
    onSubmit({ type: "VOTE", frozenPlayerId, votes: editing?.votes });
  return (
    <>
      <p className="form-lead">コールドスリープになった人を選んでください</p>
      <PlayerTiles
        label="コールドスリープになった人"
        players={alivePlayers(context)}
        selected={selected ? [selected] : []}
        onSelect={(id) => editing ? setSelected(id) : submit(id)}
      />
      <SaveButton
        show={editing !== undefined}
        disabled={!selected}
        onSave={() => selected && submit(selected)}
      />
    </>
  );
}
