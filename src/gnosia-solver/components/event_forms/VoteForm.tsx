import { useState } from "preact/hooks";
import type { VoteEvent } from "../../types.ts";
import { PlayerTiles } from "../ui/PlayerTiles.tsx";
import { alivePlayers, type FormProps, SaveButton } from "./common.tsx";
import { t } from "../../i18n.ts";

/** 投票の結果 */
export function VoteForm({ editing, context, onSubmit }: FormProps<VoteEvent>) {
  const [selected, setSelected] = useState(editing?.frozenPlayerId);
  const submit = (frozenPlayerId: string) =>
    onSubmit({ type: "VOTE", frozenPlayerId, votes: editing?.votes });
  return (
    <>
      <p className="form-lead">
        {t(
          "コールドスリープになった人を選んでください",
          "Choose who went into cold sleep",
          "Elektu, kiu estis frostigita",
        )}
      </p>
      <PlayerTiles
        label={t(
          "コールドスリープになった人",
          "Who went into cold sleep",
          "Kiu estis frostigita",
        )}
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
